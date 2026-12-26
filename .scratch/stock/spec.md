# Stock

Status: ready-for-agent

## Problem Statement

Employees of the shop can log in to the API, but it holds no information about the warehouse. They cannot look up which products the shop keeps, how much of each is in the warehouse, or how that quantity came about. When a quantity looks wrong, nobody can tell which receipt or write-off caused it or who recorded it.

## Solution

Employees keep a list of products, each with an SKU, a name and a unit. They record a receipt when a product enters the warehouse and a write-off when it leaves. The API calculates the current stock of every product from these movements, refuses a write-off that exceeds the stock, and shows the full movement history of a product, including who recorded each movement.

## User Stories

### Products

1. As an employee, I want to create a product with an SKU, a name and a unit, so that I can record movements for it.
2. As an employee, I want a new product to start with zero stock, so that all stock comes from recorded receipts.
3. As an employee, I want the API to refuse an SKU that another product already has, so that an SKU always identifies one product.
4. As an employee, I want letter case in SKUs to be ignored, so that `ab-1` and `AB-1` cannot become two products.
5. As an employee, I want to use Cyrillic and other letters, digits and `.`, `_`, `-`, `/` in an SKU, so that I can keep the codes the shop already uses.
6. As an employee, I want two products to be allowed the same name, so that similar products can differ by SKU only.
7. As an employee, I want to choose the unit from pieces, kilograms, litres and metres, so that the same unit is never spelled in several ways.
8. As an employee, I want an invalid product to be refused, so that the list contains only usable products.
9. As an employee, I want to see one product with its stock, so that I can check it quickly.
10. As an employee, I want to change the SKU or name of a product, so that I can correct mistakes.
11. As an employee, I want to change the unit of a product that has no movements, so that I can correct a mistake made on creation.
12. As an employee, I want the API to refuse a unit change once the product has movements, so that recorded quantities keep their meaning.

### Movements

13. As an employee, I want to record a receipt, so that the stock grows when a product arrives.
14. As an employee, I want to record a write-off, so that the stock falls when a product is sold, damaged or lost.
15. As an employee, I want to write off the entire stock, so that the stock can reach zero.
16. As an employee, I want a write-off that exceeds the stock to be refused, so that the stock is never negative.
17. As an employee, I want a refused movement to leave no trace, so that the history contains only what happened.
18. As an employee, I want simultaneous write-offs to be checked one after another, so that together they cannot exceed the stock.
19. As an employee, I want to record fractional quantities of kilograms, litres and metres, so that I can record what was actually weighed or measured.
20. As an employee, I want only whole quantities to be accepted for pieces, so that half a piece cannot be recorded by mistake.
21. As an employee, I want a quantity that is too precise to be refused rather than rounded, so that the API never records something I did not enter.
22. As an employee, I want fractions to add up exactly, so that the stock does not drift over time.
23. As an employee, I want an implausibly large quantity to be refused, so that a barcode scanned into the quantity field is not recorded.
24. As an employee, I want to add an optional comment to a movement, so that others understand its reason.
25. As an employee, I want to see the recorded movement and the new stock in the response, so that I can check the result at once.
26. As an employee, I want the server to set the time and author of a movement, so that neither can be mistaken or forged.
27. As an employee, I want movements to be permanent, so that the history can be trusted.
28. As an employee, I want to correct a mistake with an opposite movement, so that both the mistake and the correction stay visible.

### Stock and history

29. As an employee, I want to see the current stock of all active products in one list, so that I know what is in the warehouse.
30. As an employee, I want the list to include products with zero stock, so that I can see what has run out.
31. As an employee, I want the list sorted by name in Ukrainian alphabetical order, so that I can find a product easily.
32. As an employee, I want to see the movement history of one product, newest first, so that I can explain its stock.
33. As an employee, I want every movement to show its type, quantity, comment, time and author, so that I know what happened and whom to ask.
34. As an employee, I want movements of a deactivated employee to still show their author, so that the history stays complete after someone leaves.
35. As an employee, I want to read a long history in pages, so that responses stay small.
36. As an employee, I want new movements not to shift the pages I am reading, so that I neither miss nor repeat movements.

### Archiving

37. As an employee, I want to archive a product the shop no longer keeps, so that the list shows only relevant products.
38. As an employee, I want archiving to be refused while the product has stock, so that goods in the warehouse never disappear from the list.
39. As an employee, I want to list archived products separately, so that I can find them again.
40. As an employee, I want to see an archived product and its history, so that old records stay available.
41. As an employee, I want movements for an archived product to be refused, so that it cannot gain stock unnoticed.
42. As an employee, I want to unarchive a product, so that I can use it again with its history.
43. As an employee, I want an archived product to keep its SKU, so that old records stay unambiguous.
44. As an employee, I want to change the SKU or name of an archived product, so that I can free its SKU for a new product.
45. As an employee, I want repeated archiving or unarchiving to succeed without changes, so that repeating a request is harmless.

### Access

46. As an employee, I want to do all of this with the same rights as every other employee, so that anyone on shift can keep the records.
47. As a shop owner, I want every product and stock endpoint to require a session, so that outsiders can neither see nor change the inventory.

## Implementation Decisions

### Model

- Terms follow `GLOSSARY.md`. Stock is the sum of immutable movements and is not stored separately, as recorded in ADR 0002.
- **Product**: SKU, name, unit, creation time and an optional archiving time, following the way deactivated employees are stored.
- **Movement**: product, type (receipt or write-off), quantity, optional comment, time, and the employee who recorded it.
- Quantities are stored as integer thousandths of the unit and converted to and from JSON numbers at the edge of the API.
- The schema changes ship as generated migrations.

### Modules

- A products module and a movements module hold the rules and refuse operations with typed errors, like the existing employees module. Thin routers turn requests into calls and typed errors into responses.
- The routers are registered after the session guard. JSON bodies are parsed per route, after the guard.
- The checks a movement depends on and its insert run in one immediate transaction. Archiving and unit changes run in one immediate transaction with their checks too.

### Validation

- **SKU**: required, 1–64 characters: letters of any alphabet, digits, `.`, `_`, `-`, `/`; no spaces. It is normalized to Unicode NFC and stored and returned in upper case. Case conversion happens in the application, because SQLite converts only ASCII letters.
- **Name**: required, trimmed, not blank, at most 200 characters.
- **Unit**: `pcs`, `kg`, `l` or `m`. Sending the current unit is not a change, so it is accepted even when the unit is locked.
- **Quantity**: a JSON number greater than 0 and at most 1,000,000; whole for `pcs`, otherwise with at most three decimal places.
- **Comment**: optional, trimmed, at most 500 characters. A blank or `null` comment means no comment and is returned as `null`.

### API contract

| Request | Success |
| --- | --- |
| `POST /products` with `sku`, `name`, `unit` | `201` with the product |
| `GET /products` | `200` with `products`: all active products, sorted by name, then by `id`; `?archived=true` returns only archived ones |
| `GET /products/:id` | `200` with the product, active or archived |
| `PATCH /products/:id` with at least one of `sku`, `name`, `unit` | `200` with the product |
| `POST /products/:id/archive` | `200` with the product |
| `POST /products/:id/unarchive` | `200` with the product |
| `POST /products/:id/receipts` with `quantity` and optional `comment` | `201` with `movement` and the new `stock` |
| `POST /products/:id/write-offs` with `quantity` and optional `comment` | `201` with `movement` and the new `stock` |
| `GET /products/:id/movements` | `200` with `movements`, newest first, and `nextBefore` |

- A product has `id`, `sku`, `name`, `unit`, `stock` (a number) and `archived` (a boolean).
- A movement has `id`, `type` (`receipt` or `write_off`), `quantity`, `comment`, `createdAt` (ISO 8601, UTC) and `employee` with `id`, `username` and current `name`.
- History pages take `limit` (1–200, default 50) and `before`, a movement `id`; only older movements are returned. `nextBefore` is the value for the next page, or `null` on the last one.

### Errors

Error bodies contain only the `error` code, as elsewhere in the API.

| Status | `error` | When |
| --- | --- | --- |
| `400` | `invalid_request` | The body or a query parameter is invalid |
| `401` | `unauthenticated` | There is no valid session |
| `404` | `not_found` | There is no such product, or its `id` is malformed |
| `409` | `sku_taken` | Another product, active or archived, has this SKU |
| `409` | `unit_locked` | The unit would change although the product has movements |
| `409` | `insufficient_stock` | The write-off exceeds the stock |
| `409` | `stock_not_empty` | The product to archive has stock |
| `409` | `product_archived` | A movement is recorded for an archived product |

### Documentation

- The README documents the endpoints and error codes and no longer says that there is no inventory functionality.

## Testing Decisions

- There is one seam: the HTTP API. Tests send requests to the app and check only responses, including those of later requests. They do not read tables or call the products and movements modules directly.
- Each test uses a temporary database prepared with the real migrations, so migrations are tested too.
- Employees are created through the existing employees module, because the API has no endpoint for that. Requests carry the cookie of a real login.
- Covered behaviour: every endpoint and error code above; SKU uniqueness regardless of case, including Cyrillic; exact fractional sums; refused operations changing nothing; the author of a movement, including a deactivated one; paging while new movements arrive; and refusal without a session.
- The app handles each write-off synchronously, so parallel requests to one app cannot show a race between processes. The immediate transaction is checked in code review, not by a test.
- Prior art: the existing tests for login, logout and protection by default use the same seam, temporary database and login helper.

## Out of Scope

- Documents with several products, such as delivery notes
- Several warehouses
- Prices, costs and suppliers
- Backdated movements
- Editing or deleting movements, and a separate adjustment type
- Reorder levels
- Protection against duplicate submissions
- Search, and paging of the product list
- A log of who created, changed or archived a product
- Different rights for different employees

## Further Notes

- A receipt of many products takes one request per product, and some of them may fail while others succeed. This was accepted to keep movements simple.
- A repeated request, for example after a network failure, records a second movement. It is visible in the history and corrected with an opposite movement. If a client retries automatically, idempotency keys should be added first.
- Cyrillic and Latin letters that look alike make different SKUs.
