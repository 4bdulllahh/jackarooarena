// The majlis: a warm sitting room with floor cushions along the walls, a big carpet, a low round
// table in the middle, a brass chandelier and a lantern in every corner. All geometry is made here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Preset } from './quality';
import { blobTexture, brass, carpet, frieze, plaster, sadu, wood } from './textures';

export const ROOM = 7; // the room is 7 x 7 m
const HEIGHT = 3.2;
export const TABLE_HEIGHT = 0.34;
export const TABLE_RADIUS = 0.8;

/** A matte textured surface; the texture doubles as a bump map so plaster, wood and weave have relief. */
const lambert = (map: THREE.Texture, color = '#ffffff', bump = 0) =>
  new THREE.MeshStandardMaterial({ map, color, roughness: 0.9, bumpMap: bump ? map : null, bumpScale: bump });
const metal = () => new THREE.MeshStandardMaterial({ map: brass(), metalness: 0.85, roughness: 0.35 });
/** Brighter than white, so the bloom pass makes it glow. */
const glowing = (color: string, power: number) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

function repeat(tex: THREE.Texture, x: number, y: number) {
  tex.repeat.set(x, y);
  return tex;
}

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A box with rounded edges, for anything soft (cushions). */
function soft(
  w: number,
  h: number,
  d: number,
  r: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A pointed arch outline (rectangle with an ogee-ish top), used for the wall niches. */
function archShape(width: number, height: number, y0 = 0): THREE.Shape {
  const w = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w, y0);
  shape.lineTo(-w, y0 + height - w);
  shape.quadraticCurveTo(-w, y0 + height - w * 0.2, 0, y0 + height);
  shape.quadraticCurveTo(w, y0 + height - w * 0.2, w, y0 + height - w);
  shape.lineTo(w, y0);
  shape.lineTo(-w, y0);
  return shape;
}

function walls(group: THREE.Group) {
  const wallMat = lambert(repeat(plaster(), 6, 3), '#ffffff', 1);
  const frameMat = lambert(repeat(plaster(), 1, 1), '#c9a273', 1);
  const nicheMat = lambert(repeat(plaster(), 1, 1), '#6e4c2e', 1);
  const friezeMat = lambert(repeat(frieze(), 14, 1), '#ffffff', 0.5);
  const skirting = lambert(wood('#3a2010', 11), '#ffffff', 0.5);
  const half = ROOM / 2;

  // A raised carved frame around each niche, with the recess set back behind it.
  const frame = archShape(1.15, 1.9);
  frame.holes.push(archShape(0.95, 1.75, 0.05));
  const frameGeometry = new THREE.ExtrudeGeometry(frame, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 24,
  });
  const nicheGeometry = new THREE.ShapeGeometry(archShape(0.97, 1.76, 0.04), 24);

  for (let side = 0; side < 4; side++) {
    const wall = new THREE.Group();
    wall.rotation.y = (side * Math.PI) / 2;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(ROOM + 0.4, HEIGHT + 0.4), wallMat);
    plane.position.set(0, HEIGHT / 2, -half);
    wall.add(plane);

    const band = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, 0.32), friezeMat);
    band.position.set(0, HEIGHT - 0.45, -half + 0.01);
    wall.add(band, box(ROOM, 0.12, 0.03, skirting, 0, 0.06, -half + 0.015));

    for (const x of [-2.2, 0, 2.2]) {
      const outer = new THREE.Mesh(frameGeometry, frameMat);
      outer.position.set(x, 0.75, -half + 0.005);
      const inner = new THREE.Mesh(nicheGeometry, nicheMat);
      inner.position.set(x, 0.75, -half + 0.004);
      wall.add(outer, inner);
    }
    group.add(wall);
  }

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM, ROOM),
    lambert(repeat(wood('#4a2b16', 5), 4, 4), '#ffffff', 0.6),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HEIGHT;
  group.add(ceiling);
  const beam = lambert(wood('#3a2010', 6), '#ffffff', 0.6);
  for (const x of [-2.4, -0.8, 0.8, 2.4]) group.add(box(0.18, 0.16, ROOM, beam, x, HEIGHT - 0.08, 0));
}

function floor(group: THREE.Group) {
  const tiles = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM, ROOM),
    lambert(repeat(plaster(), 10, 10), '#9c7a58', 1),
  );
  tiles.rotation.x = -Math.PI / 2;
  group.add(tiles);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), lambert(carpet(), '#ffffff', 0.6));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.005;
  // A soft contact shadow under the low table, so it sits on the carpet.
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 32),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.008;
  group.add(rug, shade);
}

/** Majlis seating: a long floor cushion and back cushions along every wall, with arm bolsters. */
function seating(group: THREE.Group) {
  const seat = lambert(repeat(sadu(3), 6, 1), '#ffffff', 0.6);
  const back = lambert(repeat(sadu(4), 6, 1), '#ffffff', 0.6);
  const bolster = lambert(sadu(7), '#ffffff', 0.6);
  const bolsterGeometry = new THREE.CapsuleGeometry(0.11, 0.3, 6, 16).rotateX(Math.PI / 2);
  const half = ROOM / 2;
  for (let side = 0; side < 4; side++) {
    const run = new THREE.Group();
    run.rotation.y = (side * Math.PI) / 2;
    run.add(soft(ROOM - 1.4, 0.16, 0.75, 0.05, seat, 0, 0.08, -half + 0.45));
    run.add(soft(ROOM - 1.4, 0.5, 0.2, 0.07, back, 0, 0.4, -half + 0.12));
    for (const x of [-2.4, -0.8, 0.8, 2.4]) {
      const arm = new THREE.Mesh(bolsterGeometry, bolster);
      arm.position.set(x, 0.27, -half + 0.5);
      run.add(arm);
    }
    group.add(run);
  }
}

/** How far each player's floor cushion sits from the table's centre, and its top. */
export const CUSHION_R = 1.25;
export const CUSHION_TOP = 0.12;

/** The low round table everyone sits around (a turned top and legs), plus the 4 floor cushions. */
function table(group: THREE.Group) {
  const top = lambert(wood('#7a4522', 8), '#ffffff', 0.5);
  top.roughness = 0.55; // polished
  const R = TABLE_RADIUS;
  const edge = [
    [0, 0],
    [R - 0.06, 0],
    [R - 0.015, 0.008],
    [R, 0.025],
    [R - 0.004, 0.042],
    [R - 0.02, 0.05],
    [0, 0.05],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const tableTop = new THREE.Mesh(new THREE.LatheGeometry(edge, 72), top);
  tableTop.position.y = TABLE_HEIGHT - 0.05;
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.06, R - 0.1, 0.08, 72, 1, true), top);
  apron.position.y = TABLE_HEIGHT - 0.09;
  group.add(tableTop, apron);

  const legHeight = TABLE_HEIGHT - 0.1;
  const turned = [
    [0.028, 0],
    [0.034, 0.02],
    [0.022, 0.06],
    [0.03, 0.12],
    [0.022, 0.18],
    [0.036, 0.2],
    [0.036, legHeight],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const legGeometry = new THREE.LatheGeometry(turned, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(legGeometry, top);
    leg.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
    group.add(leg);
  }
  const cushion = lambert(sadu(9), '#ffffff', 0.6);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const c = soft(0.75, 0.12, 0.75, 0.05, cushion, Math.sin(a) * CUSHION_R, 0.06, Math.cos(a) * CUSHION_R);
    c.rotation.y = a;
    group.add(c);
  }
}

/** Brass chandelier with curved arms and candle flames. Returns the flames so they can flicker. */
function chandelier(parent: THREE.Group): THREE.Mesh[] {
  const group = new THREE.Group();
  group.userData.noShadow = true; // it hangs around the light, so it must not block it
  parent.add(group);
  const brassy = metal();
  const glow = glowing('#ffd38a', 4);
  const top = HEIGHT;
  const hang = 2.25;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, top - hang - 0.1, 8), brassy);
  chain.position.y = (top + hang + 0.1) / 2;
  group.add(chain);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), brassy);
  body.position.y = hang;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 16), brassy);
  finial.rotation.x = Math.PI;
  finial.position.y = hang - 0.25;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), brassy);
  knob.position.y = hang - 0.38;
  group.add(body, finial, knob);

  const candleGeometry = new THREE.CylinderGeometry(0.02, 0.022, 0.1, 12);
  const panGeometry = new THREE.CylinderGeometry(0.045, 0.03, 0.015, 16);
  const flameGeometry = new THREE.SphereGeometry(0.022, 10, 8).scale(1, 1.8, 1);
  const wax = new THREE.MeshStandardMaterial({ color: '#f2e6cf', roughness: 0.6 });
  const flames: THREE.Mesh[] = [];
  for (const [radius, y, count] of [
    [0.55, hang - 0.05, 8],
    [0.32, hang + 0.22, 6],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.014, 8, 64), brassy);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      // An S-shaped arm from the body out and up to the candle.
      const curve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(0, hang - 0.04, 0),
        new THREE.Vector3(x * 0.4, hang - 0.2, z * 0.4),
        new THREE.Vector3(x * 0.9, y - 0.12, z * 0.9),
        new THREE.Vector3(x, y, z),
      );
      const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.009, 6), brassy);
      const pan = new THREE.Mesh(panGeometry, brassy);
      pan.position.set(x, y + 0.005, z);
      const candle = new THREE.Mesh(candleGeometry, wax);
      candle.position.set(x, y + 0.06, z);
      const flame = new THREE.Mesh(flameGeometry, glow);
      flame.position.set(x, y + 0.14, z);
      group.add(arm, pan, candle, flame);
      flames.push(flame);
    }
  }
  return flames;
}

export interface Majlis {
  group: THREE.Group;
  /** `dim` 0..1 lowers the room lights during a match; the table spot stays. */
  update(time: number, dim?: number): void;
  /** Graphics setting changed: real shadows and lantern lights on or off. */
  setPreset(preset: Preset): void;
}

/** A brass floor lantern with glowing amber panes, in each corner. Returns their lights (off on Low). */
function lanterns(group: THREE.Group): THREE.PointLight[] {
  const frame = metal();
  const pane = glowing('#ffb45a', 4);
  const lights: THREE.PointLight[] = [];
  const corner = ROOM / 2 - 0.35;
  for (const [x, z] of [
    [corner, corner],
    [-corner, corner],
    [corner, -corner],
    [-corner, -corner],
  ] as const) {
    const lantern = new THREE.Group();
    lantern.position.set(x, 0, z);
    lantern.rotation.y = Math.PI / 4;
    lantern.add(box(0.26, 0.04, 0.26, frame, 0, 0.02, 0));
    lantern.add(box(0.18, 0.3, 0.18, pane, 0, 0.19, 0));
    for (const [px, pz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const)
      lantern.add(box(0.025, 0.34, 0.025, frame, px * 0.1, 0.19, pz * 0.1));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.14, 4), frame);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.42;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12), frame);
    ring.position.y = 0.52;
    lantern.add(cap, ring);
    const light = new THREE.PointLight('#ff9a40', 1.6, 3.5, 2);
    light.position.y = 0.25;
    lantern.add(light);
    lights.push(light);
    group.add(lantern);
  }
  return lights;
}

const lathe = (points: number[][], material: THREE.Material, segments = 32) =>
  new THREE.Mesh(
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      segments,
    ),
    material,
  );

/** A mashrabiya: a carved wooden lattice of eight-point stars, with warm light coming through. */
function latticeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#5a3418';
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'destination-out'; // the holes
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const cx = x * 64 + 32;
      const cy = y * 64 + 32;
      for (const turn of [0, Math.PI / 4]) {
        g.save();
        g.translate(cx, cy);
        g.rotate(turn);
        g.fillRect(-15, -15, 30, 30);
        g.restore();
      }
    }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = '#5a3418';
  g.lineWidth = 3;
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      g.beginPath();
      g.arc(x * 64 + 32, y * 64 + 32, 9, 0, Math.PI * 2);
      g.stroke();
    }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2); // stars about a hand wide
  tex.anisotropy = 4;
  return tex;
}

/** A brass dallah coffee pot: flared foot, round belly, tall neck, pointed lid, beak spout and handle. */
function dallah(material: THREE.Material): THREE.Group {
  const pot = new THREE.Group();
  pot.add(
    lathe(
      [
        [0, 0],
        [0.07, 0],
        [0.065, 0.012],
        [0.05, 0.03],
        [0.075, 0.07],
        [0.07, 0.11],
        [0.04, 0.14],
        [0.03, 0.2],
        [0.042, 0.215],
        [0.045, 0.225],
        [0.03, 0.25],
        [0.008, 0.29],
        [0.012, 0.3],
        [0, 0.31],
      ],
      material,
    ),
  );
  const spout = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, 0.09, 0),
        new THREE.Vector3(0.11, 0.16, 0),
        new THREE.Vector3(0.13, 0.24, 0),
        new THREE.Vector3(0.17, 0.27, 0),
      ]),
      16,
      0.009,
      10,
    ),
    material,
  );
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 8, 24, Math.PI * 1.1), material);
  handle.rotation.z = Math.PI / 2 + 0.2;
  handle.position.set(-0.05, 0.15, 0);
  pot.add(spout, handle);
  return pot;
}

/** Coffee in one front corner, incense in the other, and brass vases in the side niches. */
function props(group: THREE.Group) {
  const brassMat = metal();
  const porcelain = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.25 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.9, roughness: 0.3 });
  const half = ROOM / 2;

  // Coffee: a round brass tray with a dallah and small finjan cups.
  const coffee = new THREE.Group();
  coffee.add(
    lathe(
      [
        [0, 0],
        [0.3, 0],
        [0.32, 0.025],
        [0.31, 0.03],
        [0, 0.012],
      ],
      brassMat,
      48,
    ),
  );
  const pot = dallah(brassMat);
  pot.position.set(-0.06, 0.012, 0.02);
  pot.rotation.y = -0.6;
  coffee.add(pot);
  for (let i = 0; i < 4; i++) {
    const cup = lathe(
      [
        [0, 0],
        [0.016, 0],
        [0.02, 0.006],
        [0.027, 0.032],
        [0.025, 0.032],
        [0.004, 0.006],
      ],
      porcelain,
      20,
    );
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0015, 6, 20), gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.032;
    cup.add(rim);
    const a = 0.4 + i * 0.5;
    cup.position.set(Math.cos(a) * 0.19, 0.012, Math.sin(a) * 0.19);
    coffee.add(cup);
  }
  coffee.position.set(1.9, 0, -1.9);
  group.add(coffee);

  // Incense: a wooden mabkhara with brass trim and a glowing coal on top.
  const burner = new THREE.Group();
  const darkWood = new THREE.MeshStandardMaterial({ map: wood('#3a1e0e', 8), roughness: 0.6 });
  burner.add(
    lathe(
      [
        [0, 0],
        [0.11, 0],
        [0.11, 0.03],
        [0.06, 0.06],
        [0.05, 0.16],
        [0.09, 0.2],
        [0.1, 0.24],
        [0, 0.24],
      ],
      darkWood,
    ),
  );
  for (const y of [0.03, 0.2]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(y < 0.1 ? 0.1 : 0.095, 0.006, 8, 32), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    burner.add(band);
  }
  const coal = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10), glowing('#ff6a2a', 1.6));
  coal.scale.y = 0.5;
  coal.position.y = 0.245;
  burner.add(coal);
  burner.position.set(-1.9, 0, -1.9);
  group.add(burner);

  // The centre niche of every wall becomes a lit mashrabiya window; the side niches hold brass vases.
  const lattice = new THREE.MeshStandardMaterial({ map: latticeTexture(), alphaTest: 0.5, roughness: 0.7 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb25e').multiplyScalar(1.3) });
  const nicheShape = new THREE.ShapeGeometry(archShape(0.97, 1.76, 0.04), 24);
  for (let side = 0; side < 4; side++) {
    const wall = new THREE.Group();
    wall.rotation.y = (side * Math.PI) / 2;
    const light = new THREE.Mesh(nicheShape, glow);
    light.position.set(0, 0.75, -half + 0.006);
    const screen = new THREE.Mesh(nicheShape, lattice);
    screen.position.set(0, 0.75, -half + 0.03);
    wall.add(light, screen);
    for (const x of [-2.2, 2.2]) {
      const vase = lathe(
        [
          [0, 0],
          [0.06, 0],
          [0.09, 0.08],
          [0.08, 0.16],
          [0.035, 0.24],
          [0.03, 0.3],
          [0.05, 0.34],
          [0, 0.33],
        ],
        brassMat,
      );
      vase.position.set(x, 0.79, -half + 0.12);
      wall.add(vase);
    }
    group.add(wall);
  }
}

export function buildMajlis(preset: Preset): Majlis {
  const group = new THREE.Group();
  walls(group);
  floor(group);
  seating(group);
  table(group);
  props(group);
  const bulbs = chandelier(group);
  const glows = lanterns(group);

  // A low warm fill, the chandelier lighting the room, and a spotlight from the chandelier onto
  // the table: the brightest place in the room, and the only light that casts real shadows.
  const fill = new THREE.HemisphereLight('#ffe0b0', '#5a3018', 0.9);
  const lamp = new THREE.PointLight('#ffc070', 3, 9, 1.4);
  lamp.position.set(0, 2.1, 0);
  const spot = new THREE.SpotLight('#ffd49a', 4, 5, 0.78, 0.8, 1.6);
  spot.position.set(0, 1.95, 0);
  spot.target.position.set(0, TABLE_HEIGHT, 0);
  spot.shadow.camera.near = 0.5;
  spot.shadow.camera.far = 3;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.01;
  group.add(fill, lamp, spot, spot.target);
  const setPreset = (p: Preset) => {
    spot.castShadow = p.shadows > 0;
    if (p.shadows && spot.shadow.mapSize.x !== p.shadows) {
      spot.shadow.mapSize.setScalar(p.shadows);
      spot.shadow.map?.dispose();
      spot.shadow.map = null; // made again at the new size
    }
    glows.forEach((l) => (l.visible = p.shadows > 0)); // Low: the lanterns glow without lighting the room
  };
  setPreset(preset);

  return {
    group,
    setPreset,
    update(time, dim = 0) {
      const flicker = 1 + Math.sin(time * 0.011) * 0.03 + Math.sin(time * 0.037) * 0.02;
      fill.intensity = 0.9 * (1 - 0.5 * dim);
      lamp.intensity = 3 * flicker * (1 - 0.6 * dim);
      spot.intensity = 4 * flicker;
      glows.forEach(
        (l, i) => (l.intensity = 1.6 * (1 - 0.5 * dim) * (1 + Math.sin(time * 0.013 + i * 2.1) * 0.08)),
      );
      bulbs.forEach((b, i) => b.scale.setScalar(1 + Math.sin(time * 0.02 + i * 1.7) * 0.08));
    },
  };
}

/**
 * Real shadows: solid lit meshes cast and receive them, glowing and see-through ones don't, and
 * nothing under a `userData.noShadow` group casts.
 */
export function setShadows(root: THREE.Object3D, cast = true): void {
  const casts = cast && !root.userData.noShadow;
  const mesh = root as THREE.Mesh;
  if (mesh.isMesh) {
    const material = mesh.material as THREE.Material;
    const solid = !material.transparent && !(material instanceof THREE.MeshBasicMaterial);
    mesh.castShadow = casts && solid;
    mesh.receiveShadow = solid;
  }
  for (const child of root.children) setShadows(child, casts);
}
