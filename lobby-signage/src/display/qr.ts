/*
 * QR codes for "text on top": drawn as one crisp SVG path, black on white (the colors every
 * phone camera reads best), with the standard quiet margin around it.
 */
import { encode } from 'uqr';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An SVG of the QR code for `text`, or null if it can't be encoded. */
export function qrSvg(text: string): SVGSVGElement | null {
  if (!text) return null;
  let modules: boolean[][];
  try {
    modules = encode(text, { ecc: 'M', border: 0 }).data;
  } catch {
    return null;
  }
  const n = modules.length;
  const margin = 2;
  const size = n + margin * 2;
  let path = '';
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!modules[y][x]) {
        x++;
        continue;
      }
      const from = x;
      while (x < n && modules[y][x]) x++;
      path += `M${from + margin} ${y + margin}h${x - from}v1h${from - x}z`;
    }
  }
  const svg = document.createElementNS(SVG_NS, 'svg') as SVGSVGElement;
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(size));
  bg.setAttribute('height', String(size));
  bg.setAttribute('fill', '#ffffff');
  const dark = document.createElementNS(SVG_NS, 'path');
  dark.setAttribute('d', path);
  dark.setAttribute('fill', '#000000');
  svg.append(bg, dark);
  return svg;
}
