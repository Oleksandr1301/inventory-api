# Stock is the sum of immutable movements

A product's stock is calculated from its movements and never stored separately. We chose this over a stock column so that the history always explains the stock and the two cannot disagree; the price is a sum over the movements on every read, which is cheap for a small shop with a local SQLite file.

Movements are never edited or deleted. A mistake is corrected by recording an opposite movement, so it stays visible who recorded what.

Stock must not become negative, so a write-off checks the stock and inserts the movement in one immediate transaction. Quantities are stored as integer thousandths of the unit, because sums of floating-point fractions would drift.
