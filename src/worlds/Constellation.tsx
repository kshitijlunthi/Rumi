import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Group, MathUtils, type Mesh, ShaderMaterial, TorusGeometry, Vector3 } from 'three';
import { CLUSTERS } from '../content/reflections';
import { rng } from '../lib/random';
import { useStore } from '../state/store';
import { Glow, Motes, Sky, useDisposable } from '../three/atmosphere';
import { useDrag, useShot } from '../three/camera';
import { usePick, type Target } from '../three/pick';
import { NOISE, applySky, shared } from '../three/shared';
import { paint } from '../three/textures';

const HUES = ['#ff9fb8', '#ffd08a', '#c3a6ff', '#9fe3d0', '#f3a3e0', '#ffc6a0', '#a9c8ff'];
const R = 26;

/** Themes sit around the sky like the signs of a zodiac. */
const bearing = (i: number) => ({ yaw: (i / CLUSTERS.length) * Math.PI * 2, pitch: [0.12, -0.16, 0.26, -0.06, 0.2, -0.2, 0.05][i]! });
function toward(yaw: number, pitch: number, r: number, out = new Vector3()) {
  return out.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, -Math.cos(yaw) * Math.cos(pitch) * r);
}

function layout() {
  const stars: { at: Vector3; cluster: number; index: number }[] = [];
  const lines: { a: Vector3; b: Vector3; cluster: number; t: number }[] = [];
  CLUSTERS.forEach((c, k) => {
    const r = rng(k * 53 + 9);
    const b = bearing(k);
    const own: Vector3[] = [];
    c.passages.forEach((_, i) => {
      const a = i * 2.39996 + k;
      const d = 0.09 + 0.225 * Math.sqrt((i + 0.4) / c.passages.length);
      own.push(toward(b.yaw + (Math.cos(a) * d + r.range(-0.03, 0.03)) * 1.15, b.pitch + Math.sin(a) * d * 0.82, R + r.range(-3, 3)));
    });
    own.forEach((at, index) => stars.push({ at, cluster: k, index }));
    // Join each star to its nearest already-joined neighbour, which draws a branching figure without crossings.
    const joined = [0];
    const rest = own.map((_, i) => i).slice(1);
    while (rest.length) {
      let best = [0, 0, Infinity] as [number, number, number];
      for (const j of joined) for (const o of rest) {
        const d = own[j]!.distanceTo(own[o]!);
        if (d < best[2]) best = [j, o, d];
      }
      lines.push({ a: own[best[0]]!, b: own[best[1]]!, cluster: k, t: joined.length / own.length });
      joined.push(best[1]);
      rest.splice(rest.indexOf(best[1]), 1);
    }
  });
  return { stars, lines };
}

/** Thousands of background stars in a tilted river across the sky. */
function StarRiver({ count }: { count: number }) {
  const geometry = useDisposable(() => {
    const r = rng(77);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const info = new Float32Array(count * 2);
    const c = new Color();
    for (let i = 0; i < count; i++) {
      const river = r() < 0.62;
      const yaw = r() * Math.PI * 2;
      const spread = river ? ((r() + r() + r()) / 1.5 - 1) * 0.42 : Math.asin(r() * 2 - 1);
      const pitch = river ? spread + Math.sin(yaw) * 0.5 : spread;
      toward(yaw, pitch, r.range(48, 160)).toArray(pos, i * 3);
      c.set(r.pick(['#ffffff', '#ffe9c9', '#cbd6ff', '#f5c6e6', '#ffd9a0'])).toArray(col, i * 3);
      info[i * 2] = r() ** 3;
      info[i * 2 + 1] = r();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setAttribute('aInfo', new BufferAttribute(info, 2));
    return g;
  }, [count]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uPixel: shared.uPixel },
        vertexShader: /* glsl */ `
          attribute vec3 color; attribute vec2 aInfo; uniform float uTime, uPixel; varying vec3 vC;
          void main(){
            vec4 mv = modelViewMatrix*vec4(position, 1.);
            float twinkle = .65 + .35*sin(uTime*(.6 + aInfo.y*2.) + aInfo.y*90.);
            vC = color*twinkle*(.35 + aInfo.x*1.3);
            gl_PointSize = max(1.4, uPixel*(.0022 + aInfo.x*.0075));
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC*(exp(-d*d*4.)*smoothstep(1., .6, d)), 1.); }`,
      }),
    [],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** The figures themselves: bright stars and the light that runs between them. */
function Figures({ hovered }: { hovered: { value: number } }) {
  const { stars, lines } = sky;
  const cluster = useMemo(() => ({ value: -1 }), []);
  useFrame(() => {
    cluster.value = useStore.getState().cluster ?? -1;
  });
  const points = useDisposable(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(stars.length * 3);
    const col = new Float32Array(stars.length * 3);
    const id = new Float32Array(stars.length * 2);
    stars.forEach((s, i) => {
      s.at.toArray(pos, i * 3);
      new Color(HUES[s.cluster]).toArray(col, i * 3);
      id.set([i, s.cluster], i * 2);
    });
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setAttribute('aId', new BufferAttribute(id, 2));
    return g;
  }, []);
  const starMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uPixel: shared.uPixel, uHover: hovered, uCluster: cluster },
        vertexShader: /* glsl */ `
          attribute vec3 color; attribute vec2 aId; uniform float uTime, uPixel, uHover, uCluster; varying vec3 vC; varying float vHot; varying float vSpin;
          void main(){
            vec4 mv = modelViewMatrix*vec4(position, 1.);
            vHot = step(abs(aId.x - uHover), .5);
            float lit = uCluster < -.5 ? 1. : mix(.35, 1.3, step(abs(aId.y - uCluster), .5));
            vC = color*lit*(.85 + .2*sin(uTime*1.3 + aId.x*2.4));
            vSpin = uTime*.05 + aId.x;
            gl_PointSize = uPixel*(.075 + .05*vHot)*26./max(-mv.z, 6.);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vC; varying float vHot; varying float vSpin;
          void main(){
            vec2 p = (gl_PointCoord - .5)*2.; float d = length(p);
            float c = cos(.3), s = sin(.3); p = mat2(c, -s, s, c)*p;
            float rays = exp(-abs(p.x)*26.)*exp(-abs(p.y)*4.2) + exp(-abs(p.y)*26.)*exp(-abs(p.x)*4.2);
            float ring = smoothstep(.05, 0., abs(d - .52))*vHot*.6;
            float core = exp(-d*d*95.)*2.6 + exp(-d*7.)*.75;
            gl_FragColor = vec4((vC*(core + rays*.65 + ring) + vec3(1.)*exp(-d*d*150.))*smoothstep(1., .55, d), 1.);
          }`,
      }),
    [],
  );
  const threads = useDisposable(() => {
    const g = new BufferGeometry();
    const pos: number[] = [];
    const col: number[] = [];
    const info: number[] = [];
    for (const l of lines) {
      const c = new Color(HUES[l.cluster]);
      const seg = 12;
      for (let i = 0; i < seg; i++)
        for (const k of [i, i + 1]) {
          pos.push(...new Vector3().lerpVectors(l.a, l.b, k / seg).toArray());
          col.push(...c.toArray());
          info.push(k / seg, l.cluster, l.t);
        }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 3));
    return g;
  }, []);
  const threadMaterial = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uCluster: cluster },
        vertexShader: /* glsl */ `attribute vec3 color, aInfo; varying vec3 vC, vI; void main(){ vC = color; vI = aInfo; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uCluster; varying vec3 vC, vI;
          void main(){
            float gap = (fract(uTime*.16 - vI.z + vI.y*.13) - vI.x*.3 - .3)*9.;
            float pulse = exp(-gap*gap);
            float ends = smoothstep(0., .14, vI.x)*smoothstep(1., .86, vI.x);
            float lit = uCluster < -.5 ? .5 : mix(.14, 1., step(abs(vI.y - uCluster), .5));
            gl_FragColor = vec4(vC*(lit + pulse*.9)*ends, 1.);
          }`,
      }),
    [],
  );
  return (
    <>
      <points geometry={points} material={starMaterial} frustumCulled={false} />
      <lineSegments geometry={threads} material={threadMaterial} frustumCulled={false} />
    </>
  );
}

/** A planet with drifting bands and a lit edge. */
function Planet({ position, radius, colors, ring }: { position: [number, number, number]; radius: number; colors: [string, string]; ring?: string }) {
  const ref = useRef<Mesh>(null);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: shared.uTime, uA: { value: new Color(colors[0]) }, uB: { value: new Color(colors[1]) } },
        vertexShader: /* glsl */ `varying vec3 vP, vN, vV; void main(){ vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position, 1.); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uA, uB; varying vec3 vP, vN, vV; ${NOISE}
          void main(){
            vec3 n = normalize(vN); float y = normalize(vP).y;
            float swirl = fbm(vec2(atan(vP.z, vP.x)*2. + uTime*.02, y*3.));
            float bands = .5 + .5*sin(y*13. + swirl*6.);
            vec3 c = mix(uA, uB, bands*.7 + swirl*.3);
            float day = max(dot(n, normalize(vec3(-.6, .5, .5))), 0.);
            float rim = pow(1. - clamp(dot(n, vV), 0., 1.), 3.);
            gl_FragColor = vec4(c*(day*.95 + .06) + uB*rim*(.25 + day), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = shared.uTime.value * 0.03;
  });
  return (
    <group position={position} rotation={[0.35, 0, 0.3]}>
      <mesh ref={ref} material={material}>
        <sphereGeometry args={[radius, 48, 32]} />
      </mesh>
      {ring &&
        [1.36, 1.5, 1.58, 1.78, 1.94, 2.06].map((k, i) => (
          <mesh key={k} rotation-x={-Math.PI / 2.05}>
            <ringGeometry args={[radius * k, radius * (k + [0.1, 0.05, 0.17, 0.12, 0.05, 0.03][i]!), 128, 1]} />
            <meshBasicMaterial color={ring} transparent opacity={[0.1, 0.2, 0.32, 0.22, 0.13, 0.08][i]} side={2} depthWrite={false} blending={AdditiveBlending} />
          </mesh>
        ))
      }
    </group>
  );
}

/** Love is the astrolabe of God's mysteries: an armillary sphere turning at the centre. */
function Astrolabe() {
  const rings = useRef<Group[]>([]);
  const etched = useDisposable(
    () =>
      paint(1024, 32, (x) => {
        x.fillStyle = '#777';
        x.fillRect(0, 0, 1024, 32);
        x.fillStyle = '#fff';
        for (let i = 0; i < 180; i++) x.fillRect((i / 180) * 1024, i % 5 ? 20 : 6, 2, 30);
      }, { color: false, repeat: [2, 1] }),
    [],
  );
  const sizes = [4.6, 4.05, 3.5, 2.95];
  const torus = useMemo(() => sizes.map((s) => new TorusGeometry(s, 0.055, 6, 120).scale(1, 1, 2.6)), []);
  useEffect(() => () => torus.forEach((g) => g.dispose()), [torus]);
  useFrame(() => {
    const t = shared.uTime.value * 0.12;
    rings.current.forEach((g, i) => g.rotation.set(t * (0.7 + i * 0.35) + i, t * (1 - i * 0.3) + i * 1.3, i * 0.6));
  });
  return (
    <group position={[0, -5.6, 0]} scale={0.62}>
      {torus.map((g, i) => (
        <group
          key={i}
          ref={(node) => {
            if (node) rings.current[i] = node;
          }}
        >
          <mesh geometry={g}>
            <meshStandardMaterial color="#e2b865" metalness={0.95} roughness={0.28} bumpMap={etched} bumpScale={2} emissive="#6b3f10" emissiveIntensity={0.5} />
          </mesh>
        </group>
      ))}
      <Glow position={[0, 0, 0]} size={11} color="#ffb765" opacity={0.75} />
      <mesh>
        <sphereGeometry args={[0.7, 32, 24]} />
        <meshBasicMaterial color="#ffe6b0" />
      </mesh>
    </group>
  );
}

const sky = layout();

export default function Constellation() {
  useMemo(() => applySky({ zenith: '#0b1022', mid: '#10182b', low: '#1b1a3a', horizon: '#2a1f45', sun: '#ffd9a0', dir: [-0.6, 0.5, 0.5], clouds: 0, stars: 0.4 }), []);
  const tier = useStore((s) => s.tier);
  const cluster = useStore((s) => s.cluster);
  const hovered = useMemo(() => ({ value: -1 }), []);
  const drag = useDrag({ minPitch: -0.7, maxPitch: 0.75, speed: 0.5 });
  const targets = useMemo<Target[]>(() => sky.stars.map((s) => ({ at: s.at, radius: 0.5 })), []);
  const facing = useRef<{ yaw: number; pitch: number } | null>(null);

  const open = (i: number) => {
    const s = sky.stars[i]!;
    useStore.getState().set({ cluster: s.cluster, passage: CLUSTERS[s.cluster]!.passages[s.index]! });
  };
  usePick({
    targets: () => targets,
    slack: 0.022,
    onHover: (i) => {
      hovered.value = i;
    },
    onPick: (i) => {
      if (i >= 0) open(i);
      else useStore.getState().set({ passage: null });
    },
  });

  // Turn towards a theme by the shortest way round.
  useEffect(() => {
    if (cluster === null) {
      facing.current = null;
      return;
    }
    const b = bearing(cluster);
    const now = drag.current.yaw;
    const turn = MathUtils.euclideanModulo(b.yaw - now + Math.PI, Math.PI * 2) - Math.PI;
    facing.current = { yaw: now + turn, pitch: b.pitch };
  }, [cluster, drag]);

  const v = useMemo(() => new Vector3(), []);
  useShot((_, shot, dt) => {
    const d = drag.current;
    if (d.active && d.moved > 6) facing.current = null;
    if (facing.current) {
      d.yaw = MathUtils.damp(d.yaw, facing.current.yaw, 2.2, dt);
      d.pitch = MathUtils.damp(d.pitch, facing.current.pitch, 2.2, dt);
    } else if (!d.active && d.idle > 2 && !useStore.getState().reducedMotion) d.yaw += dt * 0.022;
    // With words on the right, keep the figure in the open left half.
    const reading = useStore.getState().passage && innerWidth >= 768;
    toward(d.yaw + (reading ? 0.27 : 0), d.pitch - 0.03, 1, v);
    shot.pos.copy(v).multiplyScalar(-9 + d.zoom * 14).add(new Vector3(0, 1.2, 0));
    shot.look.copy(v).multiplyScalar(R);
    shot.fov = 48;
  }, { ease: 6, sway: 0.5 });

  return (
    <>
      <Sky nebula={1} light={1.4} />
      <directionalLight position={[-6, 8, 5]} intensity={2.2} color="#ffe0b5" />
      <StarRiver count={{ low: 3500, medium: 8000, high: 14000 }[tier]} />
      <Figures hovered={hovered} />
      <Astrolabe />
      <Planet position={[34, 13, -48]} radius={6} colors={['#8a6bc0', '#f0b9c9']} ring="#f3d6a8" />
      <Planet position={[-52, 20, 14]} radius={4} colors={['#c98a5a', '#ffe0b0']} />
      <Planet position={[14, -17, 52]} radius={5} colors={['#3f6f8f', '#a9d8d0']} />
      <Motes count={tier === 'low' ? 200 : 600} size={[46, 30, 46]} color="#d9c2ff" color2="#ffd9b0" scale={1} rise={0.05} swirl={0.01} opacity={0.6} />
    </>
  );
}
