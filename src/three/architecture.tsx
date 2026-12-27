import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type InstancedMesh,
  Matrix4,
  Path,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  type Texture,
  Vector3,
} from 'three';
import { useDisposable } from './atmosphere';
import { shared } from './shared';

/** Outline of a four-centred Persian arch, from bottom right, over the point, to bottom left. */
function archOutline<T extends Path>(p: T, w: number, h: number, y0 = 0): T {
  const r = w / 2;
  const spring = h - r * 1.12;
  p.moveTo(r, y0);
  p.lineTo(r, y0 + spring);
  p.bezierCurveTo(r, y0 + spring + r * 0.62, r * 0.56, y0 + spring + r * 0.86, 0, y0 + h);
  p.bezierCurveTo(-r * 0.56, y0 + spring + r * 0.86, -r, y0 + spring + r * 0.62, -r, y0 + spring);
  p.lineTo(-r, y0);
  return p;
}

/** A wall panel pierced by an arch. */
export function archPanel(width: number, height: number, openW: number, openH: number, depth: number, bevel = 0.04) {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, height);
  s.lineTo(-width / 2, height);
  s.closePath();
  const hole = archOutline(new Path(), openW, openH, 0.001);
  hole.closePath();
  s.holes.push(hole);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 14 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A gilt band that follows the arch. */
export function archTrim(openW: number, openH: number, band = 0.16, depth = 0.1) {
  const s = archOutline(new Shape(), openW + band * 2, openH + band * 1.35);
  const inner = archOutline(new Path(), openW, openH);
  const pts = inner.getPoints(14).reverse();
  for (const p of pts) s.lineTo(p.x, p.y);
  s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 14 });
}

export function archFill(openW: number, openH: number) {
  const s = archOutline(new Shape(), openW, openH);
  s.closePath();
  return s;
}

const m = new Matrix4();
const q = new Quaternion();
const one = new Vector3(1, 1, 1);
const up = new Vector3(0, 1, 0);

/** One geometry repeated at [x, y, z, yaw]. */
export function Repeat({ geometry, at, color, map, metal = 0, rough = 0.85, bumpMap, emissive }: { geometry: BufferGeometry; at: [number, number, number, number][]; color: string; map?: Texture; metal?: number; rough?: number; bumpMap?: Texture; emissive?: string }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    at.forEach(([x, y, z, yaw], i) => ref.current!.setMatrixAt(i, m.compose(new Vector3(x, y, z), q.setFromAxisAngle(up, yaw), one)));
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [at]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, at.length]}>
      <meshStandardMaterial color={color} map={map ?? null} bumpMap={bumpMap ?? null} bumpScale={3} metalness={metal} roughness={rough} emissive={emissive ?? '#000'} />
    </instancedMesh>
  );
}

/** Flames and their halos. They always face the camera and flicker out of step. */
export function Flames({ at, size = 0.2, color = '#ffb457' }: { at: [number, number, number][]; size?: number; color?: string }) {
  const geometry = useDisposable(() => {
    const plane = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', plane.getAttribute('position'));
    g.setAttribute('uv', plane.getAttribute('uv'));
    g.setIndex(plane.index);
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at.flat()), 3));
    g.instanceCount = at.length;
    return g;
  }, [at]);
  const material = useDisposable(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: shared.uTime, uSize: { value: size }, uColor: { value: new Color(color) } },
        vertexShader: /* glsl */ `
          attribute vec3 aAt; uniform float uTime, uSize; varying vec2 vUv; varying float vBeat;
          void main(){
            vUv = uv*2. - 1.;
            float k = dot(aAt, vec3(3.1, 7.7, 5.3));
            vBeat = .86 + .1*sin(uTime*7. + k*3.) + .06*sin(uTime*17. + k*9.);
            vec4 c = modelViewMatrix*vec4(aAt, 1.);
            c.xy += position.xy*uSize*6.;
            gl_Position = projectionMatrix*c;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vBeat;
          void main(){
            vec2 p = vUv*6.;
            p.x += sin(uTime*5. + p.y*2.)*.07*max(p.y + .5, 0.);
            float w = .36*(1. - smoothstep(-.5, 1.3, p.y)*.95);
            float body = smoothstep(w, w*.25, abs(p.x)) * smoothstep(-.8, -.3, p.y) * smoothstep(1.35, .3, p.y);
            float d = length(vUv);
            vec3 c = mix(uColor, vec3(1., .93, .72), body)*body*1.9;
            c += uColor*pow(max(1. - d, 0.), 3.)*.34;
            gl_FragColor = vec4(c*vBeat, 1.);
          }`,
      }),
    [size, color],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

export function Candles({ at, height = 0.4, radius = 0.055 }: { at: [number, number, number][]; height?: number; radius?: number }) {
  const wax = useDisposable(() => new CylinderGeometry(radius * 0.92, radius, height, 10).translate(0, height / 2, 0), [height, radius]);
  const bodies = useMemo(() => at.map(([x, y, z]) => [x, y, z, 0] as [number, number, number, number]), [at]);
  const tips = useMemo(() => at.map(([x, y, z]) => [x, y + height + 0.09, z] as [number, number, number]), [at, height]);
  return (
    <>
      <Repeat geometry={wax} at={bodies} color="#f2dcb8" rough={0.55} emissive="#7a3f14" />
      <Flames at={tips} size={0.17} />
    </>
  );
}
