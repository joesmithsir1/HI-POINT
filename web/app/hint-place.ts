const GAP = 10;
const EDGE = 6;

export interface Box {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

export function placeHint(target: Box, hint: { width: number; height: number }, viewportWidth: number): { top: number; left: number } {
  const above = target.top - hint.height - GAP;
  const centered = target.left + target.width / 2 - hint.width / 2;
  return {
    top: above >= EDGE ? above : target.bottom + GAP,
    left: Math.max(EDGE, Math.min(centered, viewportWidth - hint.width - EDGE)),
  };
}
