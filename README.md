# Opus Shader - License Server

## Setup rápido

1. `npm install`
2. Define variables de entorno:
   - `ADMIN_TOKEN` — token secreto (mínimo 16 caracteres)
   - `PORT` — puerto (default 3000)
   - `DB_FILE` — ruta al JSON de la base de datos (default: games.json)
3. `node server.js`

## Agregar un juego autorizado

```
POST /admin/games
Authorization: Bearer <ADMIN_TOKEN>
{
  "universeId": "TU_UNIVERSE_ID",
  "owner": "NombreDelJuego",
  "product": "opus-shader",
  "days": null
}
```
`days: null` = sin expiración.

## Endpoints admin

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | /admin/games | Agregar juego |
| GET | /admin/games | Listar todos |
| POST | /admin/games/:universeId/revoke | Revocar |
| POST | /admin/games/:universeId/unrevoke | Reactivar |
| POST | /admin/games/:universeId/extend | Extender días |
| DELETE | /admin/games/:universeId | Eliminar |

## Paso final en el rbxm

En el script `OpusInstaller` (ServerScript), cambia la URL:

```lua
Url = "https://TU-DOMINIO/api/validate",
```

por tu dominio real, ejemplo:
```lua
Url = "https://mi-server.railway.app/api/validate",
```

## Hosting recomendado (gratis/barato)
- **Railway** — railway.app (el más fácil, deploy con GitHub)
- **Render** — render.com
- **Fly.io**

## Ofuscación del script Lua
Para ofuscar el script del rbxm antes de publicar tu juego:
- **Luraph** — luraph.net (el más fuerte, de pago)
- **Prometheus** — github.com/levno-710/Prometheus (gratis, open source)
- **Ironbrew2** — github.com/nicememe/Ironbrew2 (gratis)

El script a ofuscar es el `OpusInstaller` (el ServerScript que tiene el bloque `local LICENSE`).
