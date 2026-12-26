/* Edits that must keep the whole model consistent. */

import { newId, clamp, lerp } from './util';
import { isPoint, secById } from './model';
import { canTaper, secMix } from './section/properties';
import type { BeamModel, Combo, Load, Support } from './types';

/** Keeps everything on the beam and in order. Returns a message when something had to go. */
export function tidyModel(m: BeamModel, keep?: string | null): string {
  const L = m.L;
  let note = '';
  m.segs.sort((a, b) => a.to - b.to);
  m.segs = m.segs.filter((s, i) => i === m.segs.length - 1 || (s.to > 1e-6 * L && s.to < L * (1 - 1e-6)));
  m.segs[m.segs.length - 1].to = L;
  for (const a of [...m.sups, ...m.loads] as (Partial<Load> & {
    x: number;
  })[]) {
    a.x = clamp(a.x, 0, L);
    if (a.x2 != null) {
      a.x2 = clamp(a.x2, 0, L);
      if (a.x2 < a.x) {
        [a.x, a.x2] = [a.x2, a.x];
        if (a.type === 'dist') {
          [a.w1, a.w2] = [a.w2, a.w1]; // each intensity stays at the end it was given for
        }
      }
      if (a.x2 - a.x < L * 0.002) {
        a.x2 = Math.min(L, a.x + L * 0.05);
        a.x = Math.min(a.x, a.x2 - L * 0.05);
      }
    }
  }
  // two supports in one place would share a reaction that statics cannot split
  const points = m.sups.filter(isPoint);
  for (const a of points) {
    const b = points.find((q) => q !== a && m.sups.includes(q) && Math.abs(q.x - a.x) < 1e-6 * L);
    if (b && m.sups.includes(a)) {
      const drop = a.id === keep ? b : b.id === keep ? a : m.sups.indexOf(a) < m.sups.indexOf(b) ? a : b;
      m.sups = m.sups.filter((s) => s !== drop);
      note = 'Two supports cannot stand in one place, so the earlier one was removed.';
    }
  }
  const used = new Set(m.segs.flatMap((s) => [s.sec, s.sec2]));
  m.secs = m.secs.filter((s) => used.has(s.id));
  const um = new Set(m.segs.map((s) => s.mat));
  m.mats = m.mats.filter((s) => um.has(s.id));
  return note;
}

/** Changes the total length. Items at the old end follow it; loads beyond a shorter beam are cut off. */
export function setLength(m: BeamModel, L: number): string {
  if (!(L > 0)) {
    return '';
  }
  const old = m.L;
  const e = old * 1e-6;
  const items = [...m.sups, ...m.loads];
  const atEnd = new Set(items.filter((a) => Math.abs(a.x - old) < e));
  let gone = 0;
  for (const a of items) {
    if (atEnd.has(a)) {
      a.x = L;
    }
    if (a.x2 != null && Math.abs(a.x2 - old) < e) {
      a.x2 = L;
      if (a.x >= L - e) {
        a.x2 = old; // starts beyond the new end: dropped below
      }
    } else if (a.x2 != null && a.x2 > L && a.x < L) {
      const l = a as Load;
      if (l.type === 'dist') {
        l.w2 = lerp(l.w1, l.w2, (L - l.x) / (l.x2 - l.x));
      }
      a.x2 = L;
    }
  }
  const stays = (a: Support | Load) => {
    const ok = a.x2 != null ? a.x < L - L * 1e-6 : a.x <= L * (1 + 1e-9);
    gone += ok ? 0 : 1;
    return ok;
  };
  m.sups = m.sups.filter(stays);
  m.loads = m.loads.filter(stays);
  m.segs[m.segs.length - 1].to = L;
  if (m.segs.length > 1) {
    m.segs = m.segs.filter((s, i) => i === m.segs.length - 1 || s.to < L * (1 - 1e-6));
  }
  m.L = L;
  return gone
    ? `${gone} item${gone > 1 ? 's' : ''} beyond the new end of the beam ${gone > 1 ? 'were' : 'was'} removed. Undo brings ${gone > 1 ? 'them' : 'it'} back.`
    : '';
}

/** Changes the span from a to b to length n. Items inside it scale, items beyond it shift. */
export function setSpan(m: BeamModel, a: number, b: number, n: number) {
  const d = n - (b - a);
  const f = (x: number) => (x <= a + 1e-6 ? x : x >= b - 1e-6 ? x + d : a + ((x - a) * n) / (b - a));
  for (const s of [...m.sups, ...m.loads]) {
    s.x = f(s.x);
    if (s.x2 != null) {
      s.x2 = f(s.x2);
    }
  }
  for (const s of m.segs) {
    s.to = f(s.to);
  }
  m.L = f(m.L);
}

/** Cuts a segment in two at x, or halfway when x is outside it. A taper keeps its outline. */
export function splitSegment(m: BeamModel, id: string, x: number) {
  const i = m.segs.findIndex((s) => s.id === id);
  const s = m.segs[i];
  const from = i ? m.segs[i - 1].to : 0;
  const cut = x > from + m.L * 0.01 && x < s.to - m.L * 0.01 ? x : (from + s.to) / 2;
  const first = { ...s, id: newId('g'), to: cut };
  const a = secById(m, s.sec);
  const b = s.sec2 ? secById(m, s.sec2) : null;
  if (b && canTaper(a, b)) {
    const t = (cut - from) / (s.to - from);
    const mid = {
      ...secMix(a, b, t),
      id: newId('s'),
      name: `${a.name} to ${b.name} at ${Math.round(t * 100)}%`,
    };
    m.secs.push(mid);
    first.sec2 = mid.id;
    s.sec = mid.id;
  }
  m.segs.splice(i, 0, first);
}

const combo = (name: string, kind: Combo['kind'], auto: string, D: number, L: number): Combo => ({
  id: newId('c'),
  name,
  kind,
  auto,
  f: { D, L, W: 0, E: 0, O: D },
});

/** Limit state methods need factored combinations, allowable stress methods must not have them.
    Returns a message when the combinations changed. */
export function applyMethodCombos(m: BeamModel): string {
  const k = m.opts.method;
  const had = m.combos.length;
  m.combos = m.combos.filter((c) => !c.auto || c.auto === k);
  const dropped = had !== m.combos.length;
  if (!m.combos.length) {
    m.combos.push({
      id: newId('c'),
      name: 'Dead + Live',
      kind: 'both',
      f: { D: 1, L: 1, W: 0, E: 0, O: 1 },
    });
  }
  if (k === 'aiscL' || k === 'is800') {
    if (m.combos.some((c) => c.kind === 'strength')) {
      return '';
    }
    m.combos[0].kind = 'service';
    m.combos.push(
      ...(k === 'is800'
        ? [combo('1.5 (Dead + Live)', 'strength', k, 1.5, 1.5)]
        : [combo('1.2 Dead + 1.6 Live', 'strength', k, 1.2, 1.6), combo('1.4 Dead', 'strength', k, 1.4, 0)]),
    );
    return 'Added factored combinations for strength. Your first combination now checks deflection.';
  }
  if (dropped && !m.combos.some((c) => c.kind !== 'service')) {
    m.combos[0].kind = 'both';
  }
  return dropped ? 'Removed the factored combinations, because this method uses service loads.' : '';
}
