import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CircleGeometry, Fog, MathUtils, Vector3 } from 'three';
import { REFLECTIONS, REFLECTION_THEMES } from '../content/reflections';
import { pickOther, rng } from '../lib/random';
import { useStore } from '../state/store';
import { Butterflies, DriftingPetals, Glow, Motes, Mountains, Sky, Water, useDisposable } from '../three/atmosphere';
import { type FlowerUniforms, Flowers, type Plant, headOf } from '../three/botany/Flowers';
import { useDrag, useShot } from '../three/camera';
import { type Target, usePick } from '../three/pick';
import { applySky } from '../three/shared';

const TINTS = ['#ffd9e4', '#ffc0d0', '#fdf3df', '#d9ecdf', '#ffe4b0', '#d3d6ff', '#e8c7f5'];

/** Seven lotuses, one for each theme, in a loose arc on the water. */
const LOTUSES: Plant[] = REFLECTION_THEMES.map((_, i) => {
  const a = ((i - 3) / 3) * 0.98;
  const d = 9.6 + (i % 2) * 2.5;
  return { x: Math.sin(a) * d, y: -0.06, z: 6 - Math.cos(a) * d, scale: 1.02 + (i % 2) * 0.12, yaw: -a, tilt: 0.24, tint: TINTS[i]!, seed: i / 7 };
});

function Lotus({ plant, uniforms }: { plant: Plant; uniforms: FlowerUniforms }) {
  const plants = useMemo(() => [plant], [plant]);
  const tier = useStore((s) => s.tier);
  return <Flowers species="lotus" detail={tier === 'low' ? 'mid' : 'hero'} plants={plants} uniforms={uniforms} />;
}

export default function Lake() {
  useMemo(() => applySky({ zenith: '#141b38', mid: '#39366e', low: '#7f5f97', horizon: '#e0a2ab', sun: '#fff0d6', dir: [0.12, 0.28, -1], cloud: '#a78fbd', clouds: 0.7, stars: 1 }), []);
  const tier = useStore((s) => s.tier);
  const uniforms = useMemo<FlowerUniforms[]>(() => LOTUSES.map(() => ({ uBloom: { value: 0.5 }, uGlow: { value: 0.2 } })), []);
  const targets = useMemo<Target[]>(() => LOTUSES.map((p) => ({ at: headOf(p, 'lotus').add(new Vector3(0, 0.4, 0)), radius: 1.05 })), []);
  const hovered = useRef(-1);
  const drag = useDrag({ minPitch: -0.12, maxPitch: 0.4, speed: 0.4 });
  usePick({
    targets: () => targets,
    onHover: (i) => {
      hovered.current = i;
    },
    onPick: (i) => {
      const s = useStore.getState();
      s.set({ passage: i < 0 ? null : pickOther(REFLECTIONS.filter((r) => r.theme === REFLECTION_THEMES[i]), s.passage?.id) });
    },
  });
  useFrame((_, delta) => {
    const theme = useStore.getState().passage?.theme;
    uniforms.forEach((u, i) => {
      const chosen = theme === REFLECTION_THEMES[i];
      const near = hovered.current === i;
      u.uBloom.value = MathUtils.damp(u.uBloom.value, chosen ? 1.05 : near ? 0.86 : 0.62, 1.8, delta);
      u.uGlow.value = MathUtils.damp(u.uGlow.value, chosen ? 1.1 : near ? 0.7 : 0.22, 2.4, delta);
    });
  });
  const look = useMemo(() => new Vector3(0, 1.5, -6), []);
  const want = useMemo(() => new Vector3(), []);
  useShot((t, shot, dt) => {
    const d = drag.current;
    const passage = useStore.getState().passage;
    const i = passage ? REFLECTION_THEMES.findIndex((x) => x === passage.theme) : -1;
    const a = -d.yaw * 0.6;
    shot.pos.set(Math.sin(a) * 6 + Math.sin(t * 0.1) * 0.5, 2.5 + d.pitch * 5 + Math.sin(t * 0.16) * 0.1, 8.6 - d.zoom * 5);
    want.set(-Math.sin(a) * 6, 1.6, -6);
    if (i >= 0) {
      const p = LOTUSES[i]!;
      shot.pos.set(p.x * 0.45, 2, p.z + 6.6);
      want.set(p.x, 0.95, p.z);
      // Leave the right-hand side clear for the words.
      if (innerWidth >= 768) {
        shot.pos.x += 1.5;
        want.x += 1.7;
      } else want.y -= 1.2;
    }
    look.lerp(want, 1 - Math.exp(-2.4 * dt));
    shot.look.copy(look);
    shot.fov = 44;
  }, { ease: 2 });

  const lake = useDisposable(() => new CircleGeometry(220, 64).rotateX(-Math.PI / 2), []);
  const small = useMemo<Plant[]>(() => {
    const r = rng(90);
    const out: Plant[] = [];
    while (out.length < (tier === 'low' ? 26 : 60)) {
      const x = r.range(-26, 26);
      const z = r.range(-36, 5);
      if (LOTUSES.some((l) => Math.hypot(l.x - x, l.z - z) < 2)) continue;
      out.push({ x, y: -0.04, z, scale: r.range(0.22, 0.42), yaw: r() * 6, tilt: 0.08, tint: r.pick(['#f6d2de', '#e6d3f3', '#fbeee2']), seed: r() });
    }
    return out;
  }, [tier]);
  const pads = useMemo(() => {
    const r = rng(91);
    return [...LOTUSES, ...small].flatMap((p) =>
      Array.from({ length: p.scale > 0.6 ? 6 : 2 }, (_, i) => {
        const a = r() * 6.283 + i;
        const d = p.scale * r.range(1, 1.9);
        return { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, s: p.scale * r.range(0.45, 0.75), turn: r() * 6 };
      }),
    );
  }, [small]);
  const pad = useDisposable(() => new CircleGeometry(1, 22, 0.16, Math.PI * 2 - 0.32).rotateX(-Math.PI / 2), []);
  const fog = useMemo(() => new Fog('#8d6c98', 16, 120), []);
  const homes = useMemo<[number, number, number][]>(() => [[-3, 1.8, -2], [3.4, 2, -3], [0, 2.4, -5]], []);
  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky light={0.9} />
      <hemisphereLight args={['#c9c3ff', '#5d4a74', 0.9]} />
      <directionalLight position={[2, 6, -16]} intensity={1.8} color="#fff0dc" />
      <directionalLight position={[-4, 8, 14]} intensity={1.1} color="#e8d2ff" />
      <Mountains colors={['#5f5590', '#4c447c', '#3b3566']} distance={150} height={44} seed={18} />
      <mesh position={[17, 40, -140]}>
        <circleGeometry args={[7.5, 48]} />
        <meshBasicMaterial color="#fff3dc" fog={false} />
      </mesh>
      <Glow position={[17, 40, -139]} size={70} color="#ffe6c0" opacity={0.5} />
      <Water geometry={lake} deep="#1f2550" ripple={0.75} flow={[0.02, 0.04]} shine={1.4} />
      {pads.map((p, i) => (
        <mesh key={i} geometry={pad} position={[p.x, 0.02 + (i % 5) * 0.002, p.z]} rotation-y={p.turn} scale={p.s}>
          <meshStandardMaterial color="#5f7f6a" roughness={0.5} />
        </mesh>
      ))}
      {LOTUSES.map((p, i) => (
        <Lotus key={i} plant={p} uniforms={uniforms[i]!} />
      ))}
      {LOTUSES.map((p, i) => (
        <Glow key={`g${i}`} position={[p.x, 0.7, p.z]} size={3.6} color="#ffc68a" opacity={0.3} />
      ))}
      <Flowers species="lotus" detail="low" plants={small} bloom={0.85} />
      <Butterflies homes={homes} colors={['#cfd8ff', '#ffe3bf']} scale={0.17} />
      <DriftingPetals count={tier === 'low' ? 50 : 120} center={[0, 5, -4]} size={[34, 10, 28]} scale={0.12} fall={0.22} />
      <Motes count={tier === 'low' ? 160 : 420} center={[0, 2.4, -6]} size={[44, 5, 34]} color="#ffdf9e" color2="#d9ccff" rise={0.06} scale={0.8} />
    </>
  );
}
