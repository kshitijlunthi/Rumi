import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Raycaster, Vector2, Vector3 } from 'three';

export interface Target {
  at: Vector3;
  radius: number;
}

interface Handlers {
  targets: () => readonly Target[];
  /** index is -1 when nothing was under the pointer. */
  onPick: (index: number, ray: Raycaster) => void;
  onHover?: (index: number) => void;
  /** Extra forgiveness, as a fraction of the distance. Helps small things and fingers. */
  slack?: number;
}

/**
 * Finds what the pointer is on by distance from the view ray. It is far cheaper than testing
 * thousands of petals, and it still works when the shader has moved them in the wind.
 */
export function usePick(handlers: Handlers) {
  const { camera, gl } = useThree();
  const latest = useRef(handlers);
  latest.current = handlers;
  const hover = useRef({ x: 0, y: 0, dirty: false, index: -1, skip: 0 });

  const find = useRef((_x: number, _y: number): [number, Raycaster] => [-1, new Raycaster()]);
  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const ndc = new Vector2();
    const to = new Vector3();
    find.current = (x, y) => {
      const box = el.getBoundingClientRect();
      ndc.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
      ray.setFromCamera(ndc, camera);
      const slack = latest.current.slack ?? 0.012;
      let best = -1;
      let nearest = Infinity;
      latest.current.targets().forEach((t, i) => {
        const depth = to.subVectors(t.at, ray.ray.origin).dot(ray.ray.direction);
        if (depth < 0.3) return;
        const off = Math.sqrt(Math.max(0, to.lengthSq() - depth * depth));
        const reach = t.radius + depth * slack;
        // Prefer things in front, but let a well-centred target win over a grazed one.
        const score = depth + (off / reach) * 2;
        if (off < reach && score < nearest) {
          nearest = score;
          best = i;
        }
      });
      return [best, ray];
    };
    let sx = 0;
    let sy = 0;
    let fingers = 0;
    let many = false;
    const down = (e: PointerEvent) => {
      if (++fingers > 1) many = true;
      else many = false;
      sx = e.clientX;
      sy = e.clientY;
    };
    const up = (e: PointerEvent) => {
      fingers = Math.max(0, fingers - 1);
      if (e.target !== el || many || e.button > 0 || Math.hypot(e.clientX - sx, e.clientY - sy) > 9) return;
      latest.current.onPick(...find.current(e.clientX, e.clientY));
    };
    const cancel = () => {
      fingers = Math.max(0, fingers - 1);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') Object.assign(hover.current, { x: e.clientX, y: e.clientY, dirty: e.target === el });
    };
    el.addEventListener('pointerdown', down);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    addEventListener('pointermove', move);
    return () => {
      el.removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cancel);
      removeEventListener('pointermove', move);
      el.style.cursor = '';
    };
  }, [camera, gl]);

  useFrame(() => {
    const h = hover.current;
    if (h.skip++ % 4 || !h.dirty) return;
    h.dirty = false;
    const [index] = find.current(h.x, h.y);
    if (index === h.index) return;
    h.index = index;
    gl.domElement.style.cursor = index >= 0 ? 'pointer' : '';
    latest.current.onHover?.(index);
  });
}
