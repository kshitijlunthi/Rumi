import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Fog, type Group, LatheGeometry, MathUtils, PlaneGeometry, RingGeometry, ShaderMaterial, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, CircleGeometry, BoxGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GARDEN_PASSAGES } from '../content/reflections';
import { HAS_SERVER } from '../lib/host';
import { pickOther, rng } from '../lib/random';
import { signals } from '../state/signals';
import { useStore } from '../state/store';
import { Butterflies, DriftingPetals, Glow, Motes, Mountains, Sky, Water, useDisposable } from '../three/atmosphere';
import { Flames, Repeat, archPanel, archTrim } from '../three/architecture';
import { type FlowerUniforms, Flowers, type Plant, headOf } from '../three/botany/Flowers';
import { SHAPE, type Species } from '../three/botany/geometry';
import { Grass } from '../three/botany/Grass';
import { useDrag, useShot } from '../three/camera';
import { type Target, usePick } from '../three/pick';
import { applySky, shared } from '../three/shared';
import { focus } from '../three/Stage';
import { girih } from '../three/textures';

/* A chahar bagh: four beds divided by water, with a pool at the crossing and a pavilion at the far end. */
const HALF = 23;
const POOL = 3.4;
const CHANNEL = 0.75;
const PATH = 2.5;

const PALETTE: Record<string, string[]> = {
  rose: ['#e9a5bd', '#f0bccd', '#d9809f', '#f7dbe0'],
  peony: ['#f3cdd9', '#e6a9c4', '#fbeee9'],
  lily: ['#fbf6ec', '#fdf3f1'],
  marigold: ['#e9b85f', '#dca24a', '#f0cd84'],
  anemone: ['#b9a4dc', '#9c82cc', '#d5c5ee'],
  lavender: ['#9f86d4', '#8a70c6', '#b9a4dc'],
  tulip: ['#e58aa2', '#c9a4d8', '#f2b79c'],
  lotus: ['#fbe4ec', '#f3c1d3', '#fdf3ea'],
};

interface Bed {
  species: Species;
  plants: Plant[];
  detail: 'hero' | 'mid';
}

function plantBeds(density: number): Bed[] {
  const beds: Bed[] = [];
  const kinds: [Species, number, [number, number], number][] = [
    ['rose', 78, [0.42, 0.66], 1],
    ['peony', 36, [0.45, 0.68], 2],
    ['lily', 52, [0.4, 0.6], 3],
    ['marigold', 74, [0.4, 0.62], 4],
    ['anemone', 64, [0.38, 0.6], 5],
    ['lavender', 190, [0.55, 0.85], 6],
    ['tulip', 66, [0.42, 0.62], 7],
  ];
  for (const [species, count, scale, seed] of kinds) {
    const r = rng(seed * 101);
    const drifts = Array.from({ length: Math.ceil(count / 8) }, () => [r.pick([-1, 1]) * r.range(PATH + 1.4, HALF - 4), r.pick([-1, 1]) * r.range(PATH + 1.4, HALF - 4)] as const);
    const plants: Plant[] = [];
    for (let guard = 0; plants.length < count * density && guard < count * 9; guard++) {
      const [cx, cz] = r.pick(drifts);
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * 3.1;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      const clear = Math.abs(x) > PATH + 0.35 && Math.abs(z) > PATH + 0.35 && Math.hypot(x, z) > POOL + 2.7;
      if (!clear || Math.abs(x) > HALF - 2.5 || Math.abs(z) > HALF - 2.5 || (z < -15 && Math.abs(x) < 8)) continue;
      // Heads turn a little towards the nearest path, where people walk.
      const inward = Math.atan2(-x, -z);
      plants.push({ x, y: -0.03, z, scale: r.range(...scale), yaw: inward + r.range(-1, 1), tilt: r.range(0.2, 0.8), tint: r.pick(PALETTE[species]!), seed: r() });
    }
    beds.push({ species, plants, detail: 'mid' });
  }
  const r = rng(808);
  const giants: [Species, number, number, number, number][] = [
    ['rose', 6.6, 11.5, 1.35, 0.9], ['anemone', -6.9, 12.8, 1.5, 0.95], ['lily', -10.6, 7.4, 1.6, 0.7], ['peony', 10.8, 6.6, 1.65, 0.85],
    ['rose', -7.4, -7.9, 1.35, 0.9], ['marigold', 7.6, -7.4, 1.45, 0.85], ['peony', -13.4, -12, 1.9, 0.8], ['anemone', 13.6, -11.6, 1.8, 0.95],
    ['tulip', 15.5, 14, 2, 0.2], ['tulip', -15.2, 15.4, 2.1, 0.2],
  ];
  for (const [species, x, z, scale, tilt] of giants) {
    let bed = beds.find((b) => b.species === species && b.detail === 'hero');
    if (!bed) beds.push((bed = { species, plants: [], detail: 'hero' }));
    bed.plants.push({ x, y: -0.1, z, scale, yaw: Math.atan2(-x, 6 - z), tilt, tint: PALETTE[species]![0]!, seed: r() });
  }
  const lotus: Plant[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = 1.5 + (i % 3) * 0.62;
    lotus.push({ x: Math.cos(a) * d, y: 0.27, z: Math.sin(a) * d, scale: r.range(0.3, 0.46), yaw: a, tilt: 0.08, tint: r.pick(PALETTE.lotus!), seed: r() });
  }
  for (let i = 0; i < 18; i++) {
    const along = r.range(5.5, HALF - 3) * r.pick([-1, 1]);
    const side = r.range(-0.4, 0.4);
    const x = i % 2 ? along : side;
    const z = i % 2 ? side : along;
    if (z < -14) continue;
    lotus.push({ x, y: -0.09, z, scale: r.range(0.17, 0.27), yaw: r() * 6, tilt: 0.1, tint: r.pick(PALETTE.lotus!), seed: r() });
  }
  beds.push({ species: 'lotus', plants: lotus, detail: 'mid' });
  return beds;
}

/** A quieter flower than the rest. */
const STILL: Plant = { x: -6.1, y: -0.03, z: -5.2, scale: 0.5, yaw: 0.75, tilt: 0.72, tint: '#f3cfb2', seed: 0.37 };

/** Trunk and boughs, with the places where blossom grows. */
function growTree(seed: number) {
  const r = rng(seed);
  const parts: BufferGeometry[] = [];
  const tips: Vector3[] = [];
  const branch = (from: Vector3, dir: Vector3, length: number, radius: number, depth: number) => {
    const mid = from.clone().addScaledVector(dir, length * 0.5).add(new Vector3(r.range(-0.12, 0.12), r.range(0, 0.12), r.range(-0.12, 0.12)).multiplyScalar(length));
    const end = from.clone().addScaledVector(dir, length);
    parts.push(new TubeGeometry(new CatmullRomCurve3([from, mid, end]), depth ? 4 : 7, radius, depth ? 5 : 8));
    if (depth >= 1) for (let i = 0; i < 6; i++) tips.push(from.clone().lerp(end, 0.35 + i * 0.13));
    if (depth === 3) return;
    const n = depth ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r.range(-0.5, 0.5);
      const out = dir.clone().multiplyScalar(0.6).add(new Vector3(Math.cos(a), r.range(0.15, 0.7), Math.sin(a)).multiplyScalar(0.72)).normalize();
      branch(end, out, length * r.range(0.6, 0.74), radius * 0.58, depth + 1);
    }
  };
  branch(new Vector3(0, -0.1, 0), new Vector3(r.range(-0.1, 0.1), 1, r.range(-0.1, 0.1)).normalize(), 2.1, 0.17, 0);
  const wood = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return { wood, tips };
}

function BlossomTree({ position, seed, tint, count, detail }: { detail: 'mid' | 'low'; position: [number, number, number]; seed: number; tint: string[]; count: number }) {
  const sway = useRef<Group>(null);
  const tree = useMemo(() => growTree(seed), [seed]);
  useEffect(() => () => tree.wood.dispose(), [tree]);
  const blossom = useMemo<Plant[]>(() => {
    const r = rng(seed + 1);
    return Array.from({ length: count }, () => {
      const t = r.pick(tree.tips);
      const out = new Vector3(r.range(-1, 1), r.range(-0.7, 1), r.range(-1, 1)).multiplyScalar(0.42);
      return { x: t.x + out.x, y: t.y + out.y, z: t.z + out.z, scale: r.range(0.1, 0.2), yaw: 0, tilt: 0, tint: r.pick(tint), seed: r(), lean: [r.range(-1.4, 1.4), r() * 6, r.range(-1.4, 1.4)] };
    });
  }, [tree, seed, count, tint]);
  useFrame(() => {
    const t = shared.uTime.value;
    const w = shared.uWind.value;
    sway.current!.rotation.z = Math.sin(t * 0.55 + seed) * 0.013 * w;
    sway.current!.rotation.x = Math.sin(t * 0.43 + seed * 2) * 0.011 * w;
  });
  return (
    <group position={position} ref={sway}>
      <mesh geometry={tree.wood}>
        <meshStandardMaterial color="#6b4a4a" roughness={0.95} />
      </mesh>
      <Flowers species="blossom" detail={detail} plants={blossom} />
    </group>
  );
}

function cypressGeometry() {
  const profile = Array.from({ length: 56 }, (_, i) => {
    const t = i / 55;
    return new Vector2(0.72 * Math.sin(Math.min(1, t * 1.25 + 0.12) * 1.5) * (1 - t ** 2.4) + 0.01, 0.35 + t * 5.6);
  });
  const g = new LatheGeometry(profile, 60);
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    // Upright tufts, like flames.
    const n = 0.5 + 0.5 * Math.sin(a * 7 + Math.sin(y * 2.1) * 1.8) * Math.cos(y * 3.3 + a * 2);
    const fine = 0.5 + 0.5 * Math.sin(a * 19 + y * 5.7) * Math.sin(y * 11 + a * 3);
    const k = 0.8 + n * 0.2 + fine * 0.12;
    p.setXYZ(i, x * k, y + n * 0.1 + fine * 0.08, z * k);
    const lit = n * 0.5 + fine * 0.5;
    colors.set([0.035 + lit * 0.11, 0.075 + lit * 0.17, 0.06 + lit * 0.075], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Arcs of water, drawn as streaks that travel along their own path. */
function Fountain() {
  const geometry = useDisposable(() => {
    const strips: BufferGeometry[] = [];
    const jet = (angle: number, r0: number, y0: number, reach: number, height: number, width: number, seed: number) => {
      const pos: number[] = [];
      const uv: number[] = [];
      const info: number[] = [];
      const idx: number[] = [];
      const n = 20;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const r = r0 + reach * t;
        const y = y0 + height * 4 * t * (1 - t) - (y0 - 0.32) * t * t;
        const w = width * (0.6 + t * 1.6);
        for (const s of [-1, 1]) {
          pos.push(Math.cos(angle) * r - Math.sin(angle) * w * s, y, Math.sin(angle) * r + Math.cos(angle) * w * s);
          uv.push(s * 0.5 + 0.5, t);
          info.push(seed);
        }
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      g.setAttribute('aSeed', new BufferAttribute(new Float32Array(info), 1));
      g.setIndex(idx);
      strips.push(g);
    };
    for (let i = 0; i < 16; i++) jet((i / 16) * 6.283, 0.05, 2.75, 1.05, 0.42, 0.035, i * 0.37);
    for (let i = 0; i < 20; i++) jet((i / 20) * 6.283 + 0.1, 1.16, 1.62, 1.25, 0.2, 0.05, i * 0.71 + 3);
    const merged = mergeGeometries(strips)!;
    strips.forEach((s) => s.dispose());
    return merged;
  }, []);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uSunColor: shared.uSunColor },
        vertexShader: 'attribute float aSeed; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aSeed; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uSunColor; varying vec2 vUv; varying float vS;
          void main(){
            float across = max(1. - abs(vUv.x*2. - 1.), 0.);
            float run = .55 + .45*sin(vUv.y*34. - uTime*13. + vS*9. + sin(vUv.x*9.)*1.3);
            float bead = .6 + .4*sin(vUv.y*87. - uTime*21. + vS*5.);
            float a = pow(across, 1.4)*run*bead*(1. - vUv.y*.45);
            gl_FragColor = vec4(mix(vec3(.72, .82, 1.), uSunColor, .35)*a*.62, 1.);
          }`,
      }),
    [],
  );
  const bowl = useDisposable(() => {
    const line = (pts: [number, number][]) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 48);
    return mergeGeometries([
      line([[0.55, 0.1], [0.6, 0.3], [0.3, 0.5], [0.22, 0.9], [0.32, 1.22], [0.95, 1.42], [1.26, 1.64], [1.3, 1.7], [1.2, 1.7], [0.9, 1.52], [0.05, 1.46]]),
      line([[0.2, 1.45], [0.13, 1.8], [0.11, 2.2], [0.17, 2.36], [0.46, 2.5], [0.58, 2.66], [0.6, 2.71], [0.52, 2.7], [0.05, 2.56]]),
      new TorusGeometry(POOL, 0.2, 8, 64).rotateX(Math.PI / 2).translate(0, 0.34, 0),
      new CylinderGeometry(POOL + 0.06, POOL + 0.22, 0.42, 64, 1, true).translate(0, 0.16, 0),
    ])!;
  }, []);
  const pool = useDisposable(() => new CircleGeometry(POOL, 48).rotateX(-Math.PI / 2), []);
  return (
    <>
      <mesh geometry={bowl}>
        <meshStandardMaterial color="#e6d5cb" roughness={0.45} side={DoubleSide} />
      </mesh>
      <Water geometry={pool} position={[0, 0.3, 0]} deep="#40508a" ripple={1.8} flow={[0.05, 0.05]} />
      <mesh geometry={geometry} material={material} />
      <Glow position={[0, 1.4, 0]} size={5.5} color="#ffd7b0" opacity={0.16} />
    </>
  );
}

function Lanterns({ at }: { at: [number, number, number][] }) {
  const frame = useDisposable(() => {
    const parts: BufferGeometry[] = [
      new CylinderGeometry(0.045, 0.07, 1.25, 8).translate(0, 0.62, 0),
      new CylinderGeometry(0.2, 0.09, 0.09, 8).translate(0, 1.28, 0),
      new CylinderGeometry(0.05, 0.25, 0.22, 8).translate(0, 1.86, 0),
      new SphereGeometry(0.05, 8, 6).translate(0, 2.01, 0),
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + 0.39;
      parts.push(new BoxGeometry(0.022, 0.46, 0.022).translate(Math.cos(a) * 0.19, 1.53, Math.sin(a) * 0.19));
    }
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return g;
  }, []);
  const stands = useMemo(() => at.map(([x, y, z]) => [x, y, z, 0] as [number, number, number, number]), [at]);
  const lights = useMemo(() => at.map(([x, y, z]) => [x, y + 1.5, z] as [number, number, number]), [at]);
  return (
    <>
      <Repeat geometry={frame} at={stands} color="#8a6534" metal={0.8} rough={0.4} />
      <Flames at={lights} size={0.32} color="#ffb052" />
    </>
  );
}

function Pavilion() {
  const tiles = useDisposable(() => girih({ ground: '#56508f', star: '#7a6cb2', cross: '#c08aa8', line: '#efd3a0' }, [0.4, 0.4]), []);
  const domeTiles = useDisposable(() => girih({ ground: '#4a4486', star: '#6d60ab', cross: '#a585c6', line: '#efd3a0' }, [10, 3]), []);
  const front = useDisposable(() => archPanel(7.4, 7.6, 4, 6, 0.7), []);
  const wing = useDisposable(() => archPanel(4, 5.6, 2.3, 4, 0.6), []);
  const frontTrim = useDisposable(() => archTrim(4, 6, 0.2, 0.42), []);
  const wingTrim = useDisposable(() => archTrim(2.3, 4, 0.13, 0.36), []);
  const wings = useMemo<[number, number, number, number][]>(() => [[-5.7, 0, 0, 0], [5.7, 0, 0, 0], [-3.7, 0, -3, Math.PI / 2], [3.7, 0, -3, Math.PI / 2]], []);
  const dome = useDisposable(
    () => new LatheGeometry([[2.7, 0], [2.7, 0.7], [2.95, 1], [3.12, 1.7], [3, 2.5], [2.5, 3.4], [1.6, 4.2], [0.6, 4.85], [0.14, 5.3], [0.05, 5.9], [0.14, 6.05], [0.0, 6.3]].map(([x, y]) => new Vector2(x, y)), 48),
    [],
  );
  const stone = { roughness: 0.75 } as const;
  return (
    <group position={[0, 0.3, -19.5]}>
      <mesh position={[0, -0.16, -1.4]}>
        <boxGeometry args={[17, 0.34, 8.4]} />
        <meshStandardMaterial color="#e2cfc6" {...stone} />
      </mesh>
      <mesh geometry={front}>
        <meshStandardMaterial map={tiles} color="#efe2e6" {...stone} />
      </mesh>
      <mesh geometry={frontTrim} position-z={0.05}>
        <meshStandardMaterial color="#dcb468" metalness={0.75} roughness={0.35} />
      </mesh>
      <Repeat geometry={wing} at={wings} map={tiles} color="#e6d7de" />
      <Repeat geometry={wingTrim} at={wings} color="#dcb468" metal={0.75} rough={0.35} />
      <mesh position={[0, 5.72, -3]}>
        <boxGeometry args={[15.6, 0.28, 6.6]} />
        <meshStandardMaterial color="#e7d5cb" {...stone} />
      </mesh>
      <mesh geometry={dome} position={[0, 6.6, -3]}>
        <meshStandardMaterial map={domeTiles} color="#e2d8ff" roughness={0.42} metalness={0.12} side={DoubleSide} />
      </mesh>
      <pointLight position={[0, 3, -2.4]} color="#ffb765" intensity={46} decay={1.7} />
      <Glow position={[0, 2.8, -2.6]} size={8} color="#ffb061" opacity={0.42} />
    </group>
  );
}

export default function Garden() {
  useMemo(() => applySky({ zenith: '#4a3f86', mid: '#8f74bd', low: '#dd9dbb', horizon: '#fbd0a8', sun: '#ffc489', dir: [-0.45, 0.2, -1], cloud: '#ffd9dc', clouds: 0.85, stars: 0.25 }), []);
  const tier = useStore((s) => s.tier);
  const density = { low: 0.5, medium: 1, high: 1.5 }[tier];
  const beds = useMemo(() => plantBeds(density), [density]);
  const glow = useMemo<FlowerUniforms>(() => ({ uBloom: { value: 1 }, uGlow: { value: 0.16 } }), []);
  const bloom = useMemo<FlowerUniforms>(() => ({ uBloom: { value: 0.12 }, uGlow: { value: 0 } }), []);
  const still = useMemo(() => [STILL], []);

  // Every flower that can be touched, and what it says.
  const garden = useMemo(() => {
    const list: (Target & { still?: boolean; bed?: Bed })[] = [];
    for (const bed of beds) for (const p of bed.plants) list.push({ at: headOf(p, bed.species), radius: SHAPE[bed.species].radius * p.scale * (bed.species === 'lavender' ? 0.8 : 0.92), bed });
    list.push({ at: headOf(STILL, 'dawn'), radius: SHAPE.dawn.radius * STILL.scale * 0.95, still: true });
    return list;
  }, [beds]);

  const giants = useMemo(() => garden.filter((t) => t.radius > 0.7 && Math.abs(t.at.y - 1.72) < t.radius + 0.4), [garden]);

  const drag = useDrag({ minPitch: -0.75, maxPitch: 0.6, speed: 0.42 });
  const walker = useMemo(() => ({ at: new Vector3(0, 0, 17.5), goal: new Vector3(0, 0, 17.5), speed: new Vector3(), turn: null as number | null, then: null as (() => void) | null, wait: 0, keys: new Set<string>() }), []);

  const settle = (p: Vector3) => {
    p.x = MathUtils.clamp(p.x, -HALF + 2.5, HALF - 2.5);
    p.z = MathUtils.clamp(p.z, -HALF + 7.5, HALF - 2.5);
    p.y = 0;
    const d = Math.hypot(p.x, p.z);
    const keep = POOL + 1.1;
    if (d < keep) {
      if (d < 0.01) p.set(0, 0, keep);
      else p.multiplyScalar(keep / d);
    }
  };
  const read = (index: number) => useStore.getState().set({ passage: GARDEN_PASSAGES[(index * 29) % GARDEN_PASSAGES.length]! });

  /** Room around the eyes at this spot, in metres, ignoring one flower. */
  const room = (x: number, z: number, skip: number) => {
    let least = 2;
    garden.forEach((t, i) => {
      if (i !== skip) least = Math.min(least, Math.hypot(x - t.at.x, 1.72 - t.at.y, z - t.at.z) - t.radius);
    });
    for (const [cx, , cz] of cypressAt) least = Math.min(least, Math.hypot(x - cx, z - cz) - 0.6);
    return least;
  };

  /** Walks to an open spot in front of a flower and looks at it. */
  const visit = (index: number, then: () => void) => {
    const t = garden[index]!;
    const from = walker.at.clone().sub(t.at).setY(0);
    if (from.lengthSq() < 0.01) from.set(0, 0, 1);
    const away = t.radius * 2.4 + 1.5;
    const base = Math.atan2(from.x, from.z);
    const spot = new Vector3();
    let best = -Infinity;
    for (let k = 0; k < 16; k++) {
      const turn = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.39;
      spot.set(t.at.x + Math.sin(base + turn) * away, 0, t.at.z + Math.cos(base + turn) * away);
      settle(spot);
      // Prefer open air at the spot and between it and the flower, then the shorter walk.
      let score = Math.min(room(spot.x, spot.z, index), 0.8) - Math.abs(turn) * 0.09;
      for (const s of [0.3, 0.55]) score += Math.min(room(MathUtils.lerp(spot.x, t.at.x, s), MathUtils.lerp(spot.z, t.at.z, s), index), 0.35);
      if (score > best) {
        best = score;
        walker.goal.copy(spot);
      }
    }
    walker.wait = 0;
    walker.turn = Math.atan2(t.at.x - walker.goal.x, -(t.at.z - walker.goal.z));
    walker.then = then;
  };

  // Without a server there is nothing to unfold, and this flower speaks like any other.
  const quiet = (i: number) => HAS_SERVER && !!garden[i]!.still;
  const hot = useRef(false);
  usePick({
    targets: () => (useStore.getState().gate ? [] : garden),
    slack: 0.006,
    onHover: (i) => {
      hot.current = i >= 0 && quiet(i);
    },
    onPick: (i, ray) => {
      const s = useStore.getState();
      if (s.travelling) return;
      if (i >= 0) {
        if (quiet(i)) s.set({ gate: true, passage: null });
        else read(i);
        return;
      }
      if (s.passage) {
        s.set({ passage: null });
        return;
      }
      // Walk to the point on the ground that was touched.
      const { origin, direction } = ray.ray;
      const reach = direction.y < -0.02 ? Math.min(-origin.y / direction.y, 16) : 9;
      walker.goal.copy(origin).addScaledVector(direction, reach);
      settle(walker.goal);
      walker.turn = null;
      walker.then = null;
    },
  });

  useEffect(() => {
    signals.wander = () => {
      const choices = garden.map((t, i) => ({ t, i, id: String(i) })).filter(({ t }) => !t.still && t.bed!.species !== 'lotus' && t.at.distanceTo(walker.at) > 4 && t.at.distanceTo(walker.at) < 18);
      if (!choices.length) return;
      const { i } = pickOther(choices);
      visit(i, () => read(i));
    };
    const names: Record<string, string> = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, [role=dialog]') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = names[e.key.toLowerCase()] ?? e.key.toLowerCase();
      if (!'wasd'.includes(k) || k.length !== 1) return;
      if (e.type === 'keydown') walker.keys.add(k);
      else walker.keys.delete(k);
    };
    const drop = () => walker.keys.clear();
    addEventListener('keydown', key);
    addEventListener('keyup', key);
    addEventListener('blur', drop);
    return () => {
      signals.wander = undefined;
      removeEventListener('keydown', key);
      removeEventListener('keyup', key);
      removeEventListener('blur', drop);
    };
  }, [garden]);

  // Development only: lets scripts/journey.ts find its way. Removed from the production build.
  const { camera } = useThree();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const i = garden.findIndex((t) => t.still);
    Object.assign(window, {
      __garden: {
        findStill: () => (visit(i, () => {}), true),
        screen: () => {
          const p = garden[i]!.at.clone().project(camera);
          return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
        },
      },
    });
  }, [garden, camera]);

  const step = useMemo(() => new Vector3(), []);
  useShot((t, shot, dt) => {
    const d = drag.current;
    bloom.uBloom.value = MathUtils.damp(bloom.uBloom.value, 1, t < 0.8 ? 0 : 0.75, dt);
    glow.uGlow.value = MathUtils.damp(glow.uGlow.value, (hot.current ? 0.6 : 0.16) + Math.sin(shared.uTime.value * 1.3) * 0.07, 5, dt);

    if (d.active && d.moved > 6) walker.turn = null;
    const k = walker.keys;
    if (k.size) {
      walker.turn = null;
      walker.then = null;
      if (k.has('a')) d.yaw -= dt * 1.1;
      if (k.has('d')) d.yaw += dt * 1.1;
      const go = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
      if (go) {
        walker.goal.copy(walker.at).add(step.set(Math.sin(d.yaw), 0, -Math.cos(d.yaw)).multiplyScalar(go * 2.4));
        settle(walker.goal);
      }
    }
    if (walker.turn !== null) {
      const turn = MathUtils.euclideanModulo(walker.turn - d.yaw + Math.PI, Math.PI * 2) - Math.PI;
      d.yaw += turn * (1 - Math.exp(-1.9 * dt));
      d.pitch = MathUtils.damp(d.pitch, 0, 1.6, dt);
    }
    // Walk, easing in and out, and go around the pool rather than through it.
    step.subVectors(walker.goal, walker.at);
    const left = step.length();
    if (left > 0.02) step.multiplyScalar(Math.min(4.2, left * 1.5) / left);
    else step.set(0, 0, 0);
    walker.speed.lerp(step, 1 - Math.exp(-3.5 * dt));
    walker.at.addScaledVector(walker.speed, dt);
    // Big blooms are walked around, not through.
    for (const g of giants) {
      const dx = walker.at.x - g.at.x;
      const dz = walker.at.z - g.at.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const keep = g.radius + 0.55;
      if (d < keep) {
        // A little sideways slip, so nobody gets stuck behind one.
        walker.at.x += (dx / d) * (keep - d) + (dz / d) * dt * 1.2;
        walker.at.z += (dz / d) * (keep - d) - (dx / d) * dt * 1.2;
      }
    }
    settle(walker.at);
    walker.wait += dt;
    if (walker.then && (left < 0.5 || walker.wait > 8)) {
      const then = walker.then;
      walker.then = null;
      then();
    }
    const pace = Math.min(1, walker.speed.length() / 3);
    const reading = useStore.getState().passage && innerWidth >= 768 ? 0.2 : 0;
    const yaw = d.yaw + reading;
    shot.pos.set(walker.at.x, 1.72 + Math.sin(t * 6.5) * 0.028 * pace + d.zoom * 0.2, walker.at.z);
    shot.look.set(shot.pos.x + Math.sin(yaw) * 10, shot.pos.y + 0.25 + Math.tan(d.pitch) * 10, shot.pos.z - Math.cos(yaw) * 10);
    shot.fov = 50 - d.zoom * 18;
    focus.set(shot.pos.x + Math.sin(yaw) * 8, 1.6, shot.pos.z - Math.cos(yaw) * 8);
  }, { ease: 9, sway: 0.1 });

  const geo = useDisposable(() => {
    const arm = (HALF - POOL) - 0.5;
    const mid = POOL + 0.1 + arm / 2;
    const strips = (w: number, off: number, y: number) =>
      mergeGeometries(
        [0, 1, 2, 3].flatMap((i) =>
          (off ? [-off, off] : [0]).map((o) => new PlaneGeometry(w, arm, 1, 1).rotateX(-Math.PI / 2).translate(o, y, mid).rotateY((i * Math.PI) / 2)),
        ),
      )!;
    const curb = mergeGeometries([0, 1, 2, 3].flatMap((i) => [-1, 1].map((s) => new BoxGeometry(0.16, 0.16, arm).translate(s * (CHANNEL + 0.06), 0.02, mid).rotateY((i * Math.PI) / 2))))!;
    return {
      channel: strips(CHANNEL * 2, 0, -0.06),
      path: mergeGeometries([strips(PATH - CHANNEL, (PATH + CHANNEL) / 2, 0.0), new RingGeometry(POOL + 0.1, POOL + 2.3, 64).rotateX(-Math.PI / 2).translate(0, 0.004, 0)])!,
      curb,
      dispose() {
        this.channel.dispose();
        this.path.dispose();
        this.curb.dispose();
      },
    };
  }, []);
  const paving = useDisposable(() => {
    const t = girih({ ground: '#c9aeb0', star: '#dcc7bd', cross: '#c5a3b4', line: '#a98a86' }, [1, 1]);
    return t;
  }, []);
  // World-scaled paving, whatever shape the path is.
  useMemo(() => {
    const p = geo.path.getAttribute('position');
    const uv = geo.path.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.75, p.getZ(i) / 1.75);
  }, [geo]);

  const arcade = useDisposable(() => archPanel(4.6, 5, 3, 4.1, 0.5), []);
  const arcadeTrim = useDisposable(() => archTrim(3, 4.1, 0.12, 0.32), []);
  const wallAt = useMemo(() => {
    const out: [number, number, number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const o = -HALF + 2.3 + i * 4.6;
      out.push([o, 0, HALF + 0.2, Math.PI], [-HALF - 0.2, 0, o, Math.PI / 2], [HALF + 0.2, 0, o, -Math.PI / 2]);
      if (Math.abs(o) > 8) out.push([o, 0, -HALF - 0.2, 0]);
    }
    return out;
  }, []);
  const cypress = useDisposable(cypressGeometry, []);
  const cypressAt = useMemo(() => {
    const out: [number, number, number][] = [];
    for (const z of [14.6, 10.6, 6.9, -10.8, -14.4]) for (const s of [-1, 1]) out.push([s * 4.9, 0, z]);
    for (const x of [8.2, 12.6, 17]) for (const s of [-1, 1]) out.push([s * x, 0, -4.1], [s * x, 0, 4.1]);
    return out;
  }, []);
  const lanterns = useMemo(() => {
    const out: [number, number, number][] = [];
    for (const z of [12.9, 9.2, -8.6, -12.6]) for (const s of [-1, 1]) out.push([s * 2.85, 0, z]);
    for (let i = 0; i < 4; i++) out.push([Math.cos(i * 1.5708 + 0.785) * 5.9, 0, Math.sin(i * 1.5708 + 0.785) * 5.9]);
    return out;
  }, []);
  const grassAt = useMemo(
    () => (r: ReturnType<typeof rng>): [number, number, number] | null => {
      const x = r.range(-HALF, HALF);
      const z = r.range(-HALF, HALF);
      if (Math.abs(x) < PATH + 0.1 || Math.abs(z) < PATH + 0.1 || Math.hypot(x, z) < POOL + 2.45 || (z < -14.6 && Math.abs(x) < 9)) return null;
      return [x, -0.02, z];
    },
    [],
  );
  const homes = useMemo<[number, number, number][]>(() => {
    const r = rng(44);
    const out = Array.from({ length: tier === 'low' ? 9 : 18 }, () => [r.range(-15, 15), r.range(1.3, 2.6), r.range(-13, 16)] as [number, number, number]);
    return out;
  }, [tier]);
  const keeper = useMemo<[number, number, number][]>(() => [[STILL.x, 2.1, STILL.z]], []);
  const fog = useMemo(() => new Fog('#dca3b8', 20, 95), []);
  const trees = useMemo(
    () => [
      { at: [-13, 0, 10.5], seed: 3, tint: ['#f8dfe7', '#f0c0d1', '#fbeef0'] },
      { at: [13.4, 0, 11], seed: 9, tint: ['#f3cfdc', '#e6a9c4', '#fae6ea'] },
      { at: [-14.5, 0, -7.6], seed: 14, tint: ['#fbf3ea', '#f6dfe6', '#fff'] },
      { at: [14.2, 0, -7.8], seed: 21, tint: ['#f8dfe7', '#e9b8cc', '#fbeef0'] },
    ] as { at: [number, number, number]; seed: number; tint: string[] }[],
    [],
  );
  const cypressRefs = useRef<Group[]>([]);
  useFrame(() => {
    const t = shared.uTime.value;
    cypressRefs.current.forEach((g, i) => {
      g.rotation.z = Math.sin(t * 0.7 + i * 1.3) * 0.017 * shared.uWind.value;
    });
  });

  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky light={0.7} />
      <hemisphereLight args={['#efd6ec', '#6f7557', 0.85]} />
      <directionalLight position={[-9, 5.5, -20]} intensity={2.7} color="#ffc692" />
      <directionalLight position={[8, 12, 18]} intensity={1.25} color="#dccbff" />
      <Mountains colors={['#a58cc4', '#9076b0', '#7b669c']} distance={150} height={36} seed={6} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.09}>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color="#62754f" roughness={1} />
      </mesh>
      <mesh geometry={geo.path}>
        <meshStandardMaterial map={paving} roughness={0.72} color="#f4e3dd" />
      </mesh>
      <mesh geometry={geo.curb}>
        <meshStandardMaterial color="#e9d8ce" roughness={0.6} />
      </mesh>
      <Water geometry={geo.channel} deep="#46568f" ripple={1.2} flow={[0, 0.25]} />
      <Fountain />
      <Pavilion />
      <Repeat geometry={arcade} at={wallAt} color="#dfc4bd" />
      <Repeat geometry={arcadeTrim} at={wallAt} color="#d3a95e" metal={0.7} rough={0.4} />
      {cypressAt.map((p, i) => (
        <group
          key={i}
          position={p}
          scale={0.66 + ((i * 7) % 5) * 0.06}
          ref={(g) => {
            if (g) cypressRefs.current[i] = g;
          }}
        >
          <mesh geometry={cypress} rotation-y={i * 1.7}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
        </group>
      ))}
      {trees.map((t) => (
        <BlossomTree key={t.seed} detail={tier === 'low' ? 'low' : 'mid'} position={t.at} seed={t.seed} tint={t.tint} count={{ low: 260, medium: 620, high: 1000 }[tier]} />
      ))}
      <Lanterns at={lanterns} />
      <Grass count={{ low: 9000, medium: 26000, high: 46000 }[tier]} place={grassAt} height={0.62} root="#4d6a49" tip="#b3c78c" />
      {beds.map((b) => (
        <Flowers key={b.species + b.detail} species={b.species} detail={tier === 'low' ? 'mid' : b.detail} plants={b.plants} uniforms={bloom} />
      ))}
      <Flowers species="dawn" detail="hero" plants={still} uniforms={glow} />
      <Butterflies homes={homes} colors={['#f3c1d6', '#c9b5ef', '#fbe3b2', '#f7f0ff']} scale={0.17} />
      <Butterflies homes={keeper} colors={['#ffd27a']} range={0.75} scale={0.12} />
      <DriftingPetals count={tier === 'low' ? 80 : 240} center={[0, 4.5, 0]} size={[44, 9, 44]} scale={0.1} />
      <Motes count={tier === 'low' ? 150 : 420} center={[0, 2, 0]} size={[42, 4.4, 42]} color="#ffe08a" color2="#ffc9a0" scale={0.75} rise={0.05} />
    </>
  );
}
