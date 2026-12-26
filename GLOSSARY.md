# Inventory

The inventory of a small shop and the people who work with it.

## Language

**Employee**:
A person who works at the shop, in the warehouse or elsewhere, and is allowed to use the API. All employees have the same rights.
_Avoid_: User, account, warehouse worker

**Deactivated employee**:
An employee who no longer has access, typically because they left the shop. Their record and username are kept, and they can be activated again.
_Avoid_: Deleted, blocked, or disabled employee

**Username**:
The unique name an employee logs in with. Letter case does not distinguish usernames.
_Avoid_: Login, email, nickname

**Session**:
A period of access that starts when an employee logs in and ends seven days later, or earlier on logout, password reset or deactivation. Activity does not extend it, and an employee may have several at once.
_Avoid_: Token, login

**Product**:
A kind of goods the shop keeps in its warehouse, with an SKU, a name and a unit.
_Avoid_: Item, article, goods

**SKU**:
The unique code employees give a product. Letter case does not distinguish SKUs.
_Avoid_: Article number, product code, barcode

**Unit**:
What a product's quantities are measured in: pieces, kilograms, litres or metres.
_Avoid_: Measure, dimension

**Movement**:
A permanent record that a quantity of one product entered or left the warehouse, and who recorded it. It is either a receipt or a write-off. A mistake is corrected by recording an opposite movement.
_Avoid_: Transaction, operation, adjustment

**Receipt**:
A movement that increases a product's stock.
_Avoid_: Delivery, purchase, income

**Write-off**:
A movement that decreases a product's stock, whatever the reason: sale, damage or loss.
_Avoid_: Sale, expense, issue

**Stock**:
The quantity of a product currently in the warehouse: its receipts minus its write-offs. It is never negative.
_Avoid_: Balance, remainder, inventory level

**Archived product**:
A product the shop no longer keeps. Its SKU and movements are kept, no movements can be recorded for it, and it can be unarchived. Only a product with zero stock can be archived.
_Avoid_: Deleted, inactive, or deactivated product
