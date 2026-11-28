/** Mirrors backend `crop_geometry` so the editor's crop rectangle matches what FFmpeg will render. */
export function cropFractions(srcW: number, srcH: number, aspect: number, focusX: number, focusY: number, zoom: number) {
  const z = Math.max(1, Math.min(zoom, 4));
  let ch: number;
  let cw: number;
  if (srcW / srcH > aspect) {
    ch = srcH / z;
    cw = ch * aspect;
  } else {
    cw = srcW / z;
    ch = cw / aspect;
  }
  cw = Math.min(cw, srcW);
  ch = Math.min(ch, srcH);
  const x = Math.max(0, Math.min(1, focusX)) * (srcW - cw);
  const y = Math.max(0, Math.min(1, focusY)) * (srcH - ch);
  return { w: cw / srcW, h: ch / srcH, x: x / srcW, y: y / srcH };
}

/** Pointer position (fractions of the source frame) -> focus values that centre the crop window there. */
export function focusFromPointer(px: number, py: number, frac: { w: number; h: number }) {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  return {
    focus_x: frac.w >= 0.999 ? 0.5 : clamp01((px - frac.w / 2) / (1 - frac.w)),
    focus_y: frac.h >= 0.999 ? 0.5 : clamp01((py - frac.h / 2) / (1 - frac.h)),
  };
}
