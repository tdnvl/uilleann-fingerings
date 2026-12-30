'use strict';

/* Chanter geometry. Hole positions are measured from the Bigley fingering chart;
   x = 0 is the centre of the chanter, y = 0 the top of the chart's bar. Both the on-screen
   SVG and the exported PNG are drawn from these numbers. */
// The parts of the chanter, top to bottom, as SVG paths.
const PARTS = [
  { fill: '#EDEDED', d: 'M-13 -58V-61Q-13 -66 -8 -66H8Q13 -66 13 -61V-58Z' }, // cap
  { fill: '#A6A6A6', d: 'M-14 -58H14V-46H-14Z' }, // ferrule
  { fill: '#C4C4C4', d: 'M-14.5 -10H14.5L16.5 404H-16.5Z' }, // body, widening towards the bottom
  { fill: '#EDEDED', d: 'M-20 -46H20Q22 -46 22 -43.2Q22 -40.8 20 -40.2C16.5 -36 15.5 -27 15.5 -16H17Q18.5 -16 18.5 -13Q18.5 -10 17 -10H-17Q-18.5 -10 -18.5 -13Q-18.5 -16 -17 -16H-15.5C-15.5 -27 -16.5 -36 -20 -40.2Q-22 -40.8 -22 -43.2Q-22 -46 -20 -46Z' }, // top mount
  { fill: '#A6A6A6', d: 'M-12.5 422H12.5V434H-12.5Z' }, // tip
  { fill: '#EDEDED', d: 'M-17 404H17V413Q17.5 415.5 20 416Q21.5 416.5 21.5 419Q21.5 422 19.5 422H-19.5Q-21.5 422 -21.5 419Q-21.5 416.5 -20 416Q-17.5 415.5 -17 413Z' }, // bottom mount
];
const OUTLINE = '#8A8A8A';
const TOP = -67, BOTTOM = 467;
const HOLES = [
  { name: 'Thumb', x: -24.5, y: 15 },
  { name: 'Left hand, first finger (B hole)', x: 0, y: 64, half: true },
  { name: 'Left hand, second finger', x: 0, y: 113 },
  { name: 'Left hand, third finger', x: 0, y: 162 },
  { name: 'Right hand, first finger', x: 0, y: 236 },
  { name: 'Right hand, second finger', x: 0, y: 285 },
  { name: 'Right hand, third finger', x: 0, y: 334 },
  { name: 'Right hand, fourth finger', x: 0, y: 383 },
  { name: 'Bottom of chanter', x: 0, y: 454, rx: 17.5, ry: 12.5, noVibrato: true },
];
const R = 12.2;
const VIEW = { x: -60, y: -72, w: 120, h: 546 };
const INK = '#1A1A1A';
const GREEN = '#3A5A40';

// Vibrato mark: two half-circles to the right of the chanter, no larger than a tone hole.
const VIB = { x: 21, radii: [6, 11.5], weight: 2, textX: 37, textSize: 11 };
const vibratoArcs = (y) => VIB.radii.map((r) => `M${VIB.x} ${y - r}A${r} ${r} 0 0 1 ${VIB.x} ${y + r}`).join('');
const STORE = 'uilleann-fingerings';
const MAX = 5;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* State. A hole is false (open), true (closed) or, for the B hole only, 'half'.
   Five fingerings always exist; the mode and count decide how many show,
   so shortening a sequence never throws work away. */
const blank = () => ({ holes: HOLES.map(() => false), vibrato: HOLES.map(() => false), caption: '' });
let state = {
  mode: 'single', count: 3, background: 'white',
  fingerings: Array.from({ length: MAX }, blank),
};
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (saved && saved.fingerings.length === MAX &&
      saved.fingerings.every((f) => f.holes.length === HOLES.length && typeof f.caption === 'string')) {
    state = { ...state, ...saved };
    state.fingerings.forEach((f) => { f.vibrato = HOLES.map((_, h) => Boolean(f.vibrato?.[h])); });
  }
} catch { /* nothing usable saved */ }

function nextState(hole, value) {
  if (!hole.half) return !value;
  if (value === 'half') return true;
  return value ? false : 'half';
}

const undoStack = [];
const shown = () => state.fingerings.slice(0, state.mode === 'single' ? 1 : state.count);

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage unavailable */ }
}

const marks = () => state.fingerings.map((f) => ({ holes: [...f.holes], vibrato: [...f.vibrato] }));

function changeMarks(change) {
  const before = marks();
  change();
  if (JSON.stringify(before) === JSON.stringify(marks())) return;
  undoStack.push(before);
  refresh();
}

function undo() {
  const before = undoStack.pop();
  if (!before) return;
  before.forEach((saved, i) => Object.assign(state.fingerings[i], saved));
  refresh();
}

/* Screen */
function svg(tag, attrs, parent) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (parent) parent.append(el);
  return el;
}

function makeButton(g, press) {
  g.addEventListener('click', press);
  g.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) press();
  });
}

function buildVibrato(fingering, hole, h, row) {
  const g = svg('g', { class: 'vibrato', role: 'button', tabindex: 0, 'aria-label': `Vibrato: ${hole.name}`, 'data-hole': h }, row);
  svg('rect', { class: 'hit', x: VIB.x - 4, y: hole.y - 17, width: 20, height: 34 }, g);
  svg('path', { class: 'arcs', d: vibratoArcs(hole.y) }, g);
  svg('text', { x: VIB.textX, y: hole.y + 3.5, 'font-size': VIB.textSize }, g).textContent = 'vib.';
  makeButton(g, () => changeMarks(() => { fingering.vibrato[h] = !fingering.vibrato[h]; }));
}

function buildFingering(fingering, i) {
  const wrap = document.createElement('div');
  wrap.className = 'fingering';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', `Fingering ${i + 1}`);

  const root = svg('svg', { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}` }, wrap);
  PARTS.forEach((p) => svg('path', { d: p.d, fill: p.fill, stroke: OUTLINE }, root));

  HOLES.forEach((hole, h) => {
    const at = { cx: hole.x, cy: hole.y };
    const rx = hole.rx || R, ry = hole.ry || R;
    const row = svg('g', { class: 'row' }, root);
    if (!hole.noVibrato) {
      // Keeps the vibrato mark showing while the pointer travels from the hole to it.
      svg('rect', { class: 'reach', x: hole.x - 16, y: hole.y - 21, width: 40 - hole.x + 16, height: 42 }, row);
    }
    const g = svg('g', { class: 'hole', role: 'button', tabindex: 0, 'aria-label': `${hole.name} closed` }, row);
    svg('ellipse', { class: 'hit', ...at, rx: rx + 9, ry: ry + 9 }, g);
    svg('ellipse', { class: 'ring', ...at, rx: rx + 3.5, ry: ry + 3.5 }, g);
    svg('ellipse', { class: 'mark', ...at, rx, ry }, g);
    if (hole.half) {
      svg('path', { class: 'half', d: `M${hole.x} ${hole.y - ry}A${rx} ${ry} 0 0 1 ${hole.x} ${hole.y + ry}Z` }, g);
    }
    makeButton(g, () => changeMarks(() => { fingering.holes[h] = nextState(hole, fingering.holes[h]); }));
    if (!hole.noVibrato) buildVibrato(fingering, hole, h, row);
  });

  const caption = document.createElement('textarea');
  caption.rows = 1;
  caption.value = fingering.caption;
  caption.placeholder = state.mode === 'single' ? 'Add a caption' : 'Caption';
  caption.setAttribute('aria-label', `Caption for fingering ${i + 1}`);
  caption.addEventListener('input', () => {
    fingering.caption = caption.value;
    fitCaption(caption);
    save();
  });
  wrap.append(caption);
  return wrap;
}

function fitCaption(el) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
}
const fitCaptions = () => $$('textarea').forEach(fitCaption);

function rebuild() {
  $('#board').classList.toggle('sequence', state.mode === 'sequence');
  $('#fingerings').style.setProperty('--n', shown().length);
  $('#fingerings').replaceChildren(...shown().map(buildFingering));
  fitCaptions();
  refresh();
}

function refresh() {
  $$('.fingering').forEach((el, i) => {
    el.querySelectorAll('.hole').forEach((g, h) => {
      const value = state.fingerings[i].holes[h];
      g.setAttribute('aria-pressed', value === 'half' ? 'mixed' : value);
    });
    el.querySelectorAll('.vibrato').forEach((g) => g.setAttribute('aria-pressed', state.fingerings[i].vibrato[g.dataset.hole]));
  });
  for (const key of ['mode', 'count', 'background']) {
    $$(`[data-${key}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[key] === String(state[key])));
  }
  $('#count-group').hidden = state.mode === 'single';
  $('#undo').disabled = !undoStack.length;
  $('#status').textContent = '';
  save();
}

/* Export */
const CAPTION = { size: 19, line: 25, gap: 26 };
const fontAt = (size) => `400 ${size}px "Carrois Gothic", "Avenir Next", "Segoe UI", sans-serif`;
const captionFont = fontAt(CAPTION.size);

function wrapText(ctx, text, max) {
  const lines = [];
  for (const paragraph of text.trim().split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (ctx.measureText(joined).width <= max) { line = joined; continue; }
      if (line) lines.push(line);
      // A single word wider than the column is split.
      while (ctx.measureText(word).width > max) {
        const chars = [...word];
        let n = chars.length;
        while (n > 1 && ctx.measureText(chars.slice(0, n).join('')).width > max) n--;
        lines.push(chars.slice(0, n).join(''));
        word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

function drawImage() {
  const items = shown();
  const single = items.length === 1;
  const scale = 3, pad = 28, gap = 24;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  ctx.font = captionFont;
  const captions = items.map((f) => (f.caption.trim() ? wrapText(ctx, f.caption, single ? 300 : 160) : []));
  const hasVibrato = items.some((f) => f.vibrato.includes(true));
  const textWidth = Math.max(0, ...captions.flat().map((l) => ctx.measureText(l).width));
  const column = Math.ceil(Math.max(single ? 76 : 96, hasVibrato ? 112 : 0, textWidth));
  const lines = Math.max(...captions.map((c) => c.length));
  const chanter = BOTTOM - TOP;
  const width = pad * 2 + column * items.length + gap * (items.length - 1);
  const height = pad * 2 + chanter + (lines ? CAPTION.gap + lines * CAPTION.line - 6 : 0);

  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  if (state.background === 'white') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
  }

  items.forEach((f, i) => {
    ctx.save();
    ctx.translate(pad + column / 2 + i * (column + gap), pad - TOP);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1;
    PARTS.forEach((p) => {
      const path = new Path2D(p.d);
      ctx.fillStyle = p.fill;
      ctx.fill(path);
      ctx.stroke(path);
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    HOLES.forEach((hole, h) => {
      ctx.beginPath();
      ctx.ellipse(hole.x, hole.y, hole.rx || R, hole.ry || R, 0, 0, Math.PI * 2);
      ctx.fillStyle = f.holes[h] === true ? INK : '#fff';
      ctx.fill();
      ctx.stroke();
      if (f.holes[h] === 'half') {
        ctx.beginPath();
        ctx.arc(hole.x, hole.y, R, -Math.PI / 2, Math.PI / 2);
        ctx.fillStyle = INK;
        ctx.fill();
      }
    });
    ctx.strokeStyle = GREEN;
    ctx.fillStyle = GREEN;
    ctx.lineWidth = VIB.weight;
    ctx.lineCap = 'round';
    ctx.font = fontAt(VIB.textSize);
    HOLES.forEach((hole, h) => {
      if (!f.vibrato[h]) return;
      ctx.stroke(new Path2D(vibratoArcs(hole.y)));
      ctx.fillText('vib.', VIB.textX, hole.y + 3.5);
    });
    ctx.fillStyle = INK;
    ctx.font = captionFont;
    ctx.textAlign = 'center';
    captions[i].forEach((line, n) => {
      ctx.fillText(line, 0, BOTTOM + CAPTION.gap + n * CAPTION.line + CAPTION.size * 0.6);
    });
    ctx.restore();
  });
  return canvas;
}

function fileName() {
  const text = state.mode === 'single' ? state.fingerings[0].caption : 'sequence';
  const slug = text.toLowerCase().replace(/[♯#]/g, '-sharp').replace(/♭/g, '-flat')
    .replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  return `uilleann-${slug || 'fingering'}.png`;
}

async function exportPng() {
  const button = $('#export');
  button.disabled = true;
  try {
    // Falls back to a system sans-serif when the web font can't be reached.
    await document.fonts.load(captionFont, `vib.${shown().map((f) => f.caption).join('')}`).catch(() => {});
    const blob = await new Promise((done) => drawImage().toBlob(done, 'image/png'));
    if (!blob) throw new Error('No image produced');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName();
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    $('#status').textContent = `Exported ${link.download}`;
  } catch {
    $('#status').textContent = 'The image could not be exported. Try again.';
  } finally {
    button.disabled = false;
  }
}

/* Wiring */
$$('[data-y]').forEach((el) => {
  el.style.top = `calc(var(--h) * ${(Number(el.dataset.y) - VIEW.y) / VIEW.h})`;
});
$$('[data-mode]').forEach((b) => b.addEventListener('click', () => { state.mode = b.dataset.mode; rebuild(); }));
$$('[data-count]').forEach((b) => b.addEventListener('click', () => { state.count = Number(b.dataset.count); rebuild(); }));
$$('[data-background]').forEach((b) => b.addEventListener('click', () => { state.background = b.dataset.background; refresh(); }));
$('#close-all').addEventListener('click', () => changeMarks(() => shown().forEach((f) => f.holes.fill(true))));
$('#open-all').addEventListener('click', () => changeMarks(() => shown().forEach((f) => f.holes.fill(false))));
$('#undo').addEventListener('click', undo);
$('#export').addEventListener('click', exportPng);
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && e.target.tagName !== 'TEXTAREA') {
    e.preventDefault();
    undo();
  }
});
window.addEventListener('resize', fitCaptions);
document.fonts.ready.then(fitCaptions);

rebuild();
