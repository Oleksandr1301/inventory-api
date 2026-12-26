# 03: Movement history

**What to build:** An employee reads the movements of one product, newest first and page by page, and sees who recorded each of them. See `../spec.md`, user stories 32-36.

**Blocked by:** 02 (Receipts and write-offs)

**Status:** done

- [x] An employee can read a product's movements as described in the spec's API contract. Each has its type, quantity, comment, time and author, in the same form as when it was recorded.
  - Verified by: test `tests/movement-history.test.ts`: "returns the product's movements as they were recorded, newest first".
- [x] Only movements of the requested product are returned. A product without movements returns an empty list.
  - Verified by: test `tests/movement-history.test.ts`: "returns only movements of the requested product".
- [x] Movements recorded by an employee who was later deactivated still show their author.
  - Verified by: test `tests/movement-history.test.ts`: "shows the author of each movement, even one deactivated later".
- [x] `limit` and `before` work as specified; invalid values return `invalid_request`.
  - Verified by: test `tests/movement-history.test.ts`: "returns 50 movements by default and otherwise as many as limit allows", "refuses an invalid …".
- [x] `nextBefore` leads to the next page and is `null` on the last page, including when the last page is exactly full.
  - Verified by: test `tests/movement-history.test.ts`: "leads through all pages with nextBefore, null on a last page that is not full", "returns null as nextBefore on a last page that is exactly full".
- [x] Movements recorded while an employee is paging cause no missed or repeated movements.
  - Verified by: test `tests/movement-history.test.ts`: "neither misses nor repeats movements when new ones arrive between pages".
- [x] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
  - Verified by: test `tests/movement-history.test.ts`: "returns 404 for an unknown or malformed product id", "returns 401 without a session".
- [x] If ticket 04 is already implemented, a test shows that an archived product's history is available.
  - Verified by: test `tests/archive-products.test.ts`: "keeps the history of an archived product available".
- [x] Tests cover this through the HTTP API only.
  - Verified by: `tests/movement-history.test.ts` (assertions on HTTP responses only).
- [x] The README documents the endpoint and paging.
  - Verified by: file `README.md`: sections Movement history, Paging.
