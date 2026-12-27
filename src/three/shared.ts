import { Color, Vector2, Vector3 } from 'three';

/** Uniforms every material in the universe reads. Only one world is alive at a time. */
export const shared = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  /** Pointer in normalised device coordinates. Starts far away. */
  uPointer: { value: new Vector2(9, 9) },
  uAspect: { value: 1.6 },
  uPixel: { value: 900 },
  uSun: { value: new Vector3(0, 0.3, -1).normalize() },
  uSunColor: { value: new Color('#ffd9b0') },
  uZenith: { value: new Color('#6d5a96') },
  uSkyMid: { value: new Color('#b99bd0') },
  uSkyLow: { value: new Color('#efb9c6') },
  uHorizon: { value: new Color('#fbe3cb') },
  uCloud: { value: new Color('#fff0ea') },
  uCloudAmount: { value: 0.5 },
  uStars: { value: 0 },
};

export interface SkyPalette {
  zenith: string;
  mid: string;
  low: string;
  horizon: string;
  sun: string;
  /** Direction towards the sun or moon. */
  dir: [number, number, number];
  cloud?: string;
  clouds?: number;
  stars?: number;
}

export function applySky(p: SkyPalette) {
  shared.uZenith.value.set(p.zenith);
  shared.uSkyMid.value.set(p.mid);
  shared.uSkyLow.value.set(p.low);
  shared.uHorizon.value.set(p.horizon);
  shared.uSunColor.value.set(p.sun);
  shared.uSun.value.set(...p.dir).normalize();
  shared.uCloud.value.set(p.cloud ?? '#fff0ea');
  shared.uCloudAmount.value = p.clouds ?? 0.5;
  shared.uStars.value = p.stars ?? 0;
}

export const NOISE = /* glsl */ `
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float hash31(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

/** skyColor(dir): the gradient, sun glow and clouds, also used for reflections on water. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uSkyMid, uSkyLow, uHorizon, uSun, uSunColor, uCloud;
uniform float uCloudAmount, uStars, uTime;
${NOISE}
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHorizon, uSkyLow, smoothstep(0., .13, h));
  c = mix(c, uSkyMid, smoothstep(.08, .38, h));
  c = mix(c, uZenith, smoothstep(.3, .85, h));
  float s = max(dot(d, uSun), 0.);
  c += uSunColor * (pow(s, 5.)*.16 + pow(s, 40.)*.35);
  return c;
}
vec3 skyColor(vec3 d){
  vec3 c = skyBase(d);
  if (uCloudAmount > 0. && d.y > 0.01) {
    vec2 q = d.xz/(d.y+.22);
    float n = fbm(q*1.1 + vec2(uTime*.006, 0.)) * .65 + fbm(q*2.7 - vec2(uTime*.004, 3.)) * .35;
    float m = smoothstep(.45, .82, n) * smoothstep(.02, .2, d.y) * uCloudAmount;
    float lit = .55 + .45*pow(max(dot(d, uSun), 0.), 2.);
    c = mix(c, uCloud*lit + c*.25, m*.75);
  }
  return c;
}
`;

export const skyUniforms = {
  uTime: shared.uTime,
  uSun: shared.uSun,
  uSunColor: shared.uSunColor,
  uZenith: shared.uZenith,
  uSkyMid: shared.uSkyMid,
  uSkyLow: shared.uSkyLow,
  uHorizon: shared.uHorizon,
  uCloud: shared.uCloud,
  uCloudAmount: shared.uCloudAmount,
  uStars: shared.uStars,
};
