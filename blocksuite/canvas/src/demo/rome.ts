// A scripted sequence for filming (web only). Nothing here asks the model: every answer is written below.
//
//   1  a ring on a picture (a map) + any typed question      → blue dots → the ring gathers into a small drop
//   2  a click on the drop                                    → a line, then photos of the place beside the map, named
//   3  a ring (and a scribble) on the aerial photo + request  → its plan, drawn line by line
//   4  "length =" / "width =" written or typed near the plan  → the blank is filled, in the user's own hand or type
//   5  a line across the plan + request                       → the section, drawn
//   6  a ring on the section (+ an arrow out) + request       → the detail, drawn where the arrow points
//
// Which step runs is decided by the mark the user just made and what it lies on, not by the wording, so the
// same film works with a pen (rings need not close) or with shapes and lines dragged from the toolbar.
// Every size follows the picture the scene started on, so it looks the same on a small or a large map.

import { addImages } from '@blocksuite/affine/blocks/image';

import aerialSrc from '../assets/demo/aerial.jpg';
import detailSrc from '../assets/demo/detail.png';
import photo2Src from '../assets/demo/photo2.jpg';
import photo3Src from '../assets/demo/photo3.jpg';
import planSrc from '../assets/demo/plan.png';
import sectionSrc from '../assets/demo/section.png';
import STROKES from '../assets/demo/strokes.json';

type Box = { x: number; y: number; w: number; h: number };
type Pt = [number, number];
const W = window as any;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const ss = (a: number, b: number, v: number) => { const x = Math.max(0, Math.min(1, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

const PIC = {
  aerial: { src: aerialSrc, ratio: 2461 / 1537, name: 'The Colosseum in Ancient Rome', label: 'The Colosseum, Rome — seen from above' },
  photo2: { src: photo2Src, ratio: 1400 / 1001, name: 'Colosseum 1928 Mittelholzer', label: 'Colosseum, 1928 · W. Mittelholzer' },
  photo3: { src: photo3Src, ratio: 1400 / 976, name: 'Colosseum and surroundings Mittelholzer', label: 'The Colosseum and its surroundings' },
  plan: { src: planSrc, ratio: 2400 / 2062, name: 'Colosseum plan', label: 'Plan — ground floor and upper tiers' },
  section: { src: sectionSrc, ratio: 1727 / 584, name: 'Colosseum longitudinal section', label: 'Section A–B' },
  detail: { src: detailSrc, ratio: 976 / 1103, name: 'Colosseum section detail', label: 'Detail — vaults and seating tiers' },
};
// where the building sits inside each picture (fractions of the picture), so the drawings can be lined up
const EXT = { aerial: { x0: 0.192, x1: 0.797, yc: 0.534 }, plan: { x0: 0.022, x1: 0.978, y0: 0.025, y1: 0.968 }, section: { x0: 0.02, x1: 0.989 } };
const VALUE = { length: '189 m', width: '156 m', height: '48 m' };
// What each drawing is annotated with once it is drawn: a point on it (as a fraction of its box), which side the
// note stands on, and the words. A few, not a legend.
type Note = { at: Pt; side: 'left' | 'right' | 'top' | 'bottom'; text: string };
const NOTES: Record<'plan' | 'section' | 'detail', Note[]> = {
  plan: [
    { at: [0.7, 0.2], side: 'right', text: 'Radial walls carrying the vaults' },
    { at: [0.8, 0.36], side: 'right', text: 'Cavea · seating in four tiers' },
    { at: [0.6, 0.57], side: 'right', text: 'Arena · 83 × 48 m, over the hypogeum' },
    { at: [0.9, 0.7], side: 'right', text: 'Outer arcade · 80 arches' },
  ],
  section: [
    { at: [0.045, 0.1], side: 'left', text: 'Attic storey, masts for the awning' },
    { at: [0.2, 0.55], side: 'bottom', text: 'Seating on raking vaults' },
    { at: [0.5, 0.86], side: 'bottom', text: 'Arena over the hypogeum' },
    { at: [0.86, 0.8], side: 'bottom', text: 'Vaulted ring corridors' },
  ],
  detail: [
    { at: [0.62, 0.07], side: 'right', text: 'Colonnade of the top gallery' },
    { at: [0.72, 0.5], side: 'right', text: 'Stepped seating (maenianum)' },
    { at: [0.5, 0.67], side: 'right', text: 'Stair rising inside the raking vault' },
    { at: [0.16, 0.9], side: 'bottom', text: 'Travertine piers, annular corridor' },
  ],
};

// a plain hand for the numbers the scene writes back in pen: each sign is one or two strokes in a 1-high box
const HAND: Record<string, { w: number; s: Pt[][] }> = {
  '1': { w: 0.42, s: [[[0.08, 0.3], [0.3, 0.03], [0.3, 1]]] },
  '4': { w: 0.6, s: [[[0.38, 0.02], [0.06, 0.68], [0.54, 0.68]], [[0.4, 0.38], [0.4, 1]]] },
  '5': { w: 0.58, s: [[[0.46, 0.04], [0.16, 0.04], [0.12, 0.42], [0.32, 0.36], [0.48, 0.62], [0.34, 0.96], [0.08, 0.9]]] },
  '6': { w: 0.58, s: [[[0.42, 0.03], [0.2, 0.3], [0.1, 0.68], [0.28, 0.98], [0.46, 0.76], [0.3, 0.52], [0.12, 0.68]]] },
  '8': { w: 0.58, s: [[[0.44, 0.2], [0.3, 0.03], [0.13, 0.2], [0.3, 0.46], [0.48, 0.73], [0.3, 0.98], [0.1, 0.75], [0.3, 0.46], [0.45, 0.2]]] },
  '9': { w: 0.58, s: [[[0.46, 0.24], [0.3, 0.03], [0.12, 0.22], [0.28, 0.46], [0.46, 0.26], [0.46, 0.1], [0.46, 0.62], [0.36, 1]]] },
  m: { w: 0.82, s: [[[0.06, 0.52], [0.06, 1], [0.06, 0.68], [0.22, 0.52], [0.37, 0.68], [0.37, 1], [0.37, 0.68], [0.53, 0.52], [0.68, 0.68], [0.68, 1]]] },
  ' ': { w: 0.3, s: [] },
  '=': { w: 0.7, s: [[[0.08, 0.5], [0.56, 0.5]], [[0.08, 0.72], [0.56, 0.72]]] },
};

export function mountRome(rootEl: any) {
  const gfx = rootEl.gfx, std = rootEl.std, store = std.store, surf = gfx.surface;
  const YText: any = () => W.cxDev?.Y;

  // one layer in board units: it follows pan and zoom, so what is drawn here sits on the board like a real thing
  const world = document.createElement('div'); world.className = 'cx-rome';
  document.body.append(world);
  let key = '';
  let rr0 = rootEl.getBoundingClientRect(); const remeasure = () => { rr0 = rootEl.getBoundingClientRect(); };
  addEventListener('resize', remeasure); try { new ResizeObserver(remeasure).observe(rootEl); } catch { /* resize event only */ }
  const sync = () => {
    // the board's own layers are placed by the plain zoom; toViewCoord also carries a hair of screen scale (for the
    // pointer), which far from the origin grows into a visible offset — so the origin is worked out the board's way
    const rr = rr0, vp = gfx.viewport, z = vp.zoom, ox = -vp.viewportX * z, oy = -vp.viewportY * z;
    const k = `${rr.left + ox},${rr.top + oy},${z}`;
    if (k !== key) { if (key && !gliding) userMoved = Date.now(); key = k; world.style.transform = `translate(${rr.left + ox}px, ${rr.top + oy}px) scale(${z})`; }
  };
  const follow = () => { sync(); requestAnimationFrame(follow); };
  requestAnimationFrame(follow);
  try { gfx.viewport.viewportUpdated.subscribe(() => sync()); } catch { /* the frame loop is enough */ }
  // the lettering is ready before the first word is set, so nothing re-flows a moment after it appears
  try { for (const w of ['400', '600']) void (document as any).fonts?.load(`${w} 12px Inter`); } catch { /* falls back */ }

  // The view goes to each new answer and puts it in the middle — unless the person is moving the view themselves.
  let userMoved = 0, gliding = false, glide = 0;
  addEventListener('wheel', () => { userMoved = Date.now(); glide++; }, { capture: true, passive: true });
  function lookAt(b: Box) {
    if (Date.now() - userMoved < 900) return;
    const vp = gfx.viewport, rr = rootEl.getBoundingClientRect(), z0 = vp.zoom, c0: Pt = [vp.centerX, vp.centerY];
    const fit = Math.min((rr.width * 0.7) / b.w, (rr.height * 0.7) / b.h), z1 = Math.max(fit * 0.5, Math.min(z0, fit)), c1: Pt = [b.x + b.w / 2, b.y + b.h / 2];
    if (Math.abs(z1 - z0) < 0.002 && Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) * z0 < 6) return;
    const me = ++glide, t0 = performance.now(), ms = 620; gliding = true;
    const step = (now: number) => {
      if (me !== glide) return;   // they took the view, or a newer answer did
      const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // zoom changes evenly to the eye (by ratio), the centre moves with it
      vp.setViewport(z0 * Math.pow(z1 / z0, e), [c0[0] + (c1[0] - c0[0]) * e, c0[1] + (c1[1] - c0[1]) * e], false); sync();
      if (t < 1) requestAnimationFrame(step); else setTimeout(() => { if (me === glide) gliding = false; }, 80);
    };
    requestAnimationFrame(step);
  }

  // ── what is on the board ──
  const els = () => gfx.gfxElements as any[];
  const boxOf = (e: any): Box => { const b = e.elementBound; return { x: b.x, y: b.y, w: b.w, h: b.h }; };
  const byId = (id?: string | null) => (id ? (gfx.getElementById(id) as any) : null);
  const mid = (b: Box): Pt => [b.x + b.w / 2, b.y + b.h / 2];
  const inside = (p: Pt, b: Box, pad = 0) => p[0] > b.x - pad && p[0] < b.x + b.w + pad && p[1] > b.y - pad && p[1] < b.y + b.h + pad;
  const images = () => els().filter(e => e.flavour === 'affine:image');
  const hostOf = (b: Box) => images().filter(i => !W.cxChar?.claims?.(i.id) && !W.cxAxes?.claims?.(i.id)).filter(i => { const q = boxOf(i); return q.w * q.h > b.w * b.h * 1.3 && inside(mid(b), q); }).sort((p, q) => boxOf(p).w * boxOf(p).h - boxOf(q).w * boxOf(q).h)[0];
  const isMark = (e: any) => e.type === 'brush' || e.type === 'highlighter' || e.type === 'shape' || e.type === 'connector';
  /** the points of a drawn mark, on the board */
  const ptsOf = (e: any): Pt[] => {
    const b = boxOf(e);
    if (e.type === 'connector') { const p = (e.absolutePath ?? e.path ?? []) as any[]; if (p.length >= 2) return p.map((q: any) => [q[0] ?? q.x, q[1] ?? q.y] as Pt); return [[b.x, b.y], [b.x + b.w, b.y + b.h]]; }
    return ((e.points ?? []) as number[][]).map(q => [b.x + q[0], b.y + q[1]] as Pt);
  };
  const lengthOf = (p: Pt[]) => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  /** a straight line, drawn by hand or with the line tool: its two ends, or null */
  const straight = (e: any): [Pt, Pt] | null => {
    if (e.type !== 'brush' && e.type !== 'connector' && e.type !== 'highlighter') return null;
    const p = ptsOf(e); if (p.length < 2) return null;
    const a = p[0], b = p[p.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return d > 24 && lengthOf(p) <= d * 1.18 ? [a, b] : null;
  };
  type Ring = { el: any; host: any; pts: Pt[]; lw: number };
  /** a ring on a picture: a hand-drawn loop (it need not close, and may overshoot) or an outline ellipse / box */
  const ringOf = (el: any): Ring | null => {
    if (el.type !== 'brush' && el.type !== 'highlighter' && el.type !== 'shape') return null;
    const b = boxOf(el); if (Math.min(b.w, b.h) < 12) return null;
    const host = hostOf(b); if (!host) return null;
    if (el.type === 'shape') {
      if (el.text?.length || (el.filled && String(el.fillColor ?? '').toLowerCase() !== 'transparent')) return null;   // a note or a filled patch is not a ring
      const box = el.shapeType !== 'ellipse';
      const pts: Pt[] = Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a), k = box ? 1 / Math.max(Math.abs(c), Math.abs(s2)) : 1; return [b.x + b.w / 2 + (b.w / 2) * c * k, b.y + b.h / 2 + (b.h / 2) * s2 * k]; });
      return { el, host, pts, lw: el.strokeWidth ?? 2 };
    }
    const raw = (el.points ?? []) as number[][]; if (raw.length < 4) return null;
    // a fast hand leaves few points: walk the stroke in even steps so a four-corner box reads like a slow one
    const p: number[][] = []; { let total = 0; for (let i = 1; i < raw.length; i++) total += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); const step = Math.max(1, total / 96);
      for (let i = 1; i < raw.length; i++) { const d = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]), n = Math.max(1, Math.round(d / step)); for (let k = 0; k < n; k++) p.push([raw[i - 1][0] + ((raw[i][0] - raw[i - 1][0]) * k) / n, raw[i - 1][1] + ((raw[i][1] - raw[i - 1][1]) * k) / n]); } p.push(raw[raw.length - 1]); }
    // does the stroke go round? how much of the full turn around its middle it covers, staying on the rim
    const cx = b.w / 2, cy = b.h / 2, bins = new Set<number>();
    for (const q of p) bins.add(Math.floor(((Math.atan2(q[1] - cy, q[0] - cx) + Math.PI) / (Math.PI * 2)) * 24) % 24);
    const far = p.filter(q => Math.hypot((q[0] - cx) / (b.w / 2), (q[1] - cy) / (b.h / 2)) > 0.45).length / p.length;
    return bins.size >= 17 && far >= 0.8 ? { el, host, pts: p.map(q => [b.x + q[0], b.y + q[1]] as Pt), lw: el.lineWidth ?? 4 } : null;
  };

  // ── the state of the film ──
  // What the film has made so far. Each piece is only "there" while it is still on the board: delete the plan and
  // the plan can be asked for again; delete everything and the film starts over. Kept across reloads.
  const P: Record<string, any> = (() => { try { return JSON.parse(localStorage.getItem('cx:rome') || '{}'); } catch { return {}; } })();
  const keep = () => { try { localStorage.setItem('cx:rome', JSON.stringify(P)); } catch { /* not kept */ } };
  const S = { used: new Set<string>(), busy: false, filled: 0, fills: [] as { which: keyof typeof VALUE; line?: string; ids: string[]; name?: string }[] } as { map?: string; aerial?: string; plan?: string; section?: string; detail?: string; u: number; used: Set<string>; busy: boolean; filled: number; fills: { which: keyof typeof VALUE; line?: string; ids: string[]; name?: string }[] };
  for (const k of ['map', 'aerial', 'plan', 'section', 'detail']) Object.defineProperty(S, k, { enumerable: true, get: () => { const id = P[k]; if (id && !gfx.getElementById(id)) { P[k] = undefined; keep(); } return P[k]; }, set: v => { P[k] = v; keep(); } });
  Object.defineProperty(S, 'u', { enumerable: true, get: () => P.u || 1, set: v => { P.u = v; keep(); } });
  let clearDrop: (() => void) | null = null;
  // Which of the film's pictures a picture is, is read from the picture itself (its content), not from memory of
  // having made it: a photo or a drawing that is on the board — made in an earlier session, copied, pasted — can be
  // worked on from any step.
  type Role = 'aerial' | 'photo' | 'plan' | 'section' | 'detail';
  const ROLE: Record<string, Role> = { ...(P.src ?? {}) };
  const roleOf = (e: any): Role | null => (e && e.flavour === 'affine:image' ? ROLE[e.sourceId ?? e.props?.sourceId ?? e.sourceId$?.value] ?? (e.id === P.aerial ? 'aerial' : e.id === P.plan ? 'plan' : e.id === P.section ? 'section' : e.id === P.detail ? 'detail' : null) : null);
  const learnRoles = async () => {
    for (const [k, role] of [['aerial', 'aerial'], ['photo2', 'photo'], ['photo3', 'photo'], ['plan', 'plan'], ['section', 'section'], ['detail', 'detail']] as [keyof typeof PIC, Role][]) {
      if (Object.values(ROLE).filter(r => r === role).length >= (role === 'photo' ? 2 : 1)) continue;
      try { ROLE[await store.blobSync.set(await blobOf(PIC[k].src))] = role; } catch { /* known once it is made */ }
    }
    P.src = ROLE; keep();
  };
  setTimeout(() => void learnRoles(), 2500);
  // Only what is drawn from now on can start a step. Whatever was on the board when it opened (an old loop from
  // last week, a line under someone's notes) is theirs and stays out of the film.
  const old = new Set<string>(); let oldTaken = false;
  const takeOld = () => { if (oldTaken) return; oldTaken = true; for (const e of els()) old.add(e.id); };
  setTimeout(takeOld, 5000);
  const spent = (id: string) => S.used.has(id) || old.has(id);
  const scenePics = () => [S.aerial ? S.map : undefined, S.aerial, S.plan, S.section, S.detail].filter(Boolean) as string[];   // the map is free again once its photos are gone
  /** the newest unused ring: on the given picture, or (with none given) on a picture that is not yet part of the film */
  const latestRing = (on?: Role): Ring | null => { for (const e of [...els()].reverse()) { if (spent(e.id)) continue; const r = ringOf(e); if (r && (on ? roleOf(r.host) === on : !roleOf(r.host) && !scenePics().includes(r.host.id))) return r; } return null; };
  /** a straight line that crosses the plan from side to side (the cut) */
  const cutLine = (): { el: any; a: Pt; b: Pt; plan: any } | null => {
    const plans = images().filter(i => roleOf(i) === 'plan'); if (!plans.length) return null;
    for (const e of [...els()].reverse()) { if (spent(e.id)) continue; const s = straight(e); if (!s) continue; const [a, b] = s, m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      for (const plan of plans) { const pb = boxOf(plan); if (inside(m, { x: pb.x + pb.w * 0.15, y: pb.y + pb.h * 0.15, w: pb.w * 0.7, h: pb.h * 0.7 }) && Math.hypot(b[0] - a[0], b[1] - a[1]) > Math.min(pb.w, pb.h) * 0.55) return { el: e, a, b, plan }; } }
    return null;
  };

  // ── making things ──
  const blobOf = async (src: string) => { if (!src.startsWith('data:')) return (await fetch(src)).blob(); const [head, b64] = src.split(','); const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); return new Blob([buf], { type: /data:([^;]+)/.exec(head)?.[1] ?? 'image/png' }); };
  /** resolves once the real picture is painted (or after a moment, whichever is first) */
  const shown = async (id?: string) => { const t0 = Date.now(); while (Date.now() - t0 < 3000) { const im = id ? (document.querySelector(`[data-block-id="${id}"] img`) as HTMLImageElement | null) : null; if (im?.complete && im.naturalWidth) break; await wait(50); } await wait(120); };
  async function picture(p: { src: string; name: string }, b: Box): Promise<string | undefined> {
    const blob = await blobOf(p.src), sourceId = await store.blobSync.set(blob);
    { const k = (Object.keys(PIC) as (keyof typeof PIC)[]).find(q => PIC[q] === p); if (k) { ROLE[sourceId] = k === 'photo2' || k === 'photo3' ? 'photo' : (k as Role); P.src = ROLE; keep(); } }
    const im = new Image(); im.src = p.src; await im.decode().catch(() => {});
    // made in its place and at its size: nothing to jump from
    const id = store.addBlock('affine:image', { sourceId, xywh: `[${b.x},${b.y},${b.w},${b.h}]`, width: im.naturalWidth || Math.round(b.w), height: im.naturalHeight || Math.round(b.h) } as any, surf.id);
    return id as string;
  }
  const measure = document.createElement('canvas').getContext('2d')!;
  function label(text: string, x: number, y: number, size: number, color = '#8e8e93') {
    const Y = YText(); if (!Y) return;
    measure.font = `400 ${size}px Inter, sans-serif`; const w = Math.ceil(measure.measureText(text).width) + 4, h = Math.ceil(size * 1.4);
    const t = new Y(); t.insert(0, text);
    const id = surf.addElement({ type: 'text', xywh: `[${x},${y - h},${w},${h}]`, text: t, fontSize: size, fontWeight: '400', color, fontFamily: 'blocksuite:surface:Inter', textAlign: 'left' });
    S.used.add(id); return id;
  }
  function think(at: Pt, u: number) {
    const d = document.createElement('div'); d.className = 'cx-sense-think cx-rome-think'; d.innerHTML = '<i></i><i></i><i></i><i></i>';
    d.style.left = `${at[0]}px`; d.style.top = `${at[1]}px`; d.style.transform = `scale(${Math.max(0.6, u)})`; world.append(d);
    return () => { d.classList.add('out'); setTimeout(() => d.remove(), 300); };
  }
  /**
   * Notes on a drawing, one after another: a small dot on the part, a thin leader out to the side, a few words.
   * They are real things on the board, and are grouped with the drawing so they move and scale with it.
   */
  async function annotate(picId: string | undefined, b: Box, notes: Note[], u: number, extra: (string | undefined)[] = []) {
    const Y = YText(); if (!Y || !picId) return;
    const size = 10.5 * u, out = 20 * u, ids: string[] = [], NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.classList.add('cx-rome-ink'); svg.setAttribute('overflow', 'visible'); world.append(svg);
    const made: { from: Pt; to: Pt; text: string; tx: number; ty: number; w: number; h: number; align: string }[] = [];
    // notes on one side keep clear of each other
    const lastOn: Record<string, number> = {};
    for (const n of notes) {
      const from: Pt = [b.x + n.at[0] * b.w, b.y + n.at[1] * b.h];
      measure.font = `400 ${size}px Inter, sans-serif`; const w = Math.ceil(measure.measureText(n.text).width) + 4, h = Math.ceil(size * 1.4);
      let to: Pt, tx: number, ty: number, align = 'left';
      if (n.side === 'left' || n.side === 'right') {
        let y = from[1]; const k = n.side, min = lastOn[k] != null ? lastOn[k] + h * 1.5 : -Infinity; if (y < min) y = min; lastOn[k] = y;
        to = [n.side === 'left' ? b.x - out : b.x + b.w + out, y]; tx = n.side === 'left' ? to[0] - 5 * u - w : to[0] + 5 * u; ty = y - h / 2; align = n.side === 'left' ? 'right' : 'left';
      } else {
        let x = Math.max(b.x + w / 2, from[0]); const k = n.side, min = lastOn[k] != null ? lastOn[k] + 12 * u : -Infinity; if (x - w / 2 < min) x = min + w / 2; lastOn[k] = x + w / 2;
        x = Math.max(b.x + w / 2, x);
        to = [x, n.side === 'top' ? b.y - out * 1.6 : b.y + b.h + out]; tx = x - w / 2; ty = n.side === 'top' ? to[1] - h - 3 * u : to[1] + 3 * u;
      }
      made.push({ from, to, text: n.text, tx, ty, w, h, align });
    }
    for (const m of made) {
      const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('cx', String(m.from[0])); dot.setAttribute('cy', String(m.from[1])); dot.setAttribute('r', String(2.2 * u)); dot.classList.add('cx-rome-notedot');
      const ln = document.createElementNS(NS, 'path'); ln.setAttribute('d', `M ${m.from[0]} ${m.from[1]} L ${m.to[0]} ${m.to[1]}`); ln.classList.add('cx-rome-leader'); ln.style.strokeWidth = String(Math.max(0.5, 0.8 * u));
      const len = Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]); ln.style.strokeDasharray = String(len); ln.style.strokeDashoffset = String(len);
      svg.append(ln, dot); void (ln as any).getBoundingClientRect(); ln.style.strokeDashoffset = '0'; dot.classList.add('on');
      await wait(240);
      ids.push(surf.addElement({ type: 'connector', mode: 0, source: { position: m.from }, target: { position: m.to }, stroke: '#8e8e93', strokeWidth: Math.max(0.5, 0.8 * u), strokeStyle: 'solid', frontEndpointStyle: 'None', rearEndpointStyle: 'None' }));
      const t = new Y(); t.insert(0, m.text);
      ids.push(surf.addElement({ type: 'text', xywh: `[${m.tx},${m.ty},${m.w},${m.h}]`, text: t, fontSize: size, fontWeight: '400', color: '#6e6e73', fontFamily: 'blocksuite:surface:Inter', textAlign: m.align }));
      requestAnimationFrame(() => { ln.remove(); dot.remove(); });
    }
    await wait(200);
    for (const id of ids) S.used.add(id);
    // one thing from now on: the drawing, its name and its notes
    try { const all = [picId, ...extra.filter(Boolean) as string[], ...ids]; const g = surf.addElement({ type: 'group', children: Object.fromEntries(all.map(i => [i, true])), title: new Y('') }); S.used.add(g); } catch (e) { console.warn('[rome] group', e); }
    setTimeout(() => svg.remove(), 140);
  }

  /** a photo arrives: it slides out from the left edge of its place, then becomes a real picture on the board */
  async function arrive(p: typeof PIC.aerial, b: Box, delay: number, text: number) {
    const img = document.createElement('img'); img.className = 'cx-rome-pop'; img.src = p.src; img.draggable = false;
    Object.assign(img.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, transitionDelay: `${delay}ms` });
    world.append(img); void img.offsetWidth; img.classList.add('on');
    await wait(delay + 640);
    const id = await picture(p, b); label(p.label, b.x, b.y - text * 0.45, text);
    void shown(id).then(() => img.remove());
    return id;
  }

  /**
   * A line drawing is drawn, not shown: every line of it has been traced beforehand (its centre line and its
   * width), and here pens go along those lines — the long lines of the structure first, then the fine work,
   * sweeping across the sheet. What appears is the real drawing, exactly where a pen has passed.
   */
  const decoded: Record<string, { w: number; h: number; n: number; off: Uint32Array; cnt: Uint16Array; wid: Float32Array; len: Float32Array; xy: Uint16Array }> = {};
  function strokesOf(key: 'plan' | 'section' | 'detail') {
    if (decoded[key]) return decoded[key];
    const src = (STROKES as any)[key], bin = atob(src.data), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const u16 = new Uint16Array(buf.buffer); let n = 0; for (let i = 0; i < u16.length; ) { i += 2 + u16[i] * 2; n++; }
    const off = new Uint32Array(n), cnt = new Uint16Array(n), wid = new Float32Array(n), len = new Float32Array(n);
    for (let i = 0, k = 0; i < u16.length; k++) { const c = u16[i]; cnt[k] = c; wid[k] = u16[i + 1] / 8; off[k] = i + 2; let l = 0; for (let j = 1; j < c; j++) l += Math.hypot(u16[i + 2 + j * 2] - u16[i + j * 2], u16[i + 3 + j * 2] - u16[i + 1 + j * 2]); len[k] = l; i += 2 + c * 2; }
    return (decoded[key] = { w: src.w, h: src.h, n, off, cnt, wid, len, xy: u16 });
  }
  async function draw(p: typeof PIC.plan, b: Box, key: 'plan' | 'section' | 'detail', ms = 3000): Promise<string | undefined> {
    const im = new Image(); im.src = p.src; await im.decode().catch(() => {});
    const D = strokesOf(key), cw = Math.min(D.w, 2200), ch = Math.round((cw * D.h) / D.w), k = cw / D.w;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.className = 'cx-rome-draw';
    Object.assign(cv.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` }); world.append(cv);
    const ctx = cv.getContext('2d')!, mask = document.createElement('canvas'); mask.width = cw; mask.height = ch; const mx = mask.getContext('2d')!;
    mx.lineCap = 'round'; mx.lineJoin = 'round'; mx.strokeStyle = '#000'; mx.fillStyle = '#000';
    // The order a hand would take: first the outline and the long lines of the structure, from the edge of the
    // sheet inward; then the fine lines, the hand wandering inward with no hard front (no blocks, no clock hand);
    // and only then the solid parts are inked in, each one first a thin line and later filled to its weight.
    const n = D.n, long = D.w * 0.06, cx = D.w / 2, cy = D.h / 2, rnd = (v: number) => ((Math.imul(v + 1, 2654435761) >>> 0) / 4294967296);
    const heavy = (i: number) => D.wid[i] * k > 5;
    const longs: number[] = [], fine: number[] = [], solid: number[] = []; const rank = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = D.off[i], m = o + (D.cnt[i] >> 1) * 2, x = D.xy[m], y = D.xy[m + 1], u2 = x / D.w, v2 = y / D.w;
      const edge = Math.min(1.2, Math.hypot((x - cx) / cx, (y - cy) / cy));   // 1 at the rim of the drawing, 0 at its middle
      // a soft, slow unevenness over the sheet, so the work advances in drifting tongues rather than rings or squares
      const drift = 0.5 + 0.2 * Math.sin(u2 * 7.1 + 1.3) * Math.cos(v2 * 6.3 + 0.7) + 0.16 * Math.sin((u2 + v2) * 11.7 + 2.1) + 0.14 * Math.cos((u2 - v2) * 9.3 + 4.2);
      rank[i] = (1 - edge) * 0.6 + drift * 0.5 + rnd(i) * 0.16;
      (D.len[i] >= long ? longs : fine).push(i); if (heavy(i)) solid.push(i);
    }
    longs.sort((a, b) => rank[a] - rank[b] - (D.len[a] - D.len[b]) / D.w * 0.2);
    fine.sort((a, b) => rank[a] - rank[b]); solid.sort((a, b) => rank[a] - rank[b]);
    // every line has a turn; a solid part has two (index n + j is the second turn of solid[j])
    const N = n + solid.length, start = new Float32Array(N), dur = new Float32Array(N), order = new Uint32Array(N);
    const speed = (D.w * 3.4) / ms, A = 0.34;
    let at = 0; const total = longs.reduce((q, i) => q + D.len[i], 0) || 1;
    for (const i of longs) { dur[i] = Math.max(60, Math.min(ms * 0.22, D.len[i] / speed)); start[i] = (at / total) * A * ms; at += D.len[i]; }
    fine.forEach((i, q) => { dur[i] = Math.max(40, Math.min(ms * 0.1, (D.len[i] / speed) * 1.8)); start[i] = (A * 0.5 + (q / fine.length) * (0.86 - A * 0.5)) * ms; });
    solid.forEach((i, q) => { const e = n + q; dur[e] = Math.max(90, Math.min(ms * 0.12, (D.len[i] / speed) * 3)); start[e] = Math.max(start[i] + dur[i] + ms * 0.08, (0.5 + (q / solid.length) * 0.47) * ms); });
    for (let i = 0; i < N; i++) { if (start[i] + dur[i] > ms) start[i] = Math.max(0, ms - dur[i]); order[i] = i; }
    order.sort((p2, q2) => start[p2] - start[q2]);
    const done = new Float32Array(N); let head = 0; let active: number[] = [];
    const t0 = performance.now();
    await new Promise<void>(fin => {
      const frame = (now: number) => {
        const t = now - t0;
        while (head < N && start[order[head]] <= t) active.push(order[head++]);
        const tips: number[] = [], still: number[] = [];
        for (const e of active) {
          const i = e < n ? e : solid[e - n], o = D.off[i], c = D.cnt[i], total2 = D.len[i], want = Math.min(1, (t - start[e]) / dur[e]) * total2, from = done[e];
          const full = Math.max(1.2, D.wid[i] * k + 1.6);
          mx.lineWidth = e < n && heavy(i) ? Math.min(full, 2.4) : full;   // first turn of a solid part: only its line
          if (total2 < 0.5) { mx.beginPath(); mx.arc(D.xy[o] * k, D.xy[o + 1] * k, mx.lineWidth / 2, 0, 6.2832); mx.fill(); continue; }
          // the piece of the line between where the pen was and where it is now
          mx.beginPath(); let acc = 0, begun = false, tx = D.xy[o] * k, ty = D.xy[o + 1] * k;
          for (let j = 1; j < c; j++) {
            const x0 = D.xy[o + j * 2 - 2], y0 = D.xy[o + j * 2 - 1], x1 = D.xy[o + j * 2], y1 = D.xy[o + j * 2 + 1], d = Math.hypot(x1 - x0, y1 - y0) || 0.001, e2 = acc + d;
            if (e2 > from - 0.01) {
              const f0 = Math.max(0, (from - acc) / d), f1 = Math.min(1, (want - acc) / d);
              if (!begun) { mx.moveTo((x0 + (x1 - x0) * f0) * k, (y0 + (y1 - y0) * f0) * k); begun = true; }
              tx = (x0 + (x1 - x0) * f1) * k; ty = (y0 + (y1 - y0) * f1) * k; mx.lineTo(tx, ty);
              if (e2 >= want) break;
            }
            acc = e2;
          }
          mx.stroke(); done[e] = want;
          if (want < total2) { still.push(e); if (e < n && total2 >= long) tips.push(tx, ty); }
        }
        active = still;
        ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, cw, ch); ctx.drawImage(mask, 0, 0); ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(im, 0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#1d1d1f'; for (let q = 0; q < tips.length; q += 2) { ctx.beginPath(); ctx.arc(tips[q], tips[q + 1], Math.max(2.2, cw / 520), 0, 6.2832); ctx.fill(); }
        if (t < ms || active.length) requestAnimationFrame(frame); else fin();
      };
      requestAnimationFrame(frame);
    });
    ctx.clearRect(0, 0, cw, ch); ctx.drawImage(im, 0, 0, cw, ch);
    const id = await picture(p, b);
    void shown(id).then(() => cv.remove());
    return id;
  }


  // ── 1 · the ring on the map gathers into a drop; 2 · the drop opens the photos ──
  async function identify(ring: Ring) {
    const { el, host, pts, lw } = ring, sb = boxOf(el), hb = boxOf(host), u = (S.u = hb.h / 410);
    clearDrop?.(); S.map = host.id; S.used.add(el.id);
    const stop = think([sb.x - 22 * u, sb.y], u); await wait(1700); stop();
    const N = 72, [cx, cy] = mid(sb);
    const ringN: Pt[] = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; let best = pts[0], bd = 9; for (const p of pts) { const pa = Math.atan2(p[1] - cy, p[0] - cx), d = Math.abs(Math.atan2(Math.sin(pa - a), Math.cos(pa - a))); if (d < bd) { bd = d; best = p; } } return best; });
    const R = 7 * u, dot = { x: sb.x + sb.w + R + 3 * u, y: cy };
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.classList.add('cx-rome-ink'); svg.setAttribute('overflow', 'visible');
    const line = document.createElementNS(NS, 'path'); line.classList.add('cx-rome-line');
    const path = document.createElementNS(NS, 'path'); path.classList.add('cx-rome-drop');
    svg.append(line, path); world.append(svg);
    const smooth = (q: Pt[]) => { let d = ''; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], mx2 = (a[0] + b[0]) / 2, my2 = (a[1] + b[1]) / 2; d += i ? ` Q ${a[0].toFixed(2)} ${a[1].toFixed(2)} ${mx2.toFixed(2)} ${my2.toFixed(2)}` : `M ${mx2.toFixed(2)} ${my2.toFixed(2)}`; } const a = q[0], b = q[1]; return d + ` Q ${a[0].toFixed(2)} ${a[1].toFixed(2)} ${((a[0] + b[0]) / 2).toFixed(2)} ${((a[1] + b[1]) / 2).toFixed(2)} Z`; };
    // the drop: a circle to the eye; only its edge moves, a few hundredths of the radius, slowly
    const drop = (t: number, hover = 0): Pt[] => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; const r = (R + hover) * (1 + 0.034 * Math.sin(2 * a + t * 0.8) + 0.024 * Math.sin(3 * a - t * 1.1 + 1.7) + 0.012 * Math.sin(5 * a + t * 0.6 + 0.4)); return [dot.x + r * Math.cos(a), dot.y + r * Math.sin(a)]; });
    path.setAttribute('d', smooth(ringN)); path.style.strokeWidth = String(lw); path.style.fillOpacity = '0';
    surf.deleteElement(el.id); try { gfx.selection.clear(); } catch { /* nothing selected */ }
    let alive = true, hover = 0, hoverTo = 0; const t0 = performance.now();
    await new Promise<void>(done => {
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 900), e = ease(k), target = drop(now / 1000);
        path.setAttribute('d', smooth(ringN.map((p, i) => [p[0] + (target[i][0] - p[0]) * e, p[1] + (target[i][1] - p[1]) * e] as Pt)));
        path.style.strokeWidth = String(lw * (1 - ss(0.82, 1, e))); path.style.fillOpacity = String(ss(0.62, 0.96, e));
        if (k < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    const live = (now: number) => { if (!alive) return; hover += (hoverTo - hover) * 0.14; path.setAttribute('d', smooth(drop(now / 1000, hover))); requestAnimationFrame(live); };
    requestAnimationFrame(live);

    const hit = document.createElement('button'); hit.className = 'cx-rome-hit'; hit.setAttribute('aria-label', 'Show');
    Object.assign(hit.style, { left: `${dot.x - 16 * u}px`, top: `${dot.y - 16 * u}px`, width: `${32 * u}px`, height: `${32 * u}px` }); world.append(hit);
    hit.onpointerenter = () => { hoverTo = 1.6 * u; }; hit.onpointerleave = () => { hoverTo = 0; };
    const gap = 14 * u, ax = hb.x + hb.w + gap;
    line.setAttribute('d', `M ${dot.x + R - u} ${dot.y} L ${ax} ${dot.y}`); line.style.strokeWidth = String(Math.max(0.6, u));
    const len = Math.max(1, ax - dot.x - R + u); line.style.strokeDasharray = String(len); line.style.strokeDashoffset = String(len);
    let opened = false;
    const open = async () => {
      if (opened) return; opened = true; hit.style.cursor = 'default'; hoverTo = 0;
      line.style.transition = 'stroke-dashoffset 460ms cubic-bezier(.22,1,.36,1)'; line.style.strokeDashoffset = '0';
      await wait(300);
      // the photos stand beside the map: the large one as tall as the map, the two smaller ones stacked beside it
      const text = 11.5 * u, A: Box = { x: ax, y: hb.y, w: hb.h * PIC.aerial.ratio, h: hb.h };
      const sh = (hb.h - gap - text * 1.9) / 2, bx = A.x + A.w + gap;
      const B: Box = { x: bx, y: hb.y, w: sh * PIC.photo2.ratio, h: sh }, C: Box = { x: bx, y: hb.y + hb.h - sh, w: sh * PIC.photo3.ratio, h: sh };
      lookAt({ x: A.x, y: A.y, w: bx + Math.max(B.w, C.w) - A.x, h: A.h });
      const [a] = await Promise.all([arrive(PIC.aerial, A, 0, text), arrive(PIC.photo2, B, 140, text), arrive(PIC.photo3, C, 240, text)]);
      S.aerial = a; store.captureSync?.();
    };
    hit.onclick = () => void open();
    setTimeout(() => void open(), 650);
    // the drop belongs to its map: it follows it, and leaves with it
    const base = { hx: hb.x, hy: hb.y };
    clearDrop = () => { alive = false; clearInterval(watch); svg.remove(); hit.remove(); clearDrop = null; };
    let had = false;
    const watch = setInterval(() => { const h = byId(host.id); if (S.aerial) had = true; if (!h || (had && !S.aerial)) { clearDrop?.(); return; } /* the dot goes with its map, and with its photos */ const b = boxOf(h), dx = b.x - base.hx, dy = b.y - base.hy, k = b.w / hb.w; for (const n of [svg, hit] as any[]) { const ox = n === hit ? hb.x - parseFloat(hit.style.left) : hb.x, oy = n === hit ? hb.y - parseFloat(hit.style.top) : hb.y; n.style.transformOrigin = `${ox}px ${oy}px`; n.style.transform = dx || dy || Math.abs(k - 1) > 0.001 ? `translate(${dx}px, ${dy}px) scale(${k})` : ''; } }, 60);   /* moved and scaled with its map */
  }

  /** a free place for a drawing of this size: tried below, then right, of the thing it comes from */
  /** a free place below a thing, centred on it: slides down past whatever is already there (their lines and words too) */
  function below(from: Box, w: number, h: number, gap: number): Box {
    const taken = els().filter(e => e.type !== 'group' && !inside(mid(boxOf(e)), from)).map(boxOf);
    const free = (b: Box) => !taken.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h + gap * 0.5 && b.y + b.h > o.y - gap * 0.5);
    let b: Box = { x: from.x + (from.w - w) / 2, y: from.y + from.h + gap, w, h }; for (let i = 0; i < 60 && !free(b); i++) b = { ...b, y: b.y + gap / 4 };
    return b;
  }
  const INK = '#3a3a3c', GUIDE = '#a1a1a6';
  /** a clean line: dashed or solid, with or without arrowheads */
  function line(a: Pt, b: Pt, o: { dash?: boolean; color?: string; w?: number; arrows?: 'both' | 'end' | 'none' } = {}) {
    const id = surf.addElement({ type: 'connector', mode: 0, source: { position: a }, target: { position: b }, stroke: o.color ?? INK, strokeWidth: o.w ?? Math.max(0.6, S.u), strokeStyle: o.dash ? 'dash' : 'solid', frontEndpointStyle: o.arrows === 'both' ? 'Arrow' : 'None', rearEndpointStyle: o.arrows === 'both' || o.arrows === 'end' ? 'Arrow' : 'None' });
    S.used.add(id); return id as string;
  }
  function words(text: string, cx: number, cy: number, size: number, color = '#1d1d1f', weight = '400') {
    const Y = YText(); measure.font = `${weight} ${size}px Inter, sans-serif`; const w = Math.ceil(measure.measureText(text).width) + 4, h = Math.ceil(size * 1.4), t = new Y(); t.insert(0, text);
    const id = surf.addElement({ type: 'text', xywh: `[${cx - w / 2},${cy - h / 2},${w},${h}]`, text: t, fontSize: size, fontWeight: weight, color, fontFamily: 'blocksuite:surface:Inter', textAlign: 'center' });
    S.used.add(id); return { id: id as string, w, h };
  }
  const drop = (id?: string | null) => { try { const e = id && byId(id); if (!e) return; if (e.flavour) store.deleteBlock(store.getBlock(id)!.model); else surf.deleteElement(id); } catch { /* already gone */ } };
  /** their rough ring becomes a clean dashed outline of the same place (an oval, or a box if they drew a box) */
  function tidyRing(ring: Ring, scribbles: string[] = []) {
    const b = boxOf(ring.el), el = ring.el; let boxy = el.type === 'shape' && el.shapeType !== 'ellipse';
    if (el.type !== 'shape') { let far = 0; for (const q of ring.pts) far += Math.max(Math.abs((q[0] - b.x - b.w / 2) / (b.w / 2)), Math.abs((q[1] - b.y - b.h / 2) / (b.h / 2))); boxy = far / ring.pts.length > 0.94; }
    const color = el.type === 'shape' ? el.strokeColor : el.color;
    const id = surf.addElement({ type: 'shape', shapeType: boxy ? 'rect' : 'ellipse', xywh: `[${b.x},${b.y},${b.w},${b.h}]`, filled: false, fillColor: 'transparent', strokeColor: color ?? INK, strokeWidth: Math.max(1, 1.4 * S.u), strokeStyle: 'dash', radius: 0 });
    S.used.add(id); drop(el.id); for (const s2 of scribbles) drop(s2);
    return { id: id as string, box: b };
  }
  /** the measures they sketched (a rough line, a scribbled or typed "length = …") are redrawn as dimension lines */
  function tidyMeasures() {
    const pb = S.plan ? boxOf(byId(S.plan)) : null; if (!pb) return; const u = S.u, size = 12.5 * u;
    for (const f of S.fills.splice(0)) {
      const ln = byId(f.line), s2 = ln ? straight(ln) : null; let level = f.which !== 'width', at: number, from: number, to: number;
      if (s2) { level = Math.abs(s2[1][0] - s2[0][0]) >= Math.abs(s2[1][1] - s2[0][1]); at = level ? (s2[0][1] + s2[1][1]) / 2 : (s2[0][0] + s2[1][0]) / 2; }
      else at = level ? pb.y + pb.h + 30 * u : pb.x - 30 * u;
      // the measure is the building's: the line spans the drawing from end to end
      if (level) { from = pb.x + pb.w * EXT.plan.x0; to = pb.x + pb.w * EXT.plan.x1; } else { from = pb.y + pb.h * EXT.plan.y0; to = pb.y + pb.h * EXT.plan.y1; }
      drop(f.line); for (const id of f.ids) drop(id);
      const a: Pt = level ? [from, at] : [at, from], b: Pt = level ? [to, at] : [at, to];
      line(a, b, { arrows: 'both', w: Math.max(0.6, 0.9 * u) });
      for (const e of [a, b]) line(level ? [e[0], e[1] - 5 * u] : [e[0] - 5 * u, e[1]], level ? [e[0], e[1] + 5 * u] : [e[0] + 5 * u, e[1]], { w: Math.max(0.6, 0.9 * u) });
      // thin extension lines carry the building's two ends out to the measure
      { const c = level ? pb.y + pb.h * (EXT.plan.y0 + EXT.plan.y1) / 2 : pb.x + pb.w * (EXT.plan.x0 + EXT.plan.x1) / 2, past = (at > c ? 1 : -1) * 5 * u; for (const e of [from, to]) line(level ? [e, c] : [c, e], level ? [e, at + past] : [at + past, e], { color: GUIDE, w: Math.max(0.5, 0.7 * u) }); }
      const text = `${f.name ?? (f.which === 'length' ? 'Length' : f.which === 'width' ? 'Width' : 'Height')} = ${VALUE[f.which]}`, out = level ? (at > pb.y + pb.h / 2 ? 1 : -1) : at > pb.x + pb.w / 2 ? 1 : -1;
      measure.font = `400 ${size}px Inter, sans-serif`; const tw = measure.measureText(text).width;
      words(text, level ? (from + to) / 2 : at + out * (tw / 2 + 12 * u), level ? at + out * 13 * u : (from + to) / 2, size);
    }
  }

  // ── 3 · the building on the photo → its plan, set under the photo so the two line up ──
  async function plan(ring: Ring) {
    const hb = boxOf(ring.host), rb = boxOf(ring.el), u = (S.u = hb.h / 410);
    const scribbles = els().filter(e => isMark(e) && e.id !== ring.el.id && !spent(e.id) && inside(mid(boxOf(e)), rb, 4)).map(e => e.id as string);
    S.used.add(ring.el.id); for (const id of scribbles) S.used.add(id);
    const stop = think([rb.x - 22 * u, rb.y], u); await wait(1500); stop();
    tidyRing(ring, scribbles);
    // as wide as the building is in the photo, and straight below it
    const bx0 = hb.x + hb.w * EXT.aerial.x0, bx1 = hb.x + hb.w * EXT.aerial.x1, w = (bx1 - bx0) / (EXT.plan.x1 - EXT.plan.x0), h = w / PIC.plan.ratio;
    S.aerial = ring.host.id;
    let b: Box = { x: bx0 - w * EXT.plan.x0, y: hb.y + hb.h + 64 * u, w, h };
    // a drawing already stands there (asked for again): the new one goes below it
    { const pics = images().map(boxOf); for (let i = 0; i < 80 && pics.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h + 40 * u && b.y + b.h > o.y - 40 * u); i++) b = { ...b, y: b.y + 40 * u }; }
    lookAt({ x: b.x - 40 * u, y: b.y - 30 * u, w: b.w + 270 * u, h: b.h + 60 * u });
    S.plan = await draw(PIC.plan, b, 'plan', 5000); const l = label(PIC.plan.label, b.x, b.y - 5 * u, 11.5 * u);
    // two dashed lines carry the building's ends down from the photo to the drawing
    const ya = hb.y + hb.h * EXT.aerial.yc, yp = b.y + b.h / 2, g = [line([bx0, ya], [bx0, yp], { dash: true, color: GUIDE, w: Math.max(0.5, 0.8 * u) }), line([bx1, ya], [bx1, yp], { dash: true, color: GUIDE, w: Math.max(0.5, 0.8 * u) })];
    await annotate(S.plan, b, NOTES.plan, u, [l]); void g; store.captureSync?.();
  }
  // ── 5 · a line across the plan → the section, set under the plan it is cut from ──
  async function section(cut: { el: any; a: Pt; b: Pt; plan?: any } | null) {
    if (cut?.plan) S.plan = cut.plan.id; else if (!S.plan) S.plan = images().filter(i => roleOf(i) === 'plan').pop()?.id;
    // the scale is the drawing's own: a plan reached directly (not by way of the photo) is measured from itself
    const pb = boxOf(byId(S.plan)), u = (S.u = pb.w / 1.0133 / 410); if (cut) S.used.add(cut.el.id);
    const stop = think(cut ? [Math.min(cut.a[0], cut.b[0]) - 22 * u, Math.min(cut.a[1], cut.b[1]) - 10 * u] : [pb.x - 22 * u, pb.y], u); await wait(1500); stop();
    tidyMeasures();
    // their rough line becomes the cut A–B: dashed, level, a little past the building at both ends
    const y = cut && Math.abs(cut.b[1] - cut.a[1]) < Math.abs(cut.b[0] - cut.a[0]) * 0.2 ? (cut.a[1] + cut.b[1]) / 2 : pb.y + pb.h / 2;
    const ax = pb.x - 10 * u, bx = pb.x + pb.w + 10 * u; if (cut) drop(cut.el.id);
    line([ax, y], [bx, y], { dash: true, w: Math.max(0.8, 1.2 * u) }); words('A', ax + 4 * u, y - 12 * u, 13 * u, '#1d1d1f', '600'); words('B', bx - 4 * u, y - 12 * u, 13 * u, '#1d1d1f', '600');
    const px0 = pb.x + pb.w * EXT.plan.x0, px1 = pb.x + pb.w * EXT.plan.x1, w = (px1 - px0) / (EXT.section.x1 - EXT.section.x0), h = w / PIC.section.ratio;
    const b0 = below(pb, w, h, 64 * u), b: Box = { ...b0, x: px0 - w * EXT.section.x0 };
    lookAt({ x: b.x - 200 * u, y: b.y - 30 * u, w: b.w + 240 * u, h: b.h + 80 * u });
    S.section = await draw(PIC.section, b, 'section', 4200); const l = label(PIC.section.label, b.x, b.y - 5 * u, 11.5 * u);
    line([px0, y], [px0, b.y + b.h * 0.2], { dash: true, color: GUIDE, w: Math.max(0.5, 0.8 * u) }); line([px1, y], [px1, b.y + b.h * 0.2], { dash: true, color: GUIDE, w: Math.max(0.5, 0.8 * u) });
    await annotate(S.section, b, NOTES.section, u, [l]); store.captureSync?.();
  }
  // ── 6 · a frame on the section → that part, larger, to the right ──
  async function detail(ring: Ring) {
    S.section = ring.host.id;
    const sb = boxOf(ring.host), rb = boxOf(ring.el), u = (S.u = sb.h / 138.6); S.used.add(ring.el.id);
    // an arrow they drew out of the frame has said what it had to say
    const arrows = els().filter(e => !spent(e.id) && e.id !== ring.el.id && straight(e) && (() => { const s2 = straight(e)!, near = (q: Pt) => inside(q, rb, Math.max(rb.w, rb.h) * 0.25); return near(s2[0]) !== near(s2[1]); })()).map(e => e.id as string);
    for (const id of arrows) S.used.add(id);
    const stop = think([rb.x - 22 * u, rb.y], u); await wait(1500); stop();
    const frame = tidyRing(ring, arrows);
    const h = Math.max(sb.h * 1.9, rb.h * 2), w = h * PIC.detail.ratio;
    let b: Box = { x: sb.x + sb.w + 90 * u, y: sb.y + sb.h - h * 0.72, w, h };
    { const pics = images().map(boxOf); for (let i = 0; i < 80 && pics.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h + 40 * u && b.y + b.h > o.y - 40 * u); i++) b = { ...b, y: b.y + 40 * u }; }   // a detail already stands there: the new one goes below it
    const from: Pt = [frame.box.x + frame.box.w, frame.box.y + frame.box.h / 2];
    line(from, [b.x - 10 * u, Math.max(b.y + 12 * u, Math.min(b.y + b.h - 12 * u, from[1]))], { arrows: 'end', w: Math.max(0.6, u) });
    lookAt({ x: b.x - 30 * u, y: b.y - 30 * u, w: b.w + 250 * u, h: b.h + 70 * u });
    S.detail = await draw(PIC.detail, b, 'detail', 3800); const l = label(PIC.detail.label, b.x, b.y - 5 * u, 11.5 * u); await annotate(S.detail, b, NOTES.detail, u, [l]); store.captureSync?.();
  }


  // ── 4 · "length =" → the blank is filled, typed like theirs or written like theirs ──
  const whichOf = (word: string): keyof typeof VALUE | null => (/长|length|long|^l$/i.test(word) ? 'length' : /宽|width|wide|^w$/i.test(word) ? 'width' : /高|height|tall|^h$/i.test(word) ? 'height' : null);
  const OPEN = /^\s*([A-Za-z一-鿿]{1,10})\s*[=＝:：]\s*$/;
  /** typed: the same text simply goes on, letter by letter */
  async function fillTyped() {
    if (!S.plan) { const p = images().filter(i => roleOf(i) === 'plan').pop(); if (p) { S.plan = p.id; S.u = boxOf(p).w / 1.0133 / 410; } }
    if (!S.plan || gfx.selection.editing) return;
    for (const e of els()) {
      if (spent(e.id)) continue;
      const yt = e.type === 'text' ? e.text : e.flavour === 'affine:edgeless-text' ? e.children?.[0]?.text?.yText ?? e.children?.[0]?.text : null; if (!yt?.insert) continue;
      const m = OPEN.exec(String(yt.toString?.() ?? '')); if (!m) continue; const which = whichOf(m[1]); if (!which) continue;
      S.used.add(e.id);
      { const pb = boxOf(byId(S.plan)), m0 = mid(boxOf(e)); const ln = els().filter(x => !spent(x.id)).map(x => ({ x, s: straight(x) })).filter(o => o.s && Math.hypot(o.s![1][0] - o.s![0][0], o.s![1][1] - o.s![0][1]) > Math.min(pb.w, pb.h) * 0.45 && !inside(mid(boxOf(o.x)), { x: pb.x + pb.w * 0.2, y: pb.y + pb.h * 0.2, w: pb.w * 0.6, h: pb.h * 0.6 })).sort((a, b) => Math.hypot(mid(boxOf(a.x))[0] - m0[0], mid(boxOf(a.x))[1] - m0[1]) - Math.hypot(mid(boxOf(b.x))[0] - m0[0], mid(boxOf(b.x))[1] - m0[1]))[0]; if (ln) S.used.add(ln.x.id); S.fills.push({ which, line: ln?.x.id, ids: [e.id] }); }
      const add = (/\s$/.test(yt.toString()) ? '' : ' ') + VALUE[which];
      await wait(500);
      for (const ch of add) { yt.insert(yt.length, ch); if (e.type === 'text') { measure.font = `${e.fontWeight ?? 400} ${e.fontSize ?? 16}px Inter, sans-serif`; const b = boxOf(e), w = Math.ceil(measure.measureText(yt.toString()).width) + 6; if (w > b.w) surf.updateElement(e.id, { xywh: `[${b.x},${b.y},${w},${b.h}]` }); } await wait(55); }
      await wait(700); tidyMeasures(); store.captureSync?.(); return;
    }
  }
  /** Written by hand beside a measure line they drew: a letter or a word, with or without its "=". The blank is
   *  filled in their own hand (the "=" too, if they left it out); then the whole sketch — measure line, the lines
   *  that carry the ends out, the writing — is redrawn straight and typed. Read from where things are: the writing
   *  belongs to the long straight line nearest it, and that line's direction says which measure it is. */
  const unionBox = (bs: Box[]): Box => { const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)); return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y }; };
  let writing = false;
  async function fillWritten() {
    if (S.busy || writing) return;
    const idle = Date.now() - lastUp;
    for (const plan of images().filter(i => roleOf(i) === 'plan')) {
      const pb = boxOf(plan), small = Math.max(pb.w, pb.h) * 0.22, least = Math.min(pb.w, pb.h) * 0.4;
      const around: Box = { x: pb.x - pb.w * 0.7, y: pb.y - pb.h * 0.7, w: pb.w * 2.4, h: pb.h * 2.4 }, core: Box = { x: pb.x + pb.w * 0.2, y: pb.y + pb.h * 0.2, w: pb.w * 0.6, h: pb.h * 0.6 };
      const fresh2 = els().filter(e => !spent(e.id) && inside(mid(boxOf(e)), around) && !inside(mid(boxOf(e)), core));
      const lines = fresh2.map(e => ({ e, s: straight(e) })).filter(x => x.s && Math.hypot(x.s![1][0] - x.s![0][0], x.s![1][1] - x.s![0][1]) > least) as { e: any; s: [Pt, Pt] }[];
      const strokes = fresh2.filter(e => e.type === 'brush').map(e => ({ e, b: boxOf(e) })).filter(q => q.b.w < small && q.b.h < small && !lines.some(l => l.e.id === q.e.id));
      if (!lines.length || !strokes.length) continue;
      const toSeg = (p: Pt, a: Pt, b: Pt) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t)); };
      const lineOf = (q: { b: Box }) => lines.map(l => ({ l, d: toSeg(mid(q.b), l.s[0], l.s[1]) })).sort((a, b) => a.d - b.d)[0];
      for (const ln of lines) {
        const word = strokes.filter(q => { const n = lineOf(q); return n.l === ln && n.d < small * 1.7; }); if (!word.length) continue;
        // an "=": two short level strokes, one over the other
        const bars = word.filter(q => q.b.w > 6 && q.b.w >= q.b.h * 2.2); let eq: [typeof word[0], typeof word[0]] | null = null;
        for (let i = bars.length - 1; i > 0 && !eq; i--) for (let k = i - 1; k >= 0 && !eq; k--) { const p = bars[i], q = bars[k], w = Math.max(p.b.w, q.b.w), overlap = Math.min(p.b.x + p.b.w, q.b.x + q.b.w) - Math.max(p.b.x, q.b.x), dy = Math.abs(mid(p.b)[1] - mid(q.b)[1]); if (overlap >= w * 0.5 && dy >= w * 0.12 && dy <= w * 1.1) eq = [p, q]; }
        const letters = word.filter(q => !eq || (q !== eq[0] && q !== eq[1])); if (!letters.length) continue;
        // with its "=" the blank is plainly open; a bare letter is given a moment more, in case they are still writing
        if (idle < (eq ? 1100 : 2600)) return;
        const level = Math.abs(ln.s[1][0] - ln.s[0][0]) >= Math.abs(ln.s[1][1] - ln.s[0][1]), which: keyof typeof VALUE = level ? 'length' : 'width';
        // what they called it: one tall letter is an L, one wide zigzag a W; a longer word is named by what it measures
        const lb = unionBox(letters.map(q => q.b)), single = letters.length <= 2 && lb.w < small * 0.75 && lb.h < small * 0.9;
        const name = single ? (lb.h > lb.w * 1.2 ? 'L' : lb.w > lb.h * 0.85 ? 'W' : undefined) : undefined;
        // the lines that carry the ends out (drawn across the measure line's ends) go with it
        const ends = lines.filter(o => o !== ln && (Math.abs(o.s[1][0] - o.s[0][0]) >= Math.abs(o.s[1][1] - o.s[0][1])) !== level && [ln.s[0], ln.s[1]].some(p => toSeg(p, o.s[0], o.s[1]) < least * 0.35));
        for (const q of word) S.used.add(q.e.id); S.used.add(ln.e.id); for (const o of ends) S.used.add(o.e.id);
        S.plan = plan.id; S.u = pb.w / 1.0133 / 410; S.filled++;
        const all = unionBox(word.map(q => q.b)), hgt = Math.max(lb.h * 0.9, eq ? Math.max(eq[0].b.w, eq[1].b.w) * 0.9 : 0, 10);
        writing = true; await wait(450);
        try {
          // where a hand would put it: after the word; if a line or the drawing is in the way there, smaller; else on the
          // line below (or above) the word
          const text = (eq ? '' : '= ') + VALUE[which], widthAt = (h2: number) => [...text].reduce((t, ch) => t + (HAND[ch] ?? HAND[' ']).w, 0) * h2;
          const crossed = (bx: Box) => inside(mid(bx), pb, 0) || lines.some(l => { for (let t = 0; t <= 1; t += 0.02) { const p: Pt = [l.s[0][0] + (l.s[1][0] - l.s[0][0]) * t, l.s[0][1] + (l.s[1][1] - l.s[0][1]) * t]; if (inside(p, bx, hgt * 0.12)) return true; } return false; });
          const spots: { x: number; y: number; h: number }[] = [1, 0.8, 0.62].map(k => ({ x: all.x + all.w + hgt * k * 0.45, y: lb.y + (lb.h - hgt * k) / 2, h: hgt * k }));
          spots.push({ x: all.x, y: all.y + all.h + hgt * 0.35, h: hgt * 0.8 }, { x: all.x, y: all.y - hgt * 1.15, h: hgt * 0.8 }, { x: all.x - widthAt(hgt * 0.8) * 0.5, y: all.y + all.h + hgt * 0.35, h: hgt * 0.8 });
          const spot = spots.find(q => !crossed({ x: q.x, y: q.y, w: widthAt(q.h), h: q.h })) ?? spots[0];
          const made = await write(text, spot.x, spot.y, spot.h, letters[0].e.color, letters[0].e.lineWidth ?? 4);
          S.fills.push({ which, line: ln.e.id, name, ids: [...word.map(q => q.e.id as string), ...ends.map(o => o.e.id as string), ...made] });
          // the other measure may still be coming: the sketch is redrawn once nothing more is waiting to be filled
          await wait(900); if (!(await pendingMeasure())) tidyMeasures(); store.captureSync?.();
        } finally { writing = false; }
        return;
      }
    }
  }
  /** whether another hand-written measure is still on the board, unfilled */
  async function pendingMeasure() {
    for (const plan of images().filter(i => roleOf(i) === 'plan')) {
      const pb = boxOf(plan), small = Math.max(pb.w, pb.h) * 0.22, least = Math.min(pb.w, pb.h) * 0.4, around: Box = { x: pb.x - pb.w * 0.7, y: pb.y - pb.h * 0.7, w: pb.w * 2.4, h: pb.h * 2.4 }, core: Box = { x: pb.x + pb.w * 0.2, y: pb.y + pb.h * 0.2, w: pb.w * 0.6, h: pb.h * 0.6 };
      const f2 = els().filter(e => !spent(e.id) && inside(mid(boxOf(e)), around) && !inside(mid(boxOf(e)), core));
      const hasLine = f2.some(e => { const s2 = straight(e); return s2 && Math.hypot(s2[1][0] - s2[0][0], s2[1][1] - s2[0][1]) > least; });
      if (hasLine && f2.some(e => e.type === 'brush' && boxOf(e).w < small && boxOf(e).h < small)) return true;
    }
    return false;
  }
  /** write with the pen: each stroke is drawn, then left on the board as a real pen stroke in the user's colour and width */
  async function write(text: string, x: number, y: number, h: number, color: any, lw: number) {
    lw = Math.max(h * 0.035, Math.min(lw, h * 0.085));   // never heavier than the letters can carry: small writing stays legible
    const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); svg.classList.add('cx-rome-ink'); svg.setAttribute('overflow', 'visible'); world.append(svg);
    let cx = x; const made: { pts: Pt[]; node: SVGPathElement }[] = [], ids: string[] = [];
    for (const ch of text) {
      const g = HAND[ch] ?? HAND[' '];
      for (const s of g.s) {
        // a hand is never exact: each point is a little off
        const pts = s.map(([px, py], i) => [cx + px * h + Math.sin(i * 12.9 + cx) * h * 0.012, y + py * h + Math.cos(i * 7.3 + cx) * h * 0.012] as Pt);
        // a rounded path through the points
        const dense: Pt[] = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; dense.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3), 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); } } dense.push(pts[pts.length - 1]);
        const node = document.createElementNS(NS, 'path'); node.setAttribute('d', 'M ' + dense.map(q => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join(' L '));
        Object.assign(node.style, { fill: 'none', stroke: typeof color === 'string' ? color : '#1e1e1e', strokeWidth: String(lw), strokeLinecap: 'round', strokeLinejoin: 'round' });
        const len = lengthOf(dense); node.style.strokeDasharray = String(len); node.style.strokeDashoffset = String(len); svg.append(node);
        const ms = Math.max(90, Math.min(260, (len / h) * 90)); node.style.transition = `stroke-dashoffset ${ms}ms linear`; void (node as any).getBoundingClientRect(); node.style.strokeDashoffset = '0';
        made.push({ pts: dense, node }); await wait(ms + 30);
      }
      cx += g.w * h;
    }
    for (const m of made) { const x0 = Math.min(...m.pts.map(q => q[0])), y0 = Math.min(...m.pts.map(q => q[1])), x1 = Math.max(...m.pts.map(q => q[0])), y1 = Math.max(...m.pts.map(q => q[1])); const id = surf.addElement({ type: 'brush', points: m.pts.map(q => [q[0] - x0, q[1] - y0]), xywh: `[${x0},${y0},${Math.max(1, x1 - x0)},${Math.max(1, y1 - y0)}]`, color, lineWidth: lw }); S.used.add(id); ids.push(id); }
    store.captureSync?.(); setTimeout(() => svg.remove(), 120); return ids;
  }

  // ── which step the user's last mark asks for ──
  type Step = { run: () => Promise<void>; select: string };
  function next(): Step | null {
    // each step is asked for by its own mark on its own picture, whatever else has or has not been made
    const onSection = latestRing('section'); if (onSection) return { run: () => detail(onSection), select: onSection.el.id };
    const onAerial = latestRing('aerial'); if (onAerial) return { run: () => plan(onAerial), select: onAerial.el.id };
    const cut = cutLine(); if (cut) return { run: () => section(cut), select: cut.el.id };
    const first = latestRing(); if (first) return { run: () => identify(first), select: first.el.id };
    return null;
  }
  async function run(request = ''): Promise<boolean> {
    if (S.busy) return true;
    let step = next();
    if (!step && images().some(i => roleOf(i) === 'plan') && /section|剖/i.test(request)) step = { run: () => section(null), select: '' };   // asked in words, no line drawn
    if (!step) return false;
    S.busy = true; document.body.classList.add('cx-rome-busy'); try { gfx.selection.clear(); } catch { /* nothing selected */ }
    try { await step.run(); } catch (e) { console.warn('[rome]', e); } finally { S.busy = false; setTimeout(() => document.body.classList.remove('cx-rome-busy'), 500); }
    return true;
  }

  // The mark is already half the question: when the pen lifts from a ring on a picture, a scribble inside it, or
  // a line across the plan, the prompt opens on it, ready for the words.
  let pointerDown = false, lastUp = 0, offered = '';
  addEventListener('pointerdown', () => { takeOld(); pointerDown = true; }, true);
  addEventListener('pointerup', ev => {
    pointerDown = false; lastUp = Date.now();
    if ((ev.target as HTMLElement)?.closest?.('.cx-dock, .cx-ai-layer, .cx-rome-hit')) return;
    setTimeout(() => {
      if (pointerDown || S.busy || gfx.selection.editing) return;
      const step = next(); if (!step || !step.select) return;
      const sig = step.select + ':' + els().length; if (sig === offered) return; offered = sig;   // once per mark (again after a scribble is added)
      dispatchEvent(new Event('cx-tool-select'));
      gfx.selection.set({ elements: [step.select], editing: false });
      setTimeout(() => dispatchEvent(new Event('cx-ai-open')), 220);
    }, 420);
  }, true);
  setInterval(() => { if (document.hidden || Date.now() - lastUp > 180000) return; if (!pointerDown && Date.now() - lastUp > 1100) { void fillTyped(); void fillWritten(); } }, 400);

  /** The background reading leaves the film's own marks and pictures alone. */
  const owns = (ids: Set<string>) => {
    if (S.busy) return true; if (!ids.size) return false;
    const pics = new Set(scenePics());
    return [...ids].every(id => {
      const e = byId(id); if (!e) return true; if (pics.has(id) || S.used.has(id)) return true;
      if (e.type === 'text' || e.flavour === 'affine:edgeless-text') return !!S.plan;
      if (!isMark(e)) return !!S.map && e.flavour === 'affine:image';
      const b = boxOf(e); if (hostOf(b) || ringOf(e)) return true;
      const plan = byId(S.plan); if (!plan) return false; const pb = boxOf(plan); return inside(mid(b), pb, Math.max(pb.w, pb.h) * 0.6);
    });
  };

  /** Context: a mark made on one of this scene's pictures (a photo, a drawing of the building) belongs to studying
   *  the building. Readings from other contexts (a material dragged onto a figure, hair, a lamp) do not apply there. */
  const inContext = (id: string) => { const e = byId(id); if (!e || !isMark(e)) return false; const m = mid(boxOf(e)); return images().some(i => (roleOf(i) || scenePics().includes(i.id)) && inside(m, boxOf(i), Math.min(boxOf(i).w, boxOf(i).h) * 0.05)); };
  const claims = (id: string) => S.used.has(id) || !!roleOf(byId(id)) || scenePics().includes(id) || inContext(id);
  W.cxRome = { owns, claims, run, next, state: S, lookAt, roleOf };
  /** A typed request goes to the film when the last mark fits one of its steps; false means "not mine". */
  return async (request: string): Promise<boolean> => run(request);
}
