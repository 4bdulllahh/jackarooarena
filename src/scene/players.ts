// The players around the table: floating heads (hair and beard, no face) and floating hands
// holding cards, plus a snack tray beside every cushion. Seat s sits at angle s * 90°.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Card, cardName, isRed } from '../domain/cards';
import { CARD_MS } from '../domain/timing';

const SEAT_RADIUS = 1.25;
const GESTURE_MS = 1400;
// Your card hand while seated, in camera space (the camera looks down -z): resting low on the
// left with the top half of the cards showing, or raised up the left side to choose from.
const euler = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const HELD = {
  down: { pos: new THREE.Vector3(-0.19, -0.275, -0.4), q: euler(0.1, 0.2, -0.08) },
  up: { pos: new THREE.Vector3(-0.15, -0.15, -0.34), q: euler(0.05, 0.3, -0.2) },
};
// Looking down on the board: the hand stays at your seat, low by the table edge.
const REST = { pos: new THREE.Vector3(-0.1, 0.5, 1.12), q: euler(-0.9, 0, 0) };
const OWN_SCALE = 1.1;
// Seated, your hands rest in front of you on the table's edge and don't follow the camera's sway.
const OTHER_Y = 0.6;

const lambert = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

interface Look {
  skin: string;
  hair: string;
  beard: 'full' | 'goatee' | 'stubble';
  shemagh: boolean; // red-and-white headscarf
}

export const LOOKS: Look[] = [
  { skin: '#c68a5e', hair: '#1c120c', beard: 'full', shemagh: false },
  { skin: '#a8714a', hair: '#3a2416', beard: 'goatee', shemagh: true },
  { skin: '#d39b70', hair: '#2a1a10', beard: 'stubble', shemagh: false },
  { skin: '#8f5c3a', hair: '#120b07', beard: 'full', shemagh: true },
];

function shemaghTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#efe6d8';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#b3242a';
  for (let i = 0; i < 128; i += 16) {
    g.fillRect(i, 0, 4, 128);
    g.fillRect(0, i, 128, 4);
    g.fillRect(i + 7, i + 7, 3, 3); // a small diamond dot in every square
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

let strands: THREE.CanvasTexture | null = null;

/** Short strokes in grey, used as a bump map so hair and beards look like hair, not plastic. */
function strandTexture(): THREE.CanvasTexture {
  if (strands) return strands;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 128);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineWidth = 1;
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    g.strokeStyle = rnd() < 0.5 ? '#404040' : '#c0c0c0';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 3, y + 4 + rnd() * 6);
    g.stroke();
  }
  strands = new THREE.CanvasTexture(canvas);
  strands.wrapS = strands.wrapT = THREE.RepeatWrapping;
  strands.repeat.set(3, 3);
  return strands;
}

const hairMaterial = (color: string, opacity = 1) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    bumpMap: strandTexture(),
    bumpScale: 2,
    transparent: opacity < 1,
    opacity,
  });

const HEAD_R = 0.105;
const bump = (v: number, at: number, width: number) => Math.exp(-(((v - at) / width) ** 2));

/**
 * The head's shape, from a direction (unit vector; the face looks along -z) to a point on the
 * skin: a long skull with the bulge at the back, cheekbones, a brow, a soft mannequin nose and a
 * jaw that narrows to the chin. No eyes or mouth: the players stay faceless.
 */
function sculpt(n: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const front = Math.max(0, -n.z);
  const back = Math.max(0, n.z);
  const low = Math.max(0, -n.y - 0.1);
  let x = n.x * 0.9;
  let y = n.y * 1.12;
  let z = n.z;
  z += back * Math.max(0, n.y + 0.3) * 0.09; // back of the skull
  x *= 1 - low * 0.38; // jaw narrows
  if (n.z > 0) z *= 1 - low * 0.45; // under the skull into the neck
  y -= low * front * 0.14; // chin reaches down
  x += Math.sign(n.x) * 0.045 * bump(n.y, -0.05, 0.15) * front * Math.abs(n.x) * 2; // cheekbones
  z -= 0.045 * bump(n.y, 0.2, 0.08) * front ** 4; // brow
  z -= 0.1 * bump(n.x, 0, 0.07) * bump(n.y, -0.02, 0.13) * front ** 8; // nose
  return out.set(x * HEAD_R, y * HEAD_R, z * HEAD_R);
}

const soft = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1);

/**
 * A layer over part of the head (hair, beard, scarf): `amount(n)` (0..1) says how much of it grows
 * in each direction and fades its edge out softly; `offset(n)` lifts it off the skin (a fraction of
 * the radius), thinning toward the edge so it meets the skin.
 */
function shell(
  amount: (n: THREE.Vector3) => number,
  offset: (n: THREE.Vector3) => number,
  mat: THREE.MeshStandardMaterial,
): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, 96, 72);
  const p = geometry.attributes.position!;
  const n = new THREE.Vector3();
  const alpha: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const a = amount(n);
    alpha.push(a);
    colors.push(1, 1, 1, a);
    const v = sculpt(n).multiplyScalar(1 + offset(n) * (0.4 + 0.6 * a));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const index = geometry.index!.array;
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3)
    if (Math.max(alpha[index[i]!]!, alpha[index[i + 1]!]!, alpha[index[i + 2]!]!) > 0.01)
      kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  const layer = mat.clone();
  layer.vertexColors = true;
  layer.transparent = true;
  return new THREE.Mesh(geometry, layer);
}

const collarMaterial = new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.85 }); // a white thobe

/** A faceless head: sculpted skull, ears, neck and collar, hair or a shemagh, and a beard. Faces -z. */
function head(look: Look): THREE.Group {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.55 });
  // The skin is a full shell too; it stays opaque so the layers on top sort right.
  const face = shell(
    () => 1,
    () => 0,
    skin,
  );
  (face.material as THREE.Material).transparent = false;
  group.add(face);

  for (const side of [-1, 1]) {
    // An ear: an outer rim with a hollow inside.
    const ear = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0055, 10, 24), skin);
    rim.scale.set(0.75, 1.25, 1);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), skin);
    inner.scale.set(0.8, 1.3, 0.35);
    inner.position.z = -0.002;
    ear.add(rim, inner);
    ear.rotation.y = side * (Math.PI / 2 - 0.35);
    ear.position.set(side * 0.093, -0.012, 0.012);
    group.add(ear);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.05, 0.12, 32), skin);
  neck.position.set(0, -0.13, 0.012);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.012, 12, 40), collarMaterial);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, -0.185, 0.012);
  group.add(neck, collar);

  const hair = hairMaterial(look.hair);
  // Where hair grows: down to the brow at the front, the ears at the sides, the nape at the back.
  const frontness = (n: THREE.Vector3) => THREE.MathUtils.clamp((-n.z + 0.2) / 0.9, 0, 1);
  const ears = (n: THREE.Vector3) => soft((Math.abs(n.x) - 0.68) / 0.12) * soft((0.15 - n.y) / 0.12);
  const hairline = (n: THREE.Vector3) =>
    soft((n.y - THREE.MathUtils.lerp(-0.5, 0.42, frontness(n))) / 0.1) * (1 - ears(n));
  if (look.shemagh) {
    const cloth = new THREE.MeshStandardMaterial({ map: shemaghTexture(), roughness: 0.9 });
    group.add(
      shell(
        (n) => soft((n.y - THREE.MathUtils.lerp(-0.3, 0.3, frontness(n))) / 0.06),
        () => 0.09,
        cloth,
      ),
    );
    // The scarf falls in folds down the back and sides, held by a double black agal.
    const drapeGeometry = new THREE.CylinderGeometry(
      0.118,
      0.18,
      0.22,
      64,
      8,
      true,
      Math.PI * 0.2,
      Math.PI * 1.6,
    );
    const p = drapeGeometry.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const lower = 0.5 - p.getY(i) / 0.22; // 0 at the top, 1 at the bottom
      const fold = 1 + Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 11) * 0.07 * lower;
      p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold);
    }
    drapeGeometry.computeVertexNormals();
    const drape = new THREE.Mesh(
      drapeGeometry,
      new THREE.MeshStandardMaterial({ map: cloth.map, roughness: 0.9, side: THREE.DoubleSide }),
    );
    drape.rotation.y = Math.PI;
    drape.position.y = -0.06;
    group.add(drape);
    const agal = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.5 });
    for (const y of [0.07, 0.088]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.009, 12, 64), agal);
      ring.rotation.x = Math.PI / 2 - 0.12; // tilted back a little, like it is worn
      ring.position.set(0, y, 0.008);
      group.add(ring);
    }
  } else group.add(shell(hairline, (n) => 0.035 + Math.max(0, n.y) * 0.05, hair));

  // Beards follow the jaw: full is thick and longer at the chin, stubble is a faint shadow.
  const jaw = (n: THREE.Vector3) =>
    soft((-0.08 + Math.abs(n.x) * 0.25 - n.y) / 0.12) * soft((0.3 - n.z) / 0.2);
  if (look.beard === 'full') group.add(shell(jaw, (n) => 0.03 + Math.max(0, -n.y - 0.2) * 0.35, hair));
  else if (look.beard === 'goatee')
    group.add(
      shell(
        (n) => soft((0.28 - Math.abs(n.x)) / 0.08) * soft((-0.42 - n.y) / 0.08) * soft(-n.z / 0.1),
        (n) => 0.03 + Math.max(0, -n.y - 0.5) * 0.4,
        hair,
      ),
    );
  else group.add(shell(jaw, () => 0.012, hairMaterial(look.hair, 0.55)));
  if (look.beard !== 'stubble') {
    const m = new THREE.Mesh(
      new THREE.CapsuleGeometry(look.beard === 'full' ? 0.0085 : 0.007, 0.04, 6, 16),
      hair,
    );
    m.rotation.z = Math.PI / 2;
    const at = sculpt(new THREE.Vector3(0, -0.38, -0.92).normalize());
    m.position.set(0, at.y, at.z - 0.004);
    group.add(m);
  }
  return group;
}

const sleeveMaterial = new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.85 }); // a white thobe

/** A tapered capsule for one finger bone: `r0` at the knuckle, `r1` at the tip end, `length` long, along +y. */
function bone(r0: number, r1: number, length: number, mat: THREE.Material): THREE.Mesh {
  const geometry = new THREE.CapsuleGeometry(1, 1, 6, 16);
  const p = geometry.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); // -1.5 .. 1.5
    const along = THREE.MathUtils.clamp((y + 1.5) / 3, 0, 1);
    const r = THREE.MathUtils.lerp(r0, r1, along);
    // A finger is a little flatter on the palm side than round.
    p.setXYZ(i, p.getX(i) * r, along * length, p.getZ(i) * r * (p.getZ(i) > 0 ? 0.82 : 1));
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mat);
}

/** Finger skin along a bone (capsule UVs: u runs round it from the palm side, v along it): creases
 * across the palm side at the joints, wrinkles over the knuckle on the back, a warmer flush at the
 * knuckle. Returns a colour map and a bump map; cached per skin tone. */
const skinCache = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();
function fingerSkin(skin: string): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const cached = skinCache.get(skin);
  if (cached) return cached;
  const S = 128;
  const make = (draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    draw(c.getContext('2d')!);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  };
  // Lines across the back (u around 0.5) near the base of the bone: knuckle wrinkles.
  const wrinkles = (g: CanvasRenderingContext2D, style: string) => {
    g.strokeStyle = style;
    g.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      const y = S * (0.86 - i * 0.035);
      g.moveTo(S * 0.36, y + 2);
      g.quadraticCurveTo(S * 0.5, y - 3, S * 0.64, y + 2);
      g.stroke();
    }
  };
  // Two creases across the palm side (u near 0 and 1) at each end of the bone.
  const creases = (g: CanvasRenderingContext2D, style: string) => {
    g.strokeStyle = style;
    g.lineWidth = 1.6;
    for (const y of [0.9, 0.86, 0.12]) {
      for (const [a, b] of [
        [0, 0.2],
        [0.8, 1],
      ]) {
        g.beginPath();
        g.moveTo(S * a!, S * y);
        g.lineTo(S * b!, S * y);
        g.stroke();
      }
    }
  };
  const base = new THREE.Color(skin);
  const flush = base.clone().lerp(new THREE.Color('#c0605a'), 0.18).getStyle();
  const map = make((g) => {
    g.fillStyle = base.getStyle();
    g.fillRect(0, 0, S, S);
    const knuckle = g.createRadialGradient(S * 0.5, S * 0.85, 2, S * 0.5, S * 0.85, S * 0.22);
    knuckle.addColorStop(0, flush);
    knuckle.addColorStop(1, base.getStyle());
    g.fillStyle = knuckle;
    g.fillRect(0, S * 0.6, S, S * 0.4);
    wrinkles(g, base.clone().multiplyScalar(0.86).getStyle());
    creases(g, base.clone().multiplyScalar(0.8).getStyle());
  });
  const bump = make((g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    wrinkles(g, '#5a5a5a');
    creases(g, '#404040');
  });
  map.colorSpace = THREE.SRGBColorSpace;
  const out = { map, bump };
  skinCache.set(skin, out);
  return out;
}

/** Joint angles: each finger's [knuckle, middle, tip] bend, index to little, and the thumb. */
export interface HandPose {
  fingers: [number, number, number][];
  /** Thumb base bend [x, z] and tip bend. */
  thumb: [number, number, number];
}
const curled = (curl: number): HandPose => ({
  fingers: Array.from(
    { length: 4 },
    () => [curl * 0.45, curl * 0.8, curl * 0.55] as [number, number, number],
  ),
  thumb: [0.35, -0.7, Math.abs(curl) * 0.35],
});
/** Holding a fan of cards: a loose fist, the index a little more open where the cards sit on it. */
export const GRIP: HandPose = {
  fingers: [
    [1.05, 1.35, 0.7],
    [1.25, 1.45, 0.75],
    [1.35, 1.45, 0.75],
    [1.45, 1.4, 0.7],
  ],
  thumb: [-0.4, -0.35, -0.1],
};

/**
 * A hand: a sculpted palm with knuckle bumps, four fingers with three bones each and rounded
 * joints, a two-bone thumb, nails, creases and knuckle wrinkles in the skin, the wrist and a white
 * sleeve cuff. Fingers point +y and bend toward +z (the palm side) for positive angles. Faces +z
 * (palm side) for a right hand held up. `pose` is a number (all fingers curled alike) or a HandPose.
 */
export function hand(
  skin: string,
  left: boolean,
  pose: number | HandPose = -0.9,
  sleeve = true,
): THREE.Group {
  const angles = typeof pose === 'number' ? curled(pose) : pose;
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.55 });
  const { map, bump } = fingerSkin(skin);
  const fingerMat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.55 });
  const nailMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin).lerp(new THREE.Color('#f3d6c8'), 0.55),
    roughness: 0.25,
  });
  const side = left ? 1 : -1; // the thumb's side

  // Palm: narrower at the wrist, cupped a little, with the fleshy pad below the thumb.
  const palmGeometry = new RoundedBoxGeometry(0.056, 0.062, 0.022, 6, 0.0095);
  const p = palmGeometry.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const up = (y + 0.031) / 0.062; // 0 at the wrist, 1 at the knuckles
    const thumbSide = (x * side) / 0.028; // -1 .. 1
    const pad = Math.max(0, thumbSide) * Math.max(0, 1 - up * 1.6) * 0.006;
    const cup = (1 - thumbSide * thumbSide) * 0.0025;
    // Tendons: faint ridges on the back running to each knuckle.
    const tendon = z < 0 ? Math.max(0, Math.cos((x / 0.013) * Math.PI)) * up * 0.0007 : 0;
    p.setXYZ(i, x * (0.82 + 0.18 * up), y, z + (z > 0 ? pad - cup : -tendon));
  }
  palmGeometry.computeVertexNormals();
  group.add(new THREE.Mesh(palmGeometry, mat));

  // Wrist and sleeve.
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.05, 24), mat);
  wrist.scale.z = 0.75;
  wrist.position.y = -0.052;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.07, 24, 1, true), sleeveMaterial);
  cuff.position.y = -0.095;
  const cuffEnd = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.003, 8, 24), sleeveMaterial);
  cuffEnd.rotation.x = Math.PI / 2;
  cuffEnd.position.y = -0.06;
  group.add(wrist);
  if (sleeve) group.add(cuff, cuffEnd); // left off right next to the camera, where it fills the view

  // Fingers, index to little: lengths of the three bones, thickness, and a slight fan.
  const fingers = [
    { bones: [0.022, 0.014, 0.011], r: 0.0072, at: 0.0195, fan: 0.07 },
    { bones: [0.024, 0.016, 0.012], r: 0.0074, at: 0.0065, fan: 0.0 },
    { bones: [0.023, 0.015, 0.011], r: 0.007, at: -0.0065, fan: -0.06 },
    { bones: [0.018, 0.012, 0.0095], r: 0.006, at: -0.0185, fan: -0.13 },
  ];
  const knuckleGeometry = new THREE.SphereGeometry(1, 16, 12);
  fingers.forEach((f, n) => {
    // The knuckle: a rounded bump on the back of the hand where the finger starts.
    const knuckle = new THREE.Mesh(knuckleGeometry, mat);
    knuckle.scale.set(f.r * 1.15, f.r * 0.9, f.r * 0.85);
    knuckle.position.set(side * f.at, 0.026, -0.004);
    group.add(knuckle);
    let parent: THREE.Object3D = group;
    let y = 0.028;
    f.bones.forEach((length, b) => {
      const joint = new THREE.Group();
      joint.position.set(b === 0 ? side * f.at : 0, y, 0);
      joint.rotation.x = angles.fingers[n]![b]!;
      if (b === 0) joint.rotation.z = -side * f.fan;
      const r0 = f.r * (1 - b * 0.1);
      joint.add(bone(r0, r0 * 0.9, length, fingerMat));
      // A rounded joint, a touch wider than the bones, so bent fingers look whole.
      const ball = new THREE.Mesh(knuckleGeometry, fingerMat);
      ball.scale.set(r0 * 1.04, r0 * 1.04, r0 * 0.95);
      joint.add(ball);
      if (b === 2) {
        const nail = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.75, 14, 10), nailMat);
        nail.scale.set(1, 1.3, 0.35);
        nail.position.set(0, length * 0.62, -r0 * 0.72);
        joint.add(nail);
      }
      parent.add(joint);
      parent = joint;
      y = length;
    });
  });

  // Thumb: a bone from the base of the palm, then the tip bone with its nail.
  const [tx, tz, tip] = angles.thumb;
  const thumbBase = new THREE.Group();
  thumbBase.position.set(side * 0.024, -0.016, 0.006);
  thumbBase.rotation.set(tx, 0, side * tz);
  thumbBase.add(bone(0.0095, 0.0085, 0.026, fingerMat));
  const thumbTip = new THREE.Group();
  thumbTip.position.y = 0.026;
  thumbTip.rotation.set(tip, 0, side * 0.15);
  thumbTip.add(bone(0.0085, 0.0078, 0.02, fingerMat));
  const ball = new THREE.Mesh(knuckleGeometry, fingerMat);
  ball.scale.setScalar(0.0088);
  thumbTip.add(ball);
  const thumbNail = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 14, 10), nailMat);
  thumbNail.scale.set(1, 1.3, 0.35);
  thumbNail.position.set(0, 0.014, -0.006);
  thumbTip.add(thumbNail);
  thumbBase.add(thumbTip);
  group.add(thumbBase);
  return group;
}

/**
 * Your card hand, like holding a real fan: a left hand in a loose fist with the back of the hand
 * toward you, fingers to the right, the cards rising out between the thumb and the index finger
 * and the thumb lying across their faces. Returns the hand and `anchor`, where the fan's pivot sits
 * (cards face +z, up is +y, in the returned group's frame).
 */
export function cardHand(skin: string): { group: THREE.Group; anchor: THREE.Group } {
  const group = new THREE.Group();
  const h = hand(skin, true, GRIP);
  // Thumb up (local +x to +y), fingers to the right (local +y to +x), palm away from you.
  h.quaternion
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
  h.scale.setScalar(1.3);
  const anchor = new THREE.Group();
  anchor.position.set(0.03, 0.03, 0.002);
  group.add(h, anchor);
  return { group, anchor };
}

/** An istikana: a small waisted tea glass with a gold rim, dark amber tea inside. */
export function istikana(): THREE.Group {
  const group = new THREE.Group();
  const outline = (points: number[][]) => points.map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(
    new THREE.LatheGeometry(
      outline([
        [0, 0],
        [0.015, 0],
        [0.016, 0.004],
        [0.012, 0.028],
        [0.0135, 0.04],
        [0.018, 0.058],
        [0.0185, 0.06],
      ]),
      24,
    ),
    new THREE.MeshStandardMaterial({ color: '#fff8ee', transparent: true, opacity: 0.3, roughness: 0.05 }),
  );
  glass.renderOrder = 1; // drawn after the tea so the tea shows through
  const tea = new THREE.Mesh(
    new THREE.LatheGeometry(
      outline([
        [0, 0.003],
        [0.014, 0.004],
        [0.011, 0.028],
        [0.0125, 0.04],
        [0.0155, 0.048],
        [0, 0.048],
      ]),
      24,
    ),
    new THREE.MeshStandardMaterial({ color: '#8a2e0c', roughness: 0.15, transparent: true, opacity: 0.92 }),
  );
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.0185, 0.0012, 6, 24),
    new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.9, roughness: 0.3 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.06;
  group.add(tea, glass, rim);
  return group;
}

const GOLD = '#b8862f';

/** An eight-point star (two squares) around (x, y). */
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (const turn of [0, Math.PI / 4]) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.strokeRect(-r, -r, r * 2, r * 2);
    g.restore();
  }
}

/** Sadu weave bands: red, black, cream and orange rows with rows of little triangles. */
function sadu(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const rows = ['#9c1c1c', '#1b1410', '#e9dcc0', '#9c1c1c', '#d18a2c', '#1b1410', '#e9dcc0', '#9c1c1c'];
  const band = h / 16;
  for (let i = 0; i < 16; i++) {
    g.fillStyle = rows[i % rows.length]!;
    g.fillRect(x, y + i * band, w, band + 0.05);
    if (i % 4 === 1) {
      g.fillStyle = i % 8 === 1 ? '#e9dcc0' : '#9c1c1c';
      for (let tx = x; tx < x + w; tx += 4) {
        g.beginPath();
        g.moveTo(tx, y + i * band);
        g.lineTo(tx + 2, y + (i + 1) * band);
        g.lineTo(tx + 4, y + i * band);
        g.fill();
      }
    }
  }
}

/** Card art at real playing-card proportions (63 x 88 units), like the deck the table plays with:
 * a big rank in the corner with the suit under it, a thin framed box in the middle with the pips
 * (or a court picture), the corner repeated upside down. The back is a Sadu weave. */
const W = 63;
const H = 88;
const RES = 6; // canvas pixels per unit
const INK_RED = '#d8382c';
const INK_BLACK = '#17120e';
const PAPER = '#f7f3ea';
const cardTextures = new Map<Card | 'back', THREE.CanvasTexture>();

/** A suit symbol centred on (x, y), `s` units tall, upside down when `flip`. */
function suit(
  g: CanvasRenderingContext2D,
  which: string,
  x: number,
  y: number,
  s: number,
  flip = false,
): void {
  g.save();
  g.translate(x, y);
  g.scale(s / 10, s / 10);
  if (flip) g.rotate(Math.PI);
  g.beginPath();
  if (which === '♥') {
    g.moveTo(0, 4.6);
    g.bezierCurveTo(-1.5, 3, -5, 0.6, -5, -2);
    g.bezierCurveTo(-5, -4.4, -2, -5.4, 0, -2.6);
    g.bezierCurveTo(2, -5.4, 5, -4.4, 5, -2);
    g.bezierCurveTo(5, 0.6, 1.5, 3, 0, 4.6);
  } else if (which === '♦') {
    g.moveTo(0, -5);
    g.quadraticCurveTo(1.8, -2, 3.8, 0);
    g.quadraticCurveTo(1.8, 2, 0, 5);
    g.quadraticCurveTo(-1.8, 2, -3.8, 0);
    g.quadraticCurveTo(-1.8, -2, 0, -5);
  } else if (which === '♠') {
    g.moveTo(0, -5);
    g.bezierCurveTo(-1.5, -3, -5, -1, -5, 1.4);
    g.bezierCurveTo(-5, 3.6, -2.2, 4.2, -0.6, 2.4);
    g.lineTo(-1.6, 5);
    g.lineTo(1.6, 5);
    g.lineTo(0.6, 2.4);
    g.bezierCurveTo(2.2, 4.2, 5, 3.6, 5, 1.4);
    g.bezierCurveTo(5, -1, 1.5, -3, 0, -5);
  } else {
    for (const [cx, cy] of [
      [0, -2.6],
      [-2.6, 1],
      [2.6, 1],
    ] as const) {
      g.moveTo(cx + 2.3, cy);
      g.arc(cx, cy, 2.3, 0, Math.PI * 2);
    }
    g.moveTo(0.7, 0); // drawn the same way round as the circles, so the overlap stays filled
    g.lineTo(1.7, 5);
    g.lineTo(-1.7, 5);
    g.lineTo(-0.7, 0);
  }
  g.fill();
  g.restore();
}

/** Where the pips sit in the centre box for ranks 2-10, as fractions of the box (x, y). */
const L = 0.24;
const R = 0.76;
const C = 0.5;
const PIPS: Record<number, [number, number][]> = {
  2: [
    [C, 0.12],
    [C, 0.88],
  ],
  3: [
    [C, 0.12],
    [C, 0.5],
    [C, 0.88],
  ],
  4: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.88],
    [R, 0.88],
  ],
  5: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  6: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.5],
    [R, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  7: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.31],
    [L, 0.5],
    [R, 0.5],
    [L, 0.88],
    [R, 0.88],
  ],
  8: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.31],
    [L, 0.5],
    [R, 0.5],
    [C, 0.69],
    [L, 0.88],
    [R, 0.88],
  ],
  9: [
    [L, 0.12],
    [R, 0.12],
    [L, 0.37],
    [R, 0.37],
    [C, 0.5],
    [L, 0.63],
    [R, 0.63],
    [L, 0.88],
    [R, 0.88],
  ],
  10: [
    [L, 0.12],
    [R, 0.12],
    [C, 0.25],
    [L, 0.37],
    [R, 0.37],
    [L, 0.63],
    [R, 0.63],
    [C, 0.75],
    [L, 0.88],
    [R, 0.88],
  ],
};

/** Half a court card (J, Q or K) in the box's top half; the bottom half is the same turned round. */
function courtHalf(
  g: CanvasRenderingContext2D,
  rank: string,
  mark: string,
  ink: string,
  w: number,
  h: number,
  suitInk = ink,
): void {
  const cx = w / 2;
  const gold = '#e2b93b';
  const line = (fill: string, draw: () => void) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  g.lineWidth = 0.35;
  g.strokeStyle = INK_BLACK;
  // Robe: red and gold panels with black trim, from the shoulders down to the middle line.
  line(ink, () => g.rect(cx - 11, h * 0.62, 22, h * 0.38));
  line(gold, () => {
    g.moveTo(cx - 11, h * 0.62);
    g.lineTo(cx, h);
    g.lineTo(cx + 11, h * 0.62);
  });
  line(INK_BLACK, () => g.rect(cx - 1.2, h * 0.62, 2.4, h * 0.38));
  for (let i = 0; i < 5; i++) line(PAPER, () => g.arc(cx, h * 0.66 + i * 3.4, 0.6, 0, Math.PI * 2));
  // Collar.
  line(gold, () => g.ellipse(cx, h * 0.6, 8, 2.4, 0, 0, Math.PI * 2));
  // Hair falling to the shoulders.
  line(gold, () => g.ellipse(cx, h * 0.44, 8.2, 8.5, 0, 0, Math.PI * 2));
  // Face.
  line('#f6dcc0', () => g.ellipse(cx, h * 0.44, 5.6, 6.8, 0, 0, Math.PI * 2));
  g.fillStyle = INK_BLACK;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + side * 2.1, h * 0.41, 0.9, 0.55, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx + side * 2.1 - 1.2, h * 0.37, 2.4, 0.4); // brows
  }
  g.beginPath();
  g.moveTo(cx, h * 0.42);
  g.lineTo(cx - 0.7, h * 0.48);
  g.lineTo(cx + 0.3, h * 0.48);
  g.stroke();
  if (rank === 'K') {
    line(PAPER, () => {
      g.moveTo(cx - 3, h * 0.52);
      g.quadraticCurveTo(cx, h * 0.5, cx + 3, h * 0.52);
      g.quadraticCurveTo(cx, h * 0.55, cx - 3, h * 0.52);
    });
  } else {
    g.beginPath();
    g.moveTo(cx - 1.4, h * 0.52);
    g.quadraticCurveTo(cx, h * 0.535, cx + 1.4, h * 0.52);
    g.strokeStyle = INK_RED;
    g.stroke();
    g.strokeStyle = INK_BLACK;
  }
  // Headwear: a pointed crown for the K, a rounded one for the Q, a flat cap for the J.
  const top = h * 0.3;
  line(rank === 'J' ? ink : gold, () => {
    if (rank === 'K') {
      g.moveTo(cx - 7, top);
      for (let i = 0; i <= 4; i++) g.lineTo(cx - 7 + i * 3.5, i % 2 ? top - 7 : top - 3);
      g.lineTo(cx + 7, top);
    } else if (rank === 'Q') {
      g.moveTo(cx - 7, top);
      g.quadraticCurveTo(cx - 7, top - 7, cx, top - 6);
      g.quadraticCurveTo(cx + 7, top - 7, cx + 7, top);
    } else g.rect(cx - 7, top - 4.5, 14, 4.5);
  });
  line(rank === 'J' ? gold : ink, () => g.rect(cx - 7, top - 1.6, 14, 1.6));
  // The suit, small, in the box's corner.
  g.fillStyle = suitInk;
  suit(g, mark, 4.6, 5, 5);
}

/** Card art, drawn once per card and cached. */
export function cardTexture(card: Card | 'back'): THREE.CanvasTexture {
  const cached = cardTextures.get(card);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = W * RES;
  canvas.height = H * RES;
  const g = canvas.getContext('2d')!;
  g.scale(RES, RES);
  // Rounded corners: outside them stays transparent (the material cuts it away).
  g.beginPath();
  g.roundRect(0, 0, W, H, 3.5);
  g.fillStyle = PAPER;
  g.fill();
  g.clip();
  if (card === 'back') {
    sadu(g, 3.5, 3.5, W - 7, H - 7);
    g.lineWidth = 0.6;
    g.strokeStyle = GOLD;
    g.strokeRect(3.5, 3.5, W - 7, H - 7);
    g.fillStyle = PAPER;
    g.beginPath();
    g.arc(W / 2, H / 2, 12, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 1;
    g.stroke();
    star(g, W / 2, H / 2, 6.5);
  } else {
    const name = cardName(card);
    const rank = name.slice(0, -1);
    const mark = name.slice(-1);
    const ink = isRed(card) ? INK_RED : INK_BLACK;
    // Corner index: the rank big, the suit under it; the same upside down in the opposite corner.
    for (const flip of [false, true]) {
      g.save();
      if (flip) {
        g.translate(W, H);
        g.rotate(Math.PI);
      }
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.font = `600 ${rank.length > 1 ? 15 : 17}px Bahnschrift, "Arial Narrow", "Roboto Condensed", sans-serif`;
      g.fillText(rank, 8.5, 18.5, 14);
      suit(g, mark, 8.5, 26.5, 10);
      g.restore();
    }
    // The centre box: a thin black frame.
    const [bx, by, bw, bh] = [17, 15, W - 34, H - 30];
    g.lineWidth = 0.55;
    g.strokeStyle = INK_BLACK;
    g.strokeRect(bx, by, bw, bh);
    g.fillStyle = ink;
    if (rank === 'A') suit(g, mark, bx + bw / 2, by + bh / 2, 7);
    else if ('JQK'.includes(rank)) {
      for (const flip of [false, true]) {
        g.save();
        g.beginPath();
        g.rect(bx, by + (flip ? bh / 2 : 0), bw, bh / 2);
        g.clip();
        g.translate(flip ? bx + bw : bx, flip ? by + bh : by);
        if (flip) g.rotate(Math.PI);
        courtHalf(g, rank, mark, isRed(card) ? ink : '#2f4f86', bw, bh / 2, ink); // black courts wear blue
        g.restore();
      }
      g.lineWidth = 0.55;
      g.strokeRect(bx, by, bw, bh);
    } else
      for (const [px, py] of PIPS[Number(rank)] ?? [])
        suit(g, mark, bx + px * bw, by + py * bh, 8.5, py > 0.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cardTextures.set(card, tex);
  return tex;
}

/** A card's size in metres: real playing-card proportions. */
export const CARD_GEOMETRY = new THREE.PlaneGeometry(0.063, 0.088);

/** A card's material: the art with its rounded corners cut out. */
export const cardMaterial = (card: Card | 'back', doubleSided = true): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({
    map: cardTexture(card),
    alphaTest: 0.5,
    roughness: 1,
    envMapIntensity: 0, // matte paper: no room reflections or glare from above
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });

/** A fan of cards pivoting on one corner, like one held in a fist; faces +z (toward whoever holds
 * it). The first card leans left and the fan opens to the right, each card a little in front. */
function fan(cards: (Card | 'back')[]): THREE.Group {
  const group = new THREE.Group();
  const step = Math.min(0.24, 0.8 / Math.max(1, cards.length - 1));
  cards.forEach((card, i) => {
    const angle = 0.2 - i * step;
    const mesh = new THREE.Mesh(CARD_GEOMETRY, cardMaterial(card));
    mesh.rotation.z = angle;
    mesh.position.set(-Math.sin(angle) * 0.034, Math.cos(angle) * 0.034, i * 0.0015);
    mesh.userData = { card, index: i, baseY: mesh.position.y, baseZ: mesh.position.z };
    group.add(mesh);
  });
  return group;
}

/** Tea, sunflower seeds, chips and water on a brass tray. */
function snackTray(): THREE.Group {
  const tray = new THREE.Group();
  tray.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.19, 0.015, 24),
      new THREE.MeshStandardMaterial({ color: '#b8862f', metalness: 0.85, roughness: 0.35 }),
    ),
  );
  const at = (mesh: THREE.Object3D, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    tray.add(mesh);
  };
  // Istikana on a saucer.
  at(
    new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.006, 24), lambert('#e9dcc0')),
    -0.08,
    0.011,
    0.05,
  );
  at(istikana(), -0.08, 0.014, 0.05);
  // Bowls of seeds and chips.
  const bowl = (color: string, fill: string, x: number, z: number) => {
    at(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        lambert(color),
      ),
      x,
      0.055,
      z,
    );
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 8), lambert(fill)), x, 0.05, z);
  };
  bowl('#2f5d7a', '#3d3226', 0.07, 0.06); // sunflower seeds
  bowl('#e9dcc0', '#e3b341', 0.02, -0.09); // chips
  // Water bottle.
  at(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#9fd0e8', transparent: true, opacity: 0.6, roughness: 0.1 }),
    ),
    -0.11,
    0.09,
    -0.07,
  );
  at(
    new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6), lambert('#2a6fb0')),
    -0.11,
    0.18,
    -0.07,
  );
  return tray;
}

interface Seat {
  group: THREE.Group; // turned to face the table from seat s
  head: THREE.Group;
  hands: THREE.Group;
  cards: THREE.Group;
  right: THREE.Group; // the throwing hand
  reachAt: number; // when it last reached out to throw a card
  left: THREE.Group;
  gesture: { id: string; at: number } | null; // a taunt the hands are acting out
  shown: string; // what the fan currently shows, to rebuild only on change
  lift: number; // 0..1, how far the hand is held up to have a card burned
}

export interface PlayersView {
  hand: Card[];
  handSizes: number[];
  turn: number;
}

/**
 * Taunts acted out by the hands, `t` from 0 to 1 over the gesture. Offsets are in the hands'
 * own frame: x right, y up, z back toward the player (the head is up and behind the cards).
 */
function acted(s: Seat, t: number): void {
  if (t < 0 || t > 1) {
    s.gesture = null;
    return;
  }
  const env = Math.sin(t * Math.PI) ** 0.6; // in, hold, out
  const shake = Math.sin(t * Math.PI * 10);
  const { left, right } = s;
  switch (s.gesture!.id) {
    case 'laugh': // both hands shake with laughter
      left.position.y += shake * 0.012 * env;
      right.position.y -= shake * 0.012 * env;
      break;
    case 'yalla': // the right hand waves "come on" toward the table, again and again
      right.position.add(new THREE.Vector3(0.02, 0.06, -0.05).multiplyScalar(env));
      right.rotation.x -= (0.6 + Math.sin(t * Math.PI * 8) * 0.5) * env;
      break;
    case 'facepalm': // the right hand up to the face, and stays there a moment
      right.position.add(new THREE.Vector3(-0.08, 0.3, 0.22).multiplyScalar(env));
      right.rotation.x += 1.3 * env;
      break;
    case 'khalas': // both hands sweep apart: done, finished
      left.position.x -= 0.09 * env;
      right.position.x += 0.09 * env;
      left.rotation.z = 0.5 * env;
      right.rotation.z = -0.5 * env;
      break;
    case 'clap': {
      // hands meet in front, three times
      const meet = env * (0.5 + 0.5 * Math.cos(t * Math.PI * 6));
      left.position.add(new THREE.Vector3(0.075 * meet, 0.08 * env, -0.04 * env));
      right.position.add(new THREE.Vector3(-0.075 * meet, 0.08 * env, -0.04 * env));
      left.rotation.y = -1.2 * env;
      right.rotation.y = 1.2 * env;
      break;
    }
    case 'fire': // a fist pump
      right.position.y += (0.14 + Math.abs(shake) * 0.04) * env;
      right.rotation.x += 0.4 * env;
      break;
  }
}

export class Players {
  readonly group = new THREE.Group();
  private seats: Seat[] = [];
  private me = 0;
  private selected: Card | null = null;
  private hovered: Card | null = null;
  /** How far your own cards sit below their place (while the phone menu is up). */
  ownDrop = 0;
  /** 0..1: your card hand resting low (0) or raised to choose a card (1). */
  ownUp = 0;
  private topView = false;
  /** Autoplay is on: your cards turn grey. */
  grey = false;
  /** The seat holding its cards up to have one burned (red 10 or red Q), or null. */
  raised: number | null = null;
  /** The seat the raised hand is shown to (whoever played the red card). */
  raisedFor = 0;
  /** The raised card under the mouse (red Q pick), by its index in the hand. */
  hoveredVictim: number | null = null;

  /** Your own hands ride on the camera, so your cards stay at the bottom of the view in every camera mode. */
  constructor(private camera: THREE.Camera) {
    for (let s = 0; s < 4; s++) {
      const group = new THREE.Group();
      group.rotation.y = (s * Math.PI) / 2;
      const look = LOOKS[s]!;
      const h = head(look);
      h.position.set(0, 0.92, SEAT_RADIUS);
      const hands = new THREE.Group();
      const held = cardHand(look.skin);
      const left = new THREE.Group(); // moved by throws and taunts; the cards ride in its fist
      left.add(held.group);
      const right = hand(look.skin, false);
      right.position.set(0.09, -0.02, 0.01);
      const cards = held.anchor;
      hands.add(left, right);
      const tray = snackTray();
      tray.position.set(0.62, 0.008, SEAT_RADIUS - 0.05);
      group.add(h, hands, tray);
      this.group.add(group);
      this.seats.push({
        group,
        head: h,
        hands,
        cards,
        right,
        left,
        reachAt: -1e9,
        gesture: null,
        shown: '',
        lift: 0,
      });
    }
    this.setSeat(0);
  }

  /** Which seat is you: your own head is hidden and your hands move onto the camera. */
  setSeat(seat: number): void {
    this.me = seat;
    this.seats.forEach((s, i) => {
      s.head.visible = i !== seat;
      s.right.visible = i !== seat; // you hold your cards in one hand; a played card floats to the middle
      if (i === seat) {
        s.hands.scale.setScalar(OWN_SCALE);
        s.hands.rotation.order = 'XYZ';
      } else {
        s.group.add(s.hands);
        s.hands.position.set(0, OTHER_Y, SEAT_RADIUS - 0.3);
        s.hands.scale.setScalar(1);
        s.hands.rotation.set(-0.35, 0, 0); // cards tilted toward their owner
      }
    });
  }

  /** Top-down camera (your hand stays at your seat) or seated (it follows your view). */
  setTopView(top: boolean): void {
    this.topView = top;
    this.setSeat(this.me);
  }

  /** Show everyone's cards: yours face up, the others face down. */
  setCards(view: PlayersView): void {
    this.seats.forEach((s, i) => {
      const cards: (Card | 'back')[] =
        i === this.me ? view.hand : Array<'back'>(view.handSizes[i] ?? 0).fill('back');
      const key = cards.join(',');
      if (key === s.shown) return;
      s.shown = key;
      s.cards.clear();
      const f = fan(cards); // faces +z, toward the owner
      s.cards.add(f);
    });
    this.select(this.selected);
  }

  /** A player's head (for placing speech bubbles). */
  headOf(seat: number): THREE.Object3D {
    return this.seats[seat]!.head;
  }

  /** Your card meshes, for clicking. Each has `userData.card`. */
  ownCards(): THREE.Object3D[] {
    return this.seats[this.me]!.cards.children[0]?.children ?? [];
  }

  /** The raised hand's card meshes, for a red Q pick. Each has `userData.index`. */
  victimCards(): THREE.Object3D[] {
    if (this.raised === null || this.raised === this.me) return [];
    return this.seats[this.raised]!.cards.children[0]?.children ?? [];
  }

  /** The chosen card stays popped out of the fan (or none). */
  select(card: Card | null): void {
    this.selected = card;
  }

  /** The card under the mouse pops out and glows. */
  hover(card: Card | null): void {
    this.hovered = card;
  }

  /** The player's right hand reaches out to throw a card; returns where the card leaves from. */
  reach(seat: number, now = performance.now()): THREE.Vector3 {
    const s = this.seats[seat]!;
    s.reachAt = now;
    return s.cards.getWorldPosition(new THREE.Vector3());
  }

  /** Act out a taunt with the hands (ids from domain/taunts). */
  gesture(seat: number, id: string, now = performance.now()): void {
    this.seats[seat]!.gesture = { id, at: now };
  }

  private ownPos = new THREE.Vector3();
  private ownQ = new THREE.Quaternion();
  private seatQ = new THREE.Quaternion();

  /** Glide your hand toward its pose: in camera space while seated, at the seat when looking down. */
  private placeOwn(s: Seat, bob: number): void {
    if (this.topView) {
      this.ownPos.copy(REST.pos);
      this.ownQ.copy(REST.q);
    } else {
      this.camera.updateMatrixWorld();
      this.ownPos.lerpVectors(HELD.down.pos, HELD.up.pos, this.ownUp);
      this.ownPos.y += bob * 0.3 - this.ownDrop;
      this.ownPos.applyMatrix4(this.camera.matrixWorld);
      s.group.worldToLocal(this.ownPos);
      this.ownQ.slerpQuaternions(HELD.down.q, HELD.up.q, this.ownUp);
      this.ownQ.premultiply(this.camera.getWorldQuaternion(this.seatQ));
      this.ownQ.premultiply(s.group.getWorldQuaternion(this.seatQ).invert());
    }
    s.hands.position.lerp(this.ownPos, 0.25);
    s.hands.quaternion.slerp(this.ownQ, 0.25);
  }

  update(time: number, turn: number | null): void {
    for (const s of this.seats) {
      // A throw: the right hand sweeps toward the table and back, a quick ease out and in.
      const t = (time - s.reachAt) / (CARD_MS * 1.5);
      const k = t >= 0 && t <= 1 ? Math.sin(t * Math.PI) ** 2 : 0;
      s.right.position.set(0.09 - 0.05 * k, -0.02 - 0.03 * k, 0.01 - 0.2 * k);
      s.right.rotation.set(-0.7 * k, 0, 0);
      s.left.position.set(-0.07, -0.03, 0.01);
      s.left.rotation.set(0, 0, 0);
      if (s.gesture) acted(s, (time - s.gesture.at) / GESTURE_MS);
    }
    // Hovered and chosen cards slide up, forward and a little bigger, with a warm glow.
    for (const mesh of this.ownCards() as THREE.Mesh[]) {
      const card = mesh.userData.card as Card;
      const up = card === this.selected || card === this.hovered ? 1 : 0;
      const pop = (mesh.userData.pop = THREE.MathUtils.lerp(mesh.userData.pop ?? 0, up, 0.25));
      mesh.position.y = mesh.userData.baseY + pop * 0.035;
      mesh.position.z = mesh.userData.baseZ + pop * 0.02;
      mesh.scale.setScalar(1 + pop * 0.12);
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.emissive.setRGB(0.35, 0.22, 0.05).multiplyScalar(pop);
      material.color.setScalar(this.grey ? 0.45 : 1);
    }
    // The raised hand: the card under the mouse slides up and glows.
    for (const mesh of this.victimCards() as THREE.Mesh[]) {
      const up = mesh.userData.index === this.hoveredVictim ? 1 : 0;
      const pop = (mesh.userData.pop = THREE.MathUtils.lerp(mesh.userData.pop ?? 0, up, 0.25));
      mesh.position.y = mesh.userData.baseY + pop * 0.03;
      (mesh.material as THREE.MeshStandardMaterial).emissive.setRGB(0.35, 0.22, 0.05).multiplyScalar(pop);
    }
    this.seats.forEach((s, i) => {
      const bob = Math.sin(time / 900 + i * 1.3) * 0.006;
      s.head.position.y = 0.92 + bob;
      s.head.lookAt(0, 0.4, 0); // everyone watches the board
      s.head.rotateY(Math.PI); // our heads are built facing -z; lookAt points +z
      if (i === this.me) return this.placeOwn(s, bob);
      s.hands.position.y = OTHER_Y + bob + (turn === i ? 0.03 : 0);
      // Holding the cards up (backs out) toward the middle so a red Q can pick one.
      s.lift = THREE.MathUtils.lerp(s.lift, i === this.raised ? 1 : 0, 0.08);
      s.hands.position.y += s.lift * 0.2;
      s.hands.position.z = SEAT_RADIUS - 0.3 - s.lift * 0.3;
      s.hands.rotation.x = -0.35 + s.lift * 0.45;
      s.hands.scale.setScalar(1 + s.lift * 0.5);
      // Turn the fan's backs toward the player picking: their seat, seen from this seat.
      const r = (((this.raisedFor - i) % 4) + 4) % 4;
      const [bx, bz] = [Math.sin((r * Math.PI) / 2) * SEAT_RADIUS, Math.cos((r * Math.PI) / 2) * SEAT_RADIUS];
      const yaw = Math.atan2(-(bx - 0), -(bz - s.hands.position.z));
      s.hands.rotation.order = 'YXZ';
      s.hands.rotation.y = i === this.raised ? yaw * s.lift : 0;
    });
  }
}
