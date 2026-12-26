export function arrow(g, x1, y1, x2, y2, c, w = 2, h = 9) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 1e-6) {
    return;
  }
  const ux = (x2 - x1) / L;
  const uy = (y2 - y1) / L;
  h = Math.min(h, L * 0.7);
  g.line(x1, y1, x2 - ux * h * 0.8, y2 - uy * h * 0.8, {
    s: c,
    w,
  });
  g.poly(
    [
      [x2, y2],
      [x2 - ux * h - uy * h * 0.42, y2 - uy * h + ux * h * 0.42],
      [x2 - ux * h + uy * h * 0.42, y2 - uy * h - ux * h * 0.42],
    ],
    {
      f: c,
    },
    true,
  );
}

export function curl(g, x, y, r, ccw, c, w = 2, h = 9) {
  // 260° arc with a head
  const a0 = ccw ? -40 : 220;
  const sw = ccw ? 260 : -260;
  const p = [];
  for (let i = 0; i <= 26; i++) {
    const a = ((a0 + ((sw * i) / 26) * 0.93) * Math.PI) / 180;
    p.push([x + r * Math.cos(a), y - r * Math.sin(a)]);
  }
  g.poly(p, {
    s: c,
    w,
  });
  const e = ((a0 + sw) * Math.PI) / 180;
  const tx = ccw ? -Math.sin(e) : Math.sin(e);
  const ty = ccw ? -Math.cos(e) : Math.cos(e);
  const X = x + r * Math.cos(e);
  const Y = y - r * Math.sin(e);
  g.poly(
    [
      [X + tx * h * 0.45, Y + ty * h * 0.45],
      [X - tx * h * 0.6 - ty * h * 0.5, Y - ty * h * 0.6 + tx * h * 0.5],
      [X - tx * h * 0.6 + ty * h * 0.5, Y - ty * h * 0.6 - tx * h * 0.5],
    ],
    {
      f: c,
    },
    true,
  );
}

/** Support symbol. (x, y) is the contact point; dir −1/+1 tells a wall which side the beam is on. */
export function drawSupport(g, type, x, y, T, k = 1, dir = 1, o: any = {}) {
  const s = {
    s: T.ink,
    w: 1.6 * k,
  };
  const hat = (x0, x1, yy) => {
    g.line(x0, yy, x1, yy, s);
    for (let q = x0 + 3 * k; q <= x1; q += 5 * k) {
      g.line(q, yy, q - 4 * k, yy + 5 * k, {
        s: T.ink,
        w: 0.9 * k,
      });
    }
  };
  const tri = () =>
    g.poly(
      [
        [x, y],
        [x - 11 * k, y + 18 * k],
        [x + 11 * k, y + 18 * k],
      ],
      {
        ...s,
        f: T.bg,
        j: 'round',
      },
      true,
    );
  const H = ((o.h || 34) * k) / 2 + 8 * k;
  const cy = o.cy ?? y;
  const wall = (X) => {
    g.line(X, cy - H, X, cy + H, {
      s: T.ink,
      w: 2.4 * k,
    });
    for (let q = cy - H + 3 * k; q <= cy + H; q += 6 * k) {
      g.line(X, q, X - dir * 6 * k, q + 5 * k, {
        s: T.ink,
        w: 0.9 * k,
      });
    }
  };
  if (type === 'pin' || type === 'semi') {
    tri();
    hat(x - 15 * k, x + 15 * k, y + 18 * k);
    if (type === 'semi') {
      const p = [];
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * 4.6 * Math.PI;
        const r = (2 + (i / 60) * 7) * k;
        p.push([x + r * Math.cos(a), y - 1 * k + r * Math.sin(a)]);
      }
      g.poly(p, {
        s: T.react,
        w: 1.3 * k,
      });
    }
  } else if (type === 'roller') {
    g.poly(
      [
        [x, y],
        [x - 9.5 * k, y + 13 * k],
        [x + 9.5 * k, y + 13 * k],
      ],
      {
        ...s,
        f: T.bg,
        j: 'round',
      },
      true,
    );
    g.circle(x - 5 * k, y + 16.2 * k, 2.7 * k, {
      ...s,
      w: 1.3 * k,
      f: T.bg,
    });
    g.circle(x + 5 * k, y + 16.2 * k, 2.7 * k, {
      ...s,
      w: 1.3 * k,
      f: T.bg,
    });
    hat(x - 15 * k, x + 15 * k, y + 19.6 * k);
  } else if (type === 'fixed') {
    wall(x);
  } else if (type === 'sleeve') {
    const h = H - 4 * k;
    for (const q of [-1, 1]) {
      const Y = cy + q * h;
      g.line(x - 14 * k, Y, x + 14 * k, Y, {
        ...s,
        w: 2.2 * k,
      });
      for (const c of [-8, 0, 8]) {
        g.circle(x + c * k, Y - q * 3.2 * k, 2.2 * k, {
          s: T.ink,
          w: 1.1 * k,
          f: T.bg,
        });
      }
      for (let z = -12; z <= 14; z += 5) {
        g.line(x + z * k, Y, x + z * k - 4 * k, Y + q * 5 * k, {
          s: T.ink,
          w: 0.9 * k,
        });
      }
    }
  } else if (type === 'guide') {
    wall(x - dir * 7 * k);
    g.line(x, cy - H + 4 * k, x, cy + H - 4 * k, {
      s: T.ink,
      w: 2 * k,
    });
    for (const q of [-0.55, 0, 0.55]) {
      g.circle(x - dir * 3.5 * k, cy + q * H, 2.7 * k, {
        s: T.ink,
        w: 1.2 * k,
        f: T.bg,
      });
    }
  } else if (type === 'spring') {
    const p = [
      [x, y],
      [x, y + 3 * k],
    ];
    for (let i = 0; i < 6; i++) {
      p.push([x + (i % 2 ? 6 : -6) * k, y + (5 + i * 2.4) * k]);
    }
    p.push([x, y + 19 * k], [x, y + 21 * k]);
    g.poly(p, {
      ...s,
      j: 'round',
    });
    hat(x - 11 * k, x + 11 * k, y + 21 * k);
  } else if (type === 'hinge') {
    g.circle(x, cy, 5.5 * k, {
      s: T.ink,
      w: 2 * k,
      f: T.bg,
    });
  }
  if (o.oneWay) {
    g.line(x - 15 * k, y - 0.5 * k, x + 15 * k, y - 0.5 * k, {
      s: T.ink,
      w: 1.4 * k,
      d: `${3 * k} ${2.5 * k}`,
    });
  }
}
