import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractTokens, renderTokensTs, sync } from './sync-mobile-tokens.mjs';

const SCRIPT = fileURLToPath(new URL('./sync-mobile-tokens.mjs', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'mobile-tokens-'));
after(() => rmSync(temp, { recursive: true, force: true }));

const SAMPLE = `@tailwind base;
:root { --not-a-token: 1px; }
@layer base {
  :root {
    --background: 0 0% 100%;
    /* a comment with --fake: 1 2% 3%; inside */
    --card-foreground: 228 16.7% 11.8%;
    --radius: 0.5rem;
  }

  .dark {
    color-scheme: dark;
    --background: 228 20% 9%;
    --card-foreground: 250 40% 96%;
  }

  .react-flow {
    --xy-edge-stroke: hsl(var(--border));
  }
}
`;

function fixture() {
  const dir = mkdtempSync(join(temp, 'case-'));
  const css = join(dir, 'index.css');
  writeFileSync(css, SAMPLE);
  return { dir, css };
}

describe('sync-mobile-tokens', () => {
  it('extracts light and dark from @layer base, without comments or other blocks', () => {
    assert.deepEqual(extractTokens(SAMPLE), {
      light: { background: '0 0% 100%', 'card-foreground': '228 16.7% 11.8%', radius: '0.5rem' },
      dark: { background: '228 20% 9%', 'card-foreground': '250 40% 96%' },
    });
  });

  it('renders colors only, as hsl() with camelCase names', () => {
    const ts = renderTokensTs(extractTokens(SAMPLE));
    assert.match(ts, /cardForeground: 'hsl\(228, 16\.7%, 11\.8%\)'/);
    assert.doesNotMatch(ts, /radius/);
  });

  it('writes global.css with :root and .dark:root', () => {
    const { dir, css } = fixture();
    sync({ cssPath: css, outDir: dir });
    const out = readFileSync(join(dir, 'global.css'), 'utf8');
    assert.match(out, /:root \{\n {4}--background: 0 0% 100%;/);
    assert.match(out, /\.dark:root \{\n {4}--background: 228 20% 9%;/);
  });

  it('--check passes when up to date and fails (exit 1) when stale', () => {
    const { dir, css } = fixture();
    sync({ cssPath: css, outDir: dir });
    const fresh = spawnSync(process.execPath, [SCRIPT, '--check', '--css', css, '--out', dir], { encoding: 'utf8' });
    assert.equal(fresh.status, 0, fresh.stderr);

    writeFileSync(css, SAMPLE.replace('--background: 0 0% 100%', '--background: 0 0% 99%'));
    const stale = spawnSync(process.execPath, [SCRIPT, '--check', '--css', css, '--out', dir], { encoding: 'utf8' });
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /out of date/);
  });

  it('treats CRLF checkouts as up to date', () => {
    const { dir, css } = fixture();
    sync({ cssPath: css, outDir: dir });
    const path = join(dir, 'global.css');
    writeFileSync(path, readFileSync(path, 'utf8').replace(/\n/g, '\r\n'));
    assert.deepEqual(sync({ cssPath: css, outDir: dir, check: true }), []);
  });

  it('fails clearly when the source has no tokens block', () => {
    assert.throws(() => extractTokens(':root { --a: 1 2% 3%; }'), /@layer base/);
  });
});
