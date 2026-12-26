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
