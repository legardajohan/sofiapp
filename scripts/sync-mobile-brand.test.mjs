import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { extractLockup, renderLockupTs, sync } from './sync-mobile-brand.mjs';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 50"><defs><style>.cls-1{fill:url(#base);}.cls-2{fill:url(#child);}</style><linearGradient id="base" x1="0" y1="0" x2="10" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#008aff"/><stop offset="1" stop-color="#8a4cff"/></linearGradient><linearGradient id="child" x1="5" y1="1" x2="20" y2="1" xlink:href="#base"/></defs><path class="cls-1" d="M0,0H10V10Z" transform="translate(-1 -2)"/><path class="cls-2" d="M1,1H5Z" transform="translate(-1 -2)"/><path d="M2,2H4Z"/></svg>`;

test('resolves classes and gradient links into plain data', () => {
  const art = extractLockup(SVG);
  assert.equal(art.width, 100);
  assert.equal(art.height, 50);
  assert.equal(art.gradients.length, 2);
  // The linked gradient keeps its own coordinates and borrows the stops.
  assert.deepEqual(art.gradients[1], {
    id: 'lockup-gradient-1',
    x1: 5,
    y1: 1,
    x2: 20,
    y2: 1,
    stops: [
      { offset: 0, color: '#008aff' },
      { offset: 1, color: '#8a4cff' },
    ],
  });
  assert.deepEqual(
    art.paths.map((p) => [p.gradient, p.translate]),
    [
      ['lockup-gradient-0', [-1, -2]],
      ['lockup-gradient-1', [-1, -2]],
      [null, [0, 0]],
    ],
  );
});

test('fails on a class without a gradient fill', () => {
  assert.throws(() => extractLockup(SVG.replace('.cls-2{fill:url(#child);}', '')), /Class "cls-2"/);
});

test('--check reports a stale file and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brand-'));
  const svgPath = join(dir, 'lockup.svg');
  const outPath = join(dir, 'lockup-art.generated.ts');
  writeFileSync(svgPath, SVG);
  writeFileSync(outPath, 'stale');
  assert.deepEqual(sync({ svgPath, outPath, check: true }), [outPath]);
  assert.equal(readFileSync(outPath, 'utf8'), 'stale');
  sync({ svgPath, outPath });
  assert.equal(readFileSync(outPath, 'utf8'), renderLockupTs(extractLockup(SVG)));
  assert.deepEqual(sync({ svgPath, outPath, check: true }), []);
});
