# Opus License Server v2.1

## Variables de entorno requeridas en Render:

| Variable | Valor |
|----------|-------|
| ADMIN_TOKEN | tu token secreto (min 16 chars) |
| HARDCODED_GAMES | ver abajo |

## HARDCODED_GAMES (MUY IMPORTANTE)
Esta variable hace que tu juego sobreviva reinicios del server.
Ponla en Render → Environment con este valor (cambia el universeId):

```
[{"universeId":"10780146830","owner":"Tag Airlines","product":"opus-shader"}]
```

## Keep-alive (evita que Render duerma el server)
Usa uptimerobot.com (gratis):
1. Crea cuenta en uptimerobot.com
2. Add New Monitor → HTTP(s)
3. URL: https://licencie.onrender.com/health
4. Interval: 5 minutos

Esto mantiene el server despierto 24/7 gratis.

## Endpoints admin
POST   /admin/games                    — agregar juego
GET    /admin/games                    — listar todos
POST   /admin/games/:id/revoke         — revocar
POST   /admin/games/:id/unrevoke       — reactivar
DELETE /admin/games/:id                — eliminar
