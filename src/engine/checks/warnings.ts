import { canBuckleLaterally } from './capacity';
import type { check } from './check';
import { fmt, sig } from '../format';
import { CASES, propsAt, supName } from '../model';
import { ROW, catalogueStatus } from '../section/catalogue';
import { secProps } from '../section/properties';
import { elementM, evalAt } from '../solver/results';
import { hasTrain, placeText } from '../solver/moving';
import { proof } from '../solver/proof';
import { spans } from '../spans';
import type { BeamModel, LoadCase, Run } from '../types';
import { lerp } from '../util';

export interface Warning {
  level: 'stop' | 'warn' | 'note';
  title: string;
  text: string;
  /** Action offered next to the message. */
  fix?: 'stiffer' | 'stronger' | 'shear' | 'include';
}

/** Names a run in a sentence, with the train position when there is one. */
export const runName = (r: Run) => `“${r.combo.name}”${r.place ? ` (${placeText(r.place, r.R.m)})` : ''}`;

/** Load cases in use that no combination counts, so their loads have no effect at all. */
export const ignoredCases = (m: BeamModel): LoadCase[] => {
  const used = new Set<LoadCase>(m.loads.filter((l) => !l.off).map((l) => l.case || 'D'));
  if (hasTrain(m)) {
    used.add('L');
  }
  return [...used].filter((c) => !m.combos.some((q) => q.f[c]));
};

/** Plain-language engineering warnings. */
export function warnings(m: BeamModel, runs: Run[], ck?: ReturnType<typeof check> | null): Warning[] {
  const o: Warning[] = [];
  const add = (level: Warning['level'], title: string, text: string, fix?: Warning['fix']) =>
    o.push({
      level,
      title,
      text,
      fix,
    });
  const F = fmt;
  const ok = runs.filter((r) => r.R.ok);
  for (const c of ignoredCases(m)) {
    add(
      'stop',
      `${CASES[c]} loads have no effect`,
      `No load combination includes the ${CASES[c].toLowerCase()} case, so ${c === 'L' && hasTrain(m) ? 'the moving load and any live load are' : 'these loads are'} left out of every result.`,
      'include',
    );
  }
  for (const r of runs) {
    if (!r.R.ok && !o.some((z) => z.title === `“${r.combo.name}” cannot be solved`)) {
      add('stop', `“${r.combo.name}” cannot be solved`, r.R.err);
    }
  }
  if (!m.combos.some((c) => c.kind !== 'service')) {
    add('warn', 'Strength is not checked', 'Every load combination is set to deflection only.');
  }
  if (!m.combos.some((c) => c.kind !== 'strength')) {
    add('warn', 'Deflection is not checked', 'Every load combination is set to strength only.');
  }
  if (!ok.length) {
    return o;
  }
  const off = ok.find((r) => proof(r.R).some((p) => !p.ok));
  if (off) {
    add(
      'stop',
      'The result fails its own check',
      `Forces, moments or energy do not balance in ${runName(off)}, so do not use these results. Look for loads, supports or sections that are very close together or very different in stiffness.`,
    );
  }
  let th = null;
  let dl = null;
  const up: any[] = [];
  for (const r of ok) {
    const t = r.R.max.t.abs;
    if (!th || Math.abs(t.v) > Math.abs(th.v)) {
      th = {
        ...t,
        c: r.combo.name,
      };
    }
    for (const s of spans(m, r.R.lifted)) {
      const n = 24;
      const va = evalAt(r.R, s.a, 1).v;
      const vb = evalAt(r.R, s.b).v;
      for (let i = 1; i <= n; i++) {
        const x = lerp(s.a, s.b, i / n);
        const v =
          Math.abs(evalAt(r.R, x).v - (s.kind === 'span' ? lerp(va, vb, i / n) : s.root === s.a ? va : vb)) /
          (s.b - s.a);
        if (!dl || v > dl.v) {
          dl = {
            v,
            s,
            c: r.combo.name,
          };
        }
      }
    }
    for (const q of r.R.reac) {
      if (q.Fy < -1e-4 * r.R.scaleF) {
        const seen = up.find((u) => u.id === q.id);
        if (!seen) {
          up.push({ ...q, c: runName(r) });
        } else if (q.Fy < seen.Fy) {
          Object.assign(seen, { Fy: q.Fy, c: runName(r) });
        }
      }
    }
    if (r.R.lifted && r.R.lifted.length && !o.some((z) => z.title === 'Beam lifts off a support')) {
      add(
        'warn',
        'Beam lifts off a support',
        `In ${runName(r)} the beam leaves ${r.R.lifted.length === 1 ? 'one one-way support' : r.R.lifted.length + ' one-way supports'}. The results already exclude ${r.R.lifted.length === 1 ? 'it' : 'them'}.`,
      );
    }
  }
  const curv = ((1 + th.v ** 2) ** 1.5 - 1) * 100;
  if (Math.abs(th.v) > 0.175) {
    add(
      'stop',
      'Deflection is too large for these results',
      `The beam rotates up to ${F(th.v, 'slope', 3)} (${sig((Math.abs(th.v) * 180) / Math.PI, 3)}°). Small-deflection theory puts curvature off by about ${sig(curv, 2)}% here, so M, V and δ are not reliable. Use a stiffer section or a geometrically non-linear analysis.`,
      'stiffer',
    );
  } else if (Math.abs(th.v) > 0.06 || dl.v > 1 / 50) {
    add(
      'warn',
      'Large deflection',
      `Peak deflection is span/${sig(1 / dl.v, 2)} and peak rotation is ${sig((Math.abs(th.v) * 180) / Math.PI, 2)}°. Small-deflection theory still holds roughly (curvature error about ${sig(curv, 2)}%), but membrane action, ponding and support movement may matter.`,
      'stiffer',
    );
  }
  for (const u of up) {
    const s = m.sups.find((z) => z.id === u.id);
    if (s && s.type !== 'fixed' && s.type !== 'sleeve') {
      add(
        'warn',
        `Uplift at support ${supName(m, u.id)}`,
        `The support must pull the beam down with ${F(Math.abs(u.Fy), 'force')} in ${u.c}. Anchor it, or mark it one-way to let the beam lift off.`,
      );
    }
  }
  for (const l of m.loads) {
    if (
      l.type === 'moment' &&
      !l.off &&
      m.sups.some((q) => q.type === 'hinge' && Math.abs(q.x - l.x) < 1e-6 * m.L)
    ) {
      add(
        'note',
        'Moment applied at a hinge',
        'It acts on the part of the beam nearer mid-span. Move it slightly to one side to choose the other part.',
      );
    }
  }
  // stress past yield
  let worst = { b: 1, bx: 0, fy: 0, at: '' };
  for (const r of ok) {
    const R = r.R;
    let b = 0;
    let bx = 0;
    let fy = 0;
    for (const e of R.els) {
      for (const s of [0, e.h]) {
        const q = Math.abs(elementM(e, s)) / e.at.p.S + Math.abs(e.N) / e.at.p.A;
        const z = q / e.at.mat.Fy;
        if (z > b) {
          b = z;
          bx = e.x0 + s;
          fy = e.at.mat.Fy;
        }
      }
    }
    if (b > worst.b) {
      worst = { b, bx, fy, at: runName(r) };
    }
  }
  if (worst.b > 1) {
    add(
      'stop',
      'Stress is above yield',
      `Extreme-fibre stress reaches ${F(worst.b * worst.fy, 'stress')} at x = ${F(worst.bx, 'len')} in ${worst.at}, above Fy = ${F(worst.fy, 'stress')}. Elastic deflections and moments no longer apply there.`,
      'stronger',
    );
  }
  // slender or stocky
  const sp = (ck ? ck.spans : spans(m)).filter((s) => s.kind !== 'free');
  let ld = Infinity;
  for (const s of sp) {
    const p = propsAt(m, (s.a + s.b) / 2).p;
    if (p) {
      ld = Math.min(ld, ((s.b - s.a) * (s.kind === 'cant' ? 2 : 1)) / p.h);
    }
  }
  if (ld < 4) {
    add(
      'warn',
      'Deep beam',
      `The shortest span is only ${sig(ld, 2)} times the depth. Plane sections do not stay plane at this proportion, so treat stresses as approximate and check with a 2D or shell model.`,
    );
  } else if (ld < 10 && !m.opts.shear) {
    add(
      'note',
      'Shear deformation matters here',
      `Span to depth is ${sig(ld, 2)}. Turn on shear deformation to include it in the deflection.`,
      'shear',
    );
  }
  for (const s of m.secs) {
    if (m.segs.some((g) => g.sec === s.id || g.sec2 === s.id)) {
      const p = secProps(s);
      if (!p) {
        continue;
      }
      if (p.asym) {
        add(
          'warn',
          `${s.name} bends out of plane`,
          `Its principal axes are turned ${sig((Math.abs(p.geo.theta) * 180) / Math.PI, 3)}° from the load. Results assume the beam is held so it can only bend vertically.`,
        );
      }
      if (s.src === 'cat' && !(s.cat.fl & (ROW.checked | ROW.conflict | ROW.guessed))) {
        add('note', `${s.name}: values not confirmed`, catalogueStatus(s.cat));
      }
      if (s.src === 'cat' && s.cat.fl & ROW.conflict) {
        add(
          s.geo ? 'note' : 'warn',
          `${s.name}: catalogue data conflicts`,
          s.geo
            ? 'Its listed properties do not match its listed dimensions, so Beam Lab is using values computed from the dimensions. Confirm against the mill standard.'
            : 'Its listed properties do not match its listed dimensions. You chose the listed values. Confirm against the mill standard.',
        );
      } else if (s.src === 'cat' && s.cat.fl & ROW.guessed) {
        add(
          'note',
          `${s.name}: missing dimensions`,
          'One dimension was not in the catalogue. Beam Lab worked it out from the listed area, so stress distribution is approximate.',
        );
      }
      if (
        ['channel', 'angle'].includes(s.shape) &&
        s.src !== 'draw' &&
        !o.some((z) => z.title === 'Load away from the shear centre')
      ) {
        add(
          'note',
          'Load away from the shear centre',
          `${s.name} twists unless the load passes through its shear centre, which lies outside the section. Torsion is not included.`,
        );
      }
    }
  }
  // shapes that can buckle sideways but have no lateral buckling rule here
  if (m.opts.lbMode !== 'cont') {
    const s = m.secs.find(
      (q) =>
        q.src === 'draw' ||
        ['iu', 'icp', 'channel2', 'tee', 'angle', 'angle2', 'trap', 'ring'].includes(q.shape) ||
        (['i', 'channel'].includes(q.shape) &&
          (q.rot || 0) % 180 === 0 &&
          !canBuckleLaterally(q, secProps(q) || {})),
    );
    if (s) {
      add(
        'warn',
        'Lateral buckling is not checked',
        `Beam Lab has no lateral buckling rule for ${s.name}. Restrain the compression flange along its length, or check it separately.`,
      );
    }
  }
  if (hasTrain(m) && m.sups.some((s) => s.oneWay)) {
    add(
      'note',
      'Envelope assumes the beam stays seated',
      'The moving load envelope adds up unit loads, which one-way supports do not allow once the beam lifts off. The checks at each governing position do include lift-off.',
    );
  }
  if (m.sups.some((s) => s.type === 'found' && s.kf > 0) && ok.length) {
    const R = ok[0].R;
    if (R.max.v.pos.v > 1e-3 * Math.abs(R.max.v.neg.v || 1) && R.max.v.pos.v > 1e-4) {
      add(
        'note',
        'Foundation pulls on the beam',
        'Part of the beam moves up, where the elastic foundation model applies tension. Real soil would let go there.',
      );
    }
  }
  const rank = {
    stop: 0,
    warn: 1,
    note: 2,
  };
  return o.sort((a, b) => rank[a.level] - rank[b.level]);
}
