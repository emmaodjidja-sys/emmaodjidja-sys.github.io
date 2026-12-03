// A plate covers its host. pos works like CSS object-position: 0 keeps the left or top edge, 1 the right or bottom.
export function coverLayout(W, H, PW, PH, pos) {
  const pitch = Math.max(W / PW, H / PH);
  // Adding 0 turns a negative zero (overhang times pos 0) into a plain 0.
  return { pitch, left: (W - PW * pitch) * pos[0] + 0, top: (H - PH * pitch) * pos[1] + 0 };
}
// Dot diameter for a tone of 0 to 1.
export function dotSize(t, pitch) { return Math.min(1.3, 1.16 * Math.sqrt(t)) * pitch; }
// Dots give way to the words. clear is { x, y, w, h } in the pixels of the picture's box, or null.
// Inside the rect there is no dot at all, so nothing runs through the type. Outside it the dots grow back to full size
// over FEATHER pixels along an S curve that is flat at both ends, so the picture goes quiet with no edge to trace.
export const FEATHER = 96;
export function clearScale(x, y, clear) {
  if (!clear) return 1;
  const dx = Math.max(clear.x - x, 0, x - (clear.x + clear.w)), dy = Math.max(clear.y - y, 0, y - (clear.y + clear.h));
  const t = Math.min(1, Math.hypot(dx, dy) / FEATHER);
  return t * t * (3 - 2 * t);
}
// Cell indices from brightest to darkest; equal tones keep cell order.
export function rankOrder(tone) {
  const o = new Uint32Array(tone.length); for (let i = 0; i < o.length; i++) o[i] = i;
  return o.sort((a, b) => tone[b] - tone[a] || a - b);
}
