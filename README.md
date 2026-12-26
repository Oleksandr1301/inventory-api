# inventory-api

Inventory API for a small shop. Employees can log in; there is no inventory functionality yet.

Stack: TypeScript, Express, Drizzle ORM, SQLite (`better-sqlite3`).

## Setup

Requires Node.js 24 and npm 11. Python is not needed.

```sh
npm ci
npm run db:migrate
npm run employee:create
npm run dev
curl http://localhost:3000/health
```

The server does not apply migrations at startup, so run `db:migrate` before the first
start and after every update.

For local development over plain HTTP, put `COOKIE_SECURE=false` in `.env`
(see [Configuration](#configuration)).

## Employees

There is no registration. An administrator creates every employee, including the first
one, on the server:

```sh
npm run employee:create
```

The command asks for the username, name and password. The password is not shown, has to
be entered twice, and cannot be passed as an argument. Run the command in an interactive
terminal; piped input is refused.

- Username: 3–32 characters: ASCII letters, digits, `.`, `_`, `-`. Letter case is ignored.
- Name: must not be blank.
- Password: 12–128 characters.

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
| `npm run employee:create` | Create an employee                     |

## Configuration

Set as environment variables or in a `.env` file. Environment variables win.

| Variable        | Default               |
| --------------- | --------------------- |
| `PORT`          | `3000`                |
| `DATABASE_PATH` | `./data/inventory.db` |
| `COOKIE_SECURE` | `true`                |

`COOKIE_SECURE` is `true` or `false`; an empty value means the default, and anything else
stops the server at startup. When it is `true`, browsers send the session cookie only over HTTPS. Over plain HTTP, login still
returns `200`, but the browser may silently drop the cookie. Set it to `false` only for
local development.

## Health check

`GET /health` runs `SELECT 1` against the database.

- `200 {"status":"ok"}`: the server and the database work.
- `503 {"status":"error"}`: the database query failed.

## Login

`POST /auth/login` takes JSON with `username` and `password`:

```sh
curl -i http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"olena.k","password":"correct horse battery"}'
```

- `200 {"id":1,"username":"olena.k","name":"Olena Koval"}`: logged in. The `session` cookie
  holds the session token and lasts seven days.
- `400 {"error":"invalid_request"}`: malformed JSON, or a field is missing or not a string.
- `401 {"error":"invalid_credentials"}`: unknown username or wrong password.
- `500 {"error":"internal_error"}`: unexpected error; details are only in the server log.

An employee can have several sessions at once.

## Why `allowScripts` blocks `better-sqlite3`

The package ships prebuilt binaries, but npm still runs `node-gyp rebuild` for it
because it contains a `binding.gyp`. That rebuild needs Python and a compiler.
`"better-sqlite3": false` in `package.json` skips it. Keep that entry.
