type Child = Node | string | number | null | undefined | false;
type Props = {
  class?: string;
  text?: string;
  style?: string;
  [attr: string]: string | number | boolean | undefined | null;
};

/** Tiny element builder. Text is always set as text (never as HTML), so typed-in content is safe. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = String(value);
      else if (key === 'text') el.textContent = String(value);
      else if (key === 'style') el.setAttribute('style', String(value));
      else el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** Shrinks the font until the text fits its box (box needs a fixed or max height). */
export function fitText(el: HTMLElement, maxPx: number, minPx: number, step = 4): void {
  let size = maxPx;
  el.style.fontSize = `${size}px`;
  // Tight line-heights let letters poke a few pixels outside the box; that is not overflow.
  const overflows = () =>
    el.scrollHeight > el.clientHeight + Math.max(2, size * 0.2) || el.scrollWidth > el.clientWidth + 2;
  while (size > minPx && overflows()) {
    size -= step;
    el.style.fontSize = `${size}px`;
  }
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Resolves with the promise, or rejects after `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = 'timed out'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
