// The main menu: a low-poly phone in your left hand, close to the camera, while your right hand
// sips tea now and then. The real menu is an HTML form kept in the page but visually hidden, so
// the keyboard and screen readers use real buttons and inputs. The phone's screen draws that
// form's visible rows (elements marked `data-row`), and a click on the screen goes to the row
// under it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PLAYER_COLORS } from './board';
import { LOOKS, hand, istikana } from './players';

// Screen layout units; the canvas is drawn at RES times that so text stays sharp at full resolution.
export const SCREEN = { w: 104, h: 180 };
const RES = 4;
const SCREEN_W = 0.064;
const SCREEN_H = (SCREEN_W * SCREEN.h) / SCREEN.w;
const TOP = 15; // below the status bar
const GAP = 3;

export type RowKind = 'logo' | 'title' | 'control' | 'text' | 'para';
const HEIGHT: Record<RowKind, number> = { logo: 50, title: 22, control: 18, text: 13, para: 0 };
const LINE = 10; // paragraph line height
const FONT = 'Rubik, system-ui, sans-serif';
const PARA_FONT = `8px ${FONT}`;

/** Where each row sits on the screen, top to bottom. Paragraphs are as tall as their lines. */
export function layout(rows: { kind: RowKind; lines?: number }[]): { y: number; h: number }[] {
  let y = TOP;
  return rows.map(({ kind, lines = 1 }) => {
    const row = { y, h: kind === 'para' ? lines * LINE + 4 : HEIGHT[kind] };
    y += row.h + GAP;
    return row;
  });
}

/** Split text into lines that fit `width` in the current font. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

const isSlider = (el: HTMLElement): el is HTMLInputElement =>
  el instanceof HTMLInputElement && el.type === 'range';
const BAR = { from: 46, to: 92 }; // where a slider's bar sits across the screen

const GOLD = '#d9a441';
const CREAM = '#f3e2c4';
const REST = new THREE.Vector3(0.13, -0.075, -0.2);
const SIP = new THREE.Vector3(0.075, -0.035, -0.14);

type Row = { el: HTMLElement; y: number; h: number };

export class Phone {
  readonly group = new THREE.Group();
  /** 1 while the phone is up, 0 once it's lowered out of view (eased). */
  shown = 1;
  private up = true;
  /** Whether the phone is up (or on its way up). */
  get isUp(): boolean {
    return this.up;
  }
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private texture = new THREE.CanvasTexture(this.canvas);
  private screen: THREE.Mesh;
  private tea = new THREE.Group();
  private glass: THREE.Group;
  private rows: Row[] = [];
  private hover: HTMLElement | null = null;
  private dirty = true;
  private tick = '';
  private raycaster = new THREE.Raycaster();
  private last = 0;

  constructor(
    camera: THREE.Camera,
    private view: HTMLCanvasElement,
    private root: HTMLElement,
  ) {
    this.canvas.width = SCREEN.w * RES;
    this.canvas.height = SCREEN.h * RES;
    this.texture.anisotropy = 4;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    const skin = LOOKS[0]!.skin;
    // A rounded black phone with a thin metal band round the edge and a speaker slot.
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(SCREEN_W + 0.007, SCREEN_H + 0.014, 0.007, 4, 0.0032),
      new THREE.MeshStandardMaterial({ color: '#121012', metalness: 0.5, roughness: 0.35 }),
    );
    const band = new THREE.Mesh(
      new RoundedBoxGeometry(SCREEN_W + 0.0076, SCREEN_H + 0.0146, 0.0036, 4, 0.0018),
      new THREE.MeshStandardMaterial({ color: '#8a8580', metalness: 0.9, roughness: 0.3 }),
    );
    const slot = new THREE.Mesh(
      new RoundedBoxGeometry(0.012, 0.0016, 0.0006, 2, 0.0003),
      new THREE.MeshBasicMaterial({ color: '#000000' }),
    );
    slot.position.set(0, SCREEN_H / 2 + 0.0035, 0.0035);
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN_W, SCREEN_H),
      new THREE.MeshBasicMaterial({ map: this.texture }), // lit by itself, like a real screen
    );
    this.screen.position.z = 0.0036;
    // Held from the bottom left corner, fingers curling up behind the phone.
    const left = hand(skin, true, -1.1, false);
    left.scale.setScalar(0.8);
    left.position.set(-SCREEN_W / 2 + 0.002, -SCREEN_H / 2 + 0.004, -0.009);
    left.rotation.z = -0.6;
    const phone = new THREE.Group();
    phone.add(body, band, slot, this.screen, left);
    phone.position.set(-0.02, -0.004, -0.125);
    phone.rotation.set(-0.04, 0.08, 0.02);

    // Right hand holding an istikana from the side, like you would: palm facing the glass,
    // fingers pointing away and wrapping round it, the glass to the left of the hand.
    const right = hand(skin, false, 1.2, false);
    right.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'ZYX');
    this.glass = istikana();
    this.glass.position.set(-0.03, -0.03, -0.022);
    this.tea.add(right, this.glass);
    this.tea.scale.setScalar(0.9);

    this.group.add(phone, this.tea);
    this.group.name = 'phone';
    camera.add(this.group);

    const redraw = () => (this.dirty = true);
    logoImage(redraw);
    void document.fonts?.load(`500 9px ${FONT}`).then(redraw);
    new MutationObserver(redraw).observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    for (const type of ['focusin', 'focusout', 'input', 'selectionchange'])
      document.addEventListener(type, redraw);

    // Registered before the game controls, so a click on the raised phone never reaches the board.
    view.addEventListener('click', (e) => {
      const hit = this.hit(e);
      if (!hit) return;
      e.stopImmediatePropagation();
      const el = hit.el;
      if (!el) return;
      el.focus();
      if (isSlider(el)) slide(el, hit.x);
      else if (el instanceof HTMLInputElement) el.setSelectionRange(el.value.length, el.value.length);
      else el.click();
    });
    view.addEventListener('pointermove', (e) => {
      const hit = this.hit(e);
      const el = hit?.el ?? null;
      if (el && isSlider(el) && e.buttons === 1) slide(el, hit!.x); // dragging a slider
      if (el === this.hover) return;
      this.hover = el;
      view.style.cursor = el ? 'pointer' : '';
      redraw();
    });
    addEventListener('keydown', (e) => {
      if (!this.up || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const list = this.visibleRows().filter(usable); // from the page, not the last frame drawn
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next = list[(at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length];
      if (!next) return;
      e.preventDefault();
      next.focus();
    });
  }

  /** Raise the phone (menu) or lower it out of view (game). */
  setUp(up: boolean): void {
    this.up = up;
    this.root.inert = !up;
    if (!up) {
      this.hover = null;
      this.view.style.cursor = '';
    }
  }

  /** Narrow screens: centre the phone and let the tea hand go off the edge. */
  fit(aspect: number): void {
    this.group.position.x = aspect < 0.9 ? 0.02 : 0;
  }

  update(time: number): void {
    const ease = 1 - Math.exp(-(time - this.last) / 160);
    this.last = time;
    this.shown += ((this.up ? 1 : 0) - this.shown) * ease;
    this.group.visible = this.shown > 0.01;
    this.group.position.y = -(1 - this.shown) * 0.22;
    if (!this.group.visible) return;

    // A sip every 8 s: the glass comes up toward you and tips.
    const p = Math.max(0, ((time % 8000) / 8000 - 0.78) / 0.22);
    const s = Math.sin(Math.PI * p) ** 2;
    this.tea.position.lerpVectors(REST, SIP, s);
    this.tea.position.y += Math.sin(time / 1100) * 0.002;
    this.glass.rotation.z = s * 0.7;

    // Redraw on change, and when the caret blinks or the clock's minute changes.
    const tick = `${Math.floor(time / 500) % 2}${new Date().getMinutes()}`;
    if (tick !== this.tick) this.dirty = true;
    this.tick = tick;
    if (this.dirty) this.draw(tick[0] === '0');
  }

  /** Where on the phone screen the pointer is (null when it's off the screen) and which row it's on. */
  private hit(e: MouseEvent): { el: HTMLElement | null; x: number } | null {
    if (!this.up) return null;
    const rect = this.view.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.group.parent as THREE.Camera);
    const uv = this.raycaster.intersectObject(this.screen)[0]?.uv;
    if (!uv) return null;
    const x = uv.x * SCREEN.w;
    const y = (1 - uv.y) * SCREEN.h;
    const row = this.rows.find((r) => y >= r.y && y < r.y + r.h && x >= 6 && x <= SCREEN.w - 6);
    return { el: row && usable(row.el) ? row.el : null, x };
  }

  /** The form's rows on the current screen, top to bottom (empty text rows left out). */
  private visibleRows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('[data-row]')].filter(
      (el) => !el.closest('[hidden]') && (el instanceof HTMLInputElement || el.textContent!.trim()),
    );
  }

  private draw(caret: boolean): void {
    this.dirty = false;
    const g = this.g;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const { w, h } = SCREEN;
    // Wallpaper: warm dusk gradient with a faint brass star, like a home screen.
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#3a2213');
    sky.addColorStop(1, '#120a05');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgb(224 173 79 / 0.07)';
    g.lineWidth = 1;
    for (const turn of [0, Math.PI / 4]) {
      g.save();
      g.translate(w / 2, h * 0.62);
      g.rotate(turn);
      g.strokeRect(-34, -34, 68, 68);
      g.restore();
    }
    g.fillStyle = 'rgb(246 234 214 / 0.5)'; // home indicator
    g.beginPath();
    g.roundRect(w / 2 - 16, h - 5, 32, 2, 1);
    g.fill();

    // Status bar: clock and battery.
    g.fillStyle = CREAM;
    g.font = `600 7px ${FONT}`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(new Date().toTimeString().slice(0, 5), 5, 7);
    g.fillRect(w - 15, 4, 9, 5);
    g.fillRect(w - 6, 5, 1, 3);

    const els = this.visibleRows();
    const kinds = els.map((el): RowKind =>
      el.dataset.row === 'title' || el.dataset.row === 'para' || el.dataset.row === 'logo'
        ? el.dataset.row
        : el instanceof HTMLButtonElement || el instanceof HTMLInputElement || el.dataset.seat !== undefined
          ? 'control'
          : 'text',
    );
    g.font = PARA_FONT;
    const paras = els.map((el, i) => (kinds[i] === 'para' ? wrap(g, el.textContent!.trim(), w - 16) : []));
    const spots = layout(kinds.map((kind, i) => ({ kind, lines: paras[i]!.length })));
    this.rows = els.map((el, i) => ({ el, ...spots[i]! }));

    for (const [i, { el, y, h: rh }] of this.rows.entries()) {
      const kind = kinds[i]!;
      const text = el instanceof HTMLInputElement ? el.value : el.textContent!.trim();
      const focused = document.activeElement === el;
      const x = 6;
      const rw = w - 12;
      if (kind === 'logo') {
        if (logo?.complete && logo.naturalWidth) g.drawImage(logo, w / 2 - rh / 2, y, rh, rh);
        continue;
      }
      if (kind === 'title') {
        g.font = `600 13px ${FONT}`;
        g.textAlign = 'center';
        g.fillStyle = GOLD;
        g.fillText(text, w / 2, y + rh / 2, rw);
        continue;
      }
      if (kind === 'para') {
        g.font = PARA_FONT;
        g.textAlign = 'left';
        g.fillStyle = CREAM;
        paras[i]!.forEach((line, n) => g.fillText(line, 8, y + 2 + LINE * (n + 0.5)));
        continue;
      }
      if (kind === 'text') {
        g.font = `8px ${FONT}`;
        g.textAlign = 'center';
        g.fillStyle = el.getAttribute('role') === 'alert' ? '#ffb38a' : '#c9b597';
        g.fillText(text, w / 2, y + rh / 2, rw);
        continue;
      }
      const disabled = !usable(el);
      const hovered = this.hover === el;
      let left = x + 5;
      if (isSlider(el)) {
        box(g, x, y, rw, rh, GOLD, focused ? '#4e321f' : '#3a2417', focused ? 2 : 1);
        g.font = `500 9px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = CREAM;
        g.fillText(el.dataset.label ?? '', left, y + rh / 2, BAR.from - left - 3);
        const t = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min));
        const knob = BAR.from + (BAR.to - BAR.from) * t;
        g.fillStyle = '#1a0f08';
        g.fillRect(BAR.from, y + rh / 2 - 1.5, BAR.to - BAR.from, 3);
        g.fillStyle = GOLD;
        g.fillRect(BAR.from, y + rh / 2 - 1.5, knob - BAR.from, 3);
        g.fillRect(knob - 2, y + 4, 4, rh - 8);
        continue;
      }
      if (el instanceof HTMLInputElement) {
        box(g, x, y, rw, rh, focused ? GOLD : '#8a6a3a', '#f4ead6', focused ? 2 : 1);
        g.font = `500 9px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = text ? '#1b1410' : '#8a7a68';
        g.fillText(text || el.placeholder, left, y + rh / 2, rw - 10);
        if (focused && caret) {
          const before = text.slice(0, el.selectionStart ?? text.length);
          g.fillStyle = '#1b1410';
          g.fillRect(left + Math.min(g.measureText(before).width, rw - 10), y + 4, 1, rh - 8);
        }
        continue;
      }
      const fill = focused ? GOLD : hovered ? '#4e321f' : disabled ? '#251a13' : '#3a2417';
      box(g, x, y, rw, rh, disabled ? '#5a4a3a' : GOLD, fill, 1);
      const seat = el.dataset.seat;
      if (seat !== undefined) {
        g.fillStyle = PLAYER_COLORS[Number(seat)]!;
        g.fillRect(left, y + rh / 2 - 3, 6, 6);
        left += 10;
      }
      g.font = `500 9px ${FONT}`;
      g.fillStyle = focused ? '#1a0f08' : disabled && seat === undefined ? '#857360' : CREAM;
      if (seat === undefined) {
        g.textAlign = 'center';
        g.fillText(text, w / 2, y + rh / 2, rw - 8);
      } else {
        g.textAlign = 'left';
        g.fillText(text, left, y + rh / 2, x + rw - 4 - left);
      }
    }
    this.texture.needsUpdate = true;
  }
}

/** Set a slider from where it was clicked on the phone, and tell its listeners. */
function slide(el: HTMLInputElement, x: number): void {
  const t = Math.min(1, Math.max(0, (x - BAR.from) / (BAR.to - BAR.from)));
  el.value = String(Number(el.min) + t * (Number(el.max) - Number(el.min)));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** A row that can take focus: an input, or a button that isn't disabled. */
function usable(el: HTMLElement): boolean {
  return el instanceof HTMLInputElement || (el instanceof HTMLButtonElement && !el.disabled);
}

/** A filled pill with a border: buttons and fields are fully round at the ends. */
function box(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  border: string,
  fill: string,
  width: number,
): void {
  g.fillStyle = border;
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.fill();
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x + width, y + width, w - width * 2, h - width * 2, h / 2 - width);
  g.fill();
}

// Made on first use: tests import this file without a browser.
let logo: HTMLImageElement | null = null;
function logoImage(onLoad: () => void): HTMLImageElement {
  if (!logo) {
    logo = new Image();
    logo.src = '/logo.svg';
  }
  logo.addEventListener('load', onLoad, { once: true });
  return logo;
}
