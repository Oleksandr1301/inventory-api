# 03: Movement history

**What to build:** An employee reads the movements of one product, newest first and page by page, and sees who recorded each of them. See `../spec.md`, user stories 32-36.

**Blocked by:** 02 (Receipts and write-offs)

**Status:** ready-for-agent

- [ ] An employee can read a product's movements as described in the spec's API contract. Each has its type, quantity, comment, time and author, in the same form as when it was recorded.
- [ ] Only movements of the requested product are returned. A product without movements returns an empty list.
- [ ] Movements recorded by an employee who was later deactivated still show their author.
- [ ] `limit` and `before` work as specified; invalid values return `invalid_request`.
- [ ] `nextBefore` leads to the next page and is `null` on the last page, including when the last page is exactly full.
- [ ] Movements recorded while an employee is paging cause no missed or repeated movements.
- [ ] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
- [ ] If ticket 04 is already implemented, a test shows that an archived product's history is available.
- [ ] Tests cover this through the HTTP API only.
- [ ] The README documents the endpoint and paging.
