import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, Color, DoubleSide, Fog, type Group, InstancedBufferAttribute, type InstancedMesh, MathUtils, Matrix4, type Mesh, type PointLight, ShapeGeometry, type Texture, Vector3 } from 'three';
import { CATEGORIES, type Category, POEMS } from '../content/poems';
import { rng } from '../lib/random';
import { signals } from '../state/signals';
import { useStore } from '../state/store';
import { Glow, Motes, Sky, useDisposable } from '../three/atmosphere';
import { Candles, Repeat, archFill, archPanel, archTrim } from '../three/architecture';
import { useDrag, useShot } from '../three/camera';
import { usePick, type Target } from '../three/pick';
import { applySky, shared } from '../three/shared';
import { bookCover, girih, manuscript } from '../three/textures';

const LEATHERS: Record<Category, string> = {
  Love: '#8c2f4c',
  Life: '#3f6b52',
  Soul: '#4b3a86',
  Healing: '#2f6a78',
  Longing: '#7a3d6e',
  Friendship: '#96602c',
  Wisdom: '#2b3f73',
};
const BW = 1.02;
const BH = 1.44;
const VERSES = POEMS.flatMap((p) => p.persian ?? []);

function useFonts() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void Promise.allSettled([document.fonts.load('700 40px "Aref Ruqaa"', 'Love'), document.fonts.load('34px "Noto Nastaliq Urdu"', 'عشق')]).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/** A book whose cover swings on its spine while pages turn after it. */
function Book({ title, leather, open, pages }: { title: string; leather: string; open: { current: number }; pages: [Texture, Texture] }) {
  const cover = useDisposable(() => bookCover(leather, title), [leather, title]);
  const lid = useRef<Group>(null);
  const body = useRef<Group>(null);
  const leaves = useRef<Group[]>([]);
  useFrame(() => {
    const o = open.current;
    lid.current!.rotation.y = -MathUtils.smootherstep(o, 0, 0.8) * Math.PI * 0.965;
    body.current!.position.x = (o - 1) * (BW / 2);
    leaves.current.forEach((leaf, i) => {
      leaf.rotation.y = -MathUtils.smootherstep(o, 0.12 + i * 0.09, 0.78 + i * 0.055) * Math.PI * (0.955 - i * 0.012);
    });
  });
  const board = <meshStandardMaterial color={leather} roughness={0.6} />;
  return (
    <group ref={body}>
      <mesh position={[BW / 2, 0, -0.09]}>
        <boxGeometry args={[BW, BH, 0.035]} />
        {board}
      </mesh>
      <mesh position={[-0.005, 0, 0]}>
        <boxGeometry args={[0.045, BH, 0.2]} />
        {board}
      </mesh>
      <mesh position={[BW / 2, 0, -0.005]}>
        <boxGeometry args={[BW - 0.08, BH - 0.08, 0.135]} />
        <meshStandardMaterial color="#e6d2a6" roughness={0.95} />
      </mesh>
      <mesh position={[BW / 2, 0, 0.0645]}>
        <planeGeometry args={[BW - 0.09, BH - 0.09]} />
        <meshStandardMaterial map={pages[1]} roughness={0.9} emissive="#fff" emissiveMap={pages[1]} emissiveIntensity={0.16} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <group
          key={i}
          position-z={0.068 + i * 0.002}
          ref={(g) => {
            if (g) leaves.current[i] = g;
          }}
        >
          <mesh position-x={BW / 2 - 0.02}>
            <planeGeometry args={[BW - 0.1, BH - 0.1]} />
            <meshStandardMaterial map={pages[i % 2]} side={DoubleSide} roughness={0.9} emissive="#fff" emissiveMap={pages[i % 2]} emissiveIntensity={0.16} />
          </mesh>
        </group>
      ))}
      <group ref={lid} position-z={0.09}>
        <mesh position-x={BW / 2}>
          <boxGeometry args={[BW, BH, 0.035]} />
          {board}
        </mesh>
        <mesh position={[BW / 2, 0, 0.0185]}>
          <planeGeometry args={[BW, BH]} />
          <meshStandardMaterial map={cover} roughness={0.5} metalness={0.15} emissive="#fff" emissiveMap={cover} emissiveIntensity={0.24} />
        </mesh>
      </group>
    </group>
  );
}

const WIDE: [number, number, number][] = [
  [-5.3, 2.35, 0.9], [-3.6, 3.75, -0.4], [-1.95, 2.75, 0.4], [0, 4.05, -0.8], [1.95, 2.75, 0.4], [3.6, 3.75, -0.4], [5.3, 2.35, 0.9],
];
const TALL: [number, number, number][] = [
  [-1.35, 5.35, 0], [1.35, 5.35, 0], [-1.35, 3.65, 0.4], [1.35, 3.65, 0.4], [0, 4.5, -1.2], [-1.35, 1.95, 0.8], [1.35, 1.95, 0.8],
];

function Shelves({ at }: { at: [number, number, number, number][] }) {
  const ref = useRef<InstancedMesh>(null);
  const box = useDisposable(() => new BoxGeometry(1, 1, 1), []);
  const books = useMemo(() => {
    const r = rng(17);
    const out: { m: Matrix4; c: string }[] = [];
    const place = new Matrix4();
    const local = new Matrix4();
    for (const [x, y, z, yaw] of at) {
      place.makeRotationY(yaw).setPosition(x, y, z);
      for (let row = 0; row < 5; row++) {
        let u = -1.28;
        while (u < 1.24) {
          const w = r.range(0.07, 0.17);
          const h = r.range(0.42, 0.62);
          if (r() < 0.9) {
            local.makeScale(w * 0.92, h, 0.34).setPosition(u + w / 2, 0.42 + row * 0.82 + h / 2, -0.25);
            out.push({ m: place.clone().multiply(local), c: r.pick(['#6d2f3f', '#3c4a38', '#4b3a6a', '#7d5228', '#2f3d5c', '#8f6b3a', '#5a2a35']) });
          }
          u += w;
        }
      }
    }
    return out;
  }, [at]);
  useEffect(() => {
    const colors = new Float32Array(books.length * 3);
    books.forEach((b, i) => {
      ref.current!.setMatrixAt(i, b.m);
      new Color(b.c).toArray(colors, i * 3);
    });
    ref.current!.instanceColor = new InstancedBufferAttribute(colors, 3);
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [books]);
  const boards = useMemo(() => at.flatMap(([x, y, z, yaw]) => [0, 1, 2, 3, 4].map((row) => [x, y + 0.38 + row * 0.82, z, yaw] as [number, number, number, number])), [at]);
  const plank = useDisposable(() => new BoxGeometry(2.7, 0.07, 0.5).translate(0, 0, -0.22), []);
  return (
    <>
      <instancedMesh ref={ref} args={[box, undefined, books.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <Repeat geometry={plank} at={boards} color="#5b3a24" rough={0.7} />
    </>
  );
}

function FloatingPages({ map, count }: { map: Texture; count: number }) {
  const refs = useRef<Mesh[]>([]);
  const seeds = useMemo(() => {
    const r = rng(8);
    return Array.from({ length: count }, () => ({ x: r.range(-8, 8), y: r.range(0.6, 7), z: r.range(-5, 3.5), a: r() * 9, s: r.range(0.16, 0.34) }));
  }, [count]);
  useFrame(() => {
    const t = shared.uTime.value;
    refs.current.forEach((m, i) => {
      const s = seeds[i]!;
      m.position.set(s.x + Math.sin(t * 0.2 + s.a) * 0.6, 0.4 + ((s.y + t * 0.09 * (0.6 + s.s)) % 7.2), s.z);
      m.rotation.set(t * 0.17 + s.a, t * 0.23 + s.a * 2, Math.sin(t * 0.3 + s.a) * 0.4);
    });
  });
  return (
    <>
      {seeds.map((s, i) => (
        <mesh
          key={i}
          scale={s.s}
          ref={(m) => {
            if (m) refs.current[i] = m;
          }}
        >
          <planeGeometry args={[1, 1.35]} />
          <meshStandardMaterial map={map} side={DoubleSide} roughness={0.95} emissive="#8a5a24" emissiveIntensity={0.25} />
        </mesh>
      ))}
    </>
  );
}

export default function Library() {
  useMemo(() => applySky({ zenith: '#1d1533', mid: '#3c2850', low: '#8a4f5e', horizon: '#e0a06a', sun: '#ffb870', dir: [0.1, 0.25, -1], cloud: '#a86f7a', clouds: 0.5, stars: 0.5 }), []);
  const ready = useFonts();
  const tier = useStore((s) => s.tier);
  const chosen = useStore((s) => s.book);
  const tall = useThree((s) => s.size.width / s.size.height < 0.85);
  const slots = tall ? TALL : WIDE;
  const fog = useMemo(() => new Fog('#2a1930', 14, 42), []);

  const floorMap = useDisposable(() => girih({ ground: '#2c1d3a', star: '#3d2a52', cross: '#553249', line: '#a8803f' }, [9, 9]), []);
  const wallMap = useDisposable(() => girih({ ground: '#3b2947', star: '#4c3560', cross: '#7a4a55', line: '#b88c4a' }, [0.32, 0.32]), []);
  const pages = useMemo(() => (ready ? ([manuscript(VERSES.slice(0, 6)), manuscript(VERSES.slice(8, 14)), manuscript(VERSES.slice(0, 6), { glow: true }), manuscript(VERSES.slice(8, 14), { glow: true })] as const) : null), [ready]);
  useEffect(() => () => pages?.forEach((p) => p.dispose()), [pages]);

  const bays = useMemo(() => {
    const out: [number, number, number, number][] = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i - (n - 1) / 2) / n) * Math.PI * 1.42;
      out.push([Math.sin(a) * 11.5, 0, 1.5 - Math.cos(a) * 11.5, -a]);
    }
    return out;
  }, []);
  const panel = useDisposable(() => archPanel(5, 9, 2.9, 5.2, 0.5), []);
  const trim = useDisposable(() => archTrim(2.9, 5.2, 0.15, 0.32), []);
  const clerestory = useDisposable(() => new ShapeGeometry(archFill(1.3, 2)).translate(0, 6.1, 0.27), []);
  const clerestoryTrim = useDisposable(() => archTrim(1.3, 2, 0.09, 0.08).translate(0, 6.1, 0.24), []);
  const niches = useMemo(() => bays.map(([x, y, z, yaw]) => [x, y, z, yaw] as [number, number, number, number]), [bays]);

  const candles = useMemo(() => {
    const r = rng(5);
    const out: [number, number, number][] = [];
    for (const [x, , z, yaw] of bays)
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) out.push([x + Math.cos(yaw) * (side * 1.95 + r.range(-0.2, 0.2)) + Math.sin(yaw) * r.range(0.7, 1.2), 0, z - Math.sin(yaw) * side * 1.95 + Math.cos(yaw) * r.range(0.6, 1.1)]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI - Math.PI;
      out.push([Math.cos(a) * 2.3, 0, -0.4 + Math.sin(a) * 1.5]);
    }
    return out;
  }, [bays]);

  // The chosen book flies to the camera and opens.
  const holders = useRef<Group[]>([]);
  const opens = useMemo(() => CATEGORIES.map(() => ({ current: 0 })), []);
  const targets = useMemo<Target[]>(() => [...CATEGORIES.map(() => ({ at: new Vector3(), radius: 0.72 })), { at: new Vector3(0, 1.5, 0.2), radius: 0.85 }], []);
  const hovered = useRef(-1);
  const drag = useDrag({ minPitch: -0.12, maxPitch: 0.2, speed: 0.35 });
  usePick({
    targets: () => (useStore.getState().book ? [] : targets),
    onHover: (i) => {
      hovered.current = i;
    },
    onPick: (i) => {
      if (i >= 0 && !useStore.getState().book) signals.openBook?.(i < 7 ? CATEGORIES[i]! : 'daily');
    },
  });
  const v = useMemo(() => new Vector3(), []);
  const stand = tall ? new Vector3(0, 3.6, 5.4) : new Vector3(0, 2.75, 5);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = shared.uTime.value;
    CATEGORIES.forEach((c, i) => {
      const g = holders.current[i];
      if (!g) return;
      const mine = chosen === c;
      const [x, y, z] = slots[i]!;
      const bob = Math.sin(t * 0.7 + i * 1.7) * 0.11;
      if (mine) v.copy(stand);
      else v.set(x * (chosen ? 1.12 : 1), y + bob, chosen ? z - 1.6 : z + (hovered.current === i ? 0.5 : 0));
      g.position.lerp(v, 1 - Math.exp(-(mine ? 2.8 : 2.4) * dt));
      const yaw = mine ? 0 : Math.sin(t * 0.4 + i) * 0.16 - x * 0.055 + (hovered.current === i ? 0.2 : 0);
      g.rotation.y = MathUtils.damp(g.rotation.y, yaw, 3, dt);
      g.rotation.x = MathUtils.damp(g.rotation.x, mine ? -0.12 : Math.sin(t * 0.5 + i * 2) * 0.05, 3, dt);
      g.rotation.z = MathUtils.damp(g.rotation.z, mine ? 0 : Math.sin(t * 0.45 + i * 3) * 0.05, 3, dt);
      const o = opens[i]!;
      const near = g.position.distanceTo(stand) < 1.4;
      o.current = MathUtils.damp(o.current, mine && near ? 1 : 0, 2.6, dt);
      targets[i]!.at.copy(g.position);
    });
  });

  useShot((t, shot) => {
    const d = drag.current;
    const book = useStore.getState().book;
    const daily = book === 'daily';
    if (daily) {
      shot.pos.set(0, 3.6, 3.1);
      shot.look.set(0, 1.45, 0.1);
      shot.fov = 40;
    } else if (book) {
      shot.pos.set(0, stand.y + 0.1, tall ? 9.4 : 7.7);
      shot.look.copy(stand);
      shot.fov = 40;
    } else {
      const a = -d.yaw * 0.9;
      const r = 10.4 - d.zoom * 3;
      shot.pos.set(Math.sin(a) * r + Math.sin(t * 0.13) * 0.4, 3 + d.pitch * 4 + Math.sin(t * 0.19) * 0.12, Math.cos(a) * r);
      shot.look.set(0, tall ? 3.6 : 2.75, 0);
      shot.fov = tall ? 44 : 46;
    }
  }, { ease: 1.9 });

  const lights = useRef<PointLight[]>([]);
  useFrame(() => {
    const t = shared.uTime.value;
    lights.current.forEach((l, i) => {
      l.intensity = [40, 26, 26][i]! * (1 + Math.sin(t * 6 + i * 2) * 0.05 + Math.sin(t * 13 + i) * 0.03);
    });
  });
  const lightAt: [number, number, number][] = [[0, 4.6, 4.4], [-6.5, 2.2, -2.5], [6.5, 2.2, -2.5]];

  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky light={0.55} />
      <hemisphereLight args={['#c3a4e6', '#6a4038', 1]} />
      {lightAt.map((p, i) => (
        <pointLight
          key={i}
          position={p}
          color="#ffc78e"
          decay={1.7}
          ref={(l) => {
            if (l) lights.current[i] = l;
          }}
        />
      ))}
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[16, 48]} />
        <meshStandardMaterial map={floorMap} roughness={0.5} metalness={0.15} />
      </mesh>
      <Repeat geometry={panel} at={bays} map={wallMap} color="#c9b0b4" rough={0.8} />
      <Repeat geometry={trim} at={bays} color="#c99a4c" metal={0.8} rough={0.32} />
      <Repeat geometry={clerestoryTrim} at={bays} color="#c99a4c" metal={0.8} rough={0.32} />
      <Repeat geometry={clerestory} at={bays} color="#5a3350" emissive="#c9744f" />
      <mesh position={[0, 5, 1.5]}>
        <cylinderGeometry args={[12.1, 12.1, 10, 48, 1, true]} />
        <meshStandardMaterial color="#4a2f4d" side={DoubleSide} roughness={0.9} />
      </mesh>
      <Shelves at={niches} />
      <mesh position={[0, 9.2, 1.5]} scale={[1, 0.42, 1]}>
        <sphereGeometry args={[12.4, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial map={wallMap} color="#8d6d8c" side={DoubleSide} roughness={0.9} />
      </mesh>
      <Candles at={candles} />

      {/* The great manuscript on its folding stand. */}
      <group position={[0, 0, 0.2]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0.62, 0]} rotation-z={s * 0.72}>
            <boxGeometry args={[0.09, 1.9, 1]} />
            <meshStandardMaterial color="#6b4327" roughness={0.55} />
          </mesh>
        ))}
        {pages &&
          [-1, 1].map((s) => (
            <group key={s} position={[s * 0.56, 1.37, 0]} rotation-z={s * 0.3}>
              <mesh>
                <boxGeometry args={[1.16, 0.08, 1.56]} />
                <meshStandardMaterial color="#d9c08e" roughness={0.9} />
              </mesh>
              <mesh position-y={0.045} rotation-x={-Math.PI / 2}>
                <planeGeometry args={[1.12, 1.52]} />
                <meshStandardMaterial map={pages[s < 0 ? 0 : 1]} emissiveMap={pages[s < 0 ? 2 : 3]} emissive="#ffc561" emissiveIntensity={1.7} roughness={0.9} />
              </mesh>
            </group>
          ))}
        <Glow position={[0, 1.9, 0]} size={5} color="#ff9d42" opacity={0.3} />
      </group>

      {pages &&
        CATEGORIES.map((c, i) => (
          <group
            key={c}
            position={slots[i]}
            ref={(g) => {
              if (g) holders.current[i] = g;
            }}
          >
            <Book title={c} leather={LEATHERS[c]} open={opens[i]!} pages={[pages[0], pages[1]]} />
          </group>
        ))}
      {pages && <FloatingPages map={pages[1]} count={tier === 'low' ? 12 : 30} />}
      <Motes count={tier === 'low' ? 140 : 420} center={[0, 4, 0]} size={[20, 8, 16]} color="#ffcb7d" color2="#ffe9bd" scale={0.8} rise={0.16} />
      <Motes count={90} center={[0, 3, 0.2]} size={[2.4, 3.4, 1.8]} color="#ffc061" color2="#ffe2a0" scale={0.8} rise={0.6} />
    </>
  );
}
