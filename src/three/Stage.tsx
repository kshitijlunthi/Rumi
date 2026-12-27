import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ShaderPass, ToneMappingMode } from 'postprocessing';
import { type ComponentType, Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { MathUtils, NeutralToneMapping, NoToneMapping, ShaderMaterial, Uniform, Vector3 } from 'three';
import { type Tier, type World, useStore } from '../state/store';
import { loadWorld } from '../worlds';
import { shared } from './shared';

const worlds = Object.fromEntries(Object.entries(loadWorld).map(([id, load]) => [id, lazy(load as () => Promise<{ default: ComponentType }>)])) as unknown as Record<World, ComponentType>;

/** Worlds point this at whatever should be sharp. */
export const focus = new Vector3(0, 2, 0);

const DPR: Record<Tier, [number, number]> = { low: [0.7, 1.25], medium: [0.7, 1], high: [1, 1.75] };

function Heartbeat() {
  const reduced = useStore((s) => s.reducedMotion);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      shared.uPointer.value.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.type === 'pointerleave') shared.uPointer.value.set(9, 9);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerdown', move);
    addEventListener('pointerup', leave);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerdown', move);
      removeEventListener('pointerup', leave);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);
  useFrame(({ size, viewport }, delta) => {
    shared.uTime.value += Math.min(delta, 0.05) * (reduced ? 0.35 : 1);
    shared.uWind.value = reduced ? 0.4 : 1;
    shared.uAspect.value = size.width / size.height;
    shared.uPixel.value = size.height * viewport.dpr;
  });
  return null;
}

/**
 * Replaces broken pixels before the bloom sees them. A triangle seen exactly edge-on can shade to
 * "not a number", and one such pixel, once blurred, would black out the whole picture.
 */
function Mend() {
  const pass = useMemo(
    () =>
      new ShaderPass(
        new ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          uniforms: { inputBuffer: new Uniform(null) },
          vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1., 1.); }',
          // Looks at the bits, because compilers may assume that ordinary comparisons never meet such a value.
          fragmentShader: /* glsl */ `
            uniform sampler2D inputBuffer;
            bool broken(vec4 c){ return any(equal(floatBitsToUint(c) & 0x7f800000u, uvec4(0x7f800000u))); }
            void main(){
              ivec2 at = ivec2(gl_FragCoord.xy);
              vec4 c = texelFetch(inputBuffer, at, 0);
              if (broken(c)) c = texelFetch(inputBuffer, max(at - ivec2(2, 1), ivec2(0)), 0);
              if (broken(c)) c = vec4(0., 0., 0., 1.);
              gl_FragColor = c;
            }`,
        }),
      ),
    [],
  );
  return <primitive object={pass} />;
}

/** Bloom, focus and grading. Phones skip the composer and tone-map directly. */
function Lens({ tier, world }: { tier: Tier; world: World }) {
  if (tier === 'low') return null;
  const night = world === 'constellation' || world === 'whirling' || world === 'chapter';
  const field = world === 'home' || world === 'garden';
  return (
    <EffectComposer multisampling={tier === 'high' ? 4 : 2} enableNormalPass={false}>
      <Mend />
      {tier === 'high' && field ? <DepthOfField target={focus} worldFocusRange={9} bokehScale={3} height={540} /> : <></>}
      <Bloom mipmapBlur intensity={night ? 0.9 : 0.55} luminanceThreshold={night ? 0.55 : 0.82} luminanceSmoothing={0.25} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.28} darkness={night ? 0.62 : 0.42} />
    </EffectComposer>
  );
}

export function Stage() {
  const world = useStore((s) => s.world);
  const tier = useStore((s) => s.tier);
  const [range] = useState(() => DPR[tier]);
  const [dpr, setDpr] = useState(() => MathUtils.lerp(range[0], Math.min(devicePixelRatio, range[1]), tier === 'medium' ? 0.7 : 1));
  const Active = worlds[world];
  return (
    <Canvas
      className="!fixed inset-0"
      style={{ touchAction: 'none' }}
      dpr={dpr}
      gl={{
        antialias: tier === 'low',
        powerPreference: 'high-performance',
        toneMapping: tier === 'low' ? NeutralToneMapping : NoToneMapping,
      }}
      onCreated={({ gl }) => {
        // Reading back shader errors blocks the page while each one links.
        gl.debug.checkShaderErrors = import.meta.env.DEV && location.search.includes('debug');
      }}
      camera={{ fov: 42, near: 0.1, far: 900, position: [0, 2, 30] }}
      aria-hidden
    >
      <PerformanceMonitor
        ms={300}
        iterations={5}
        flipflops={4}
        factor={0.8}
        onChange={({ factor }) => {
          const next = MathUtils.lerp(range[0], Math.min(devicePixelRatio, range[1]), factor);
          setDpr(Math.round(next * 20) / 20);
        }}
        onFallback={() => setDpr(MathUtils.lerp(range[0], Math.min(devicePixelRatio, range[1]), 0.4))}
      />
      <Heartbeat />
      <Suspense fallback={null}>
        <Active key={world} />
      </Suspense>
      <Lens tier={tier} world={world} />
    </Canvas>
  );
}
