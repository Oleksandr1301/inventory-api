# 04: Archive products

**What to build:** An employee archives a product the shop no longer keeps, finds it in a separate list, and unarchives it when it is needed again. An archived product keeps its SKU and movements but accepts no new movements. See `../spec.md`, user stories 37-45.

**Blocked by:** 02 (Receipts and write-offs)

**Status:** done

- [x] An employee can archive and unarchive a product as described in the spec's API contract. The schema change ships as a generated migration.
  - Verified by: test `tests/archive-products.test.ts`: "archives and unarchives a product"; file `drizzle/0003_archived_products.sql`; `drizzle-kit generate` on a copy of the project reports no schema changes.
- [x] Archiving a product with stock is refused with `stock_not_empty`. The check and the change run in one immediate transaction (checked in code review).
  - Verified by: test `tests/archive-products.test.ts`: "refuses to archive a product with stock and changes nothing"; file `src/products.ts` (`setArchived`: `immediate` transaction), code reading.
- [x] Archiving an archived product and unarchiving an active one succeed without changes.
  - Verified by: test `tests/archive-products.test.ts`: "succeeds without changes when repeated".
- [x] The product list contains only active products; `?archived=true` returns only archived ones. An invalid value returns `invalid_request`.
  - Verified by: test `tests/archive-products.test.ts`: "lists active and archived products separately", "refuses an invalid list filter".
- [x] A single archived product can still be read and has `archived` set to `true`.
  - Verified by: test `tests/archive-products.test.ts`: "archives and unarchives a product".
- [x] Receipts and write-offs for an archived product are refused with `product_archived` and record nothing. After unarchiving they work again.
  - Verified by: test `tests/archive-products.test.ts`: "refuses … for an archived product until it is unarchived".
- [x] The SKU of an archived product stays taken. Its SKU and name can be changed, after which the old SKU can be used by another product.
  - Verified by: test `tests/archive-products.test.ts`: "keeps the SKU of an archived product taken until it is changed".
- [x] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
  - Verified by: test `tests/archive-products.test.ts`: "returns 404 from … for an unknown or malformed product id", "returns 401 without a session and changes nothing".
- [x] If ticket 03 is already implemented, a test shows that an archived product's history is available.
  - Verified by: test `tests/archive-products.test.ts`: "keeps the history of an archived product available".
- [x] Tests cover this through the HTTP API only, except the transaction criterion.
  - Verified by: `tests/archive-products.test.ts` (assertions on HTTP responses only).
- [x] The README documents the endpoints, the list filter and the error codes.
  - Verified by: file `README.md`: sections Products, Archiving, Errors.
