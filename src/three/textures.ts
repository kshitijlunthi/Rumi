import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

type Ctx = CanvasRenderingContext2D;

export function paint(w: number, h: number, draw: (x: Ctx) => void, { color = true, repeat }: { color?: boolean; repeat?: [number, number] } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  // Painted by the processor: a canvas on a busy graphics card can be copied before it is finished, and comes out black.
  draw(c.getContext('2d', { willReadFrequently: true })!);
  const t = new CanvasTexture(c);
  if (color) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function speckle(x: Ctx, w: number, h: number, n: number, color: (r: number) => string, size = 2) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = color(Math.random());
    x.fillRect(Math.random() * w, Math.random() * h, Math.random() * size + 0.5, Math.random() * size + 0.5);
  }
}

function star(x: Ctx, cx: number, cy: number, r: number, inner: number, points: number, turn = 0) {
  x.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points;
    const rr = i % 2 ? inner : r;
    x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  x.closePath();
}

interface GirihColors {
  ground: string;
  star: string;
  cross: string;
  line: string;
}

/** Eight-pointed stars and crosses, the oldest tile pattern of Persian halls. */
export function girih(colors: GirihColors, repeat: [number, number], { height = false } = {}) {
  const s = 512;
  return paint(
    s,
    s,
    (x) => {
      x.fillStyle = height ? '#fff' : colors.ground;
      x.fillRect(0, 0, s, s);
      if (!height) {
        const g = x.createRadialGradient(s / 2, 0, 10, s / 2, 0, s * 0.6);
        g.addColorStop(0, colors.cross);
        g.addColorStop(1, colors.ground);
        x.fillStyle = g;
        x.fillRect(0, 0, s, s);
      }
      const spots = [
        [0, 0], [s, 0], [0, s], [s, s], [s / 2, s / 2],
      ] as const;
      const r = s * 0.352;
      const inner = r * 0.765;
      for (const [cx, cy] of spots) {
        star(x, cx, cy, r, inner, 8, Math.PI / 8);
        x.fillStyle = height ? '#ddd' : colors.star;
        x.fill();
        x.lineWidth = 9;
        x.strokeStyle = height ? '#444' : colors.line;
        x.stroke();
        star(x, cx, cy, r * 0.62, r * 0.4, 8, 0);
        x.lineWidth = 5;
        x.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          x.beginPath();
          x.ellipse(cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25, r * 0.13, r * 0.055, a, 0, 7);
          x.fillStyle = height ? '#777' : colors.line;
          x.fill();
        }
      }
      if (!height) speckle(x, s, s, 5000, (v) => (v > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'), 3);
    },
    { color: !height, repeat },
  );
}

/** Scrolling vines with palmettes. Drawn in light on dark, for gilding and relief. */
export function vines(x: Ctx, w: number, h: number, line: string, fill: string, cells = 2) {
  const cw = w / cells;
  const curl = (cx: number, cy: number, r: number, dir: number, start: number) => {
    x.beginPath();
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const a = start + dir * t * Math.PI * 3.3;
      const rr = r * (1 - t * 0.86);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i) x.lineTo(px, py);
      else x.moveTo(px, py);
    }
    x.stroke();
    for (let i = 1; i < 11; i++) {
      const t = i / 13;
      const a = start + dir * t * Math.PI * 3.3;
      const rr = r * (1 - t * 0.86);
      leaf(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a + (i % 2 ? 0.7 : Math.PI + 0.5) * dir, r * 0.27 * (1 - t * 0.4));
    }
    flower(cx, cy, r * 0.23);
  };
  const leaf = (lx: number, ly: number, a: number, len: number) => {
    x.save();
    x.translate(lx, ly);
    x.rotate(a);
    x.beginPath();
    x.moveTo(0, 0);
    x.quadraticCurveTo(len * 0.5, -len * 0.45, len, 0);
    x.quadraticCurveTo(len * 0.5, len * 0.3, 0, 0);
    x.fill();
    x.restore();
  };
  const flower = (fx: number, fy: number, r: number) => {
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      const a = (i * Math.PI) / 3;
      x.ellipse(fx + Math.cos(a) * r * 0.55, fy + Math.sin(a) * r * 0.55, r * 0.5, r * 0.27, a, 0, 7);
      x.fill();
    }
  };
  x.strokeStyle = line;
  x.fillStyle = fill;
  x.lineCap = 'round';
  x.lineWidth = Math.max(2, cw * 0.02);
  const rows = Math.max(1, Math.round(h / cw));
  const ch = h / rows;
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < rows; j++) {
      const cx = cw * (i + 0.5);
      const cy = ch * (j + 0.5);
      const r = Math.min(cw, ch) * 0.25;
      const d = (i + j) % 2 ? 1 : -1;
      curl(cx - r * 0.95, cy - r * 0.85, r, d, 0.4);
      curl(cx + r * 0.95, cy - r * 0.85, r, -d, 2.7);
      curl(cx - r * 0.95, cy + r * 0.85, r, -d, -0.4);
      curl(cx + r * 0.95, cy + r * 0.85, r, d, 3.5);
      flower(cx, cy, r * 0.36);
    }
}

/** A tooled leather cover with a gilt border, a sun medallion and a title. */
export function bookCover(leather: string, title: string) {
  return paint(384, 544, (x) => {
    const [w, h] = [384, 544];
    const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 380);
    g.addColorStop(0, leather);
    g.addColorStop(1, '#120a14');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, 6000, (v) => (v > 0.5 ? 'rgba(255,240,220,.03)' : 'rgba(0,0,0,.1)'), 3);
    const gold = '#dcb873';
    x.strokeStyle = gold;
    x.lineWidth = 5;
    x.strokeRect(20, 20, w - 40, h - 40);
    x.lineWidth = 1.5;
    x.strokeRect(32, 32, w - 64, h - 64);
    x.save();
    x.beginPath();
    x.rect(36, 36, w - 72, h - 72);
    x.clip();
    x.globalAlpha = 0.33;
    vines(x, w, h, gold, gold, 2);
    x.restore();
    x.save();
    x.translate(w / 2, h / 2 - 24);
    for (let i = 0; i < 16; i++) {
      x.rotate(Math.PI / 8);
      x.beginPath();
      x.moveTo(0, -36);
      x.bezierCurveTo(24, -62, 18, -92, 0, -122);
      x.bezierCurveTo(-18, -92, -24, -62, 0, -36);
      x.fillStyle = i % 2 ? '#c89a4e' : leather;
      x.fill();
      x.strokeStyle = gold;
      x.lineWidth = 2.5;
      x.stroke();
    }
    x.beginPath();
    x.arc(0, 0, 42, 0, 7);
    x.fillStyle = '#1b1024';
    x.fill();
    x.lineWidth = 3;
    x.stroke();
    star(x, 0, 0, 32, 15, 8);
    x.fillStyle = gold;
    x.fill();
    x.restore();
    x.fillStyle = 'rgba(18,10,20,.82)';
    x.fillRect(48, h - 122, w - 96, 60);
    x.strokeStyle = gold;
    x.lineWidth = 2;
    x.strokeRect(48, h - 122, w - 96, 60);
    x.fillStyle = '#f3dca6';
    x.font = '700 40px "Aref Ruqaa", serif';
    x.textAlign = 'center';
    x.fillText(title, w / 2, h - 79, w - 116);
  });
}

/** A ruled, illuminated manuscript page carrying real verses. */
export function manuscript(verses: string[], { glow = false } = {}) {
  return paint(512, 700, (x) => {
    const [w, h] = [512, 700];
    if (glow) {
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
    } else {
      const g = x.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, 460);
      g.addColorStop(0, '#f5e8cb');
      g.addColorStop(1, '#c9a670');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      speckle(x, w, h, 3500, () => 'rgba(120,80,35,.07)', 4);
    }
    const ink = glow ? '#e8b75c' : '#4a2c1a';
    x.strokeStyle = glow ? '#a87b32' : '#b98d42';
    x.lineWidth = 6;
    x.strokeRect(38, 38, w - 76, h - 76);
    x.lineWidth = 2;
    x.strokeRect(50, 50, w - 100, h - 100);
    x.save();
    x.beginPath();
    x.rect(52, 52, w - 104, 104);
    x.clip();
    if (!glow) {
      x.fillStyle = '#3b2a5c';
      x.fillRect(52, 52, w - 104, 104);
    }
    x.translate(52, 52);
    vines(x, w - 104, 104, '#d6a94e', '#e3bd6c', 4);
    x.restore();
    x.fillStyle = ink;
    x.textAlign = 'center';
    x.direction = 'rtl';
    x.font = '34px "Noto Nastaliq Urdu", serif';
    verses.slice(0, 6).forEach((v, i) => x.fillText(v, w / 2, 232 + i * 78, w - 124));
  });
}

export function parchmentTexture() {
  return paint(512, 512, (x) => {
    x.fillStyle = '#ecdcb8';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      const px = Math.random() * 512;
      const py = Math.random() * 512;
      const r = 20 + Math.random() * 110;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(150,100,45,${0.03 + Math.random() * 0.07})`);
      g.addColorStop(1, 'rgba(150,100,45,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 512, 512);
    }
    speckle(x, 512, 512, 4000, () => 'rgba(110,70,30,.08)', 3);
  });
}
