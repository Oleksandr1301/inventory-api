# 01: Products

**What to build:** An employee creates a product with an SKU, a name and a unit, sees all products in one list, sees a single product, and changes its SKU, name or unit. Every product has zero stock and is active until later tickets add movements and archiving. See `../spec.md`, user stories 1-11, 31, 46 and 47.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The login helper inside the existing protection tests is shared, so the new tests can use it; existing tests still pass.
  - Verified by: file `tests/log-in.ts`, imported by `tests/protection.test.ts` and the product tests; command `npm test` (169 passed).
- [x] An employee can create, list, get and change products as described in the spec's API contract. Product responses contain `stock` (`0` for now) and `archived` (`false` for now).
  - Verified by: test `tests/products.test.ts`: "creates a product with zero stock that can be read", "lists all products in Ukrainian alphabetical order"; test `tests/change-product.test.ts`: "changes … and keeps the rest".
- [x] The product table ships as a generated migration.
  - Verified by: file `drizzle/0001_products.sql`; `drizzle-kit generate` on a copy of the project reports no schema changes.
- [x] The SKU, name and unit follow the spec's validation rules; anything else returns `invalid_request` and changes nothing.
  - Verified by: test `tests/products.test.ts`: "refuses to create an invalid product and creates nothing", "refuses to create a product without …"; test `tests/change-product.test.ts`: "refuses an invalid change and changes nothing".
- [x] SKUs are returned in upper case. An SKU that differs from an existing one only by letter case, including Cyrillic letters, is refused with `sku_taken` on creation and on change.
  - Verified by: test `tests/products.test.ts`: "returns an SKU with … in upper case", "refuses to create a second product with …"; test `tests/change-product.test.ts`: "refuses the SKU of another product, regardless of case, and changes nothing".
- [x] A product can be sent its own current SKU without being refused.
  - Verified by: test `tests/change-product.test.ts`: "accepts the product's own SKU in any letter case".
- [x] The list is sorted by name in Ukrainian alphabetical order, then by `id`.
  - Verified by: test `tests/products.test.ts`: "lists all products in Ukrainian alphabetical order", "lists products with the same name by id".
- [x] An unknown or malformed product `id` returns `not_found`.
  - Verified by: test `tests/products.test.ts`: "returns 404 for an unknown or malformed product id"; test `tests/change-product.test.ts`: "returns 404 for an unknown or malformed product id".
- [x] Every new endpoint returns `unauthenticated` without a session, even when the body is malformed.
  - Verified by: test `tests/products.test.ts`: "returns 401 from every endpoint without a session, even for a malformed body".
- [x] Tests cover this through the HTTP API only.
  - Verified by: `tests/products.test.ts`, `tests/change-product.test.ts` (assertions on HTTP responses only; employees are set up through `createEmployee`).
- [x] The README documents the endpoints and error codes and no longer says that there is no inventory functionality.
  - Verified by: file `README.md`: sections Products, Errors; the introduction describes the inventory.
