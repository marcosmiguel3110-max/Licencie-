const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "games.json");

// Juegos hardcodeados (sobreviven reinicios aunque no haya disco)
const HARDCODED_GAMES = process.env.HARDCODED_GAMES
  ? JSON.parse(process.env.HARDCODED_GAMES)
  : [];

if (ADMIN_TOKEN.length < 16) {
  console.error("Define ADMIN_TOKEN con al menos 16 caracteres.");
  process.exit(1);
}

let db = { games: {} };
try {
  if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
} catch (e) {
  console.warn("No se pudo leer games.json, comenzando vacío.");
}

// Cargar juegos hardcodeados (no se borran con reinicios)
for (const g of HARDCODED_GAMES) {
  if (!db.games[String(g.universeId)]) {
    db.games[String(g.universeId)] = {
      universeId: String(g.universeId),
      owner: g.owner || "hardcoded",
      product: g.product || "opus-shader",
      note: "hardcoded",
      createdAt: Date.now(),
      expiresAt: null,
      revoked: false,
      lastSeen: null,
      checks: 0,
    };
  }
}

function save() {
  try {
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    // En Render free no hay disco persistente - no pasa nada, los juegos hardcodeados siguen vivos
  }
}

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

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "4kb" }));

// Health check - para keep-alive pings
app.get("/health", (req, res) => res.json({ ok: true, uptime: process.uptime() }));

app.post("/api/validate", rateLimit(60), (req, res) => {
  const { product, universeId } = req.body || {};
  if (!universeId) return res.status(400).json({ ok: false, reason: "falta universeId" });
  const g = db.games[String(universeId)];
  if (!g) return res.status(403).json({ ok: false, reason: "juego no autorizado" });
  if (g.revoked) return res.status(403).json({ ok: false, reason: "autorizacion revocada" });
  if (g.expiresAt && Date.now() > g.expiresAt) return res.status(403).json({ ok: false, reason: "autorizacion vencida" });
  if (product && g.product !== product) return res.status(403).json({ ok: false, reason: "producto incorrecto" });
  g.lastSeen = Date.now();
  g.checks = (g.checks || 0) + 1;
  save();
  res.json({ ok: true, expiresAt: g.expiresAt });
});

const admin = express.Router();
admin.use((req, res, next) => (isAdmin(req) ? next() : res.status(401).json({ error: "no autorizado" })));

admin.post("/games", (req, res) => {
  const { universeId, owner = "sin nombre", days = null, product = "opus-shader", note = "" } = req.body || {};
  if (!universeId) return res.status(400).json({ error: "falta universeId" });
  const id = String(universeId);
  db.games[id] = {
    universeId: id, owner, product, note,
    createdAt: Date.now(),
    expiresAt: days ? Date.now() + Number(days) * 86400000 : null,
    revoked: false, lastSeen: null, checks: 0,
  };
  save();
  res.json(db.games[id]);
});
admin.get("/games", (req, res) => res.json(Object.values(db.games)));
function byId(req, res) {
  const g = db.games[String(req.params.universeId)];
  if (!g) res.status(404).json({ error: "juego no encontrado" });
  return g;
}
admin.post("/games/:universeId/revoke", (req, res) => { const g = byId(req, res); if (g) { g.revoked = true; save(); res.json(g); } });
admin.post("/games/:universeId/unrevoke", (req, res) => { const g = byId(req, res); if (g) { g.revoked = false; save(); res.json(g); } });
admin.post("/games/:universeId/extend", (req, res) => {
  const g = byId(req, res); if (!g) return;
  const base = Math.max(g.expiresAt || Date.now(), Date.now());
  g.expiresAt = base + Number((req.body || {}).days || 30) * 86400000;
  save(); res.json(g);
});
admin.delete("/games/:universeId", (req, res) => {
  const id = String(req.params.universeId);
  if (!db.games[id]) return res.status(404).json({ error: "juego no encontrado" });
  delete db.games[id];
  save(); res.json({ deleted: id });
});
app.use("/admin", admin);

app.listen(PORT, "0.0.0.0", () => {
  console.log("Opus License Server en puerto " + PORT);
  console.log("Juegos cargados:", Object.keys(db.games).length);
});
