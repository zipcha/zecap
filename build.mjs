// 빌드 스크립트: src/의 TypeScript를 묶고 manifest와 결산 화면을 복사해서 dist/에 크롬용 확장을 만든다.
import { build } from 'esbuild';
import { copyFile, cp, mkdir, rm } from 'node:fs/promises';

const outdir = 'dist';
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  entryPoints: {
    background: 'src/background/index.ts',
    top: 'src/top/index.ts',
    recap: 'src/recap/index.ts',
  },
  outdir,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  sourcemap: 'inline',
  logLevel: 'info',
});

await copyFile('src/manifest.json', `${outdir}/manifest.json`);
await copyFile('src/recap/recap.html', `${outdir}/recap.html`);
await cp('src/recap/fonts', `${outdir}/fonts`, { recursive: true });
console.log(`built → ${outdir}/`);
