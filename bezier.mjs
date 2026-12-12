// cubic-bezier 계산 (순수 함수). CSS 규격: P0=(0,0), P3=(1,1), x1·x2 ∈ [0,1].
export const PRESETS = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
  'spring-like': [0.34, 1.56, 0.64, 1],
};

export function validate(p) {
  if (!Array.isArray(p) || p.length !== 4 || p.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return false;
  return p[0] >= 0 && p[0] <= 1 && p[2] >= 0 && p[2] <= 1;
}

export function clampPoints([x1, y1, x2, y2]) {
  const c = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return [c(x1, 0, 1), c(y1, -2, 3), c(x2, 0, 1), c(y2, -2, 3)];
}

// B(t) = ((c3 t + c2) t + c1) t, with P0=0,P3=1
function make(a, b) {
  const c1 = 3 * a, c2 = 3 * (b - a) - c1, c3 = 1 - c1 - c2;
  return { at: (t) => ((c3 * t + c2) * t + c1) * t, d: (t) => (3 * c3 * t + 2 * c2) * t + c1 };
}

export function cubicBezier(x1, y1, x2, y2) {
  if (!validate([x1, y1, x2, y2])) throw new RangeError('cubic-bezier: x1,x2 must be within [0,1] and all values finite');
  const X = make(x1, x2), Y = make(y1, y2);
  return function ease(x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { // Newton
      const err = X.at(t) - x;
      if (Math.abs(err) < 1e-12) return Y.at(t);
      const d = X.d(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0, hi = 1; t = x; // bisection fallback
    for (let i = 0; i < 60; i++) {
      const v = X.at(t);
      if (Math.abs(v - x) < 1e-12) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return Y.at(t);
  };
}

const r = (n) => String(Math.round(n * 1000) / 1000);
export function format(p) { return `cubic-bezier(${p.map(r).join(', ')})`; }

export function parseCss(str) {
  const s = String(str).trim().toLowerCase();
  if (s in PRESETS) return [...PRESETS[s]];
  const m = /^cubic-bezier\(\s*([-+]?[\d.]+)\s*,\s*([-+]?[\d.]+)\s*,\s*([-+]?[\d.]+)\s*,\s*([-+]?[\d.]+)\s*\)$/.exec(s);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return validate(p) ? p : null;
}

// 같은 길이로 재생했을 때 두 곡선의 차이: 최대 위치 차이와 그 시점, 최대 속도(기울기) 차이
export function compare(a, b, n = 200) {
  const fa = cubicBezier(...a), fb = cubicBezier(...b);
  let maxGap = 0, at = 0, maxSpeedA = 0, maxSpeedB = 0;
  for (let i = 0; i <= n; i++) {
    const x = i / n, d = Math.abs(fa(x) - fb(x));
    if (d > maxGap) { maxGap = d; at = x; }
    if (i > 0) {
      const h = 1 / n;
      maxSpeedA = Math.max(maxSpeedA, Math.abs(fa(x) - fa(x - h)) / h);
      maxSpeedB = Math.max(maxSpeedB, Math.abs(fb(x) - fb(x - h)) / h);
    }
  }
  return { maxGap, at, maxSpeedA, maxSpeedB };
}

export function samples(p, n = 50) {
  const f = cubicBezier(...p);
  return Array.from({ length: n + 1 }, (_, i) => [i / n, f(i / n)]);
}
