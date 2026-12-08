// Messages between the main thread and the gen/mesh workers.
import type { MeshBuffers } from './mesher';

export type ToWorker =
  | { t: 'init'; seed: string; mode: string }
  | { t: 'gen'; cx: number; cz: number; edits: Uint32Array | null; reply: boolean }
  | { t: 'set'; list: Int32Array }
  | { t: 'mesh'; cx: number; cz: number; ver: number }
  | { t: 'opts'; smooth: boolean; detail: number };

export type FromWorker =
  | { t: 'chunk'; cx: number; cz: number; data: Uint8Array }
  | {
      t: 'mesh';
      cx: number;
      cz: number;
      ver: number;
      opaque: MeshBuffers | null;
      trans: MeshBuffers | null;
      minY: number;
      maxY: number;
      ms: number;
    };
