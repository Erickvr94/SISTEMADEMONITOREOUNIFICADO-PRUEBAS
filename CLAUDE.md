# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

API gateway for **Melacorp S.A.**'s unified monitoring system. Authenticates users via JWT and reverse-proxies authenticated requests to internal backend services (e.g., IPSP). Forwards user identity to backends via internal headers.

## Stack

- **Runtime**: Node.js with ES modules (`import`/`export`) — `"type": "module"` in `package.json`
- **Framework**: Express 5
- **Database**: MongoDB via Mongoose 9 (only for user/auth data)
- **Auth**: JWT (`jsonwebtoken`) + `bcryptjs` (12 salt rounds)
- **Proxy**: `http-proxy-middleware` (HTTP + WebSocket)
- **Logging**: Pino + pino-pretty (unconditional — consider disabling pretty in production)

## Commands

```bash
npm start        # node index.js
npm run dev      # node --watch index.js (auto-reload)
```

Copy `.env.example` to `.env` and fill in values before running.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | Gateway listen port |
| `MONGODB_URI` | `mongodb://localhost:27017/monitoreo` | MongoDB connection |
| `JWT_SECRET` | — | Must be set in production |
| `JWT_EXPIRES_IN` | `8h` | Token lifetime |
| `INTERNAL_TOKEN` | — | Shared secret sent to all backends via `X-Internal-Token` |
| `IPSP_URL` | `http://localhost:3000` | IPSP backend base URL |
| `LOG_LEVEL` | `info` | Pino log level |

## Architecture

```
index.js              ← Express app, middleware wiring, WS upgrade handler
config/database.js    ← connectDatabase() — called once at startup
middleware/
  authMiddleware.js   ← requireAuth, requireRole(...roles)
models/
  user.js             ← User schema (username, email, name, password, role)
routes/
  auth.js             ← POST /api/auth/login, GET /api/auth/me
  users.js            ← POST /api/users  (master-only)
  ipsp.js             ← Proxy routes + WS proxy to IPSP backend
utils/logger.js       ← Centralised Pino logger — use this, not console
```

## Gateway / proxy pattern

When a request arrives at a proxied route, the gateway:

1. Validates the client's Bearer JWT via `requireAuth`.
2. Strips the `Authorization` header from the upstream request.
3. Attaches internal headers for the backend:
   - `X-Internal-Token` — shared secret (from `INTERNAL_TOKEN` env var)
   - `X-User-Id` — user's MongoDB `_id`
   - `X-User-Role` — user's role string

Backend services should authenticate requests using `X-Internal-Token` and trust the `X-User-*` headers.

### WebSocket proxying

`index.js` creates an `http.Server` and listens for `upgrade` events. Each backend that needs WebSockets exports a `*WsProxy` from its route file, and `index.js` dispatches upgrade events by URL prefix. Currently `/ws/ipsp` → `ipspWsProxy` (path rewritten to `/`).

To add a new WS-capable backend:
1. Export a `createProxyMiddleware({ ws: true, ... })` instance from the route file.
2. Add a URL prefix check inside the `server.on("upgrade", ...)` block in `index.js`.

## Auth flow

1. `POST /api/auth/login` — body `{ username|email, password }`, returns `{ token, user }`.
2. Protected routes use `requireAuth` → attaches `req.user = { id, username, role }`.
3. Role-gated routes chain `requireRole("master")` etc. after `requireAuth`.

### Role hierarchy

`master` → can create users of any role  
`admin` → reserved for future elevated operations  
`user` → default, read-only access

## Adding a new backend proxy

1. Create `routes/<name>.js` with HTTP and (optionally) WS proxy instances.
2. Protect HTTP proxy routes with `requireAuth` and optionally `requireRole(...)`.
3. Mount the HTTP router in `index.js`: `app.use(nameRouter)`.
4. Add the WS upgrade dispatch block in the `server.on("upgrade", ...)` handler.

## Known issues

- No test runner configured (`npm test` exits 1).
