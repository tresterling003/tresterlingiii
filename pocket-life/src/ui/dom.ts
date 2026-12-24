import { svg } from './icons';

export type Child = Node | string | null | false | undefined;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'icon') e.insertAdjacentHTML('afterbegin', svg(v as Parameters<typeof svg>[0]));
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
