import { BufferAttribute, BufferGeometry, Color } from 'three';
import { rng } from '../../lib/random';

/**
 * Flowers are grown from numbers: every petal is a curved surface with its own
 * width profile, cup, curl and ruffle, hinged at its base so the shader can open and close it.
 */
export type Species =
  | 'rose'
  | 'peony'
  | 'anemone'
  | 'dawn'
  | 'lily'
  | 'lotus'
  | 'marigold'
  | 'lavender'
  | 'tulip'
  | 'blossom';
export type Detail = 'hero' | 'mid' | 'low';

const PART = { petal: 0, green: 1, heart: 2 } as const;
type Part = keyof typeof PART;
type RGB = [number, number, number];

const rgb = (hex: string): RGB => new Color(hex).toArray() as RGB;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

interface Petal {
  azimuth: number;
  length: number;
  /** Half width. */
  width: number;
  /** Angle above the horizon at the base, in radians. */
  lift: number;
  /** Total bend towards the tip. Negative curls outward and down. */
  curl: number;
  curlPower?: number;
  /** How much the petal wraps around its own midline, in radians. */
  cup: number;
  ruffle?: number;
  notch?: number;
  /** 0 round, 1 pointed. */
  point?: number;
  r0?: number;
  y0?: number;
  /** How far the bud closes: 0 stays put, 1 closes to vertical. */
  close?: number;
  base: RGB;
  tip: RGB;
  part?: Part;
  head?: boolean;
  seed?: number;
}

class Builder {
  pos: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  uv: number[] = [];
  hinge: number[] = [];
  /** x: part, y: 1 when it belongs to the flower head. */
  part: number[] = [];
  index: number[] = [];

  /** Adds a (nu+1) x (nv+1) sheet and gives it smooth normals of its own. */
  sheet(
    nu: number,
    nv: number,
    at: (u: number, v: number) => RGB,
    color: (u: number, v: number) => RGB,
    opts: { hinge?: [number, number, number, number]; part: Part; head: boolean },
  ) {
    const start = this.pos.length / 3;
    const hinge = opts.hinge ?? [0, 0, 0, 0];
    const p: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        p.push(...at(u, v));
        this.color.push(...color(u, v));
        this.uv.push(u, v);
        this.hinge.push(...hinge);
        this.part.push(PART[opts.part], opts.head ? 1 : 0);
      }
    const idx: number[] = [];
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i;
        const b = a + nu + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Vertices that collapse to a point have no normal of their own. Borrow one, or the shader gets NaN.
    const n = g.getAttribute('normal').array as Float32Array;
    for (let i = 0; i < n.length; i += 3) {
      if (Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) < 0.5) {
        const from = i >= 3 ? i - 3 : i;
        const known = Math.hypot(n[from]!, n[from + 1]!, n[from + 2]!) > 0.5;
        n.set(known ? n.slice(from, from + 3) : [0, 1, 0], i);
      }
    }
    for (const value of n) this.normal.push(value);
    for (const value of p) this.pos.push(value);
    for (const i of idx) this.index.push(start + i);
  }

  petal(o: Petal, nu: number, nv: number) {
    const { r0 = 0.06, y0 = 0, point = 0, ruffle = 0, notch = 0, curlPower = 1.4, seed = 0 } = o;
    // Rows crowd towards the tip, where the outline turns fastest.
    const rows = Array.from({ length: nv + 1 }, (_, j) => 1 - (1 - j / nv) ** 1.45);
    const line: [number, number, number][] = [];
    let r = r0;
    let y = y0;
    let prev = 0;
    for (const t of rows) {
      const steps = 4;
      for (let k = 1; k <= steps; k++) {
        const tt = prev + ((t - prev) * k) / steps;
        const angle = o.lift + o.curl * tt ** curlPower;
        const d = ((t - prev) / steps) * o.length;
        r += Math.cos(angle) * d;
        y += Math.sin(angle) * d;
      }
      line.push([r, y, o.lift + o.curl * t ** curlPower]);
      prev = t;
    }
    const profile = (t: number) => {
      const round = (0.2 + 0.8 * Math.sin(Math.min(1, t * 1.25) * 1.45)) * (1 - t ** 5) ** 0.5;
      const sharp = 1.35 * (t + 0.05) ** 0.55 * (1 - t ** 1.9) ** 0.85;
      return Math.max(mix(round, sharp, point), 0.03);
    };
    const cos = Math.cos(o.azimuth);
    const sin = Math.sin(o.azimuth);
    const closed = Math.max(0, Math.PI * 0.53 - o.lift) * (o.close ?? 0.92);
    this.sheet(
      nu,
      nv,
      (u, v) => {
        const j = Math.round(v * nv);
        const t = rows[j]!;
        const [lr, ly, angle] = line[j]!;
        const s = u * 2 - 1;
        const w = o.width * profile(t);
        const phi = s * Math.max(o.cup, 0.001);
        const side = (w * Math.sin(phi)) / Math.max(o.cup, 0.001);
        let lift = (w * (1 - Math.cos(phi))) / Math.max(o.cup, 0.001);
        lift += ruffle * Math.sin(s * 7 + seed * 5) * t * t * (0.35 + 0.65 * Math.abs(s));
        lift += ruffle * 0.6 * Math.sin(s * 13 + seed * 9) * t ** 4;
        const back = notch * Math.exp(-s * s * 14) * t ** 6;
        const rr = lr - Math.sin(angle) * lift - Math.cos(angle) * back;
        const yy = ly + Math.cos(angle) * lift - Math.sin(angle) * back;
        return [rr * cos - side * sin, yy, rr * sin + side * cos];
      },
      (u, v) => {
        const t = rows[Math.round(v * nv)]!;
        const edge = Math.abs(u * 2 - 1);
        return mix3(o.base, o.tip, Math.min(1, t * 0.95 + edge * edge * 0.14));
      },
      { hinge: [o.azimuth, r0, y0, closed], part: o.part ?? 'petal', head: o.head ?? true },
    );
  }

  dome(radius: number, height: number, y0: number, color: RGB, top: RGB, nu: number, nv: number) {
    this.sheet(
      nu,
      nv,
      (u, v) => {
        const a = -u * Math.PI * 2;
        const e = (v * Math.PI) / 2;
        return [Math.cos(a) * Math.cos(e) * radius, y0 + Math.sin(e) * height, Math.sin(a) * Math.cos(e) * radius];
      },
      (u, v) => mix3(color, top, v * 0.8 + 0.2 * Math.sin(u * 60 + v * 40) ** 2),
      { part: 'heart', head: true },
    );
  }

  stamens(count: number, spread: number, length: number, y0: number, stalk: RGB, tip: RGB, seed: number) {
    const r = rng(seed);
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + r() * 0.3;
      const out = spread * (0.45 + 0.55 * Math.sqrt((i + 0.5) / count));
      const h = length * (0.75 + r() * 0.35);
      const ex = Math.cos(a) * out;
      const ez = Math.sin(a) * out;
      const w = 0.011;
      const sx = -Math.sin(a) * w;
      const sz = Math.cos(a) * w;
      this.sheet(
        1,
        2,
        (u, v) => {
          const s = u * 2 - 1;
          const bow = v ** 1.5;
          return [ex * (0.3 + bow * 0.7) + sx * s, y0 + h * v, ez * (0.3 + bow * 0.7) + sz * s];
        },
        () => stalk,
        { part: 'heart', head: true },
      );
      const b = 0.034;
      this.sheet(
        4,
        2,
        (u, v) => {
          const az = -u * Math.PI * 2;
          const e = (v - 0.5) * Math.PI;
          return [
            ex + Math.cos(az) * Math.cos(e) * b,
            y0 + h + Math.sin(e) * b * 1.4,
            ez + Math.sin(az) * Math.cos(e) * b,
          ];
        },
        () => tip,
        { part: 'heart', head: true },
      );
    }
  }

  /** Stem from the ground up to the head at y = 0. */
  stem(height: number, radius: number, sides: number, rows: number) {
    const low = rgb('#4d6b45');
    const high = rgb('#8fa878');
    this.sheet(
      sides,
      rows,
      (u, v) => {
        const a = -u * Math.PI * 2;
        const rr = radius * (1.25 - v * 0.45);
        const bow = Math.sin(v * Math.PI) * height * 0.025;
        return [Math.cos(a) * rr + bow, (v - 1) * height, Math.sin(a) * rr];
      },
      (_u, v) => mix3(low, high, v),
      { part: 'green', head: false },
    );
  }

  build(raise: number) {
    const g = new BufferGeometry();
    const pos = new Float32Array(this.pos);
    for (let i = 1; i < pos.length; i += 3) pos[i]! += raise;
    const hinge = new Float32Array(this.hinge);
    for (let i = 2; i < hinge.length; i += 4) hinge[i]! += raise;
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aHinge', new BufferAttribute(hinge, 4));
    g.setAttribute('aPart', new BufferAttribute(new Float32Array(this.part), 2));
    g.setIndex(this.index);
    return g;
  }
}

/** Head height above the ground and head radius, in units of the flower's own scale. */
export const SHAPE: Record<Species, { stem: number; radius: number }> = {
  rose: { stem: 2.6, radius: 1 },
  peony: { stem: 2.4, radius: 1.1 },
  anemone: { stem: 2.8, radius: 1.05 },
  dawn: { stem: 2.6, radius: 1.05 },
  lily: { stem: 2.9, radius: 1.05 },
  lotus: { stem: 0.25, radius: 1.1 },
  marigold: { stem: 2, radius: 0.85 },
  lavender: { stem: 2.1, radius: 0.55 },
  tulip: { stem: 2.5, radius: 0.7 },
  blossom: { stem: 0.02, radius: 1 },
};

const cache = new Map<string, BufferGeometry>();

export function flowerGeometry(species: Species, detail: Detail): BufferGeometry {
  const key = `${species}/${detail}`;
  let g = cache.get(key);
  if (!g) cache.set(key, (g = grow(species, detail)));
  return g;
}

function grow(species: Species, detail: Detail): BufferGeometry {
  const b = new Builder();
  const r = rng(species.length * 97 + 5);
  const level = { hero: 0, mid: 1, low: 2 }[detail];
  const nu = [8, 6, 2][level]!;
  const nv = [11, 7, 2][level]!;
  const share = [1, 0.62, 0.3][level]!;
  const { stem } = SHAPE[species];
  const golden = 2.39996;
  // Petal colours are multipliers: the instance tint supplies the hue.
  const light: RGB = [1.08, 1.06, 1.06];
  const deep: RGB = [0.62, 0.36, 0.46];
  const gold = rgb('#d9a648');
  const goldTip = rgb('#f6d98a');

  const leaves = (count: number, size: number, from = 0.25, to = 0.75) => {
    if (level === 2) count = Math.min(count, 1);
    for (let i = 0; i < count; i++) {
      const y = -stem * (1 - mix(from, to, count > 1 ? i / (count - 1) : 0.4));
      b.petal(
        {
          azimuth: i * 2.5 + 0.6,
          length: size * r.range(0.85, 1.15),
          width: size * 0.2,
          lift: 0.95,
          curl: -1.3,
          cup: 0.7,
          point: 1,
          r0: 0.02,
          y0: y,
          close: 0,
          base: rgb('#4c6a44'),
          tip: rgb('#93ad7c'),
          part: 'green',
          head: false,
          seed: i,
        },
        level === 0 ? 4 : 2,
        level === 0 ? 7 : level === 1 ? 4 : 2,
      );
    }
  };
  const sepals = (count: number, size: number) => {
    if (level === 2) return;
    for (let i = 0; i < count; i++)
      b.petal(
        { azimuth: (i / count) * Math.PI * 2, length: size, width: size * 0.24, lift: -0.1, curl: -0.5, cup: 0.5, point: 1, y0: -0.05, base: rgb('#56754b'), tip: rgb('#8fa878'), part: 'green' },
        2,
        4,
      );
  };
  const stalk = (radius = 0.045) => b.stem(stem, radius, [7, 5, 3][level]!, [8, 4, 2][level]!);

  switch (species) {
    case 'rose':
    case 'peony': {
      const peony = species === 'peony';
      const count = Math.round((peony ? 46 : 34) * share);
      for (let i = 0; i < count; i++) {
        const f = i / (count - 1);
        b.petal(
          {
            azimuth: i * golden,
            length: mix(0.5, 1.02, f ** 0.8) * r.range(0.94, 1.06) * (peony ? 1.05 : 1),
            width: mix(0.3, 0.72, f ** 0.7) * (level === 2 ? 1.25 : 1),
            lift: mix(1.72, 0.32, f ** 1.15) + r.range(-0.06, 0.06),
            curl: mix(0.5, -1.05, f ** 0.9),
            curlPower: 2.2,
            cup: mix(1.7, 0.55, f),
            ruffle: peony ? 0.07 : 0.018 + 0.02 * f,
            notch: peony ? 0.14 : 0,
            r0: mix(0.02, 0.17, f),
            y0: mix(0.14, 0, f),
            close: 0.7,
            base: mix3([0.62, 0.3, 0.4], [0.78, 0.55, 0.6], f),
            tip: mix3([0.9, 0.72, 0.76], light, f ** 0.7),
            seed: r() * 9,
          },
          nu,
          nv,
        );
      }
      sepals(5, 0.62);
      stalk(0.05);
      leaves(4, 1.05);
      break;
    }
    case 'marigold': {
      const count = Math.round(44 * share);
      for (let i = 0; i < count; i++) {
        const f = i / (count - 1);
        b.petal(
          {
            azimuth: i * golden,
            length: mix(0.35, 0.82, f),
            width: mix(0.16, 0.27, f) * (level === 2 ? 1.5 : 1),
            lift: mix(1.5, 0.12, f),
            curl: mix(-0.2, -0.55, f),
            cup: 0.6,
            ruffle: 0.03,
            r0: mix(0.02, 0.12, f),
            y0: mix(0.12, 0, f),
            base: [0.85, 0.5, 0.3],
            tip: light,
            seed: i,
          },
          level === 2 ? 2 : 4,
          [7, 5, 2][level]!,
        );
      }
      sepals(6, 0.4);
      stalk();
      leaves(3, 0.85);
      break;
    }
    case 'anemone':
    case 'dawn': {
      const dawn = species === 'dawn';
      const layers = dawn ? [6, 7] : [6, 6];
      layers.forEach((n, layer) => {
        if (level === 2 && layer) return;
        for (let i = 0; i < n; i++)
          b.petal(
            {
              azimuth: ((i + layer * 0.5) / n) * Math.PI * 2 + r.range(-0.06, 0.06),
              length: r.range(0.94, 1.06) * (dawn ? 0.98 : 1),
              width: dawn ? 0.42 : 0.5,
              lift: layer ? 0.28 : 0.5,
              curl: layer ? -0.45 : -0.32,
              cup: 0.55,
              ruffle: dawn ? 0.05 : 0.028,
              notch: dawn ? 0.16 : 0.05,
              r0: 0.1,
              y0: layer ? -0.02 : 0.02,
              base: dawn ? [0.95, 0.74, 0.5] : [0.52, 0.34, 0.5],
              tip: light,
              seed: r() * 9,
            },
            nu,
            nv,
          );
      });
      b.dome(0.17, 0.12, 0.03, rgb(dawn ? '#b57a24' : '#5a4128'), rgb(dawn ? '#f3cf73' : '#caa04c'), level ? 6 : 14, level ? 2 : 6);
      if (level < 2) b.stamens(level ? 14 : 46, 0.31, 0.2, 0.05, gold, goldTip, 3);
      stalk();
      leaves(3, 0.95);
      break;
    }
    case 'lily': {
      for (let i = 0; i < 6; i++) {
        const outer = i % 2;
        b.petal(
          {
            azimuth: (i / 6) * Math.PI * 2,
            length: 1.35,
            width: outer ? 0.25 : 0.33,
            lift: 1.12,
            curl: -2.0,
            curlPower: 1.7,
            cup: 0.75,
            ruffle: 0.03,
            point: 0.85,
            r0: 0.05,
            y0: outer ? -0.01 : 0.01,
            base: [0.72, 0.86, 0.55],
            tip: light,
            seed: i,
          },
          Math.max(2, nu - 2),
          nv,
        );
      }
      if (level < 2) b.stamens(6, 0.36, 0.95, 0.05, rgb('#dfe6b4'), rgb('#b8702c'), 8);
      stalk();
      leaves(5, 0.95, 0.15, 0.85);
      break;
    }
    case 'lotus': {
      const rings = [
        { n: 7, lift: 1.3, len: 0.8, w: 0.3, curl: 0.12 },
        { n: 9, lift: 0.98, len: 0.98, w: 0.33, curl: 0.18 },
        { n: 11, lift: 0.6, len: 1.1, w: 0.34, curl: 0.25 },
        { n: 11, lift: 0.22, len: 1.12, w: 0.33, curl: 0.3 },
      ];
      rings.forEach((ring, k) => {
        if (level === 2 && k % 2) return;
        for (let i = 0; i < ring.n; i++)
          b.petal(
            {
              azimuth: ((i + (k % 2) * 0.5) / ring.n) * Math.PI * 2 + r.range(-0.05, 0.05),
              length: ring.len,
              width: ring.w,
              lift: ring.lift,
              curl: ring.curl,
              cup: 1,
              point: 0.75,
              r0: 0.13,
              y0: 0.06 - k * 0.02,
              close: 0.85,
              base: [1.05, 0.98, 0.88],
              tip: [1.02, 0.7, 0.82],
              seed: i + k,
            },
            Math.max(2, nu - 2),
            Math.max(2, nv - 3),
          );
      });
      b.dome(0.17, 0.09, 0.14, rgb('#a8993c'), rgb('#e7cf6a'), level ? 6 : 12, level ? 2 : 4);
      if (level < 2) b.stamens(level ? 12 : 40, 0.27, 0.19, 0.06, goldTip, gold, 5);
      stalk(0.05);
      break;
    }
    case 'tulip': {
      for (let i = 0; i < 6; i++)
        b.petal(
          {
            azimuth: (i / 6) * Math.PI * 2,
            length: 1.18,
            width: 0.47,
            lift: 1.02 + (i % 2) * 0.08,
            curl: 0.62,
            curlPower: 0.8,
            cup: 1.05,
            point: 0.35,
            r0: 0.06,
            close: 0.3,
            base: [0.95, 0.78, 0.55],
            tip: light,
            seed: i,
          },
          nu,
          nv,
        );
      if (level === 0) b.stamens(6, 0.14, 0.45, 0.05, rgb('#cfd49a'), rgb('#4a3420'), 2);
      stalk(0.055);
      leaves(3, 1.5, 0.05, 0.3);
      break;
    }
    case 'lavender': {
      const rows = [15, 10, 5][level]!;
      const per = [7, 5, 3][level]!;
      for (let k = 0; k < rows; k++) {
        const f = k / (rows - 1);
        const size = mix(0.25, 0.1, f ** 1.6) * (level === 2 ? 1.7 : level === 1 ? 1.2 : 1);
        for (let i = 0; i < per; i++) {
          const az = ((i + (k % 2) * 0.5) / per) * Math.PI * 2 + r.range(-0.15, 0.15);
          b.petal(
            {
              azimuth: az,
              length: size * r.range(0.85, 1.25),
              width: size * 0.46,
              lift: 0.75 + f * 0.5,
              curl: -0.9,
              cup: 0.9,
              r0: 0.035,
              y0: -0.55 + f * 1.45 + r.range(-0.02, 0.02),
              close: 0.6,
              base: [0.42, 0.34, 0.6],
              tip: mix3([1, 1, 1.02], [1.2, 1.16, 1.12], r()),
              seed: i,
            },
            level === 0 ? 3 : 2,
            level === 0 ? 4 : 2,
          );
        }
      }
      b.stem(stem, 0.022, 4, 4);
      if (level < 2)
        b.sheet(3, 1, (u, v) => [Math.cos(-u * 6.283) * 0.02, v * 0.85, Math.sin(-u * 6.283) * 0.02], () => rgb('#7d8f86'), { part: 'green', head: true });
      leaves(4, 0.7, 0.02, 0.3);
      break;
    }
    case 'blossom': {
      for (let i = 0; i < 5; i++)
        b.petal(
          { azimuth: (i / 5) * Math.PI * 2, length: 1, width: 0.5, lift: 0.4, curl: -0.3, cup: 0.6, notch: 0.12, r0: 0.05, base: deep, tip: light, seed: i },
          level === 2 ? 2 : 4,
          level === 2 ? 2 : 4,
        );
      if (level === 0) b.dome(0.14, 0.12, 0.02, gold, goldTip, 5, 2);
      break;
    }
  }
  return b.build(stem);
}
