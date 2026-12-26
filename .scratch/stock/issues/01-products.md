# 01: Products

**What to build:** An employee creates a product with an SKU, a name and a unit, sees all products in one list, sees a single product, and changes its SKU, name or unit. Every product has zero stock and is active until later tickets add movements and archiving. See `../spec.md`, user stories 1-11, 31, 46 and 47.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The login helper inside the existing protection tests is shared, so the new tests can use it; existing tests still pass.
- [ ] An employee can create, list, get and change products as described in the spec's API contract. Product responses contain `stock` (`0` for now) and `archived` (`false` for now).
- [ ] The product table ships as a generated migration.
- [ ] The SKU, name and unit follow the spec's validation rules; anything else returns `invalid_request` and changes nothing.
- [ ] SKUs are returned in upper case. An SKU that differs from an existing one only by letter case, including Cyrillic letters, is refused with `sku_taken` on creation and on change.
- [ ] A product can be sent its own current SKU without being refused.
- [ ] The list is sorted by name in Ukrainian alphabetical order, then by `id`.
- [ ] An unknown or malformed product `id` returns `not_found`.
- [ ] Every new endpoint returns `unauthenticated` without a session, even when the body is malformed.
- [ ] Tests cover this through the HTTP API only.
- [ ] The README documents the endpoints and error codes and no longer says that there is no inventory functionality.
