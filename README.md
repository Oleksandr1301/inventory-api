# inventory-api

Inventory API for a small shop. Currently a skeleton: no business logic yet.

Stack: TypeScript, Express, Drizzle ORM, SQLite (`better-sqlite3`).

## Setup

Requires Node.js 24 and npm 11. Python is not needed.

```sh
npm ci
npm run dev
curl http://localhost:3000/health
```

## Commands

| Command               | What it does                               |
| --------------------- | ------------------------------------------ |
| `npm run dev`         | Run from source, restart on changes        |
| `npm test`            | Run the tests                              |
| `npm run typecheck`   | Check types                                |
| `npm run build`       | Compile to `dist/`                         |
| `npm start`           | Run the compiled server                    |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate`  | Apply migrations                           |

## Configuration

Set as environment variables or in a `.env` file. Environment variables win.

| Variable        | Default               |
| --------------- | --------------------- |
| `PORT`          | `3000`                |
| `DATABASE_PATH` | `./data/inventory.db` |

## Health check

`GET /health` runs `SELECT 1` against the database.

- `200 {"status":"ok"}`: the server and the database work.
- `503 {"status":"error"}`: the database query failed.

## Why `allowScripts` blocks `better-sqlite3`

The package ships prebuilt binaries, but npm still runs `node-gyp rebuild` for it
because it contains a `binding.gyp`. That rebuild needs Python and a compiler.
`"better-sqlite3": false` in `package.json` skips it. Keep that entry.
