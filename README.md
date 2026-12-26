# inventory-api

Inventory API for a small shop. Employees log in, keep the list of products in the
warehouse, and record receipts and write-offs. The stock is calculated from these movements.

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

Three more commands manage existing employees. Each asks for the username, needs an
interactive terminal, and exits with a non-zero code if there is no such employee:

- `npm run employee:set-password` sets a new password, for example when an employee forgot
  theirs. It asks for the password like `employee:create` and applies the same rules. The old
  password stops working and all of the employee's sessions end immediately. It does not
  activate a deactivated employee.
- `npm run employee:deactivate` removes the access of an employee who left. All of their
  sessions end immediately and they cannot log in. Their record is kept and their username
  stays taken.
- `npm run employee:activate` lets a deactivated employee log in again with their existing
  password. Sessions that ended on deactivation stay ended.

The commands can be used while the server is running.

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
| `npm run employee:set-password` | Set a new password and end the employee's sessions |
| `npm run employee:deactivate` | End the employee's sessions and prevent login |
| `npm run employee:activate` | Let a deactivated employee log in again |

## Configuration

Set as environment variables or in a `.env` file. Environment variables win.

| Variable        | Default               |
| --------------- | --------------------- |
| `PORT`          | `3000`                |
| `DATABASE_PATH` | `./data/inventory.db` |
| `COOKIE_SECURE` | `true`                |
| `TRUST_PROXY`   | `0`                   |

`COOKIE_SECURE` is `true` or `false`; an empty value means the default, and anything else
stops the server at startup. When it is `true`, browsers send the session cookie only over HTTPS. Over plain HTTP, login still
returns `200`, but the browser may silently drop the cookie. Set it to `false` only for
local development.

`TRUST_PROXY` is the number of trusted reverse proxies in front of the server. It decides which
IP address the [login attempt limit](#login-attempt-limit) sees. An empty value means the
default, and anything but a non-negative integer stops the server at startup. Set it to the
exact number:

- **Too low**, such as leaving it at `0` behind a proxy: all clients appear to share the proxy's
  IP address, so anyone can lock an employee out by repeatedly failing to log in with their
  username.
- **Too high**, such as `1` without a proxy: clients can forge their IP address with the
  `X-Forwarded-For` header and avoid the limit.

## Authentication

Every endpoint requires a session unless it is explicitly public. The only public endpoints
are `GET /health` and `POST /auth/login`. Clients authenticate with the `session` cookie
that login sets. A session ends exactly seven days after login, or earlier on logout, password
reset or deactivation; using it does not extend it.

Without a valid session, every other path returns `401 {"error":"unauthenticated"}`, even if
the path does not exist or the request body is malformed. With a valid session, an unknown
path returns `404 {"error":"not_found"}`.

### Adding a route

The order of registration in `src/app.ts` decides whether a route is protected:

- **Protected** (the usual case): register the router after `requireSession` and before
  `notFoundHandler`. Nothing else is needed. Handlers can read `req.employee` and `req.session`.
- **Public**: register the router before `requireSession`. `req.employee` and `req.session` are
  not set there, although their types do not show it.

Do not register a body parser such as `express.json()` for the whole app before the guard. Add
it to the routes that need it, as login does. `GET` routes must never change data: together with
`SameSite=Lax`, this is the protection against CSRF.

## Errors

Errors are JSON objects with a single `error` code, for example `{"error":"not_found"}`. The
health check is the exception and keeps its own format.

| Status | `error`               | Meaning                                              |
| ------ | --------------------- | ---------------------------------------------------- |
| `400`  | `invalid_request`     | The request is invalid, for example malformed JSON   |
| `401`  | `unauthenticated`     | The session is missing, unknown, ended or expired    |
| `401`  | `invalid_credentials` | Login failed: unknown username, wrong password or deactivated employee |
| `404`  | `not_found`           | Unknown path or product, requested with a valid session |
| `409`  | `sku_taken`           | Another product, active or archived, has this SKU    |
| `409`  | `unit_locked`         | The unit cannot change: the product has movements    |
| `409`  | `insufficient_stock`  | The write-off exceeds the stock                      |
| `409`  | `stock_not_empty`     | The product to archive has stock                     |
| `409`  | `product_archived`    | A movement cannot be recorded: the product is archived |
| `429`  | `too_many_attempts`   | Too many failed logins; try again later              |
| `500`  | `internal_error`      | Unexpected error; details are only in the server log |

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
- `401 {"error":"invalid_credentials"}`: unknown username, wrong password or deactivated employee.
  The response does not say which.
- `429 {"error":"too_many_attempts"}`: the limit below is reached. The password was not checked.
- `500 {"error":"internal_error"}`: unexpected error; details are only in the server log.

An employee can have several sessions at once. A successful login that carries the cookie of
an existing session replaces that session; a failed login leaves it working. Every successful
login also deletes all expired sessions from the database.

### Login attempt limit

Five failed logins are allowed for the same username from the same IP address in 15 minutes.
Further attempts get `429`, even with the correct password, until 15 minutes have passed since
the first failure. Refused attempts do not extend that time.

- A successful login clears the counter.
- Letter case in the username is ignored. Unknown usernames count like existing ones.
- Attempts still being checked count too, so parallel requests cannot exceed the limit.
- Requests rejected as `invalid_request` do not count.
- Counters are kept in memory, so a restart clears them and server processes do not share them.

Behind a reverse proxy, set `TRUST_PROXY` (see [Configuration](#configuration)).

## Logout

`POST /auth/logout` ends the current session. The employee's other sessions keep working.

- `204`: logged out. The session is deleted and the `session` cookie is cleared.
- `401 {"error":"unauthenticated"}`: no valid session.

## Current employee

`GET /auth/me` returns the logged-in employee:

- `200 {"id":1,"username":"olena.k","name":"Olena Koval"}`
- `401 {"error":"unauthenticated"}`: no valid session.

## Products

All employees can create, see, change, archive and unarchive products. Every endpoint needs a session.

| Request               | Success                                                          |
| --------------------- | ---------------------------------------------------------------- |
| `POST /products`      | `201` with the product. Takes `sku`, `name` and `unit`           |
| `GET /products`       | `200 {"products":[...]}` with all active products, or with [archived ones](#archiving) |
| `GET /products/:id`   | `200` with the product, active or archived                       |
| `PATCH /products/:id` | `200` with the product. Takes at least one of `sku`, `name`, `unit` |
| `POST /products/:id/archive` | `200` with the [archived](#archiving) product             |
| `POST /products/:id/unarchive` | `200` with the active product                           |

```sh
curl -i http://localhost:3000/products \
  -H 'Cookie: session=<token>' \
  -H 'Content-Type: application/json' \
  -d '{"sku":"tea-01","name":"Green tea","unit":"kg"}'
```

A product looks like this:

```json
{"id":1,"sku":"TEA-01","name":"Green tea","unit":"kg","stock":0,"archived":false}
```

- `sku`: 1–64 characters: letters of any alphabet, digits, `.`, `_`, `-`, `/`; no spaces. It is
  unique, and letter case is ignored: it is stored and returned in upper case. Cyrillic and
  Latin letters that look alike make different SKUs.
- `name`: 1–200 characters after surrounding spaces are removed. Products may share a name.
- `unit`: `pcs` (pieces), `kg` (kilograms), `l` (litres) or `m` (metres). It cannot be changed
  once the product has movements; sending the current unit is still accepted.
- `stock`: the receipts minus the write-offs, `0` for a new product. It cannot be set; record a
  [movement](#receipts-and-write-offs) instead.
- `archived`: whether the product is [archived](#archiving). It cannot be set directly.

The list includes products with zero stock. It is sorted by name in Ukrainian alphabetical order, then by `id`.

Errors:

- `400 {"error":"invalid_request"}`: malformed JSON, a missing or invalid field, a change
  without any of the three fields, or an invalid `archived` filter. Other fields are ignored.
- `401 {"error":"unauthenticated"}`: no valid session.
- `404 {"error":"not_found"}`: there is no such product, or its `id` is malformed.
- `409 {"error":"sku_taken"}`: another product, active or archived, has this SKU.
- `409 {"error":"unit_locked"}`: the unit would change, but the product has movements.
- `409 {"error":"stock_not_empty"}`: the product to archive has stock.

A refused request changes nothing.

### Archiving

Archive a product the shop no longer keeps. Only a product with zero stock can be archived.

```sh
curl -i -X POST http://localhost:3000/products/1/archive \
  -H 'Cookie: session=<token>'
```

- `GET /products` leaves archived products out. `GET /products?archived=true` returns only
  archived ones, in the same order. `archived=false` is the default; any other value is refused.
- An archived product and its [history](#movement-history) can still be read, but no movements can
  be recorded for it.
- Its SKU stays taken. To free the SKU for another product, change it; the SKU and name of an
  archived product can be changed as usual.
- `POST /products/:id/unarchive` makes the product active again, with its history.

Archiving an archived product or unarchiving an active one succeeds and changes nothing.

## Receipts and write-offs

A receipt increases the stock of a product, and a write-off decreases it, whatever the reason:
sale, damage or loss. All employees can record both. Every endpoint needs a session.

| Request                         | Success                                    |
| ------------------------------- | ------------------------------------------ |
| `POST /products/:id/receipts`   | `201` with the movement and the new stock  |
| `POST /products/:id/write-offs` | `201` with the movement and the new stock  |

Both take `quantity` and an optional `comment`:

```sh
curl -i http://localhost:3000/products/1/receipts \
  -H 'Cookie: session=<token>' \
  -H 'Content-Type: application/json' \
  -d '{"quantity":2.5,"comment":"Order 7"}'
```

```json
{
  "movement": {
    "id": 1,
    "type": "receipt",
    "quantity": 2.5,
    "comment": "Order 7",
    "createdAt": "2026-03-02T09:00:00.000Z",
    "employee": {"id": 1, "username": "olena.k", "name": "Olena Koval"}
  },
  "stock": 2.5
}
```

- `type`: `receipt` or `write_off`.
- `quantity`: a number greater than 0 and at most 1,000,000, in the product's unit. It must be
  whole for `pcs` and have at most three decimal places for other units. A more precise quantity
  is refused, not rounded.
- `comment`: at most 500 characters after surrounding spaces are removed. A missing, blank or
  `null` comment is returned as `null`.
- `createdAt` (UTC) and `employee` are set by the server and cannot be sent.

Errors:

- `400 {"error":"invalid_request"}`: malformed JSON, or an invalid `quantity` or `comment`. Other
  fields are ignored.
- `401 {"error":"unauthenticated"}`: no valid session.
- `404 {"error":"not_found"}`: there is no such product, or its `id` is malformed.
- `409 {"error":"product_archived"}`: the product is [archived](#archiving). Unarchive it first.
- `409 {"error":"insufficient_stock"}`: the write-off exceeds the stock. Writing off the entire
  stock is allowed.

A refused request records nothing. A repeated request records a second movement, so check the
stock before retrying after a network failure.

### Correcting a mistake

Movements cannot be changed or deleted. Correct a mistake with an opposite movement, so that both
stay visible: if a receipt of 10 was recorded instead of 1, record a write-off of 9 with a comment
such as "Correction: 1 received, not 10". Correct a mistaken write-off with a receipt.

## Movement history

`GET /products/:id/movements` returns the receipts and write-offs of one product, newest first.
It needs a session.

```sh
curl -i 'http://localhost:3000/products/1/movements?limit=2' \
  -H 'Cookie: session=<token>'
```

```json
{
  "movements": [
    {
      "id": 7,
      "type": "write_off",
      "quantity": 0.5,
      "comment": "Damaged",
      "createdAt": "2026-03-03T10:30:00.000Z",
      "employee": {"id": 2, "username": "taras.b", "name": "Taras Bondar"}
    },
    {
      "id": 4,
      "type": "receipt",
      "quantity": 2.5,
      "comment": "Order 7",
      "createdAt": "2026-03-02T09:00:00.000Z",
      "employee": {"id": 1, "username": "olena.k", "name": "Olena Koval"}
    }
  ],
  "nextBefore": 4
}
```

Movements look the same as [when they were recorded](#receipts-and-write-offs). `employee` is
who recorded the movement, even if they have been deactivated since. A product without movements
returns an empty list.

### Paging

- `limit`: how many movements to return, 1–200. The default is 50.
- `before`: a movement `id`. Only older movements are returned.

To read the next page, send `nextBefore` from the response as `before`. On the last page
`nextBefore` is `null`. Movements recorded in the meantime do not shift the pages: they appear only
when you start again without `before`.

Errors:

- `400 {"error":"invalid_request"}`: `limit` or `before` is invalid.
- `401 {"error":"unauthenticated"}`: no valid session.
- `404 {"error":"not_found"}`: there is no such product, or its `id` is malformed.

## Why `allowScripts` blocks `better-sqlite3`

The package ships prebuilt binaries, but npm still runs `node-gyp rebuild` for it
because it contains a `binding.gyp`. That rebuild needs Python and a compiler.
`"better-sqlite3": false` in `package.json` skips it. Keep that entry.
