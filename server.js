const express = require("express");
const crypto = require("crypto");
const { MongoClient } = require("mongodb");

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const MONGODB_URI = process.env.MONGODB_URI || "";
const HARDCODED_GAMES = process.env.HARDCODED_GAMES ? JSON.parse(process.env.HARDCODED_GAMES) : [];

if (ADMIN_TOKEN.length < 16) {
  console.error("Define ADMIN_TOKEN con al menos 16 caracteres.");
  process.exit(1);
}
if (!MONGODB_URI) {
  console.error("Define MONGODB_URI (cadena de conexion de MongoDB Atlas).");
  process.exit(1);
}

let games; // coleccion de MongoDB; _id = universeId (string)

function isAdmin(req) {
  const h = req.get("authorization") || "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  const a = Buffer.from(t), b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const hits = new Map();
setInterval(() => hits.clear(), 60 * 1000).unref();
function rateLimit(max) {
  return (req, res, next) => {
    const n = (hits.get(req.ip) || 0) + 1;
    hits.set(req.ip, n);
    if (n > max) return res.status(429).json({ ok: false, reason: "demasiadas peticiones" });
    next();
  };
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const out = (g) => (g ? { ...g, universeId: g._id, _id: undefined } : g);

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "4kb" }));

app.get("/health", (req, res) => res.json({ ok: true, uptime: process.uptime() }));

app.post("/api/validate", rateLimit(60), wrap(async (req, res) => {
  const { product, universeId } = req.body || {};
  if (!universeId) return res.status(400).json({ ok: false, reason: "falta universeId" });
  const g = await games.findOne({ _id: String(universeId) });
  if (!g) return res.status(403).json({ ok: false, reason: "juego no autorizado" });
  if (g.revoked) return res.status(403).json({ ok: false, reason: "autorizacion revocada" });
  if (g.expiresAt && Date.now() > g.expiresAt) return res.status(403).json({ ok: false, reason: "autorizacion vencida" });
  if (product && g.product !== product) return res.status(403).json({ ok: false, reason: "producto incorrecto" });
  await games.updateOne({ _id: g._id }, { $set: { lastSeen: Date.now() }, $inc: { checks: 1 } });
  res.json({ ok: true, expiresAt: g.expiresAt });
}));

const admin = express.Router();
admin.use((req, res, next) => (isAdmin(req) ? next() : res.status(401).json({ error: "no autorizado" })));

admin.post("/games", wrap(async (req, res) => {
  const { universeId, owner = "sin nombre", days = null, product = "opus-shader", note = "" } = req.body || {};
  if (!universeId) return res.status(400).json({ error: "falta universeId" });
  const doc = {
    _id: String(universeId), owner, product, note,
    createdAt: Date.now(),
    expiresAt: days ? Date.now() + Number(days) * 86400000 : null,
    revoked: false, lastSeen: null, checks: 0,
  };
  await games.replaceOne({ _id: doc._id }, doc, { upsert: true });
  res.json(out(doc));
}));

admin.get("/games", wrap(async (req, res) => {
  res.json((await games.find({}).toArray()).map(out));
}));

admin.post("/games/:universeId/revoke", wrap(async (req, res) => {
  const r = await games.findOneAndUpdate({ _id: String(req.params.universeId) }, { $set: { revoked: true } }, { returnDocument: "after" });
  r ? res.json(out(r)) : res.status(404).json({ error: "juego no encontrado" });
}));
admin.post("/games/:universeId/unrevoke", wrap(async (req, res) => {
  const r = await games.findOneAndUpdate({ _id: String(req.params.universeId) }, { $set: { revoked: false } }, { returnDocument: "after" });
  r ? res.json(out(r)) : res.status(404).json({ error: "juego no encontrado" });
}));
admin.post("/games/:universeId/extend", wrap(async (req, res) => {
  const id = String(req.params.universeId);
  const g = await games.findOne({ _id: id });
  if (!g) return res.status(404).json({ error: "juego no encontrado" });
  const base = Math.max(g.expiresAt || Date.now(), Date.now());
  const expiresAt = base + Number((req.body || {}).days || 30) * 86400000;
  const r = await games.findOneAndUpdate({ _id: id }, { $set: { expiresAt } }, { returnDocument: "after" });
  res.json(out(r));
}));
admin.delete("/games/:universeId", wrap(async (req, res) => {
  const id = String(req.params.universeId);
  const r = await games.deleteOne({ _id: id });
  r.deletedCount ? res.json({ deleted: id }) : res.status(404).json({ error: "juego no encontrado" });
}));
app.use("/admin", admin);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, reason: "error interno" });
});

(async () => {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  games = client.db(process.env.MONGODB_DB || "opus").collection("games");

  // Los de HARDCODED_GAMES se crean solo si no existen (no pisan revocaciones ni vencimientos)
  for (const g of HARDCODED_GAMES) {
    await games.updateOne(
      { _id: String(g.universeId) },
      { $setOnInsert: {
          owner: g.owner || "hardcoded", product: g.product || "opus-shader", note: "hardcoded",
          createdAt: Date.now(), expiresAt: null, revoked: false, lastSeen: null, checks: 0 } },
      { upsert: true }
    );
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log("Opus License Server en puerto " + PORT);
    console.log("Juegos cargados:", await games.countDocuments());
  });
})().catch((e) => { console.error("No se pudo iniciar:", e); process.exit(1); });
