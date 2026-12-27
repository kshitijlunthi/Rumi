import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { useStore } from '../state/store';
import { stage, worldReady } from '../state/travel';
import { shared } from './shared';

export interface Shot {
  pos: Vector3;
  look: Vector3;
  fov: number;
}

/**
 * Runs the camera. `compose` writes where it wants to be; this adds smoothing, a slight
 * response to the pointer, room for tall screens, and the forward push between worlds.
 */
export function useShot(compose: (t: number, shot: Shot, dt: number) => void, { ease = 2.5, sway = 0.35 } = {}) {
  const state = useMemo(
    () => ({
      want: { pos: new Vector3(), look: new Vector3(), fov: 42 } as Shot,
      pos: new Vector3(),
      look: new Vector3(),
      fov: 42,
      sx: 0,
      sy: 0,
      started: false,
      t: 0,
      frames: 0,
    }),
    [],
  );
  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = state;
    s.t += dt;
    compose(s.t, s.want, dt);
    if (!s.started) {
      s.pos.copy(s.want.pos);
      s.look.copy(s.want.look);
      s.fov = s.want.fov;
      s.started = true;
    }
    const k = 1 - Math.exp(-ease * dt);
    s.pos.lerp(s.want.pos, k);
    s.look.lerp(s.want.look, k);
    s.fov = MathUtils.lerp(s.fov, s.want.fov, k);
    const p = shared.uPointer.value;
    const inside = Math.abs(p.x) <= 1.2 && !useStore.getState().reducedMotion;
    s.sx = MathUtils.lerp(s.sx, inside ? p.x : 0, dt * 1.8);
    s.sy = MathUtils.lerp(s.sy, inside ? p.y : 0, dt * 1.8);

    const cam = camera as PerspectiveCamera;
    cam.position.copy(s.pos);
    cam.lookAt(s.look);
    cam.translateX(s.sx * sway);
    cam.translateY(s.sy * sway * 0.5);
    cam.translateZ(-stage.push);
    // On tall screens widen the view so the scene keeps its breadth.
    const aspect = size.width / size.height;
    const fov = aspect < 1 ? Math.min(78, s.fov * (1 + (1 - aspect) * 0.85)) : s.fov;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (++s.frames === 4) worldReady();
  });
}

/** Drag to look or turn, wheel or pinch to come closer. Keeps moving a little after release. */
export function useDrag({ yaw = 0, pitch = 0, zoom = 0, minPitch = -1, maxPitch = 1, speed = 1 } = {}) {
  const el = useThree((s) => s.gl.domElement);
  const drag = useRef({ yaw, pitch, zoom, vy: 0, vp: 0, active: false, moved: 0, idle: 0 });
  useEffect(() => {
    const d = drag.current;
    const pointers = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) d.moved = 0;
      d.active = true;
      d.vy = d.vp = 0;
      spread = 0;
    };
    const move = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last.x = e.clientX;
      last.y = e.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const now = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread) d.zoom = MathUtils.clamp(d.zoom + (now - spread) * 0.004, 0, 1);
        spread = now;
        return;
      }
      const k = (3.2 / Math.max(el.clientHeight, 400)) * speed;
      d.vy = -dx * k;
      d.vp = dy * k;
      d.yaw += d.vy;
      d.pitch = MathUtils.clamp(d.pitch + d.vp, minPitch, maxPitch);
      d.idle = 0;
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      d.active = pointers.size > 0;
    };
    const wheel = (e: WheelEvent) => {
      d.zoom = MathUtils.clamp(d.zoom - e.deltaY * 0.0006, 0, 1);
      d.idle = 0;
    };
    el.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      el.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [el, minPitch, maxPitch, speed]);
  useFrame((_, delta) => {
    const d = drag.current;
    d.idle += delta;
    if (d.active) return;
    const decay = Math.exp(-3.5 * Math.min(delta, 0.05));
    d.yaw += d.vy *= decay;
    d.pitch = MathUtils.clamp(d.pitch + (d.vp *= decay), minPitch, maxPitch);
  });
  return drag;
}
