/** Quantities are stored as integer thousandths, because sums of fractions would drift. */
const scale = 1000;

/** Returns the stored form of a quantity in thousandths. */
export function toThousandths(quantity: number): number {
  return Math.round(quantity * scale);
}

/** Returns the quantity as employees see it. */
export function fromThousandths(thousandths: number): number {
  return thousandths / scale;
}
