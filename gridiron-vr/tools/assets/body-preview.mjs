#!/usr/bin/env node
// Preview the anatomical body from MakeHuman's CC0 data as a plain GLB (no rig), to check its
// shape against references before the importer fits the athlete to it.
//   node body-preview.mjs out.glb [configs/athlete_body.json]
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { readBase, applyTargets, maleTargets, groupMesh, vertexNormals } from './lib/makehuman.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const out = process.argv[2] || 'body.glb';
const cfg = JSON.parse(fs.readFileSync(path.resolve(HERE, process.argv[3] || 'configs/athlete_body.json'), 'utf8'));
const dir = path.resolve(ROOT, cfg.makehuman);
const base = readBase(path.join(dir, 'base.obj'));
const pos = applyTargets(base, path.join(dir, 'targets'), maleTargets(cfg.body, cfg.local));
const m = groupMesh(base, pos, 'body');
const N = vertexNormals(m.P, m.idx);
let minY = Infinity, maxY = -Infinity;
for (let i = 1; i < m.P.length; i += 3) { minY = Math.min(minY, m.P[i]); maxY = Math.max(maxY, m.P[i]); }
console.log('vertices', m.P.length / 3, 'triangles', m.idx.length / 3, 'height', (maxY - minY).toFixed(3), 'm');
const doc = new Document(); const buf = doc.createBuffer();
const prim = doc.createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(m.P).setBuffer(buf))
  .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
  .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(m.UV).setBuffer(buf))
  .setIndices(doc.createAccessor().setType('SCALAR').setArray(m.idx).setBuffer(buf))
  .setMaterial(doc.createMaterial('skin').setBaseColorFactor([0.78, 0.55, 0.47, 1]).setRoughnessFactor(0.55));
doc.createScene().addChild(doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim)));
await new NodeIO().write(out, doc);
