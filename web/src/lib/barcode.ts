export interface Bar {
  x: number;
  width: number;
}

/**
 * Decorative barcode derived from a total, so each bill prints a different one.
 * Returns the dark bars and the full width including gaps.
 */
export function barcodeBars(seed: number): { bars: Bar[]; total: number } {
  const digits = String(Math.round(Math.abs(seed) * 100)).padStart(12, '7').slice(0, 24);
  const widths = [...digits].flatMap((d, i) => [1 + (Number(d) % 3), 1 + ((Number(d) + i) % 2)]);
  const bars: Bar[] = [];
  let x = 0;
  widths.forEach((width, i) => {
    if (i % 2 === 0) bars.push({ x, width });
    x += width;
  });
  return { bars, total: x };
}
