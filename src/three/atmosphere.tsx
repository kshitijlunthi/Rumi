import { Environment } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import { rng } from '../lib/random';
import { NOISE, SKY_GLSL, shared, skyUniforms } from './shared';

export function useDisposable<T extends { dispose: () => void }>(make: () => T, deps: unknown[]): T {
  const value = useMemo(make, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

function makeSkyMaterial(nebula: number) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { ...skyUniforms, uNebula: { value: nebula } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform float uNebula;
      ${SKY_GLSL}
      float starLayer(vec3 d, float cells, float keep){
        vec3 p = d*cells; vec3 id = floor(p); vec3 f = fract(p) - .5;
        float h = hash31(id);
        vec3 off = (vec3(hash31(id+3.1), hash31(id+7.7), hash31(id+1.3)) - .5)*.6;
        float twinkle = .6 + .4*sin(uTime*(1. + h*3.) + h*80.);
        return step(keep, h) * smoothstep(.09, .0, length(f - off)) * twinkle;
      }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyColor(d);
        if (uNebula > 0.) {
          vec2 a = vec2(atan(d.z, d.x)*1.1, d.y*1.7);
          vec2 wrap = vec2(d.x*1.7 + d.z*.6, d.y*1.9 - d.z*1.1);
          float n = fbm(wrap*1.5 + fbm(wrap*2.4 + uTime*.004)*1.3);
          float n2 = fbm(wrap*2.6 - 9. + n*1.4);
          float off = d.y*1.3 + d.x*.45 + .12*sin(a.x*2.);
          float band = exp(-off*off*2.2);
          vec3 neb = mix(vec3(.21,.12,.36), vec3(.72,.38,.55), smoothstep(.4, .75, n2));
          neb = mix(neb, vec3(.98,.74,.48), smoothstep(.58, .86, n*n2*1.9));
          c += neb * smoothstep(.36, .82, n) * (band*.85 + .16) * uNebula;
        }
        if (uStars > 0.) {
          float s = starLayer(d, 55., .93) + starLayer(d, 120., .95)*.55;
          c += vec3(1.,.95,.86) * s * uStars * smoothstep(-.02, .25, d.y + uNebula);
        }
        // Breaks up gradient banding.
        c += (hash21(gl_FragCoord.xy) - .5)/255.;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The sky dome. It also lights the world: surfaces reflect this same sky. */
export function Sky({ nebula = 0, light = 1, children }: { nebula?: number; light?: number; children?: ReactNode }) {
  const material = useDisposable(() => makeSkyMaterial(nebula), [nebula]);
  useFrame(({ camera }) => material.userData.mesh?.position.copy(camera.position));
  return (
    <>
      <mesh
        material={material}
        renderOrder={-10}
        frustumCulled={false}
        ref={(mesh) => {
          material.userData.mesh = mesh;
        }}
      >
        <sphereGeometry args={[400, 32, 24]} />
      </mesh>
      <Environment resolution={64} frames={1} environmentIntensity={light}>
        <mesh material={material}>
          <sphereGeometry args={[50, 24, 16]} />
        </mesh>
        {children}
      </Environment>
    </>
  );
}

interface MotesProps {
  count: number;
  center?: [number, number, number];
  size: [number, number, number];
  color?: string;
  color2?: string;
  scale?: number;
  /** Upward drift in metres per second. */
  rise?: number;
  swirl?: number;
  opacity?: number;
}

/** Glowing dust, pollen and fireflies. Moves entirely on the graphics card. */
export function Motes({ count, center = [0, 0, 0], size, color = '#ffe3b0', color2 = '#f3c9dc', scale = 1, rise = 0.12, swirl = 0, opacity = 0.9 }: MotesProps) {
  const geometry = useDisposable(() => {
    const r = rng(count);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      pos[i] = r();
      seed[i] = r();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 3));
    return g;
  }, [count]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uTime: shared.uTime,
          uPixel: shared.uPixel,
          uCenter: { value: center },
          uSize: { value: size },
          uA: { value: new Color(color) },
          uB: { value: new Color(color2) },
          uScale: { value: scale },
          uRise: { value: rise },
          uSwirl: { value: swirl },
          uOpacity: { value: opacity },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed; uniform vec3 uCenter, uSize, uA, uB;
          uniform float uTime, uPixel, uScale, uRise, uSwirl;
          varying vec3 vColor; varying float vGlow;
          void main(){
            vec3 p = position;
            p.y = fract(p.y + uTime*uRise*(.4 + aSeed.x)/uSize.y);
            float edge = smoothstep(0., .12, p.y)*smoothstep(1., .85, p.y);
            p = (p - .5)*uSize;
            p += vec3(sin(uTime*.31 + aSeed.x*40.), sin(uTime*.23 + aSeed.y*40.)*.5, cos(uTime*.27 + aSeed.z*40.))*.5;
            float a = uTime*uSwirl*(.6 + aSeed.y*.8);
            p.xz = mat2(cos(a), sin(a), -sin(a), cos(a))*p.xz;
            vec4 mv = modelViewMatrix*vec4(p + uCenter, 1.);
            float blink = .45 + .55*pow(.5 + .5*sin(uTime*(.6 + aSeed.y*1.6) + aSeed.z*50.), 2.);
            vGlow = blink*edge*smoothstep(.4, 2., -mv.z);
            vColor = mix(uA, uB, aSeed.z);
            gl_PointSize = min(uPixel*uScale*(.012 + .03*aSeed.x*aSeed.x)/max(-mv.z, .4), 48.);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uOpacity; varying vec3 vColor; varying float vGlow;
          void main(){
            float d = length(gl_PointCoord - .5)*2.;
            float a = exp(-d*d*5.) + smoothstep(.35, 0., d)*.7;
            gl_FragColor = vec4(vColor*a*vGlow*uOpacity*smoothstep(1., .7, d), 1.);
          }`,
      }),
    [color, color2, scale, rise, swirl, opacity, size.join(), center.join()],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** One cupped petal, one unit long. */
function loosePetal() {
  const rows = 7;
  const cols = 4;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const w = 0.03 + 0.4 * Math.sin(Math.PI * v ** 1.25) ** 0.65;
    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1;
      // The two ends round off instead of closing in a point.
      pos.push(v - 0.5 - (v - 0.5) * u * u * 0.22, u * w, 0.16 * u * u + 0.5 * (v - 0.5) ** 2);
      if (i < rows && j < cols) {
        const a = i * (cols + 1) + j;
        idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Loose petals tumbling through the air. */
export function DriftingPetals({ count, center = [0, 0, 0], size, colors = ['#e9b8cc', '#f3dbe2', '#b9a4dc', '#f3ebdd'], scale = 0.16, fall = 0.35 }: { count: number; center?: [number, number, number]; size: [number, number, number]; colors?: string[]; scale?: number; fall?: number }) {
  const geometry = useDisposable(() => {
    const one = loosePetal();
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', one.getAttribute('position'));
    g.setAttribute('normal', one.getAttribute('normal'));
    g.setIndex(one.index);
    const r = rng(count + 1);
    const seed = new Float32Array(count * 4);
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seed.set([r(), r(), r(), r()], i * 4);
      new Color(r.pick(colors)).toArray(tint, i * 3);
    }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
    g.instanceCount = count;
    return g;
  }, [count, colors.join()]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        side: DoubleSide,
        fog: true,
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          uTime: shared.uTime,
          uWind: shared.uWind,
          uSun: shared.uSun,
          uSunColor: shared.uSunColor,
          uCenter: { value: center },
          uSize: { value: size },
          uScale: { value: scale },
          uFall: { value: fall },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; attribute vec3 aTint;
          uniform float uTime, uWind, uScale, uFall; uniform vec3 uCenter, uSize;
          varying vec3 vTint; varying vec3 vN; varying vec3 vWorld;
          #include <fog_pars_vertex>
          vec3 spin(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1.-c); }
          void main(){
            float life = fract(aSeed.y - uTime*uFall*(.5 + aSeed.w*.8)/uSize.y);
            vec3 at = vec3(fract(aSeed.x + uTime*.012*uWind*(.5 + aSeed.z)), life, aSeed.z);
            at = (at - .5)*uSize;
            at.x += sin(uTime*.6 + aSeed.w*40.)*.9; at.z += cos(uTime*.45 + aSeed.x*40.)*.7;
            vec3 k = normalize(vec3(aSeed.xyz*2. - 1.) + .001);
            float a = uTime*(.5 + aSeed.w*1.4) + aSeed.x*30.;
            float grow = smoothstep(0., .08, life)*smoothstep(1., .92, life);
            // Shrink away before brushing the lens.
            grow *= smoothstep(.7, 2.4, distance(cameraPosition, (modelMatrix*vec4(at + uCenter, 1.)).xyz));
            vec3 p = spin(position, k, a)*uScale*(.6 + aSeed.w*.8)*grow;
            vN = normalize(mat3(modelMatrix)*spin(normal, k, a));
            vTint = aTint;
            vec4 w = modelMatrix*vec4(p + at + uCenter, 1.); vWorld = w.xyz;
            vec4 mvPosition = viewMatrix*w;
            gl_Position = projectionMatrix*mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSun, uSunColor; varying vec3 vTint; varying vec3 vN; varying vec3 vWorld;
          #include <fog_pars_fragment>
          void main(){
            float d = abs(dot(normalize(vN), uSun));
            float halo = pow(max(dot(normalize(vWorld - cameraPosition), uSun), 0.), 4.);
            vec3 c = vTint*(.55 + .5*d) + vTint*uSunColor*halo*.6;
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      }),
    [scale, fall, size.join(), center.join()],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

/** Still or gently flowing water that mirrors the sky. */
export function Water({ geometry, flow = [0, 0.15], deep = '#3d4a78', ripple = 1, shine = 1, ...props }: { geometry: BufferGeometry; flow?: [number, number]; deep?: string; ripple?: number; shine?: number } & Record<string, unknown>) {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        fog: true,
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          ...skyUniforms,
          uFlow: { value: flow },
          uDeep: { value: new Color(deep) },
          uRipple: { value: ripple },
          uShine: { value: shine },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          #include <fog_pars_vertex>
          void main(){
            vec4 w = modelMatrix*vec4(position, 1.); vWorld = w.xyz;
            vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vWorld; uniform vec2 uFlow; uniform vec3 uDeep; uniform float uRipple, uShine;
          ${SKY_GLSL}
          #include <fog_pars_fragment>
          float waves(vec2 p){
            p -= uFlow*uTime;
            return vnoise(p*1.7 + uTime*.25)*.5 + vnoise(p*4.1 - uTime*.35)*.25 + vnoise(p*9. + uTime*.5)*.1;
          }
          void main(){
            vec2 p = vWorld.xz; float e = .06;
            float h = waves(p);
            float dist = length(vWorld - cameraPosition);
            float calm = uRipple / (1. + dist*.05 + dist*dist*.004);
            vec3 n = normalize(vec3((h - waves(p + vec2(e, 0.)))*calm, e*2.4, (h - waves(p + vec2(0., e)))*calm));
            vec3 eye = normalize(vWorld - cameraPosition);
            vec3 r = reflect(eye, n); r.y = abs(r.y);
            float fres = .12 + .88*pow(1. - clamp(dot(-eye, n), 0., 1.), 3.);
            vec3 c = mix(uDeep, skyBase(r), fres);
            float glint = pow(max(dot(r, uSun), 0.), 260.)*2.2 + pow(max(dot(r, uSun), 0.), 30.)*.22;
            c += uSunColor*glint*uShine;
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      }),
    [deep, ripple, shine, flow.join()],
  );
  return <mesh geometry={geometry} material={material} {...props} />;
}

let wing: CanvasTexture | null = null;
function wingTexture() {
  if (wing) return wing;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const shape = () => {
    x.beginPath();
    x.moveTo(4, 66);
    x.bezierCurveTo(20, 10, 86, -4, 120, 14);
    x.bezierCurveTo(128, 44, 96, 66, 72, 70);
    x.bezierCurveTo(100, 82, 98, 116, 70, 122);
    x.bezierCurveTo(40, 126, 14, 98, 4, 66);
  };
  shape();
  const g = x.createRadialGradient(8, 66, 6, 40, 60, 100);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.65, '#ddd');
  g.addColorStop(1, '#666');
  x.fillStyle = g;
  x.fill();
  x.strokeStyle = 'rgba(40,24,50,.75)';
  x.lineWidth = 5;
  x.stroke();
  x.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    x.beginPath();
    x.moveTo(6, 66);
    x.quadraticCurveTo(50, 50 + i * 4, 118 - i * 5, 18 + i * 14);
    x.stroke();
  }
  wing = new CanvasTexture(c);
  return wing;
}

/** Butterflies on wandering loops. The path, flapping and heading are computed in the vertex shader. */
export function Butterflies({ homes, colors, range = 3.2, scale = 0.22 }: { homes: [number, number, number][]; colors: string[]; range?: number; scale?: number }) {
  const geometry = useDisposable(() => {
    const plane = new PlaneGeometry(1, 1.1, 1, 1).translate(0.5, 0, 0);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', plane.getAttribute('position'));
    g.setAttribute('uv', plane.getAttribute('uv'));
    g.setIndex(plane.index);
    const r = rng(homes.length * 31);
    const at: number[] = [];
    const info: number[] = [];
    const tint: number[] = [];
    homes.forEach((h, i) => {
      const seed = r();
      for (const side of [-1, 1]) {
        at.push(...h);
        info.push(seed, side);
        tint.push(...new Color(colors[i % colors.length]).toArray());
      }
    });
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('aInfo', new InstancedBufferAttribute(new Float32Array(info), 2));
    g.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tint), 3));
    g.instanceCount = homes.length * 2;
    return g;
  }, [homes, colors]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        side: DoubleSide,
        uniforms: { uTime: shared.uTime, uMap: { value: wingTexture() }, uRange: { value: range }, uScale: { value: scale } },
        vertexShader: /* glsl */ `
          attribute vec3 aAt, aTint; attribute vec2 aInfo;
          uniform float uTime, uRange, uScale; varying vec2 vUv; varying vec3 vTint;
          vec3 path(float t){
            float k = aInfo.x*50.;
            return vec3(sin(t*.31 + k) + .5*sin(t*.83 + k*2.), .32*sin(t*.67 + k) + .1*sin(t*3.1 + k), cos(t*.27 + k*1.7) + .5*cos(t*.71 + k))*uRange*.6;
          }
          void main(){
            float t = uTime;
            vec3 c = path(t), f = normalize(path(t + .15) - c);
            vec3 side = normalize(cross(vec3(0., 1., 0.), f)), up = cross(f, side);
            float rest = smoothstep(-.2, .5, sin(t*.4 + aInfo.x*20.));
            float flap = mix(.35, sin(t*13. + aInfo.x*40.)*.95 + .25, rest);
            vec3 span = side*aInfo.y*cos(flap) + up*sin(flap);
            vec3 p = aAt + c + (span*position.x + f*position.y)*uScale;
            vUv = uv; vTint = aTint*(.8 + .3*cos(flap));
            gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; varying vec2 vUv; varying vec3 vTint;
          void main(){
            vec4 t = texture2D(uMap, vUv);
            if (t.a < .5) discard;
            gl_FragColor = vec4(vTint*t.rgb*1.15, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [range, scale],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

/** A soft additive glow card that always faces the camera. */
export function Glow({ position, size, color, opacity = 1 }: { position: [number, number, number]; size: number; color: string; opacity?: number }) {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uColor: { value: new Color(color) }, uOpacity: { value: opacity }, uSize: { value: size } },
        vertexShader: /* glsl */ `uniform float uSize; varying vec2 vUv;
          void main(){ vUv = uv; vec4 c = modelViewMatrix*vec4(0., 0., 0., 1.); c.xy += position.xy*uSize; gl_Position = projectionMatrix*c; }`,
        fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
          void main(){ float d = length(vUv - .5)*2.; gl_FragColor = vec4(uColor*uOpacity*pow(clamp(1. - d, 0., 1.), 2.4), 1.); }`,
      }),
    [color, size],
  );
  material.uniforms.uOpacity!.value = opacity;
  return (
    <mesh position={position} material={material} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

/** Layered ridges fading into the haze. */
export function Mountains({ colors, distance = 150, height = 26, seed = 3 }: { colors: string[]; distance?: number; height?: number; seed?: number }) {
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uHorizon: shared.uHorizon, uSkyLow: shared.uSkyLow },
        vertexShader: /* glsl */ `attribute vec3 color; attribute float aRise; varying vec3 vC; varying float vR;
          void main(){ vC = color; vR = aRise; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `uniform vec3 uHorizon, uSkyLow; varying vec3 vC; varying float vR;
          ${NOISE}
          void main(){
            vec3 c = mix(mix(uHorizon, uSkyLow, .5), vC, smoothstep(0., .9, vR)*.85);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  const geometry = useDisposable(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const rise: number[] = [];
    const idx: number[] = [];
    const r = rng(seed);
    colors.forEach((hex, layer) => {
      const c = new Color(hex);
      const radius = distance * (1 - layer * 0.16);
      const tall = height * (1 - layer * 0.24);
      const phases = Array.from({ length: 7 }, () => r() * 6.283);
      const n = 220;
      const start = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        let h = 0;
        phases.forEach((ph, k) => {
          const f = [2, 3, 5, 9, 17, 31, 53][k]!;
          h += (1 - Math.abs(Math.sin((a * f) / 2 + ph))) * (1 / (1 + k * 0.85));
        });
        h = (h / 3.3) ** 1.35 * tall;
        const x = Math.sin(a) * radius;
        const z = Math.cos(a) * radius;
        pos.push(x, -4, z, x, h, z);
        col.push(...c.toArray(), ...c.toArray());
        rise.push(0, h / tall);
        if (i < n) idx.push(start + i * 2, start + i * 2 + 2, start + i * 2 + 1, start + i * 2 + 1, start + i * 2 + 2, start + i * 2 + 3);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.setAttribute('aRise', new BufferAttribute(new Float32Array(rise), 1));
    g.setIndex(idx);
    return g;
  }, [colors.join(), distance, height, seed]);
  return <mesh geometry={geometry} material={material} renderOrder={-9} frustumCulled={false} />;
}
