# 02: Receipts and write-offs

**What to build:** An employee records a receipt or a write-off of a product and immediately sees the movement, its author and the new stock. The product list and single products show the stock calculated from movements. A write-off that exceeds the stock is refused. See `../spec.md`, user stories 12-30, and ADR 0002. Reading past movements belongs to ticket 03.

**Blocked by:** 01 (Products)

**Status:** done

- [x] An employee can record receipts and write-offs as described in the spec's API contract. The response contains the movement, with its time and author set by the server, and the new stock.
  - Verified by: test `tests/movements.test.ts`: "records a receipt and returns the movement and the new stock", "records a write-off and returns the movement and the new stock", "sets the author and time itself".
- [x] The movement table ships as a generated migration. Quantities are stored as integer thousandths, and stock is not stored.
  - Verified by: files `drizzle/0002_movements.sql` (integer `quantity`, no stock column), `src/db/schema.ts`, `src/quantities.ts`; `drizzle-kit generate` on a copy of the project reports no schema changes.
- [x] The product list, single products and changed products show the calculated stock; products with zero stock stay in the list.
  - Verified by: test `tests/movements.test.ts`: "shows the stock of every product in the list, including zero"; test `tests/change-product.test.ts`: "accepts the current unit, another SKU and another name, and shows the stock".
- [x] Fractions add up exactly: receipts of 0.1 and 0.2 give a stock of 0.3.
  - Verified by: test `tests/movements.test.ts`: "adds up fractions exactly".
- [x] The quantity and comment follow the spec's validation rules, including whole quantities for `pcs`, at most three decimal places for other units, and the maximum of 1,000,000. Anything else returns `invalid_request` and records nothing.
  - Verified by: test `tests/movements.test.ts`: "accepts a quantity in … of …", "refuses invalid … and records nothing", "accepts no comment / a null comment / a blank comment / 500 …".
- [x] The entire stock can be written off. Any more is refused with `insufficient_stock` and leaves the stock unchanged.
  - Verified by: test `tests/movements.test.ts`: "writes off the entire stock but not more".
- [x] The checks a movement depends on and its insert run in one immediate transaction (checked in code review).
  - Verified by: file `src/movements.ts` (`recordMovement`: checks and insert in one `immediate` transaction), code reading.
- [x] Changing the unit of a product that has movements is refused with `unit_locked`. Sending its current unit succeeds, and its SKU and name can still be changed. The check and the change run in one immediate transaction.
  - Verified by: test `tests/change-product.test.ts`: "refuses another unit and changes nothing", "accepts the current unit, another SKU and another name, and shows the stock"; file `src/products.ts` (`updateProduct`: `immediate` transaction).
- [x] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
  - Verified by: test `tests/movements.test.ts`: "returns 404 from … for an unknown or malformed product id", "returns 401 from … without a session, even for a malformed body".
- [x] Tests cover this through the HTTP API only, except the transaction criteria.
  - Verified by: `tests/movements.test.ts`, `tests/change-product.test.ts` (assertions on HTTP responses only).
- [x] The README documents the endpoints, error codes, and how to correct a mistake with an opposite movement.
  - Verified by: file `README.md`: sections Receipts and write-offs, Correcting a mistake, Errors.
