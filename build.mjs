import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

async function run() {
  if (!fs.existsSync('dist')) {
    fs.mkdirSync('dist', { recursive: true });
  }

  // Build TS bundles
  await esbuild.build({
    entryPoints: [
      'src/sidepanel/index.ts',
      'src/content/index.ts',
      'src/background/index.ts'
    ],
    bundle: true,
    outdir: 'dist',
    minify: false,
    sourcemap: false,
    target: ['chrome116'],
    format: 'iife'
  });

  // Copy static assets to dist
  const staticFiles = [
    'manifest.json',
    'sidepanel.html',
    'sidepanel.css',
    'export.html',
    'export.js',
    'export.css'
  ];

  staticFiles.forEach(file => {
    if (fs.existsSync(file)) {
      fs.copyFileSync(file, path.join('dist', file));
    }
  });

  // Copy icons if present
  if (fs.existsSync('icons')) {
    if (!fs.existsSync('dist/icons')) fs.mkdirSync('dist/icons', { recursive: true });
    fs.readdirSync('icons').forEach(icon => {
      fs.copyFileSync(path.join('icons', icon), path.join('dist/icons', icon));
    });
  }

  console.log('🚀 OmniContext AI built successfully into ./dist!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
