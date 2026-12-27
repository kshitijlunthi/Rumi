import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Fog, type Group, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { rng } from '../lib/random';
import { useStore } from '../state/store';
import { DriftingPetals, Motes, Sky, Water, useDisposable } from '../three/atmosphere';
import { Flowers, type Plant } from '../three/botany/Flowers';
import { Chest, type ChestState } from '../three/Chest';
import { useDrag, useShot } from '../three/camera';
import { Envelope } from '../three/Envelope';
import { usePick } from '../three/pick';
import { applySky, shared } from '../three/shared';

const GOLDS = ['#ffd27a', '#ffe9b8', '#ffb347', '#f7c6d6', '#fff4dc'];

/** Hundreds of sparks thrown up when the lid gives way. */
function Burst({ count, clock }: { count: number; clock: { value: number } }) {
  const geometry = useDisposable(() => {
    const r = rng(501);
    const g = new BufferGeometry();
    const vel = new Float32Array(count * 3);
    const info = new Float32Array(count * 2);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = r() * 6.283;
      const out = r() ** 0.7 * 2.6;
      vel.set([Math.cos(a) * out * 1.25, 3.2 + r() * 5.4, Math.sin(a) * out], i * 3);
      info.set([r(), r()], i * 2);
      new Color(r.pick(GOLDS)).toArray(col, i * 3);
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aVel', new BufferAttribute(vel, 3));
    g.setAttribute('aInfo', new BufferAttribute(info, 2));
    g.setAttribute('color', new BufferAttribute(col, 3));
    return g;
  }, [count]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uT: clock, uPixel: shared.uPixel, uTime: shared.uTime },
        vertexShader: /* glsl */ `
          attribute vec3 aVel, color; attribute vec2 aInfo; uniform float uT, uPixel, uTime; varying vec3 vC;
          void main(){
            float t = max(uT - aInfo.x*.9, 0.);
            float drag = (1. - exp(-t*1.15))/1.15;
            vec3 p = vec3(0., .9, 0.) + aVel*drag;
            p.y -= .55*t*t*.42;
            p.x += sin(uTime*1.3 + aInfo.y*40.)*.16*t; p.z += cos(uTime*1.1 + aInfo.x*40.)*.16*t;
            float life = 4.2 + aInfo.y*3.6;
            float a = step(.001, t)*smoothstep(life, life*.45, t);
            vC = color*a*(.65 + .55*sin(uTime*9. + aInfo.y*70.));
            vec4 mv = modelViewMatrix*vec4(p, 1.);
            gl_PointSize = min(uPixel*(.014 + .05*aInfo.y*aInfo.y)/max(-mv.z, .5)*1.5, 44.)*step(.001, a);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC*(exp(-d*d*6.)*1.4 + smoothstep(.3, 0., d))*smoothstep(1., .7, d), 1.); }`,
      }),
    [clock],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** Slow golden fireworks. Each shell picks a new place every time it bursts. */
function Fireworks({ shells, sparks, on }: { shells: number; sparks: number; on: { value: number } }) {
  const geometry = useDisposable(() => {
    const r = rng(77);
    const n = shells * sparks;
    const dir = new Float32Array(n * 3);
    const info = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = r() * 2 - 1;
      const a = r() * 6.283;
      const s = Math.sqrt(1 - y * y);
      const k = 0.82 + r() * 0.24;
      dir.set([Math.cos(a) * s * k, y * k, Math.sin(a) * s * k], i * 3);
      info.set([Math.floor(i / sparks), r(), r()], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(dir, 3));
    g.setAttribute('aInfo', new BufferAttribute(info, 3));
    return g;
  }, [shells, sparks]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uPixel: shared.uPixel, uOn: on },
        vertexShader: /* glsl */ `
          attribute vec3 aInfo; uniform float uTime, uPixel, uOn; varying vec3 vC;
          float h(float n){ return fract(sin(n*127.1)*43758.5453); }
          void main(){
            float period = 4.6;
            float clock = uTime/period + aInfo.x*.618;
            float cycle = floor(clock), t = fract(clock)*period - .7;
            float k = aInfo.x*13. + cycle*7.;
            vec3 at = vec3((h(k) < .5 ? -1. : 1.)*(2.6 + h(k + 5.)*5.4), 4.2 + h(k + 1.)*3.6, -4. - h(k + 2.)*4.);
            vec3 p; float a;
            if (t < 0.) {
              // Rising: only a few sparks draw the trail.
              float u = (t + .7)/.7;
              p = at - vec3(0., (1. - u)*5., 0.) - vec3(0., aInfo.y*.7*(1. - u), 0.);
              a = step(aInfo.z, .1)*.8*u;
            } else {
              float s = (1. - exp(-t*1.7))*(2. + h(k + 3.)*1.3);
              p = at + position*s; p.y -= t*t*.3;
              a = exp(-t*1.05)*(.6 + .6*sin(uTime*16. + aInfo.y*90.)*smoothstep(.8, 2., t))*1.5;
            }
            float tone = h(k + 4.);
            vec3 c = tone < .62 ? vec3(1., .74, .32) : tone < .82 ? vec3(1., .6, .68) : vec3(.8, .68, 1.);
            vC = mix(c, vec3(1., .95, .8), exp(-max(t, 0.)*4.))*max(a, 0.)*uOn*1.5;
            vec4 mv = modelViewMatrix*vec4(p, 1.);
            gl_PointSize = min(uPixel*(.11 + .07*aInfo.z)/max(-mv.z, 1.), 22.);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC*exp(-d*d*5.)*smoothstep(1., .7, d), 1.); }`,
      }),
    [on],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** Foil that flashes as it turns. */
function Confetti({ count, on }: { count: number; on: { value: number } }) {
  const geometry = useDisposable(() => {
    const plane = new PlaneGeometry(1, 0.55);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', plane.getAttribute('position'));
    g.setIndex(plane.index);
    const r = rng(9);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    return g;
  }, [count]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        side: DoubleSide,
        uniforms: { uTime: shared.uTime, uOn: on },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uOn; varying float vFlash; varying float vTone;
          vec3 spin(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1.-c); }
          void main(){
            float life = fract(aSeed.y - uTime*(.045 + aSeed.w*.04));
            vec3 at = vec3((aSeed.x - .5)*13., life*9.5 - 1., (aSeed.z - .5)*8. - .5);
            at.x += sin(uTime*1.1 + aSeed.w*30.)*.45;
            vec3 k = normalize(aSeed.wxz*2. - 1. + .01);
            float a = uTime*(1.6 + aSeed.z*3.) + aSeed.x*40.;
            vec3 n = spin(vec3(0., 0., 1.), k, a);
            vFlash = pow(abs(dot(n, normalize(vec3(.2, .5, .85)))), 9.);
            vTone = aSeed.w;
            float show = step(aSeed.x*.98 + .01, uOn);
            gl_Position = projectionMatrix*modelViewMatrix*vec4(spin(position, k, a)*.085*show + at, 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying float vFlash, vTone;
          void main(){
            vec3 c = vTone < .7 ? vec3(.86, .6, .24) : vTone < .88 ? vec3(.88, .6, .7) : vec3(.92, .87, .76);
            gl_FragColor = vec4(c*(.42 + vFlash*2.6), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [on],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

export default function Chapter() {
  useMemo(() => applySky({ zenith: '#0c1026', mid: '#1c1838', low: '#3f2850', horizon: '#7a4a5e', sun: '#f0b8a4', dir: [0.3, 0.3, -1], clouds: 0, stars: 0.3 }), []);
  const tier = useStore((s) => s.tier);
  const stage = useStore((s) => s.stage);
  const tall = useThree((s) => s.size.width / s.size.height < 0.85);
  const chest = useMemo<ChestState>(() => ({ shake: 0, seam: 0, lock: 0, lid: 0, rays: 0 }), []);
  const scene = useMemo(() => ({ dark: 0, near: 0, sink: 0, stars: 0.3 }), []);
  const burst = useMemo(() => ({ value: 0 }), []);
  const fire = useMemo(() => ({ value: 0 }), []);
  const foil = useMemo(() => ({ value: 0 }), []);
  const running = useRef(false);
  const envelopeOpen = useMemo(() => ({ current: 0 }), []);
  const chestGroup = useRef<Group>(null);
  const envelope = useRef<Group>(null);
  const lamp = useRef<import('three').SpotLight>(null);

  useEffect(() => {
    if (stage !== 'opening') return;
    const quick = useStore.getState().reducedMotion;
    const tl = gsap.timeline({ onComplete: () => useStore.getState().set({ stage: 'reveal' }) });
    tl.to(scene, { dark: 1, duration: 1.3, ease: 'power2.inOut' }, 0)
      .to(scene, { near: 1, duration: 2, ease: 'power2.inOut' }, 0)
      .to(chest, { shake: quick ? 0 : 1, duration: 0.5, ease: 'power1.in' }, 1.5)
      .to(chest, { seam: 1, duration: 1.8, ease: 'power2.in' }, 1.7)
      .to(chest, { shake: 0, duration: 0.35 }, 3.3)
      .to(chest, { lock: 1, duration: 0.95, ease: 'power1.in' }, 3.5)
      .to(chest, { lid: 1, duration: 2.5, ease: 'back.inOut(1.15)' }, 4.2)
      .to(chest, { rays: 1, duration: 1.6, ease: 'power2.out' }, 5)
      .call(() => void (running.current = true), [], 5.1)
      .to(scene, { stars: 1.3, duration: 2.6 }, 5.2)
      .to(foil, { value: 1, duration: 4 }, 5.6)
      .to(fire, { value: 1, duration: 1.4 }, 6.6)
      .to({}, { duration: 0.1 }, 7.6);
    return () => void tl.kill();
  }, [stage, chest, scene, foil, fire]);

  useEffect(() => {
    if (stage !== 'reveal' && stage !== 'envelope') return;
    const late = stage === 'envelope';
    const tl = gsap
      .timeline()
      .to(scene, { sink: late ? 1 : 0.45, duration: 3, ease: 'power2.inOut' }, 0)
      .to(chest, { rays: late ? 0.15 : 0.5, duration: 3 }, 0)
      .to(fire, { value: late ? 0.35 : 1, duration: 2 }, 0);
    return () => void tl.kill();
  }, [stage, chest, scene, fire]);

  const targets = useMemo(() => [{ at: new Vector3(0, 1.4, 0), radius: 1.35 }], []);
  usePick({
    targets: () => (['chest', 'envelope'].includes(useStore.getState().stage) ? targets : []),
    onPick: (i) => {
      const s = useStore.getState();
      if (i !== 0 || s.travelling) return;
      if (s.stage === 'chest') s.set({ stage: 'opening' });
      else if (s.stage === 'envelope') s.set({ stage: 'letter' });
    },
  });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = shared.uTime.value;
    if (running.current) burst.value += dt;
    shared.uStars.value = scene.stars;
    const g = chestGroup.current!;
    const calm = 1 - scene.near * 0.7;
    g.position.set(0, 0.95 + Math.sin(t * 0.8) * 0.09 * calm - scene.sink * 3.4, scene.near * 0.9 - scene.sink * 3.5);
    g.rotation.y = Math.sin(t * 0.35) * 0.32 * (1 - scene.near) + 0.02;
    g.visible = scene.sink < 0.98;
    lamp.current!.intensity = 130 * (1 - scene.dark * 0.62);

    const live = useStore.getState().stage;
    const shown = live === 'envelope' || live === 'letter';
    const e = envelope.current!;
    const goal = shown ? 1 : 0;
    const k = MathUtils.damp(e.userData.k ?? 0, goal, 1.5, dt);
    e.userData.k = k;
    e.visible = k > 0.01;
    e.position.set(0, MathUtils.lerp(-1.6, tall ? 2.35 : 2.15, k) - MathUtils.smoothstep(envelopeOpen.current, 0.05, 0.5) * 0.75 + Math.sin(t * 0.8) * 0.06, 2.2);
    e.rotation.set(Math.sin(t * 0.6) * 0.05, Math.sin(t * 0.45) * 0.16 * (live === 'letter' ? 0.2 : 1) + (1 - k) * 3, 0);
    e.scale.setScalar(1.5 * k);
    envelopeOpen.current = MathUtils.clamp(envelopeOpen.current + (live === 'letter' ? dt * 0.62 : -dt * 1.2), 0, 1);
    targets[0]!.at.copy(live === 'envelope' ? e.position : g.position);
    if (live === 'chest') targets[0]!.at.y += 0.8;
  });

  const drag = useDrag({ minPitch: -0.05, maxPitch: 0.3, speed: 0.25 });
  useShot((t, shot) => {
    const live = useStore.getState().stage;
    const d = drag.current;
    const a = -d.yaw * 0.8 * (1 - scene.near);
    const back = tall ? 1.5 : 0;
    if (live === 'chest') {
      shot.pos.set(Math.sin(a) * 7.6, 2.5 + d.pitch * 4 + Math.sin(t * 0.2) * 0.1, Math.cos(a) * (7.4 + back));
      shot.look.set(0, 1.25, 0);
      shot.fov = 40;
    } else if (live === 'opening') {
      shot.pos.set(0, 2.75, 7.3 + back);
      shot.look.set(0, 1.95, 0);
      shot.fov = 40;
    } else if (live === 'reveal') {
      shot.pos.set(Math.sin(t * 0.12) * 0.4, 2.5, 8.6);
      shot.look.set(0, 3.1, 0);
      shot.fov = 46;
    } else {
      shot.pos.set(0, 2.4, 7.6);
      shot.look.set(0, tall ? 1.9 : 1.75, 0);
      shot.fov = 42;
    }
  }, { ease: 1.8 });

  const lake = useDisposable(() => new CircleGeometry(200, 64).rotateX(-Math.PI / 2), []);
  const garland = useMemo(() => {
    const r = rng(303);
    const ring = (n: number, r0: number, r1: number, scale: [number, number], tints: string[], y: number, tilt: [number, number]): Plant[] =>
      Array.from({ length: n }, (_, i) => {
        // Leave the front open so nothing hides the chest.
        const a = 0.62 + (i / (n - 1)) * (Math.PI * 2 - 1.24) + r.range(-0.08, 0.08);
        const d = r.range(r0, r1);
        return { x: Math.sin(a) * d, y, z: Math.cos(a) * d, scale: r.range(...scale), yaw: a + Math.PI * 0 + r.range(-0.4, 0.4), tilt: r.range(...tilt), tint: r.pick(tints), seed: r() };
      });
    return {
      lotus: ring(16, 2.6, 5.4, [0.34, 0.6], ['#fbe4ec', '#f6c6d6', '#ffe9c9'], -0.05, [0.05, 0.15]),
      rose: ring(18, 4.4, 7, [0.55, 0.85], ['#e9a5bd', '#f0bccd', '#d9809f'], -0.7, [0.4, 0.9]),
      lavender: ring(tier === 'low' ? 26 : 54, 4.8, 8.4, [0.7, 1.05], ['#9f86d4', '#b9a4dc'], -0.6, [0.1, 0.3]),
    };
  }, [tier]);
  const fog = useMemo(() => new Fog('#7a4a5e', 9, 90), []);
  // The sky before and after the light goes down.
  const dusk = useMemo(() => [['#1c1838', '#0b0c20'], ['#3f2850', '#150f2c'], ['#7a4a5e', '#2a1a38']].map((pair) => pair.map((c) => new Color(c))), []);
  useFrame(() => {
    shared.uSkyMid.value.lerpColors(dusk[0]![0]!, dusk[0]![1]!, scene.dark);
    shared.uSkyLow.value.lerpColors(dusk[1]![0]!, dusk[1]![1]!, scene.dark);
    shared.uHorizon.value.lerpColors(dusk[2]![0]!, dusk[2]![1]!, scene.dark);
    fog.color.copy(shared.uHorizon.value);
  });
  const low = tier === 'low';
  return (
    <>
      <primitive object={fog} attach="fog" />
      <Sky nebula={0.6} light={1}>
        {/* Softboxes, so that gold has something bright to reflect. */}
        <mesh position={[6, 7, 9]}>
          <sphereGeometry args={[2.6]} />
          <meshBasicMaterial color={[7, 5.4, 3.6]} />
        </mesh>
        <mesh position={[-9, 4, 6]}>
          <sphereGeometry args={[2]} />
          <meshBasicMaterial color={[4, 2.8, 5]} />
        </mesh>
      </Sky>
      <hemisphereLight args={['#b7a2ee', '#5a3445', 0.6]} />
      <spotLight ref={lamp} position={[3.5, 8, 7]} angle={0.45} penumbra={1} color="#ffe2b8" decay={1.7} intensity={130} />
      <pointLight position={[-4, 3, -3]} intensity={30} color="#c08bff" decay={1.8} />
      <Water geometry={lake} deep="#141633" ripple={0.6} shine={0.45} flow={[0.02, 0.03]} />
      <Flowers species="lotus" detail="mid" plants={garland.lotus} />
      <Flowers species="rose" detail="mid" plants={garland.rose} />
      <Flowers species="lavender" detail="mid" plants={garland.lavender} />
      <group ref={chestGroup}>
        <Chest state={chest} />
      </group>
      <group ref={envelope} visible={false}>
        <Envelope open={envelopeOpen} wax="#d9a441" />
      </group>
      <group position={[0, 1, 0.9]}>
        <Burst count={low ? 500 : 1300} clock={burst} />
      </group>
      <Fireworks shells={low ? 5 : 8} sparks={low ? 110 : 240} on={fire} />
      <Confetti count={low ? 110 : 300} on={foil} />
      <DriftingPetals count={low ? 60 : 190} center={[0, 3.4, 0]} size={[14, 8, 9]} scale={0.11} colors={['#a9788c', '#957bb0', '#b8935f', '#b08f98']} />
      <Motes count={low ? 160 : 460} center={[0, 2.4, 0]} size={[9, 6, 9]} color="#ffcf7a" color2="#ffe9bd" swirl={0.12} rise={0.2} />
    </>
  );
}
