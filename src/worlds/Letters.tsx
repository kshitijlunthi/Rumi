import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CircleGeometry, Fog, type Group, MathUtils, Vector3 } from 'three';
import { SOUL_LETTERS } from '../content/letters';
import { rng } from '../lib/random';
import { useStore } from '../state/store';
import { DriftingPetals, Glow, Motes, Mountains, Sky, Water, useDisposable } from '../three/atmosphere';
import { Flames } from '../three/architecture';
import { Flowers, type Plant } from '../three/botany/Flowers';
import { useDrag, useShot } from '../three/camera';
import { Envelope } from '../three/Envelope';
import { type Target, usePick } from '../three/pick';
import { applySky, shared } from '../three/shared';

const WIDE: [number, number, number][] = [[-3.9, 3.2, 0], [0, 4, -0.8], [3.9, 3.2, 0], [-2.5, 1.7, 1.2], [2.5, 1.7, 1.2], [0, 2.2, 1.8]];
const TALL: [number, number, number][] = [[-1.1, 5.4, 0], [1.1, 4.7, 0], [-1.1, 3.9, 0.3], [1.1, 3.2, 0.3], [-1.1, 2.4, 0.6], [1.1, 1.7, 0.6]];
const WAX = ['#8f3a4d', '#b9822e', '#a34a6c', '#4e4a86', '#3f7480', '#6d8052'];

export default function Letters() {
  useMemo(() => applySky({ zenith: '#3b3474', mid: '#8468b2', low: '#e29fb5', horizon: '#fdd3a4', sun: '#ffc78c', dir: [0, 0.13, -1], cloud: '#ffd5d0', clouds: 0.95, stars: 0.5 }), []);
  const tier = useStore((s) => s.tier);
  const tall = useThree((s) => s.size.width / s.size.height < 0.85);
  const slots = tall ? TALL : WIDE;
  const holders = useRef<Group[]>([]);
  const opens = useMemo(() => SOUL_LETTERS.map(() => ({ current: 0 })), []);
  const targets = useMemo<Target[]>(() => SOUL_LETTERS.map(() => ({ at: new Vector3(), radius: 0.85 })), []);
  const hovered = useRef(-1);
  const drag = useDrag({ minPitch: -0.1, maxPitch: 0.15, speed: 0.25 });
  usePick({
    targets: () => (useStore.getState().letter ? [] : targets),
    onHover: (i) => {
      hovered.current = i;
    },
    onPick: (i) => {
      if (i >= 0 && !useStore.getState().letter) useStore.getState().set({ letter: SOUL_LETTERS[i]!.id });
    },
  });
  const v = useMemo(() => new Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = shared.uTime.value;
    const letter = useStore.getState().letter;
    SOUL_LETTERS.forEach((l, i) => {
      const g = holders.current[i];
      if (!g) return;
      const mine = letter === l.id;
      const [x, y, z] = slots[i]!;
      if (mine) v.set(0, tall ? 3.3 : 2.75, 5.2);
      else v.set(x, y + Math.sin(t * 0.6 + i * 1.9) * 0.16, z + (letter ? -2 : hovered.current === i ? 0.45 : 0));
      g.position.lerp(v, 1 - Math.exp(-2.8 * dt));
      g.rotation.y = MathUtils.damp(g.rotation.y, mine ? 0 : Math.sin(t * 0.35 + i * 2) * 0.24 - x * 0.05, 3, dt);
      g.rotation.x = MathUtils.damp(g.rotation.x, mine ? 0 : Math.sin(t * 0.5 + i) * 0.09, 3, dt);
      g.rotation.z = MathUtils.damp(g.rotation.z, mine ? 0 : Math.sin(t * 0.4 + i * 3) * 0.1, 3, dt);
      opens[i]!.current = MathUtils.clamp(opens[i]!.current + (mine && g.position.z > 4.4 ? dt * 0.72 : mine ? 0 : -dt * 1.4), 0, 1);
      targets[i]!.at.copy(g.position);
    });
  });
  useShot((t, shot) => {
    const d = drag.current;
    const a = -d.yaw * 0.7;
    shot.pos.set(Math.sin(a) * 9.6 + Math.sin(t * 0.14) * 0.3, 2.9 + d.pitch * 3, Math.cos(a) * 9.6);
    shot.look.set(0, tall ? 3.3 : 2.6, 0);
    shot.fov = 43;
  }, { ease: 3 });

  const lake = useDisposable(() => new CircleGeometry(180, 64).rotateX(-Math.PI / 2), []);
  const shore = useMemo(() => {
    const r = rng(61);
    const grow = (n: number, tints: string[], scale: [number, number]): Plant[] =>
      Array.from({ length: n }, () => {
        const side = r.pick([-1, 1]);
        const x = side * r.range(4.6, 15);
        return { x, y: -0.35, z: r.range(-7, 6.5) - Math.abs(x) * 0.12, scale: r.range(...scale), yaw: -side * 0.5 + r.range(-0.6, 0.6), tilt: r.range(0.2, 0.7), tint: r.pick(tints), seed: r() };
      });
    const k = tier === 'low' ? 0.5 : 1;
    return {
      lavender: grow(150 * k, ['#8f76cc', '#a58edb', '#b9a4dc'], [0.7, 1.15]),
      rose: grow(26 * k, ['#e9a5bd', '#f0c4d2'], [0.5, 0.8]),
      lily: grow(22 * k, ['#fbf6ec'], [0.5, 0.75]),
      lotus: Array.from({ length: 16 }, () => ({ x: r.range(-9, 9), y: -0.02, z: r.range(-12, 4), scale: r.range(0.25, 0.42), yaw: r() * 6, tilt: 0.06, tint: r.pick(['#fbe4ec', '#f6cfdc']), seed: r() })) as Plant[],
    };
  }, [tier]);
  const lamps = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 34 }, () => [r.range(-26, 26), 0.2, r.range(-46, 1)] as [number, number, number]);
  }, []);
  const fog = useMemo(() => new Fog('#e8abb4', 18, 130), []);
  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky light={0.8} />
      <hemisphereLight args={['#f3d8ee', '#7d6a86', 1]} />
      <directionalLight position={[0, 5, -16]} intensity={1.6} color="#ffc692" />
      <directionalLight position={[3, 7, 14]} intensity={1.5} color="#fff0dc" />
      <Mountains colors={['#a184c0', '#8a70ad', '#745d98']} distance={140} height={34} seed={12} />
      <Water geometry={lake} deep="#5a4c8c" ripple={0.9} flow={[0.03, 0.08]} />
      <Flowers species="lavender" detail="mid" plants={shore.lavender} />
      <Flowers species="rose" detail="mid" plants={shore.rose} />
      <Flowers species="lily" detail="mid" plants={shore.lily} />
      <Flowers species="lotus" detail="mid" plants={shore.lotus} />
      <Flames at={lamps} size={0.3} />
      {SOUL_LETTERS.map((l, i) => (
        <group
          key={l.id}
          position={slots[i]}
          ref={(g) => {
            if (g) holders.current[i] = g;
          }}
        >
          <Envelope open={opens[i]!} wax={WAX[i]} />
          <Glow position={[0, 0, -0.35]} size={3.4} color="#ffcf9a" opacity={0.28} />
        </group>
      ))}
      <DriftingPetals count={tier === 'low' ? 70 : 170} center={[0, 5, 0]} size={[30, 10, 22]} scale={0.12} />
      <Motes count={tier === 'low' ? 110 : 280} center={[0, 3, -1]} size={[26, 7, 18]} />
    </>
  );
}
