import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import { rng } from '../../lib/random';
import { shared } from '../shared';

interface Props {
  count: number;
  /** Returns a ground position, or null to skip. */
  place: (random: ReturnType<typeof rng>) => [number, number, number] | null;
  height?: number;
  root?: string;
  tip?: string;
  accent?: string;
  seed?: number;
}

export function Grass({ count, place, height = 0.9, root = '#3f5a45', tip = '#b7c69a', accent = '#cbb0d6', seed = 4 }: Props) {
  const geometry = useMemo(() => {
    const g = new InstancedBufferGeometry();
    const pos: number[] = [];
    for (let j = 0; j < 4; j++) {
      const t = j / 4;
      const w = 0.5 * (1 - t * 0.75);
      pos.push(-w, t, 0, w, t, 0);
    }
    pos.push(0, 1, 0);
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    const idx: number[] = [];
    for (let j = 0; j < 3; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3);
    idx.push(6, 7, 8);
    g.setIndex(idx);
    const r = rng(seed);
    const at: number[] = [];
    const look: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = place(r);
      if (!p) continue;
      at.push(...p);
      look.push(r() * Math.PI * 2, r.range(0.55, 1.25), r(), r());
    }
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('aLook', new InstancedBufferAttribute(new Float32Array(look), 4));
    g.instanceCount = at.length / 3;
    return g;
  }, [count, place, seed]);

  const material = useMemo(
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
          uSkyMid: shared.uSkyMid,
          uHeight: { value: height },
          uRoot: { value: new Color(root) },
          uTip: { value: new Color(tip) },
          uAccent: { value: new Color(accent) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aAt; attribute vec4 aLook;
          uniform float uTime, uWind, uHeight;
          varying float vT; varying vec2 vTone; varying vec3 vWorld;
          #include <fog_pars_vertex>
          void main(){
            float t = position.y;
            float h = uHeight*aLook.y;
            float c = cos(aLook.x), s = sin(aLook.x);
            float gust = sin(uTime*.8 + aAt.x*.22 + aAt.z*.16)*.6 + sin(uTime*2.1 + aAt.x*.9 + aLook.z*6.)*.25;
            float bend = (.25 + aLook.z*.35) * t*t;
            vec3 p = vec3(position.x*.06*(1. + aLook.w), t*h, bend*h);
            p.xz = mat2(c, s, -s, c) * p.xz;
            p.x += gust*uWind*t*t*h*.32;
            vT = t; vTone = aLook.zw;
            vec4 mvPosition = modelViewMatrix * vec4(p + aAt, 1.);
            vWorld = (modelMatrix * vec4(p + aAt, 1.)).xyz;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uRoot, uTip, uAccent, uSun, uSunColor, uSkyMid;
          varying float vT; varying vec2 vTone; varying vec3 vWorld;
          #include <fog_pars_fragment>
          void main(){
            vec3 tip = mix(uTip, uAccent, smoothstep(.72, 1., vTone.x)*.8);
            vec3 c = mix(uRoot*.55, tip*(.75 + .35*vTone.y), pow(max(vT, 0.), 1.2));
            vec3 eye = normalize(vWorld - cameraPosition);
            float through = pow(max(dot(eye, uSun), 0.), 3.);
            c += tip*uSunColor*through*vT*.55;
            c = mix(c, c*uSkyMid*1.7, .18);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      }),
    [height, root, tip, accent],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
