/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

/**
 * Splits a large binary file (an AI model) into several JavaScript modules holding base64 text.
 * Import as  `virtual:model-part:<path from project root>:<part>:<parts>`.
 * Why: some hosts (including claude.ai hosted pages) only serve common web file types and cap
 * each file's size, so a 46 MB model is shipped as a few ~15 MB script files instead.
 */
function modelParts(): Plugin {
  const PREFIX = 'virtual:model-part:';
  return {
    name: 'createspace-model-parts',
    resolveId: (id) => (id.startsWith(PREFIX) ? '\0' + id : undefined),
    load(id) {
      if (!id.startsWith('\0' + PREFIX)) return;
      const [file, part, parts] = id.slice(PREFIX.length + 1).split(':');
      const buf = readFileSync(fileURLToPath(new URL('./' + file, import.meta.url)));
      const size = Math.ceil(buf.length / Number(parts));
      const slice = buf.subarray(Number(part) * size, (Number(part) + 1) * size);
      return `export default ${JSON.stringify(slice.toString('base64'))};`;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), modelParts()],
  // AI model files (Background Remover) are treated as assets.
  assetsInclude: ['**/*.onnx'],
  resolve: {
    // "@/components/..." is a shortcut for "src/components/...".
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { host: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
