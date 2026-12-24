export function boxes(items, width, height) {
  if (!(width > 0 && height > 0)) throw Error('Invalid frame size');
  const clip = n => Math.max(0, Math.min(1, n));
  const lines = [];
  for (const {poly, text, score} of items) {
    if (!text?.trim() || !Number.isFinite(score) || !poly?.length) continue;
    const xs = poly.map(([x]) => clip(x / width));
    const ys = poly.map(([, y]) => clip(y / height));
    const x = Math.min(...xs), y = Math.min(...ys);
    const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    if (w > 0 && h > 0) lines.push({text:text.trim(), confidence:clip(score), x,y,w,h});
  }
  return lines;
}
