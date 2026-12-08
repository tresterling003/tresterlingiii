/// <reference lib="webworker" />
// Generation + meshing worker. Each worker keeps its own mirror of the world's chunk data,
// generated deterministically from the seed plus the saved edits, so mesh jobs only need coordinates.
import { createGenerator } from '../gen';
import type { Generator, WorldMode } from '../gen/types';
import { CHUNK_VOL, CS, WH, chunkKey, inWorldChunk } from './constants';
import { Mesher } from './mesher';
import type { FromWorker, ToWorker } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let gen: Generator | null = null;
const chunks = new Map<number, Uint8Array>();
const mesher = new Mesher();

function get(cx: number, cz: number): Uint8Array | undefined {
  if (!inWorldChunk(cx, cz)) return undefined;
  return chunks.get(chunkKey(cx, cz));
}

function post(msg: FromWorker, transfer: Transferable[] = []): void {
  ctx.postMessage(msg, transfer);
}

ctx.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.t) {
    case 'init': {
      gen = createGenerator(m.seed, m.mode as WorldMode);
      chunks.clear();
      break;
    }
    case 'gen': {
      if (!gen) return;
      const data = new Uint8Array(CHUNK_VOL);
      gen.generate(m.cx, m.cz, data);
      if (m.edits) {
        const ed = m.edits;
        for (let i = 0; i < ed.length; i++) data[ed[i] >>> 8] = ed[i] & 255;
      }
      chunks.set(chunkKey(m.cx, m.cz), data);
      if (m.reply) {
        const copy = data.slice();
        post({ t: 'chunk', cx: m.cx, cz: m.cz, data: copy }, [copy.buffer]);
      }
      break;
    }
    case 'set': {
      const l = m.list;
      for (let i = 0; i < l.length; i += 4) {
        const x = l[i];
        const y = l[i + 1];
        const z = l[i + 2];
        if (y < 0 || y >= WH) continue;
        const cx = Math.floor(x / CS);
        const cz = Math.floor(z / CS);
        const c = get(cx, cz);
        if (!c) continue;
        c[(y * CS + (z - cz * CS)) * CS + (x - cx * CS)] = l[i + 3];
      }
      break;
    }
    case 'opts': {
      mesher.smooth = m.smooth;
      mesher.detailAngle = m.detail;
      break;
    }
    case 'mesh': {
      const t0 = performance.now();
      if (!get(m.cx, m.cz)) {
        post({ t: 'mesh', cx: m.cx, cz: m.cz, ver: m.ver, opaque: null, trans: null, minY: 0, maxY: 0, ms: 0 });
        return;
      }
      mesher.fill(m.cx, m.cz, get);
      const r = mesher.mesh();
      const transfer: Transferable[] = [];
      for (const b of [r.opaque, r.trans]) if (b) transfer.push(b.pos.buffer, b.col.buffer, b.idx.buffer);
      post({ t: 'mesh', cx: m.cx, cz: m.cz, ver: m.ver, opaque: r.opaque, trans: r.trans, minY: r.minY, maxY: r.maxY, ms: performance.now() - t0 }, transfer);
      break;
    }
  }
};
