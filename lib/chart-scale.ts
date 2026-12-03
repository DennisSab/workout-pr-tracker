// Small, pure helpers for the SVG charts (#37).

/** Round tick values (1, 2, 2.5 or 5 × 10ⁿ) that enclose [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const rough = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough)!;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let i = 0; start + i * step <= end + step / 1000; i += 1) {
    ticks.push(Math.round((start + i * step) * 100) / 100);
  }
  return ticks;
}

/** Linear map from a data domain to a pixel range; a flat domain maps to the middle. */
export function scale(value: number, from: [number, number], to: [number, number]): number {
  if (from[0] === from[1]) return (to[0] + to[1]) / 2;
  return to[0] + ((value - from[0]) / (from[1] - from[0])) * (to[1] - to[0]);
}
