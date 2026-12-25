import { build } from 'esbuild';

const r = await build({
  entryPoints: { kit: 'tools/kit.js', dive: 'mockups/dive/main.js' },
  outdir: 'mockups/shared',
  bundle: true,
  minify: true,
  format: 'iife',
  loader: { '.glb': 'dataurl', '.jpg': 'dataurl' },
  metafile: true,
});
for (const [f, o] of Object.entries(r.metafile.outputs)) console.log(f, Math.round(o.bytes / 1024), 'KB');
