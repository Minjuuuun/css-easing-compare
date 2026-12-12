import { PRESETS, cubicBezier, clampPoints, format, parseCss, compare, samples } from './bezier.mjs';

const $ = (s, r = document) => r.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const state = { a: [...PRESETS.ease], b: [...PRESETS['ease-in-out']] };
const COLORS = { a: 'var(--a)', b: 'var(--b)' };
const svgs = { a: $('#plotA'), b: $('#plotB') };
const STEP = 0.01;

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.append(e); return e;
}
const sy = (y) => 1 - y; // SVG y flip

function drawPlot(k) {
  const svg = svgs[k], [x1, y1, x2, y2] = state[k];
  svg.replaceChildren();
  el('rect', { x: 0, y: 0, width: 1, height: 1, class: 'grid' }, svg);
  const d = samples(state[k], 60).map(([x, y], i) => `${i ? 'L' : 'M'}${x},${sy(y)}`).join(' ');
  el('path', { d, class: 'curve', stroke: COLORS[k] }, svg);
  el('line', { x1: 0, y1: 1, x2: x1, y2: sy(y1), class: 'arm' }, svg);
  el('line', { x1: 1, y1: 0, x2: x2, y2: sy(y2), class: 'arm' }, svg);
  [[0, x1, y1, 'Control point 1'], [1, x2, y2, 'Control point 2']].forEach(([i, x, y, label]) => {
    const h = el('circle', { cx: x, cy: sy(y), r: 0.045, fill: COLORS[k], class: 'h', tabindex: 0, role: 'slider', 'aria-label': `${label}: x ${x.toFixed(2)}, y ${y.toFixed(2)}` }, svg);
    h.dataset.i = i;
    h.addEventListener('pointerdown', (e) => { h.setPointerCapture(e.pointerId); h.dataset.drag = '1'; });
    h.addEventListener('pointerup', () => { delete h.dataset.drag; });
    h.addEventListener('pointermove', (e) => {
      if (!h.dataset.drag) return;
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      move(k, +i, p.x, sy(p.y));
    });
    h.addEventListener('keydown', (e) => {
      const s = e.shiftKey ? 0.1 : STEP;
      const dx = { ArrowLeft: -s, ArrowRight: s }[e.key] ?? 0, dy = { ArrowUp: s, ArrowDown: -s }[e.key] ?? 0;
      if (!dx && !dy) return;
      e.preventDefault(); move(k, +i, state[k][i * 2] + dx, state[k][i * 2 + 1] + dy, true);
    });
  });
}

function move(k, i, x, y, refocus) {
  const p = [...state[k]]; p[i * 2] = x; p[i * 2 + 1] = y;
  state[k] = clampPoints(p).map((v) => Math.round(v * 1000) / 1000);
  sync(k, !refocus);
  if (refocus) svgs[k].querySelector(`[data-i="${i}"]`).focus();
}

function sync(k, keepDrag) {
  if (keepDrag) { // 드래그 중에는 핸들을 다시 만들지 않고 위치만 갱신
    const svg = svgs[k], [x1, y1, x2, y2] = state[k];
    const hs = svg.querySelectorAll('.h'), arms = svg.querySelectorAll('.arm');
    hs[0].setAttribute('cx', x1); hs[0].setAttribute('cy', sy(y1)); hs[1].setAttribute('cx', x2); hs[1].setAttribute('cy', sy(y2));
    arms[0].setAttribute('x2', x1); arms[0].setAttribute('y2', sy(y1)); arms[1].setAttribute('x2', x2); arms[1].setAttribute('y2', sy(y2));
    svg.querySelector('.curve').setAttribute('d', samples(state[k], 60).map(([x, y], i) => `${i ? 'L' : 'M'}${x},${sy(y)}`).join(' '));
  } else drawPlot(k);
  $(`.css[data-k="${k}"]`).value = format(state[k]);
  $(`.css[data-k="${k}"]`).classList.remove('bad');
  stats();
}

function stats() {
  const c = compare(state.a, state.b);
  $('#stats').textContent = `Largest gap ${(c.maxGap * 100).toFixed(1)}% at ${(c.at * 100).toFixed(0)}% of the time · peak speed A ${c.maxSpeedA.toFixed(2)}× / B ${c.maxSpeedB.toFixed(2)}× average`;
}

// 재생: 기준 시각 + requestAnimationFrame
let raf = 0;
function play() {
  cancelAnimationFrame(raf);
  const dur = Math.max(0.2, Math.min(5, Number($('#dur').value) || 1.2)) * 1000;
  const fa = cubicBezier(...state.a), fb = cubicBezier(...state.b);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t0 = performance.now();
  const frame = (now) => {
    let t = (now - t0) / (dur + 400);              // 끝에서 0.4s 멈춤
    const x = Math.min(1, (now - t0) / dur);
    for (const [id, f] of [['ballA', fa], ['ballB', fb]]) {
      const b = $('#' + id), room = b.parentElement.clientWidth - 28;
      b.style.transform = `translateX(${f(reduce ? 1 : x) * room}px)`;
    }
    if (t >= 1) { if ($('#loop').checked) t0 = now; else return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

for (const sel of document.querySelectorAll('.preset')) {
  for (const n of Object.keys(PRESETS)) sel.append(new Option(n, n));
  sel.append(new Option('custom', 'custom'));
  sel.addEventListener('change', () => { if (sel.value !== 'custom') { state[sel.dataset.k] = [...PRESETS[sel.value]]; sync(sel.dataset.k); } });
}
$('.preset[data-k="a"]').value = 'ease'; $('.preset[data-k="b"]').value = 'ease-in-out';
for (const inp of document.querySelectorAll('.css')) {
  inp.addEventListener('input', () => {
    const p = parseCss(inp.value);
    inp.classList.toggle('bad', !p);
    if (p) { state[inp.dataset.k] = clampPoints(p); drawPlot(inp.dataset.k); stats(); }
  });
}
for (const b of document.querySelectorAll('.copy')) {
  b.addEventListener('click', async () => {
    const text = `transition-timing-function: ${format(state[b.dataset.k])};`;
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    const old = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => (b.textContent = old), 1200);
  });
}
$('#play').addEventListener('click', play);
$('#loop').addEventListener('change', play);
sync('a'); sync('b'); play();
