// Hands and the tea glass for the phone menu (the phone holds them until it is replaced by the
// centre window). The players themselves have no heads or hands since the 2026-12-03 redesign.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const SKINS = ['#c68a5e', '#a8714a', '#d39b70', '#8f5c3a'];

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
