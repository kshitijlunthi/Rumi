import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, type Group, MathUtils, type MeshStandardMaterial, Shape } from 'three';
import { useDisposable } from './atmosphere';
import { paint, parchmentTexture } from './textures';

const W = 1.7;
const H = 1.12;

/** Triangle with uv coordinates that match the sheet it was folded from. */
function fold(points: [number, number][], z = 0) {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [x, y] of points) {
    pos.push(x, y, z);
    uv.push(x / W + 0.5, y / H + 0.5);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  g.computeVertexNormals();
  return g;
}

function makeParts() {
  const half = (side: 1 | -1) => {
    // Each half of the seal keeps the same ragged break.
    const s = new Shape();
    const r = 0.17;
    const edge = [0.17, 0.09, 0.03, -0.06, -0.12, -0.17];
    const jag = [0, 0.022, -0.018, 0.024, -0.012, 0];
    s.moveTo(jag[0]!, edge[0]!);
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI / 2 - side * (i / 14) * Math.PI;
      const rr = r * (1 + 0.05 * Math.sin(i * 2.3));
      s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    for (let i = edge.length - 1; i >= 0; i--) s.lineTo(jag[i]!, edge[i]!);
    return new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 2 });
  };
  const flap = new Shape();
  flap.moveTo(-W / 2, 0);
  flap.lineTo(W / 2, 0);
  flap.quadraticCurveTo(0.12, -0.6, 0, -0.63);
  flap.quadraticCurveTo(-0.12, -0.6, -W / 2, 0);
  const flapSheet = new ExtrudeGeometry(flap, { depth: 0.006, bevelEnabled: false, curveSegments: 8 });
  const uv = flapSheet.getAttribute('uv');
  const at = flapSheet.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / W + 0.5, at.getY(i) / H + 1);
  const sun = paint(128, 128, (x) => {
    x.fillStyle = '#888';
    x.fillRect(0, 0, 128, 128);
    x.translate(64, 64);
    x.fillStyle = '#fff';
    for (let i = 0; i < 8; i++) {
      x.rotate(Math.PI / 4);
      x.beginPath();
      x.ellipse(0, -30, 9, 22, 0, 0, 7);
      x.fill();
    }
    x.beginPath();
    x.arc(0, 0, 11, 0, 7);
    x.fill();
  }, { color: false });
  sun.repeat.set(2.9, 2.9);
  sun.offset.set(0.5, 0.5);
  return {
    paper: parchmentTexture(),
    sun,
    back: fold([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]]),
    left: fold([[-W / 2, H / 2], [-W / 2, -H / 2], [0.05, 0]], 0.012),
    right: fold([[W / 2, -H / 2], [W / 2, H / 2], [-0.05, 0]], 0.012),
    bottom: fold([[-W / 2, -H / 2], [W / 2, -H / 2], [0, 0.1]], 0.02),
    flap: flapSheet,
    sealL: half(-1),
    sealR: half(1),
    stamp: new CylinderGeometry(0.105, 0.115, 0.012, 24).rotateX(Math.PI / 2),
    dispose() {
      for (const part of Object.values(this)) if (part && typeof part === 'object' && 'dispose' in part) part.dispose();
    },
  };
}

interface Props {
  /** Read every frame. 0 sealed, 1 fully open with the letter drawn out. */
  open: { current: number };
  wax?: string;
  tint?: string;
}

/** Antique envelope: the wax breaks, the flap lifts, then the folded letter rises out. */
export function Envelope({ open, wax = '#c9973f', tint = '#ecd9b6' }: Props) {
  const parts = useDisposable(makeParts, []);
  const flap = useRef<Group>(null);
  const sheet = useRef<Group>(null);
  const l = useRef<Group>(null);
  const r = useRef<Group>(null);
  const waxes = useMemo(() => [] as MeshStandardMaterial[], []);
  const step = (a: number, b: number) => MathUtils.smootherstep(open.current, a, b);

  useFrame(() => {
    const crack = step(0, 0.22);
    const lift = step(0.16, 0.55);
    const rise = step(0.5, 1);
    flap.current!.rotation.x = -lift * Math.PI * 0.94;
    flap.current!.position.z = 0.03 - lift * 0.035;
    sheet.current!.position.y = rise * 0.82;
    sheet.current!.position.z = 0.006 + rise * 0.02;
    const fall = step(0.1, 0.6);
    l.current!.position.set(-crack * 0.05 - fall * 0.2, 0.04 - fall * fall * 1.7, 0.05 + crack * 0.09);
    r.current!.position.set(crack * 0.06 + fall * 0.24, 0.04 - fall * fall * 2, 0.05 + crack * 0.12);
    l.current!.rotation.set(fall * 2, 0, crack * 0.3 + fall * 1.6);
    r.current!.rotation.set(fall * 1.4, 0, -crack * 0.35 - fall * 2);
    for (const material of waxes) {
      material.opacity = 1 - step(0.4, 0.62);
      material.visible = material.opacity > 0.01;
    }
  });

  const paper = <meshStandardMaterial map={parts.paper} color={tint} roughness={0.92} side={DoubleSide} emissive="#8a7454" emissiveIntensity={0.22} />;
  const waxMaterial = (
    <meshStandardMaterial
      ref={(material: MeshStandardMaterial | null) => {
        if (material && !waxes.includes(material)) waxes.push(material);
      }}
      color={wax}
      metalness={0.72}
      roughness={0.32}
      emissive={wax}
      emissiveIntensity={0.16}
      bumpMap={parts.sun}
      bumpScale={5}
      transparent
    />
  );
  return (
    <group>
      <mesh geometry={parts.back}>
        <meshStandardMaterial map={parts.paper} color="#ead8b4" roughness={0.95} side={DoubleSide} />
      </mesh>
      <group ref={sheet}>
        <mesh>
          <planeGeometry args={[W * 0.92, H * 0.88]} />
          <meshStandardMaterial map={parts.paper} color="#fff6e0" roughness={0.9} side={DoubleSide} emissive="#a08c6c" emissiveIntensity={0.4} />
        </mesh>
      </group>
      <mesh geometry={parts.left} position-z={0.03}>
        {paper}
      </mesh>
      <mesh geometry={parts.right} position-z={0.03}>
        {paper}
      </mesh>
      <mesh geometry={parts.bottom} position-z={0.03}>
        <meshStandardMaterial map={parts.paper} color={tint} roughness={0.92} side={DoubleSide} emissive="#8a7454" emissiveIntensity={0.22} />
      </mesh>
      <group position={[0, H / 2, 0.03]}>
        <group ref={flap} position-z={0.03}>
          <mesh geometry={parts.flap}>
            <meshStandardMaterial map={parts.paper} color="#fff6e4" roughness={0.92} side={DoubleSide} emissive="#8a7454" emissiveIntensity={0.3} />
          </mesh>
        </group>
      </group>
      <group ref={l}>
        <mesh geometry={parts.sealL}>{waxMaterial}</mesh>
      </group>
      <group ref={r}>
        <mesh geometry={parts.sealR}>{waxMaterial}</mesh>
      </group>
    </group>
  );
}
