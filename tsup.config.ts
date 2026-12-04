import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli.ts', worker: 'src/core/scan/worker.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: false,
  splitting: false,
  noExternal: [/.*/],
  banner: { js: '#!/usr/bin/env node' },
  loader: { '.json': 'json' },
});
