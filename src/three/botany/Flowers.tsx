import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { shared } from '../shared';
import { type Detail, SHAPE, type Species, flowerGeometry } from './geometry';

export interface Plant {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  /** How far the head nods, in radians. */
  tilt: number;
  tint: string;
  seed: number;
  /** Leans the whole plant (used for hanging and floating flowers). */
  lean?: [number, number, number];
}

/** World position of a flower's head and its rough radius, for picking. */
export function headOf(p: Plant, species: Species, out = new Vector3()) {
  return out.set(p.x, p.y + SHAPE[species].stem * p.scale, p.z);
}

export interface FlowerUniforms {
  uBloom: { value: number };
  /** Extra golden light from within. */
  uGlow: { value: number };
}

export function flowerMaterial(species: Species, uniforms: FlowerUniforms, cut = false) {
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.62, metalness: 0 });
  const { stem, radius } = SHAPE[species];
  const layered = species === 'rose' || species === 'peony' || species === 'marigold';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uStem: { value: stem },
      uRadius: { value: radius },
      uCrease: { value: layered ? 0.34 : 0.72 },
      uCut: { value: cut ? 1 : 0 },
      uTime: shared.uTime,
      uWind: shared.uWind,
      uPointer: shared.uPointer,
      uAspect: shared.uAspect,
      uSun: shared.uSun,
      uSunColor: shared.uSunColor,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 aHinge; attribute vec2 aPart; attribute vec2 aSeed;
        uniform float uTime, uWind, uBloom, uAspect, uStem, uRadius, uCut; uniform vec2 uPointer;
        varying vec2 vPetal; varying float vPart; varying float vNear;
        vec3 spin(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1.-c); }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec3 objectNormal = normal;
        vec3 grown = position;
        vec4 headClip = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0., uStem, 0., 1.);
        vec2 away = (headClip.xy/max(headClip.w, .01) - uPointer) * vec2(uAspect, 1.);
        float reach = clamp(uRadius * 2. * length(instanceMatrix[0].xyz) / max(headClip.w, .01) * 2.2, .1, .6);
        vNear = headClip.w > 0. ? smoothstep(reach, 0., length(away)) : 0.;
        // Petals swing on the hinge at their base. Each bud opens a little differently.
        float open = clamp(uBloom * (1.12 - .2*fract(aSeed.x*7.3)) + vNear*.16 - .03*sin(uTime*.5 + aSeed.x*30.)*aPart.y, 0., 1.12);
        vec3 axis = vec3(-sin(aHinge.x), 0., cos(aHinge.x));
        vec3 root = vec3(cos(aHinge.x)*aHinge.y, aHinge.z, sin(aHinge.x)*aHinge.y);
        float swing = aHinge.w * (1. - open);
        swing += aHinge.w * .035 * uWind * sin(uTime*2.2 + aHinge.x*3. + aSeed.x*20.) * uv.y * uv.y;
        grown = root + spin(grown - root, axis, swing);
        objectNormal = spin(objectNormal, axis, swing);
        // The head nods on its stem.
        vec3 neck = vec3(0., uStem, 0.);
        float nod = (aSeed.y + .05*uWind*sin(uTime*.9 + aSeed.x*17.)) * aPart.y;
        grown = neck + spin(grown - neck, vec3(1., 0., 0.), nod);
        objectNormal = spin(objectNormal, vec3(1., 0., 0.), nod);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec3 transformed = grown;
        float rise = clamp(position.y / max(uStem, .5), 0., 1.4);
        vec3 ground = instanceMatrix[3].xyz;
        float gust = sin(uTime*.7 + ground.x*.16 + ground.z*.11)*.6 + sin(uTime*1.7 + aSeed.x*22.)*.3;
        transformed.x += rise*rise*uWind*(.05 + .11*gust);
        transformed.z += rise*rise*uWind*.05*sin(uTime*1.1 + aSeed.x*31.);
        transformed.y += rise*rise*vNear*.06;
        vPetal = uv; vPart = aPart.x;
        if (uCut > .5 && aPart.y < .5) transformed = neck;`,
      )
      .replace(
        '#include <color_vertex>',
        /* glsl */ `
        vColor = vec4(color, 1.);
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.), instanceColor.rgb, step(aPart.x, .5));
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uSun, uSunColor; uniform float uGlow, uCrease;
        varying vec2 vPetal; varying float vPart; varying float vNear;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float isPetal = step(vPart, .5);
        float across = vPetal.x*2. - 1.;
        // Fine veins that fan out from the base and vanish with distance.
        float fan = across * (9. + 5.*vPetal.y);
        float line = abs(fract(fan) - .5);
        float vein = smoothstep(.2, .0, line) * (1. - smoothstep(.15, .5, fwidth(fan)));
        diffuseColor.rgb *= 1. - vein*.055*isPetal*(1. - vPetal.y*.6);
        // Light rarely reaches the folds where petals meet, and the thin edge catches more of it.
        float fold = mix(uCrease, 1., smoothstep(.12, .82, vPetal.y));
        diffuseColor.rgb *= mix(1., fold, isPetal);
        diffuseColor.rgb *= 1. + isPetal*.16*smoothstep(.86, 1., max(vPetal.y, abs(across)*.98));
        diffuseColor.rgb *= 1. - .1*exp(-across*across*60.)*isPetal*(1. - vPetal.y);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        {
          // Light that has come through the petal rather than off it.
          vec3 sunView = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
          vec3 toEye = normalize(vViewPosition);
          float through = clamp(-dot(normal, sunView)*.75 + .25, 0., 1.);
          float halo = pow(clamp(dot(-toEye, sunView), 0., 1.), 4.);
          float soft = mix(.4, 1., isPetal);
          vec3 body = diffuseColor.rgb;
          totalEmissiveRadiance += body * sqrt(max(body, 0.)) * uSunColor * (through*.42 + halo*.5) * soft;
          float rim = pow(1. - clamp(abs(dot(normal, toEye)), 0., 1.), 3.);
          totalEmissiveRadiance += body * rim * .22 * soft;
          totalEmissiveRadiance += vec3(1., .72, .3) * uGlow * (vPart > 1.5 ? 1.1 : .32*exp(-vPetal.y*2.4)*isPetal);
          totalEmissiveRadiance += body * vNear * .1;
        }`,
      );
  };
  // Every species shares one compiled program. Only the uniforms differ.
  material.customProgramCacheKey = () => 'flower';
  return material;
}

interface Props {
  species: Species;
  detail: Detail;
  plants: Plant[];
  uniforms?: FlowerUniforms;
  /** Opens the buds from closed when the world appears. */
  bloom?: number;
  /** Shows the blossom alone, without stem or leaves. */
  cut?: boolean;
}

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const v = new Vector3();
const s = new Vector3();

export function Flowers({ species, detail, plants, uniforms, bloom = 1, cut = false }: Props) {
  const ref = useRef<InstancedMesh>(null);
  const own = useMemo<FlowerUniforms>(() => ({ uBloom: { value: bloom }, uGlow: { value: 0 } }), []);
  const used = uniforms ?? own;
  const material = useMemo(() => flowerMaterial(species, used, cut), [species, used, cut]);
  const geometry = useMemo(() => {
    const source = flowerGeometry(species, detail);
    const g = new BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes)) g.setAttribute(name, attribute);
    g.setIndex(source.index);
    const seeds = new Float32Array(plants.length * 2);
    plants.forEach((p, i) => seeds.set([p.seed, p.tilt], i * 2));
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 2));
    return g;
  }, [species, detail, plants]);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    const c = new Color();
    plants.forEach((p, i) => {
      if (p.lean) e.set(...p.lean);
      else e.set(0, p.yaw, 0);
      m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), s.setScalar(p.scale));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(p.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [plants]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  if (!plants.length) return null;
  return <instancedMesh key={plants.length} ref={ref} args={[geometry, material, plants.length]} frustumCulled={false} />;
}
