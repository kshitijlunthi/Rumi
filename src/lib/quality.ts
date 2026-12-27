import type { Tier } from '../state/store';

/** Picks a starting quality from the graphics chip, or null when WebGL 2 is missing. `?quality=low` overrides it. */
export function detectTier(): Tier | null {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const forced = new URLSearchParams(location.search).get('quality');
  if (forced === 'low' || forced === 'medium' || forced === 'high') return forced;
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  if (phone || /swiftshader|llvmpipe|basic render/i.test(gpu)) return 'low';
  if (/nvidia|geforce|rtx|radeon rx|apple m\d|arc\(tm\) [ab]/i.test(gpu)) return 'high';
  return 'medium';
}
