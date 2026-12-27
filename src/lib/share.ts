import type { Passage } from '../content/poems';
import { useStore } from '../state/store';
import { HOME } from './host';

export const credit = (p: Passage) =>
  p.kind === 'rumi' ? `Rumi, ${p.source}` : 'Original writing, inspired by Rumi';

const asText = (p: Passage) => `${p.lines.join('\n')}\n\n${credit(p)}`;

export async function copyPassage(p: Passage) {
  try {
    await navigator.clipboard.writeText(asText(p));
    useStore.getState().set({ toast: 'Copied' });
  } catch {
    useStore.getState().set({ toast: 'Copying is blocked in this browser. Select the text instead.' });
  }
}

export async function sharePassage(p: Passage) {
  if (!navigator.share) return copyPassage(p);
  try {
    await navigator.share({ title: p.title ?? p.theme, text: asText(p), url: location.origin + HOME });
  } catch (error) {
    if ((error as DOMException).name !== 'AbortError') await copyPassage(p);
  }
}
