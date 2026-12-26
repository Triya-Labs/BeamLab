import { EXAMPLES } from '../engine/examples';
import { drawBeam, profile } from '../render/beam';
import { SvgG, UI } from '../render/svg';
import { BUG_URL, HELP_URL, HOME_URL, LICENSE_URL, REPO_URL, VERSION } from '../links';
import { $ } from './dom';
import { loadModel } from './history';
import { html } from './html';
import { CLOSE_ICON } from './icons';
import { app } from './state';
import { goToTab } from './tabs';

function openDialog(t, body) {
  const d = $('dlg');
  d.innerHTML = html`<div class="in">
    <div class="dh">
      <h2 id="dlg-t">${t}</h2>
      <button class="x ghost" data-close aria-label="Close">${CLOSE_ICON}</button>
    </div>
    ${body}
  </div>`;
  d.showModal();
  return d;
}

export function showExamples() {
  const d = openDialog(
    'Examples',
    html`<div class="exs">
      ${EXAMPLES.map(([n, t, f], i) => {
        const m = f();
        const g = new SvgG();
        g.text = () => {};
        const L = m.L;
        const X = (x) => 16 + (x / L) * 168;
        const y = 58;
        const pr = profile(m, 11, 5);
        const up = [];
        const lo = [];
        for (let j = 0; j <= 60; j++) {
          const x = (L * j) / 60;
          const z = pr(x) / 2;
          up.push([X(x), y - z]);
          lo.push([X(x), y + z]);
        }
        g.poly(
          [...up, ...lo.reverse()],
          {
            f: 'var(--steel)',
            s: 'var(--ink)',
            w: 1,
          },
          true,
        );
        drawBeam(g, m, {
          X,
          yt: (x) => y - pr(x) / 2,
          yb: (x) => y + pr(x) / 2,
          yc: () => y,
          yt0: y - 5.5,
          yb0: y + 5.5,
          T: {
            ...UI,
            size: 6,
          },
          k: 0.52,
          reac: false,
        });
        return html`<button data-ex="${i}">
          <svg viewBox="0 0 200 78" aria-hidden="true">${g}</svg><b>${n}</b><span>${t}</span>
        </button>`;
      }).join('')}
    </div>`,
  );
  d.onclick = (e: any) => {
    const b = e.target.closest('[data-ex]');
    if (b) {
      loadModel(EXAMPLES[+b.dataset.ex][2]());
      d.close();
      if (app.m.opts.moving) {
        goToTab('moving');
      }
    }
  };
}

export function showHelp() {
  openDialog(
    'Shortcuts and basis of calculation',
    html`<div class="two" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:26px">
      <div>
        <h3>Editing</h3>
        <table class="t">
          ${[
            ['Drag a tool onto the beam', 'Places a load or support'],
            ['Hold Shift while placing', 'Keeps the tool active'],
            ['Drag a yellow handle', 'Moves an end, or changes the size when pulled up or down'],
            ['Click a span dimension', 'Types a new span length'],
            ['Drag a field label sideways', 'Scrubs the value'],
            ['Type 3*1.5 or 12 ft', 'Sums and other units work in every field'],
            ['Arrow keys', 'Nudge the selected item'],
            ['Delete', 'Removes the selected item'],
            ['Roll the load', 'Moves the load train along the beam. Every result follows it'],
            ['Ctrl Z, Ctrl Y', 'Undo, redo'],
            ['Ctrl S, Ctrl O', 'Save, open project'],
          ]
            .map(
              (r) =>
                html`<tr>
                  <td><b>${r[0]}</b></td>
                  <td>${r[1]}</td>
                </tr>`,
            )
            .join('')}
        </table>
      </div>
      <div>
        <h3>Basis</h3>
        <p class="small" style="margin:8px 0">
          Linear elastic, small-deflection beam theory. Euler–Bernoulli by default, Timoshenko when shear
          deformation is on.
        </p>
        <p class="small" style="margin:8px 0">
          Stiffness method with element flexibility integrated along the real section, so uniform members are
          exact and tapers converge. Hand calculations use equilibrium, the force method and double
          integration as a separate route to the same numbers.
        </p>
        <p class="small" style="margin:8px 0">
          Signs: sagging moment and upward reactions are positive. V = dM/dx. Loads are entered downward
          positive, couples counter-clockwise positive.
        </p>
        <p class="small" style="margin:8px 0">
          Not covered: torsion, bending about two axes, second-order (P–Δ) effects, plastic redistribution,
          connection design, fatigue, and web stiffeners.
        </p>
        <p class="small" style="margin:8px 0">
          Catalogue sections show whether their values were checked against a current AISC, EN or IS 808
          table. Check any section marked as not confirmed with the mill before use.
        </p>
        <p class="small" style="margin:8px 0">
          Beam Lab is a design aid. A qualified engineer must review the results before use.
        </p>
      </div>
    </div>`,
  );
}

export function showAbout() {
  const link = (url: string, text: string) =>
    html`<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  openDialog(
    'About Beam Lab',
    html`<div class="about">
      <p>
        Beam Lab is a free, open-source beam calculator for engineers and students. Place supports and loads
        on a beam and see reactions, shear, moment, deflection, moving loads, code checks and worked hand
        calculations update as you go.
      </p>
      <p>
        It runs in your browser and works offline. Your projects stay on this device: nothing is uploaded.
      </p>
      <dl class="kv">
        <dt>Version</dt>
        <dd>${VERSION}</dd>
        <dt>License</dt>
        <dd>${link(LICENSE_URL, 'MIT')}</dd>
        <dt>Source code</dt>
        <dd>${link(REPO_URL, 'GitHub')}</dd>
        <dt>Help</dt>
        <dd>${link(HELP_URL, 'Open the help page')}</dd>
        <dt>Problems and ideas</dt>
        <dd>${link(BUG_URL, 'Report a bug')}</dd>
        <dt>More tools</dt>
        <dd>${link(HOME_URL, 'openengtools.com')}</dd>
      </dl>
      <p class="help">
        Beam Lab is a design aid, provided without warranty. A qualified engineer must review the results
        before use.
      </p>
    </div>`,
  );
}
