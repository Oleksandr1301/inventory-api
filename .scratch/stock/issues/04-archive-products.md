# 04: Archive products

**What to build:** An employee archives a product the shop no longer keeps, finds it in a separate list, and unarchives it when it is needed again. An archived product keeps its SKU and movements but accepts no new movements. See `../spec.md`, user stories 37-45.

**Blocked by:** 02 (Receipts and write-offs)

**Status:** ready-for-agent

- [ ] An employee can archive and unarchive a product as described in the spec's API contract. The schema change ships as a generated migration.
- [ ] Archiving a product with stock is refused with `stock_not_empty`. The check and the change run in one immediate transaction (checked in code review).
- [ ] Archiving an archived product and unarchiving an active one succeed without changes.
- [ ] The product list contains only active products; `?archived=true` returns only archived ones. An invalid value returns `invalid_request`.
- [ ] A single archived product can still be read and has `archived` set to `true`.
- [ ] Receipts and write-offs for an archived product are refused with `product_archived` and record nothing. After unarchiving they work again.
- [ ] The SKU of an archived product stays taken. Its SKU and name can be changed, after which the old SKU can be used by another product.
- [ ] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
- [ ] If ticket 03 is already implemented, a test shows that an archived product's history is available.
- [ ] Tests cover this through the HTTP API only, except the transaction criterion.
- [ ] The README documents the endpoints, the list filter and the error codes.
