/** How the timeline shares out its width. */
const DAY = 1440;

/** A stretch of time nobody decided in: from when to when, and where it is on the timeline. */
export type Leap = { from: number; to: number; x0: number; x1: number };
export type Scale = { /** The whole width, in the same unit as `to`. */ width: number; to: (t: number) => number; from: (x: number) => number; leaps: Leap[] };

/**
 * Time that was passed over takes little room, however many years it was, so the days people lived through stay readable.
 * `index` holds the moment of every step. Where nothing was passed over, the scale is the plain time.
 */
export function scaleOf(index: number[], end: number): Scale {
  const leaps: Leap[] = [];
  for (let i = 1; i < index.length; i++) {
    const from = index[i - 1]!, to = index[i]!, last = leaps.at(-1); if (to - from < DAY) continue;
    if (last?.to === from) last.to = to; else leaps.push({ from, to, x0: 0, x1: 0 });
  }
  const lived = end - leaps.reduce((a, l) => a + l.to - l.from, 0); let cut = 0;
  for (const l of leaps) { // Next to a few hours a leap must not fill everything, and next to many days it must not vanish.
    const long = l.to - l.from, room = Math.min(long, Math.max(lived * 0.04, Math.min(90 + 60 * Math.log2(long / DAY + 1), Math.max(120, lived * 0.25))));
    l.x0 = l.from - cut; l.x1 = l.x0 + room; cut += long - room;
  }
  const to = (t: number) => { let less = 0; for (const l of leaps) { if (t <= l.from) break; if (t < l.to) return l.x0 + (t - l.from) / (l.to - l.from) * (l.x1 - l.x0); less += l.to - l.from - (l.x1 - l.x0); } return t - less; };
  const from = (x: number) => { let more = 0; for (const l of leaps) { if (x <= l.x0) break; if (x < l.x1) return l.from + (x - l.x0) / (l.x1 - l.x0) * (l.to - l.from); more += l.to - l.from - (l.x1 - l.x0); } return x + more; };
  return { width: to(end), to, from, leaps };
}
