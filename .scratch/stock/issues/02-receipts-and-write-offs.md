# 02: Receipts and write-offs

**What to build:** An employee records a receipt or a write-off of a product and immediately sees the movement, its author and the new stock. The product list and single products show the stock calculated from movements. A write-off that exceeds the stock is refused. See `../spec.md`, user stories 12-30, and ADR 0002. Reading past movements belongs to ticket 03.

**Blocked by:** 01 (Products)

**Status:** ready-for-agent

- [ ] An employee can record receipts and write-offs as described in the spec's API contract. The response contains the movement, with its time and author set by the server, and the new stock.
- [ ] The movement table ships as a generated migration. Quantities are stored as integer thousandths, and stock is not stored.
- [ ] The product list, single products and changed products show the calculated stock; products with zero stock stay in the list.
- [ ] Fractions add up exactly: receipts of 0.1 and 0.2 give a stock of 0.3.
- [ ] The quantity and comment follow the spec's validation rules, including whole quantities for `pcs`, at most three decimal places for other units, and the maximum of 1,000,000. Anything else returns `invalid_request` and records nothing.
- [ ] The entire stock can be written off. Any more is refused with `insufficient_stock` and leaves the stock unchanged.
- [ ] The checks a movement depends on and its insert run in one immediate transaction (checked in code review).
- [ ] Changing the unit of a product that has movements is refused with `unit_locked`. Sending its current unit succeeds, and its SKU and name can still be changed. The check and the change run in one immediate transaction.
- [ ] An unknown or malformed product `id` returns `not_found`, and a request without a session returns `unauthenticated`.
- [ ] Tests cover this through the HTTP API only, except the transaction criteria.
- [ ] The README documents the endpoints, error codes, and how to correct a mistake with an opposite movement.
