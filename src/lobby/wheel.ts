// The quick chat wheel: right-click opens it round the mouse (T opens it in the middle). The inner ring
// is the groups (Taunts, Team, Messages, Compliments, Ragebait); hovering one fills the outer ring with
// its lines; a left-click on a line sends it. A left-click anywhere else, Esc or another right-click
// closes it. Soft, rounded walnut segments; the hovered one turns warm sand. Labels shrink to fit.
import { CHAT, type ChatId } from '../domain/taunts';

const SIZE = 460;
const C = SIZE / 2;
const INNER: [number, number] = [56, 132];
const OUTER: [number, number] = [142, 226];
const GAP = 0.03; // radians between segments
const ROUND = 7; // corner rounding: segments are drawn this much smaller, then a round-joined stroke grows them back
const FONT = 12.5;
const SVG = 'http://www.w3.org/2000/svg';

/** A ring segment from angle a0 to a1 (radians, 0 = right, clockwise) between radii r0 and r1. */
function arc([r0, r1]: [number, number], a0: number, a1: number): string {
  const p = (r: number, a: number) =>
    `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)} Z`;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export class ChatWheel {
  private root = document.createElement('div');
  private svg = el('svg', { width: SIZE, height: SIZE, viewBox: `0 0 ${SIZE} ${SIZE}` });
  private outer = el('g', {});
  private middle = el('text', { x: C, y: C, class: 'middle' });
  private group = 0;
  private groups: SVGGElement[] = [];

  constructor(private send: (id: ChatId) => void) {
    this.root.id = 'wheel';
    this.root.hidden = true;
    this.svg.append(el('circle', { cx: C, cy: C, r: INNER[0] - 6, class: 'hub' }), this.middle, this.outer);
    const n = CHAT.length;
    CHAT.forEach((g, i) => {
      const mid = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const seg = this.segment(
        INNER,
        mid - Math.PI / n + GAP,
        mid + Math.PI / n - GAP,
        g.label,
        g.team ? 'team' : '',
      );
      seg.addEventListener('pointerenter', () => this.open(i));
      seg.addEventListener('click', (e) => {
        e.stopPropagation();
        this.open(i);
      });
      this.groups.push(seg);
      this.svg.append(seg);
    });
    this.root.append(this.svg);
    // Anything that isn't a segment closes the wheel; it never reaches the table underneath.
    this.root.addEventListener('click', () => this.close());
    this.root.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.close();
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.root.hidden) this.close();
    });
    document.body.append(this.root);
  }

  get shown(): boolean {
    return !this.root.hidden;
  }

  /** Open centred on a screen point (kept fully on screen). */
  show(x: number, y: number): void {
    const half = SIZE / 2;
    this.svg.style.left = `${Math.min(innerWidth - half, Math.max(half, x)) - half}px`;
    this.svg.style.top = `${Math.min(innerHeight - half, Math.max(half, y)) - half}px`;
    this.root.hidden = false;
    this.open(this.group);
    this.fit(this.svg);
  }

  /** Shrink any label wider than the room its segment has across (only measurable while shown). */
  private fit(within: SVGElement): void {
    for (const text of within.querySelectorAll<SVGTextElement>('text[data-room]')) {
      text.style.fontSize = '';
      const room = Number(text.dataset.room);
      const width = text.getComputedTextLength();
      if (width > room) text.style.fontSize = `${Math.max(9, (FONT * room) / width).toFixed(1)}px`;
    }
  }

  close(): void {
    this.root.hidden = true;
  }

  private segment(ring: [number, number], a0: number, a1: number, label: string, cls: string): SVGGElement {
    const g = el('g', { class: `seg ${cls}` });
    const mid = (a0 + a1) / 2;
    const r = (ring[0] + ring[1]) / 2;
    const text = el('text', { x: C + r * Math.cos(mid), y: C + r * Math.sin(mid) });
    text.textContent = label;
    // The horizontal room through the label's centre: cut off by the ring's edges or the segment's sides.
    const across = Math.min(
      (ring[1] - ring[0]) / Math.max(0.01, Math.abs(Math.cos(mid))),
      (2 * r * Math.tan((a1 - a0) / 2)) / Math.max(0.01, Math.abs(Math.sin(mid))),
    );
    text.dataset.room = String(Math.round(across - 16));
    const pad = ROUND / 2;
    const da = pad / r;
    g.append(el('path', { d: arc([ring[0] + pad, ring[1] - pad], a0 + da, a1 - da) }), text);
    return g;
  }

  /** Show group i's lines in the outer ring. */
  private open(i: number): void {
    this.group = i;
    this.groups.forEach((g, k) => g.classList.toggle('on', k === i));
    const chat = CHAT[i]!;
    this.middle.textContent = chat.team ? 'Partner only' : chat.label;
    this.outer.replaceChildren();
    const n = chat.lines.length;
    chat.lines.forEach((line, k) => {
      const mid = -Math.PI / 2 + (k * 2 * Math.PI) / n;
      const seg = this.segment(OUTER, mid - Math.PI / n + GAP, mid + Math.PI / n - GAP, line.label, 'line');
      seg.addEventListener('click', (e) => {
        e.stopPropagation();
        this.send(line.id);
        this.close();
      });
      this.outer.append(seg);
    });
    if (!this.root.hidden) this.fit(this.outer);
  }
}
