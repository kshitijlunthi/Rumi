import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, CatmullRomCurve3, Fog, LinearFilter, MathUtils, type MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { rng } from '../lib/random';
import { useStore } from '../state/store';
import { DriftingPetals, Motes, Mountains, Sky, useDisposable } from '../three/atmosphere';
import { Flowers, type Plant } from '../three/botany/Flowers';
import type { Species } from '../three/botany/geometry';
import { Grass } from '../three/botany/Grass';
import { useShot } from '../three/camera';
import { applySky } from '../three/shared';
import { focus } from '../three/Stage';

const TINTS: Record<string, string[]> = {
  rose: ['#e9a5bd', '#e9b8cc', '#d987a8', '#f2cdd6'],
  peony: ['#f0c9d6', '#e6a9c4', '#f6e2e2'],
  anemone: ['#b9a4dc', '#a588d2', '#cdbbe8', '#8f74bf'],
  lavender: ['#9f86d4', '#8a70c6', '#b9a4dc'],
  lily: ['#f6efe4', '#f9e6ea'],
  marigold: ['#e3b765', '#d6b477'],
  blossom: ['#f6e3ea', '#efc3d4', '#d9c8f0', '#f4e2b8'],
  tulip: ['#e6a0b4', '#c9a4d8', '#f0c4a8'],
};

/** Gentle rolling ground with a shallow valley along the camera's path. */
export function ground(x: number, z: number) {
  const roll = Math.sin(x * 0.07 + 1.3) * Math.cos(z * 0.055) * 1.1 + Math.sin(x * 0.021 - z * 0.03) * 1.6;
  const valley = MathUtils.smoothstep(Math.abs(x), 3, 26);
  return roll * valley * 0.8 + valley * 2.6 - 0.2;
}

function field(species: Species, count: number, seed: number, spread: { x: [number, number]; z: [number, number]; gap?: number; scale: [number, number] }): Plant[] {
  const r = rng(seed);
  const tints = TINTS[species] ?? ['#ffffff'];
  // Flowers grow in drifts, as they do in a meadow, rather than evenly.
  const drifts = Array.from({ length: Math.ceil(count / 11) }, () => [r.range(...spread.x), r.range(...spread.z)] as const);
  const out: Plant[] = [];
  for (let guard = 0; out.length < count && guard < count * 6; guard++) {
    const [dx, dz] = r.pick(drifts);
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * 6.5;
    const x = dx + Math.cos(a) * d;
    const z = dz + Math.sin(a) * d;
    if (Math.abs(x) < (spread.gap ?? 2)) continue;
    out.push({ x, y: ground(x, z) - 0.05, z, scale: r.range(...spread.scale), yaw: r.range(-1.2, 1.2), tilt: r.range(0.15, 0.75), tint: r.pick(tints), seed: r() });
  }
  return out;
}

const giant = (species: Species, x: number, z: number, scale: number, yaw: number, tilt: number, tint: string, drop = 0): Plant & { species: Species } => ({
  species, x, y: ground(x, z) - drop, z, scale, yaw, tilt, tint, seed: Math.abs(Math.sin(x * 12.9 + z * 78.2)),
});

/** The flowers the camera passes between. Faces turn towards the path. */
const GIANTS = [
  giant('rose', -4.6, 9, 1.75, 0.55, 0.95, '#e79ab6', 1.4),
  giant('peony', 5, 6.5, 1.9, -0.55, 0.9, '#f0c4d2', 1.6),
  giant('anemone', -7.4, 2.5, 2.2, 0.55, 1, '#a78bd6', 1.4),
  giant('lily', 7.6, 0, 1.9, -0.7, 0.75, '#f7efe6', 1),
  giant('rose', 9.6, 9.5, 2.1, -0.8, 0.9, '#d98aab', 1.6),
  giant('peony', -10.4, 9, 2.3, 0.9, 0.85, '#e8b1ca', 2),
  giant('anemone', 11.5, -6, 2.4, -0.6, 0.95, '#bda8e2', 1.4),
  giant('tulip', -10.5, -5, 2.4, 0.5, 0.25, '#e6a3b8', 0.6),
  giant('anemone', 3.7, 17, 1.35, -0.6, 1, '#c3aee8', 1.2),
  giant('rose', -3.9, 20, 1.4, 0.5, 0.95, '#ecabc2', 1.3),
  giant('peony', -4.4, 27.2, 1.5, 0.5, 0.95, '#eeb9cf', 1.5),
  giant('anemone', 4.7, 26.6, 1.7, -0.5, 1, '#a78bd6', 1.8),
  giant('rose', 3.2, 31.6, 1.05, -0.55, 0.95, '#e39ab8', 1.3),
  giant('lily', -3.3, 32.4, 1.1, 0.7, 0.8, '#f8eee9', 1.2),
];

/** Flowers adrift in the air around the entrance. */
const FLOATING: (Plant & { species: Species })[] = [
  { species: 'peony', x: -5.2, y: 5.2, z: 24, scale: 0.85, lean: [1.1, 0.4, 0.3], tint: '#f0bfd2' },
  { species: 'anemone', x: 5.4, y: 5.8, z: 23, scale: 0.95, lean: [1.15, -0.4, -0.3], tint: '#c3aee8' },
  { species: 'rose', x: 2.2, y: 7.2, z: 19, scale: 0.75, lean: [1.2, -0.1, -0.2], tint: '#e9a5bd' },
  { species: 'anemone', x: -2.4, y: 7.6, z: 17, scale: 0.7, lean: [1.2, 0.2, 0.1], tint: '#e4c3ea' },
  { species: 'rose', x: -7.6, y: 7.6, z: 15, scale: 1.1, lean: [1.1, 0.5, 0.2], tint: '#f2cdd6' },
  { species: 'peony', x: 8.2, y: 8, z: 14, scale: 1.2, lean: [1.1, -0.5, -0.2], tint: '#eeb2ca' },
].map((f, i) => ({ yaw: 0, tilt: 0, seed: i / 6, ...f }) as Plant & { species: Species });

function useTitleTexture() {
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    let alive = true;
    let made: CanvasTexture | null = null;
    void document.fonts.load('700 200px "Aref Ruqaa"', 'RUMI').then(() => {
      if (!alive) return;
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = 720;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.font = '700 620px "Aref Ruqaa", serif';
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      if ('letterSpacing' in x) x.letterSpacing = '40px';
      x.fillStyle = '#fff';
      x.fillText('RUMI', 1044, 590, 1980);
      made = new CanvasTexture(c);
      made.minFilter = LinearFilter;
      made.generateMipmaps = false;
      setTexture(made);
    });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);
  return texture;
}

/** The name stands in the field itself, so flowers grow in front of it. */
function Title() {
  const texture = useTitleTexture();
  const material = useRef<MeshBasicMaterial>(null);
  const inside = useStore((s) => s.phase === 'inside');
  const plane = useDisposable(() => new PlaneGeometry(1, 720 / 2048), []);
  useEffect(() => {
    if (!material.current) return;
    const tween = gsap.to(material.current, { opacity: inside ? 0.97 : 0, duration: inside ? 3 : 0.5, delay: inside ? 0.4 : 0, ease: 'power2.inOut' });
    return () => void tween.kill();
  }, [inside, texture]);
  const group = useRef<import('three').Group>(null);
  useFrame(({ size }) => {
    const aspect = size.width / size.height;
    group.current?.scale.setScalar(aspect < 1 ? MathUtils.clamp(23 * aspect + 1.5, 11, 23) : 23);
  });
  if (!texture) return null;
  return (
    <group ref={group} position={[0, 7.1, -13]}>
      <mesh geometry={plane} renderOrder={1}>
        <meshBasicMaterial ref={material} map={texture} transparent opacity={0} depthWrite={false} color="#fff4e2" fog={false} />
      </mesh>
    </group>
  );
}

const path = new CatmullRomCurve3(
  [
    [0, 3, 15],
    [0.6, 2.6, 12],
    [1.2, 2.3, 8.6],
    [-0.4, 2.7, 6.4],
    [-1.6, 3.6, 8.6],
    [-1, 6.4, 14],
    [0.4, 5.2, 17.5],
  ].map((p) => new Vector3(...(p as [number, number, number]))),
  true,
);
const gaze = new CatmullRomCurve3(
  [
    [0, 4.9, -8],
    [0.6, 4.7, -8],
    [2.6, 4.2, -4],
    [-1.6, 4.6, -5],
    [-2.6, 5, -6],
    [-0.4, 4.2, -10],
    [0, 4.6, -10],
  ].map((p) => new Vector3(...(p as [number, number, number]))),
  true,
);

export default function Meadow() {
  useMemo(
    () =>
      applySky({ zenith: '#5d4b8c', mid: '#a585c6', low: '#e9a9c0', horizon: '#fbdcc0', sun: '#ffcf9c', dir: [0.22, 0.2, -1], cloud: '#ffe6e4', clouds: 0.7 }),
    [],
  );
  const tier = useStore((s) => s.tier);
  const phase = useStore((s) => s.phase);
  const density = { low: 0.45, medium: 1, high: 1.6 }[tier];
  const near = tier === 'low' ? 'mid' : 'hero';

  const fields = useMemo(
    () => ({
      lavender: field('lavender', Math.round(230 * density), 11, { x: [-26, 26], z: [-24, 14], gap: 3, scale: [0.55, 0.95] }),
      rose: field('rose', Math.round(70 * density), 12, { x: [-20, 20], z: [-18, 12], gap: 3.4, scale: [0.42, 0.75] }),
      anemone: field('anemone', Math.round(90 * density), 13, { x: [-22, 22], z: [-22, 16], gap: 3, scale: [0.4, 0.7] }),
      tulip: field('tulip', Math.round(60 * density), 16, { x: [-22, 22], z: [-22, 10], gap: 3.2, scale: [0.42, 0.7] }),
      carpet: field('blossom', Math.round(2600 * density), 31, { x: [-26, 26], z: [-26, 33], gap: 0, scale: [0.09, 0.17] }).map((p) => ({ ...p, y: p.y + 0.35 + p.seed * 0.3 })),
      farLavender: field('lavender', Math.round(900 * density), 21, { x: [-75, 75], z: [-85, -20], gap: 0, scale: [0.9, 1.6] }),
      farRose: field('rose', Math.round(420 * density), 22, { x: [-70, 70], z: [-80, -18], gap: 0, scale: [0.6, 1.1] }),
      farAnemone: field('anemone', Math.round(520 * density), 23, { x: [-70, 70], z: [-80, -18], gap: 0, scale: [0.6, 1.1] }),
    }),
    [density],
  );
  const heroes = useMemo(() => {
    const group = (list: (Plant & { species: Species })[], cut: boolean) =>
      [...new Set(list.map((g) => g.species))].map((species) => ({ species, cut, plants: list.filter((g) => g.species === species) }));
    return [...group(GIANTS, false), ...group(FLOATING, true)];
  }, []);

  const land = useDisposable(() => {
    const g = new PlaneGeometry(240, 200, 120, 100).rotateX(-Math.PI / 2).translate(0, 0, -40);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);
  const fog = useMemo(() => new Fog('#eab6c4', 16, 118), []);
  const grassAt = useMemo(
    () => (r: ReturnType<typeof rng>): [number, number, number] => {
      const far = r();
      const z = 33 - far ** 1.15 * 62;
      const x = (r() - 0.5) * (18 + far * 46);
      return [x, ground(x, z), z];
    },
    [],
  );

  // Where the entrance flight has got to: 0 at the gate, 1 in the meadow.
  const flight = useRef({ t: phase === 'entry' || phase === 'checking' ? 0 : 1, start: 0 });
  useEffect(() => {
    if (phase !== 'entering') return;
    const reduced = useStore.getState().reducedMotion;
    const tween = gsap.to(flight.current, {
      t: 1,
      delay: reduced ? 0 : 0.7,
      duration: reduced ? 0.4 : 5.6,
      ease: 'power1.inOut',
      onComplete: () => useStore.getState().set({ phase: 'inside' }),
    });
    return () => void tween.kill();
  }, [phase]);

  const clock = useRef(0);
  const a = useMemo(() => new Vector3(), []);
  const b = useMemo(() => new Vector3(), []);
  useShot((t, shot, dt) => {
    const f = flight.current.t;
    if (f >= 1 && !useStore.getState().reducedMotion) clock.current += dt;
    const u = (clock.current / 78) % 1;
    path.getPoint(u, a);
    gaze.getPoint(u, b);
    if (f < 1) {
      // Weave between the giant flowers at the gate.
      const weave = Math.sin(f * Math.PI * 2) * 0.9;
      shot.pos.set(weave + Math.sin(t * 0.17) * 0.5 * (1 - f), MathUtils.lerp(3.4, a.y, f) + Math.sin(t * 0.23) * 0.15, MathUtils.lerp(37.5, a.z, f));
      shot.look.set(weave * 0.6, MathUtils.lerp(4.2, b.y, f), MathUtils.lerp(20, b.z, f * f));
      shot.fov = 42 + Math.sin(f * Math.PI) * 12;
    } else {
      shot.pos.copy(a);
      shot.look.copy(b);
      shot.fov = 42;
    }
    focus.set(shot.look.x, 3.5, shot.pos.z - 13);
  }, { ease: 5 });

  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky light={0.75} />
      <hemisphereLight args={['#f6dcea', '#6d7a5c', 0.8]} />
      <directionalLight position={[6, 7, -20]} intensity={2.4} color="#ffd2a4" />
      <directionalLight position={[-8, 12, 20]} intensity={1.15} color="#e6d4ff" />
      <Mountains colors={['#a58cc4', '#9478b4', '#7d6ba0']} distance={170} height={46} />
      <mesh geometry={land}>
        <meshStandardMaterial color="#5f7753" roughness={1} />
      </mesh>
      <Title />
      <Grass count={{ low: 9000, medium: 26000, high: 45000 }[tier]} place={grassAt} height={0.85} root="#54704f" tip="#bccf98" />
      {heroes.map(({ species, cut, plants }) => (
        <Flowers key={species + cut} species={species} detail={near} plants={plants} cut={cut} />
      ))}
      <Flowers species="lavender" detail="mid" plants={fields.lavender} />
      <Flowers species="rose" detail="mid" plants={fields.rose} bloom={0.95} />
      <Flowers species="anemone" detail="mid" plants={fields.anemone} />
      <Flowers species="tulip" detail="mid" plants={fields.tulip} />
      <Flowers species="blossom" detail="low" plants={fields.carpet} />
      <Flowers species="lavender" detail="low" plants={fields.farLavender} />
      <Flowers species="rose" detail="low" plants={fields.farRose} />
      <Flowers species="anemone" detail="low" plants={fields.farAnemone} />
      <DriftingPetals count={tier === 'low' ? 90 : 260} center={[0, 7, 10]} size={[34, 15, 56]} />
      <Motes count={tier === 'low' ? 160 : 420} center={[0, 5, 14]} size={[34, 12, 50]} />
      {phase === 'entering' && <Motes count={500} center={[0, 4, 20]} size={[12, 8, 34]} color="#ffd98a" color2="#ffc46b" scale={1.5} rise={0.7} />}
    </>
  );
}
