# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

REST API backend for **Melacorp S.A.**'s unified monitoring system. Provides authentication and user management as the foundation for aggregating data from multiple monitored systems (e.g., antenna networks).

## Stack

- **Runtime**: Node.js with ES modules (`import`/`export`) — `"type": "module"` must be present in `package.json`
- **Framework**: Express 5
- **Database**: MongoDB via Mongoose 9
- **Auth**: JWT (`jsonwebtoken`) + `bcryptjs` (12 salt rounds)
- **Logging**: Pino + pino-pretty

## Running the project

There is no `start` script yet — `index.js` is empty. When wiring it up, use:

```bash
node index.js
# or with auto-reload:
node --watch index.js
```

Environment variables (create a `.env` file):

```
MONGODB_URI=mongodb://localhost:27017/monitoreo
JWT_SECRET=<strong-secret>
JWT_EXPIRES_IN=8h
LOG_LEVEL=info
```

## Architecture

```
index.js              ← entry point (not yet implemented)
config/database.js    ← connectDatabase() — call once on startup
middleware/
  authMiddleware.js   ← requireAuth, requireRole(...roles)
models/
  user.js             ← User schema
routes/
  auth.js             ← POST /api/auth/login, GET /api/auth/me
  users.js            ← POST /api/users  (master-only)
utils/logger.js       ← centralised Pino logger — import this, not console
```

### Auth flow

1. `POST /api/auth/login` — accepts `{ username|email, password }`, returns `{ token, user }`.
2. Protected routes use `requireAuth` (validates Bearer JWT, attaches `req.user = { id, username, role }`).
3. Role-gated routes chain `requireRole("master")` etc. after `requireAuth`.

### Role hierarchy

`master` → can create users of any role  
`admin` → reserved for future elevated operations  
`user` → default, read-only access

### Adding a new route module

1. Create `routes/<name>.js` exporting a default `Router`.
2. Mount it in `index.js`: `app.use("/api/<name>", nameRouter)`.
3. Protect with `requireAuth` and optionally `requireRole(...)`.

## Known gaps (as of project creation)

- `index.js` is empty — Express app, middleware wiring, and route mounting must be added.
- No test runner configured (`npm test` exits 1).
- `pino-pretty` is used unconditionally; consider skipping it in production (`NODE_ENV === "production"`).
- `console.log` debug statements remain in `routes/auth.js:27-28` — remove before production.
