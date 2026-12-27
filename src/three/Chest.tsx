import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, type Group, LatheGeometry, MathUtils, type MeshBasicMaterial, type MeshStandardMaterial, type PointLight, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Glow, useDisposable } from './atmosphere';
import { shared } from './shared';
import { paint, vines } from './textures';

const W = 2.5;
const D = 1.5;
const H = 0.98;
const R = D / 2;
const RISE = 0.86;

/** Everything the opening animates. Read every frame. */
export interface ChestState {
  shake: number;
  /** Light leaking round the edge of the lid. */
  seam: number;
  lock: number;
  lid: number;
  rays: number;
}

/** Engraved bronze with gilded vines, as a colour map and a matching relief. */
function engraving(w: number, h: number, cells: number) {
  const [cw, ch] = [1024, Math.round((1024 * h) / w)];
  const draw = (relief: boolean) =>
    paint(
      cw,
      ch,
      (x) => {
        x.fillStyle = relief ? '#3a3a3a' : '#3a2416';
        x.fillRect(0, 0, cw, ch);
        if (!relief)
          for (let i = 0; i < 900; i++) {
            x.fillStyle = `rgba(${Math.random() > 0.5 ? '120,80,45' : '10,14,12'},.16)`;
            x.beginPath();
            x.arc(Math.random() * cw, Math.random() * ch, Math.random() * 16, 0, 7);
            x.fill();
          }
        const gold = relief ? '#fff' : '#f0c878';
        const pale = relief ? '#ddd' : '#d9a958';
        vines(x, cw, ch, gold, pale, cells);
        x.strokeStyle = gold;
        x.lineWidth = 14;
        x.strokeRect(18, 18, cw - 36, ch - 36);
        x.lineWidth = 4;
        x.strokeRect(42, 42, cw - 84, ch - 84);
        x.fillStyle = gold;
        const n = Math.round((cw - 90) / 26);
        for (let i = 0; i <= n; i++)
          for (const y of [30, ch - 30]) {
            x.beginPath();
            x.arc(45 + ((cw - 90) * i) / n, y, 4.5, 0, 7);
            x.fill();
          }
      },
      { color: !relief },
    );
  return { map: draw(false), relief: draw(true) };
}

/** Half-barrel lid: hinge line at the origin, body reaching towards +z. */
function lidShell(radius: number) {
  const g = new CylinderGeometry(radius, radius, W, 40, 1, true, -Math.PI / 2, Math.PI);
  // The cylinder's arc runs over +z. Turn it so the axis lies along x and the arc over +y.
  g.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  g.scale(1, RISE, 1).translate(0, 0, R);
  return g;
}

function makeParts() {
  const long = engraving(W, H, 3);
  const short = engraving(D, H, 2);
  const top = engraving(Math.PI * R * 0.94, W, 2);
  top.map.center.set(0.5, 0.5);
  const t = 0.07;
  const gilt: BufferGeometry[] = [];
  const add = (g: BufferGeometry, x: number, y: number, z: number) => gilt.push(g.translate(x, y, z));
  // Mouldings round the foot and mouth of the body, and up its corners.
  for (const y of [0.05, H - 0.04]) {
    for (const s of [-1, 1]) {
      add(new BoxGeometry(W + 0.14, 0.1, 0.09), 0, y, s * (R + 0.02));
      add(new BoxGeometry(0.09, 0.1, D + 0.12), s * (W / 2 + 0.02), y, 0);
    }
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      add(new CylinderGeometry(0.075, 0.075, H, 10), sx * (W / 2), H / 2, sz * R);
      const foot = new LatheGeometry([[0, 0], [0.09, 0.01], [0.15, 0.08], [0.13, 0.17], [0.07, 0.23], [0.1, 0.28]].map(([x, y]) => new Vector2(x, y)), 18);
      add(foot, sx * (W / 2 - 0.05), -0.27, sz * (R - 0.05));
    }
  // Straps down the front with studs.
  for (const x of [-0.72, 0.72]) {
    add(new BoxGeometry(0.17, H, 0.04), x, H / 2, R + 0.03);
    for (let i = 0; i < 5; i++) add(new SphereGeometry(0.034, 10, 8), x, 0.14 + i * 0.18, R + 0.055);
  }
  // Ring handles on each end.
  for (const s of [-1, 1]) add(new TorusGeometry(0.17, 0.028, 8, 28).rotateY(Math.PI / 2), s * (W / 2 + 0.09), H * 0.5, 0);

  const lidGilt: BufferGeometry[] = [];
  const addLid = (g: BufferGeometry, x: number, y: number, z: number) => lidGilt.push(g.translate(x, y, z));
  for (const x of [-W / 2, -0.72, 0.72, W / 2]) {
    const band = new CylinderGeometry(R + 0.03, R + 0.03, x === -0.72 || x === 0.72 ? 0.17 : 0.1, 36, 1, true, -Math.PI / 2, Math.PI);
    band.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, RISE, 1);
    addLid(band, x, 0, R);
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      addLid(new SphereGeometry(0.03, 8, 6), x, Math.sin(a) * (R + 0.04) * RISE, R + Math.cos(a) * (R + 0.04));
    }
  }
  addLid(new BoxGeometry(W + 0.12, 0.08, 0.09), 0, 0.03, D + 0.02);
  for (const s of [-1, 1]) addLid(new BoxGeometry(0.09, 0.08, D), s * (W / 2 + 0.02), 0.03, R);
  // Hinges: leaves on the lid, barrels on the line it turns about.
  for (const x of [-0.8, 0, 0.8]) {
    addLid(new CylinderGeometry(0.05, 0.05, 0.3, 12).rotateZ(Math.PI / 2), x, 0, -0.04);
    addLid(new BoxGeometry(0.24, 0.02, 0.2).rotateX(-0.95), x, 0.1, 0.01);
  }

  const cap = new Shape();
  cap.absellipse(0, 0, R, R * RISE, 0, Math.PI, false, 0);
  cap.closePath();
  const plate = new Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const r = i % 2 ? 0.2 : 0.265;
    plate[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 1.1);
  }
  const merged = mergeGeometries(gilt.map((g) => g.toNonIndexed()))!;
  const mergedLid = mergeGeometries(lidGilt.map((g) => g.toNonIndexed()))!;
  [...gilt, ...lidGilt].forEach((g) => g.dispose());
  const parts = {
    long,
    short,
    top,
    t,
    gilt: merged,
    lidGilt: mergedLid,
    shell: lidShell(R),
    lining: lidShell(R - 0.06),
    cap: new ShapeGeometry(cap, 24),
    plate: new ShapeGeometry(plate),
  };
  return Object.assign(parts, {
    dispose() {
      for (const p of [long.map, long.relief, short.map, short.relief, top.map, top.relief, parts.gilt, parts.lidGilt, parts.shell, parts.lining, parts.cap, parts.plate]) p.dispose();
    },
  });
}

/** Shafts of light that fan up out of the open chest. */
function Rays({ state }: { state: ChestState }) {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uOn: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uOn; varying vec2 vUv;
          void main(){
            vec2 p = vec2((vUv.x - .5)*9., vUv.y*7. + .5);
            float a = atan(p.x, p.y); float d = length(p);
            float rays = .5 + .5*sin(a*17. + uTime*.33) * sin(a*29. - uTime*.21 + 1.);
            rays = mix(.35, 1., pow(clamp(rays, 0., 1.), 1.6));
            float cone = smoothstep(.95, .2, abs(a));
            float fall = exp(-d*.5)*smoothstep(.45, 1., d);
            vec3 c = mix(vec3(1., .55, .2), vec3(1., .86, .55), exp(-d*.35));
            gl_FragColor = vec4(c*rays*cone*fall*uOn*1.35, 1.);
          }`,
      }),
    [],
  );
  useFrame(() => {
    material.uniforms.uOn!.value = state.rays;
  });
  return (
    <mesh position={[0, H + 3, 0]} material={material}>
      <planeGeometry args={[9, 7]} />
    </mesh>
  );
}

export function Chest({ state }: { state: ChestState }) {
  const p = useDisposable(makeParts, []);
  const body = useRef<Group>(null);
  const lid = useRef<Group>(null);
  const hasp = useRef<Group>(null);
  const lock = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const hoard = useRef<MeshStandardMaterial>(null);
  const seam = useRef<MeshBasicMaterial>(null);

  useFrame(() => {
    const t = shared.uTime.value;
    const s = state;
    body.current!.rotation.z = s.shake * 0.022 * Math.sin(t * 41);
    body.current!.position.x = s.shake * 0.02 * Math.sin(t * 53);
    body.current!.position.y = s.shake * 0.014 * Math.abs(Math.sin(t * 37));
    // The lid also trembles against the lock before it gives.
    lid.current!.rotation.x = -s.lid * 1.92 - s.shake * 0.014 * Math.abs(Math.sin(t * 31));
    hasp.current!.rotation.x = -MathUtils.smootherstep(s.lock, 0.25, 1) * 2.1;
    const drop = MathUtils.smoothstep(s.lock, 0, 1);
    lock.current!.position.set(drop * 0.1, -0.1 - drop * drop * 2.6, R + 0.13 + drop * 0.55);
    lock.current!.rotation.set(drop * 1.6, 0, drop * 1.1);
    lock.current!.visible = s.lock < 0.98;
    const inside = Math.max(s.seam * 0.45, s.lid);
    light.current!.intensity = inside * 34;
    hoard.current!.emissiveIntensity = 0.4 + inside * 2.3;
    seam.current!.opacity = s.seam * (0.75 + 0.25 * Math.sin(t * 9)) * (1 - s.lid);
  });

  const gold = <meshStandardMaterial color="#f3c873" metalness={1} roughness={0.28} envMapIntensity={1.5} />;
  const panel = (e: { map: MeshStandardMaterial['map']; relief: MeshStandardMaterial['bumpMap'] }) => (
    <meshStandardMaterial map={e.map} bumpMap={e.relief} bumpScale={5} metalness={0.82} roughness={0.42} envMapIntensity={1.5} side={DoubleSide} />
  );
  return (
    <group ref={body}>
      <group>
        {[-1, 1].map((s) => (
          <mesh key={`l${s}`} position={[0, H / 2, s * (R - p.t / 2)]} rotation-y={s < 0 ? Math.PI : 0}>
            <boxGeometry args={[W, H, p.t]} />
            {panel(p.long)}
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`s${s}`} position={[s * (W / 2 - p.t / 2), H / 2, 0]} rotation-y={(s * Math.PI) / 2}>
            <boxGeometry args={[D, H, p.t]} />
            {panel(p.short)}
          </mesh>
        ))}
        <mesh position-y={0.03}>
          <boxGeometry args={[W, 0.06, D]} />
          <meshStandardMaterial color="#2a1a10" metalness={0.7} roughness={0.5} />
        </mesh>
        <mesh geometry={p.gilt}>{gold}</mesh>
        {/* What it holds: a mound of light. */}
        <mesh position={[0, 0.42, 0]} scale={[W * 0.46, 0.42, D * 0.45]}>
          <sphereGeometry args={[1, 36, 18]} />
          <meshStandardMaterial ref={hoard} color="#f0b850" metalness={0.6} roughness={0.35} emissive="#ff9f38" bumpMap={p.long.relief} bumpScale={12} />
        </mesh>
        <mesh position={[0, H + 0.005, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[W + 0.2, D + 0.2]} />
          <meshBasicMaterial ref={seam} color="#ffc66a" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} />
        </mesh>
        <mesh geometry={p.plate} position={[0, H - 0.36, R + 0.035]}>
          <meshStandardMaterial color="#f0c36a" metalness={1} roughness={0.25} side={DoubleSide} envMapIntensity={1.6} />
        </mesh>
      </group>

      {/* The lock itself hangs from the hasp until it is released. */}
      <group ref={lock}>
        <group position-y={H - 0.28}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.15, 0.15, 0.09, 28]} />
            <meshStandardMaterial color="#8c5a26" metalness={1} roughness={0.32} envMapIntensity={1.6} />
          </mesh>
          <mesh position-y={0.13}>
            <torusGeometry args={[0.085, 0.022, 8, 24, Math.PI]} />
            {gold}
          </mesh>
          <mesh position-z={0.047}>
            <torusGeometry args={[0.105, 0.012, 8, 28]} />
            {gold}
          </mesh>
          <mesh position={[0, 0.02, 0.048]}>
            <circleGeometry args={[0.026, 16]} />
            <meshBasicMaterial color="#120a06" />
          </mesh>
          <mesh position={[0, -0.03, 0.048]}>
            <planeGeometry args={[0.02, 0.075]} />
            <meshBasicMaterial color="#120a06" />
          </mesh>
        </group>
      </group>

      <group ref={lid} position={[0, H + 0.01, -R]}>
        <mesh geometry={p.shell}>{panel(p.top)}</mesh>
        <mesh geometry={p.lining}>
          <meshStandardMaterial color="#7a3f52" roughness={0.75} side={DoubleSide} emissive="#a8552c" emissiveIntensity={0.3} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={p.cap} position={[s * (W / 2 - 0.01), 0, R]} rotation-y={(s * Math.PI) / 2}>
            <meshStandardMaterial color="#5b3a1e" metalness={0.8} roughness={0.42} side={DoubleSide} />
          </mesh>
        ))}
        <mesh geometry={p.lidGilt}>
          <meshStandardMaterial color="#f3c873" metalness={1} roughness={0.28} envMapIntensity={1.5} side={DoubleSide} />
        </mesh>
        <group ref={hasp} position={[0, 0.06, D + 0.075]}>
          <mesh position-y={-0.1}>
            <boxGeometry args={[0.15, 0.32, 0.035]} />
            {gold}
          </mesh>
        </group>
      </group>

      <pointLight ref={light} position={[0, 1.15, 0.1]} color="#ffc47a" decay={1.6} intensity={0} />
      <Rays state={state} />
      <InnerGlow state={state} />
    </group>
  );
}

function InnerGlow({ state }: { state: ChestState }) {
  const ref = useRef<Group>(null);
  const levels = useMemo(() => [0.9], []);
  useFrame(() => {
    ref.current!.scale.setScalar(1);
    ref.current!.visible = state.lid > 0.02;
  });
  return (
    <group ref={ref}>
      {levels.map((o) => (
        <Glow key={o} position={[0, 1.2, 0]} size={5.6} color="#ffb04a" opacity={o} />
      ))}
    </group>
  );
}
