import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Fog, type Group, LatheGeometry, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { DERVISH_THOUGHTS } from '../content/reflections';
import { pickOther, rng } from '../lib/random';
import { useStore } from '../state/store';
import { DriftingPetals, Glow, Motes, Sky, useDisposable } from '../three/atmosphere';
import { Candles, Repeat, archTrim } from '../three/architecture';
import { useDrag, useShot } from '../three/camera';
import { usePick } from '../three/pick';
import { applySky, shared } from '../three/shared';
import { girih } from '../three/textures';

/** Radians per second at full whirl. */
const SPEED = 3.1;

/** Cloth of the skirt: a surface computed in the shader from angle and distance to the waist. */
function clothMaterial() {
  const material = new MeshStandardMaterial({ color: '#efe6d6', roughness: 0.85, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime; varying float vDrop; varying float vFold;
        float foldAt(float a, float v){
          // Folds trail behind the turn, more the further they are from the waist.
          float lag = v*v*.9;
          float f = sin(a*9. + lag*9.) * .62 + sin(a*14. + lag*14. + 1.7) * .25 + sin(a*5. + lag*5. + .6) * .3;
          return f;
        }
        vec3 cloth(float a, float v){
          float breathe = .5 + .5*sin(uTime*.42);
          float flare = 1.5 + .12*breathe;
          float r = .165 + flare*pow(v, .92);
          float drop = .84 - .1*breathe;
          float y = -drop*(1. - exp(-v*2.7))*1.02 + .1*v*v*breathe;
          // Slow waves run around the hem against the turn.
          y += v*v*(.085*sin(a*3. + uTime*2.4) + .05*sin(a*2. - uTime*1.7 + 1.) + .02*sin(a*7. + uTime*4.));
          float f = foldAt(a, v);
          float depth = .012 + .075*v*(1.1 - .3*v);
          r += f*depth*.55; y += f*depth*.8;
          return vec3(cos(a)*r, y, sin(a)*r);
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        float ca = uv.x*6.2831853, cv = uv.y;
        vec3 at = cloth(ca, cv);
        vec3 da = cloth(ca + .01, cv) - at, dv = cloth(ca, cv + .01) - at;
        vec3 objectNormal = normalize(cross(da, dv));`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = at; vDrop = cv; vFold = foldAt(ca, cv);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDrop; varying float vFold;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        diffuseColor.rgb *= mix(.42, 1.05, smoothstep(-1., .75, vFold));
        diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .22, vDrop));
        float hem = smoothstep(.945, .955, vDrop)*smoothstep(.985, .975, vDrop);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .58, .28), hem*.8);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        float edge = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.);
        totalEmissiveRadiance += vec3(1., .74, .5)*(edge*.2 + .01);
        if (!gl_FrontFacing) totalEmissiveRadiance += vec3(.9, .5, .3)*.1;`,
      );
  };
  return material;
}

/** Tube whose radius follows a list, for sleeves and arms. */
function limb(points: [number, number, number][], radii: number[], sides = 14) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const steps = 18;
  const frames = curve.computeFrenetFrames(steps);
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const u = f - k;
    const r = radii[k]! + (radii[k + 1]! - radii[k]!) * u * u * (3 - 2 * u);
    curve.getPointAt(t, p);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const n = frames.normals[i]!;
      const b = frames.binormals[i]!;
      // Soft creases across the sleeve.
      const rr = r * (1 + 0.05 * Math.sin(a * 3 + t * 14) + 0.035 * Math.sin(t * 34 + a));
      pos.push(p.x + (Math.cos(a) * n.x + Math.sin(a) * b.x) * rr, p.y + (Math.cos(a) * n.y + Math.sin(a) * b.y) * rr, p.z + (Math.cos(a) * n.z + Math.sin(a) * b.z) * rr);
      if (i < steps && j < sides) {
        const q = i * (sides + 1) + j;
        idx.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Hand({ position, rotation }: { position: [number, number, number]; rotation: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh scale={[0.05, 0.018, 0.042]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshStandardMaterial color="#c99572" roughness={0.6} />
      </mesh>
      {[-0.026, -0.009, 0.009, 0.026].map((z, i) => (
        <mesh key={z} position={[0.062, 0.003 - Math.abs(z) * 0.15, z]} rotation={[0, -z * 5, Math.PI / 2 + 0.1]}>
          <capsuleGeometry args={[0.0085, [0.045, 0.058, 0.055, 0.04][i]!, 3, 8]} />
          <meshStandardMaterial color="#c99572" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0.02, 0.004, 0.046]} rotation={[0.9, 0, 1.1]}>
        <capsuleGeometry args={[0.0095, 0.038, 3, 8]} />
        <meshStandardMaterial color="#c99572" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Dervish() {
  const turn = useRef<Group>(null);
  const skirt = useDisposable(() => new PlaneGeometry(1, 1, 220, 44), []);
  const cloth = useDisposable(clothMaterial, []);
  const parts = useMemo(() => {
    const jacket = new LatheGeometry(
      [[0.168, 0], [0.158, 0.06], [0.17, 0.16], [0.192, 0.3], [0.196, 0.38], [0.165, 0.455], [0.085, 0.5], [0.056, 0.53]].map(([x, y]) => new Vector2(x, y)),
      36,
    ).scale(1.12, 1, 0.8);
    const hat = new LatheGeometry(
      [[0.098, 0], [0.1, 0.02], [0.096, 0.1], [0.088, 0.22], [0.08, 0.275], [0.06, 0.302], [0.03, 0.314], [0, 0.317]].map(([x, y]) => new Vector2(x, y)),
      32,
    );
    // The right hand is lifted to receive, the left is lowered to give.
    const right = limb([[0.13, 0.4, 0], [0.32, 0.47, 0.02], [0.52, 0.62, 0.03], [0.68, 0.8, 0.02]], [0.085, 0.082, 0.075, 0.098]);
    const left = limb([[-0.13, 0.4, 0], [-0.33, 0.43, 0.02], [-0.55, 0.44, 0.03], [-0.77, 0.38, 0.02]], [0.085, 0.082, 0.075, 0.098]);
    return { jacket, hat, right, left };
  }, []);
  const white = <meshStandardMaterial color="#f7eedd" roughness={0.85} side={DoubleSide} emissive="#a4683a" emissiveIntensity={0.07} />;
  const skin = <meshStandardMaterial color="#c99572" roughness={0.6} />;

  useFrame((_, delta) => {
    const slow = useStore.getState().reducedMotion ? 0.15 : 1;
    // Turning is anticlockwise, around the heart.
    turn.current!.rotation.y += Math.min(delta, 0.05) * SPEED * slow * (0.92 + 0.08 * Math.sin(shared.uTime.value * 0.42));
  });
  return (
    <group ref={turn}>
      <mesh geometry={skirt} material={cloth} position-y={1.2} frustumCulled={false} />
      {[-0.055, 0.055].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.5, 0]}>
            <cylinderGeometry args={[0.05, 0.036, 0.9, 12]} />
            {white}
          </mesh>
          <mesh position={[x, 0.045, 0.03]} scale={[0.045, 0.045, 0.1]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#2a1b17" roughness={0.5} />
          </mesh>
        </group>
      ))}
      <group position-y={1.18} rotation={[0.02, 0, -0.03]}>
        <mesh geometry={parts.jacket}>{white}</mesh>
        <mesh position-y={0.035} scale={[1.13, 1, 0.82]}>
          <cylinderGeometry args={[0.166, 0.172, 0.085, 36, 1, true]} />
          <meshStandardMaterial color="#33203f" roughness={0.6} side={DoubleSide} />
        </mesh>
        <mesh geometry={parts.right}>{white}</mesh>
        <mesh geometry={parts.left}>{white}</mesh>
        <Hand position={[0.71, 0.835, 0.02]} rotation={[0, 0, 0.5]} />
        <Hand position={[-0.8, 0.365, 0.02]} rotation={[Math.PI, Math.PI, 0.25]} />
        <group position-y={0.52} rotation={[0.1, 0.5, -0.3]}>
          <mesh position-y={0.02}>
            <cylinderGeometry args={[0.046, 0.055, 0.1, 16]} />
            {skin}
          </mesh>
          <mesh position={[0, 0.135, 0.006]} scale={[0.083, 0.112, 0.096]}>
            <sphereGeometry args={[1, 28, 22]} />
            {skin}
          </mesh>
          <mesh position={[0, 0.132, 0.101]} rotation-x={-0.25} scale={[0.012, 0.03, 0.018]}>
            <sphereGeometry args={[1, 12, 10]} />
            {skin}
          </mesh>
          <mesh position={[0, 0.075, 0.03]} scale={[0.074, 0.062, 0.076]}>
            <sphereGeometry args={[1, 20, 16]} />
            <meshStandardMaterial color="#3a2720" roughness={0.95} />
          </mesh>
          {[-0.031, 0.031].map((x) => (
            <mesh key={x} position={[x, 0.155, 0.091]} rotation-z={x * 3} scale={[0.017, 0.0045, 0.008]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#33211b" roughness={0.9} />
            </mesh>
          ))}
          <mesh geometry={parts.hat} position-y={0.175} rotation-x={-0.08}>
            <meshStandardMaterial color="#b98a55" roughness={0.95} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Threads of gold drawn upward around the turning figure. */
function Spirals({ count }: { count: number }) {
  const geometry = useDisposable(() => {
    const r = rng(12);
    const g = new BufferGeometry();
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 4));
    return g;
  }, [count]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uPixel: shared.uPixel, uA: { value: new Color('#ffcf7a') }, uB: { value: new Color('#ffb3c7') } },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uPixel; uniform vec3 uA, uB; varying vec3 vC;
          void main(){
            float arm = floor(aSeed.x*5.)/5.;
            float t = fract(aSeed.y + uTime*.055*(.8 + aSeed.w*.4));
            float r = 1.35 + 2.6*pow(1. - t, 1.6) + (aSeed.z - .5)*.55 + t*.9;
            float a = arm*6.2831 + t*8.5 + uTime*.55 + (aSeed.w - .5)*.5;
            vec3 p = vec3(cos(a)*r, .1 + t*t*5.6 + (aSeed.z - .5)*.35, sin(a)*r);
            vec4 mv = modelViewMatrix*vec4(p, 1.);
            float fade = smoothstep(0., .1, t)*smoothstep(1., .6, t);
            vC = mix(uA, uB, aSeed.w*aSeed.w)*fade*(.5 + .5*sin(uTime*2. + aSeed.z*60.))*1.4;
            gl_PointSize = min(uPixel*(.008 + .022*aSeed.w*aSeed.w)/max(-mv.z, .5)*2.4, 30.);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC*exp(-d*d*4.)*smoothstep(1., .7, d), 1.); }`,
      }),
    [],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

export default function Whirling() {
  useMemo(() => applySky({ zenith: '#0f1430', mid: '#2b2150', low: '#6a3f6d', horizon: '#d98f7c', sun: '#ffc68f', dir: [0.2, 0.28, -1], cloud: '#9a6b9a', clouds: 0.35, stars: 1 }), []);
  const tier = useStore((s) => s.tier);
  const floor = useDisposable(() => girih({ ground: '#2b2043', star: '#40305c', cross: '#5a3a5c', line: '#a9854c' }, [13, 13]), []);
  const arch = useDisposable(() => archTrim(3.4, 6.4, 0.3, 0.5), []);
  const ring = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const a = ((i + 0.5) / 14) * Math.PI * 2;
        return [Math.sin(a) * 11, 0, Math.cos(a) * 11, a] as [number, number, number, number];
      }),
    [],
  );
  const candles = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2;
        const r = 4.9 + (i % 2) * 0.35;
        return [Math.cos(a) * r, 0.02, Math.sin(a) * r] as [number, number, number];
      }),
    [],
  );
  const fog = useMemo(() => new Fog('#4a2f5c', 12, 60), []);
  const drag = useDrag({ yaw: 0.35, minPitch: -0.12, maxPitch: 0.75, zoom: 0.25 });
  const targets = useMemo(() => [{ at: new Vector3(0, 1.1, 0), radius: 1.25 }], []);
  usePick({
    targets: () => targets,
    onPick: (i) => useStore.getState().set({ passage: i < 0 ? null : pickOther(DERVISH_THOUGHTS, useStore.getState().passage?.id) }),
  });
  useShot((_, shot, dt) => {
    const d = drag.current;
    if (!d.active && d.idle > 1.5 && !useStore.getState().reducedMotion) d.yaw += dt * 0.07;
    const r = 8.6 - d.zoom * 5.2;
    const reading = useStore.getState().passage && innerWidth >= 768;
    const a = -d.yaw;
    const lift = 0.12 + d.pitch * 0.9;
    shot.pos.set(Math.sin(a) * Math.cos(lift) * r, 1.35 + Math.sin(lift) * r, Math.cos(a) * Math.cos(lift) * r);
    const side = reading ? r * 0.2 : 0;
    shot.look.set(Math.cos(a) * side, 1.15, -Math.sin(a) * side);
    shot.fov = 40;
  }, { ease: 4 });

  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky nebula={0.45} light={0.8} />
      <hemisphereLight args={['#cdb4ff', '#8a4b3a', 0.65]} />
      <spotLight position={[2, 9, 3]} angle={0.5} penumbra={1} intensity={92} color="#ffe6c4" decay={1.8} />
      <pointLight position={[-4, 2.4, -4]} intensity={42} color="#ff9d6b" decay={1.8} />
      <pointLight position={[4.5, 1.5, -2]} intensity={24} color="#b48bff" decay={1.8} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[13, 72]} />
        <meshStandardMaterial map={floor} roughness={0.52} metalness={0.2} />
      </mesh>
      {/* The shadow of the robe, soft and close. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.012}>
        <circleGeometry args={[2.1, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader="varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }"
          fragmentShader="varying vec2 vUv; void main(){ float d = length(vUv - .5)*2.; gl_FragColor = vec4(.05, .02, .1, .62*smoothstep(1., .1, d)); }"
        />
      </mesh>
      <Repeat geometry={arch} at={ring} color="#e8d3c4" metal={0.05} rough={0.7} />
      <Candles at={candles} height={0.32} />
      <Dervish />
      <Glow position={[0, 1.5, 0]} size={7} color="#ff9c5a" opacity={0.2} />
      <Spirals count={{ low: 900, medium: 2400, high: 4500 }[tier]} />
      <DriftingPetals count={tier === 'low' ? 40 : 110} center={[0, 4, 0]} size={[18, 9, 18]} scale={0.1} colors={['#e9b8cc', '#f3dbe2', '#d6b477']} />
      <Motes count={tier === 'low' ? 120 : 340} center={[0, 4, 0]} size={[22, 9, 22]} color="#ffd48a" color2="#e9b8cc" scale={0.8} swirl={0.05} />
    </>
  );
}
