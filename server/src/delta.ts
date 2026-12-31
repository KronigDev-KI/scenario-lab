/** Small patches between two JSON values, so every step can be stored and restored without keeping full copies. */
export type Patch = { s: unknown } | { o: Record<string, Patch>; d?: string[] } | { a: Record<string, Patch>; n: number };

export function diff(a: unknown, b: unknown): Patch | null {
  if (Object.is(a, b)) return null;
  if (Array.isArray(a) && Array.isArray(b)) {
    const out: Record<string, Patch> = {};
    let changed = 0;
    for (let i = 0; i < b.length; i++) {
      const p = i < a.length ? diff(a[i], b[i]) : { s: b[i] };
      if (p) { out[i] = p; changed++; }
    }
    return changed || a.length !== b.length ? { a: out, n: b.length } : null;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const x = a as Record<string, unknown>, y = b as Record<string, unknown>, out: Record<string, Patch> = {};
    for (const k of Object.keys(y)) {
      if (y[k] === undefined) continue;
      const p = k in x && x[k] !== undefined ? diff(x[k], y[k]) : { s: y[k] };
      if (p) out[k] = p;
    }
    const gone = Object.keys(x).filter((k) => x[k] !== undefined && y[k] === undefined);
    return Object.keys(out).length || gone.length ? { o: out, ...(gone.length && { d: gone }) } : null;
  }
  return { s: b };
}

export function apply(a: unknown, p: Patch | null): unknown {
  if (!p) return a;
  if ('s' in p) return p.s;
  if ('a' in p) {
    const src = a as unknown[], out = src.slice(0, p.n);
    for (const [i, q] of Object.entries(p.a)) out[Number(i)] = apply(src[Number(i)], q);
    return out;
  }
  const out = { ...(a as Record<string, unknown>) };
  for (const k of p.d ?? []) delete out[k];
  for (const [k, q] of Object.entries(p.o)) out[k] = apply(out[k], q);
  return out;
}
