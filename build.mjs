import * as esbuild from 'esbuild';
import fs from 'fs';

const isWatch = process.argv.includes('--watch');

function copyPublicFiles() {
  fs.mkdirSync('dist', { recursive: true });
  if (fs.existsSync('public')) {
    fs.cpSync('public', 'dist', { recursive: true });
  }
  if (fs.existsSync('src/sidepanel/sidepanel.html')) {
    fs.copyFileSync('src/sidepanel/sidepanel.html', 'dist/sidepanel.html');
  }
  if (fs.existsSync('src/sidepanel/sidepanel.css')) {
    fs.copyFileSync('src/sidepanel/sidepanel.css', 'dist/sidepanel.css');
  }
}

const buildOptions = {
  entryPoints: [
    { in: 'src/background/index.ts', out: 'background' },
    { in: 'src/content/index.ts', out: 'content' },
    { in: 'src/sidepanel/index.ts', out: 'sidepanel' }
  ],
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  target: ['chrome114'],
  sourcemap: false,
  minify: false,
  logLevel: 'info'
};

async function run() {
  copyPublicFiles();
  const existingEntries = buildOptions.entryPoints.filter(e => fs.existsSync(e.in));
  if (existingEntries.length === 0) {
    console.log('✅ Base project structure ready! Ready for Part 2.');
    return;
  }

  const config = { ...buildOptions, entryPoints: existingEntries };

  if (isWatch) {
    const ctx = await esbuild.context(config);
    await ctx.watch();
    console.log('👀 Watching for changes...');
  } else {
    await esbuild.build(config);
    console.log('🚀 OmniContext AI built successfully into ./dist!');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
