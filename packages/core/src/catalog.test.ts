import { describe, expect, it } from 'vitest';
import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import {
  CATALOG_COLOR_PRESETS,
  canDeleteStage,
  moveDown,
  moveUp,
  orderLike,
  reassignTargets,
  stagesForManagement,
  tagColors,
  tagContrast,
} from './catalog.js';

function stage(id: string, orden: number, activo = true, key = id): ManagedStageDTO {
  return {
    id,
    key,
    label: id.toUpperCase(),
    color: '#475569',
    orden,
    activo,
    esDefecto: false,
    esSalida: false,
    esConversion: false,
  };
}

// a(0) b(1) c(2) active, x(3) archived — deliberately out of array order.
const STAGES = [stage('c', 2), stage('x', 3, false), stage('a', 0, true, 'nuevo'), stage('b', 1)];

describe('catalog — order', () => {
  it('orderLike follows the ids, renumbers and keeps stray stages at the end', () => {
    const result = orderLike(STAGES, ['b', 'a', 'c']);
    expect(result.map((s) => [s.id, s.orden])).toEqual([
      ['b', 0],
      ['a', 1],
      ['c', 2],
      ['x', 3],
    ]);
  });

  it('moveUp and moveDown swap with the neighbour and return every id', () => {
    expect(moveUp(STAGES, 'b')).toEqual(['b', 'a', 'c', 'x']);
    expect(moveDown(STAGES, 'b')).toEqual(['a', 'c', 'b', 'x']);
  });

  it('the first stage cannot go up and the last active one cannot go down', () => {
    expect(moveUp(STAGES, 'a')).toBeNull();
    expect(moveDown(STAGES, 'c')).toBeNull();
  });

  it('archived stages do not move among the active ones', () => {
    expect(moveUp(STAGES, 'x')).toBeNull();
    expect(moveDown(STAGES, 'x')).toBeNull();
  });

  it('stagesForManagement lists active by order and then archived', () => {
    expect(stagesForManagement(STAGES).map((s) => s.id)).toEqual(['a', 'b', 'c', 'x']);
  });
});

describe('catalog — deleting a stage', () => {
  it('the entry stage cannot be deleted', () => {
    expect(canDeleteStage({ key: 'nuevo' })).toBe(false);
    expect(canDeleteStage({ key: 'pagado' })).toBe(true);
  });

  it('reassign targets are the other active stages, in order', () => {
    expect(reassignTargets(STAGES, { id: 'b' }).map((s) => s.id)).toEqual(['a', 'c']);
  });
});

describe('catalog — colors', () => {
  const CASES = ['#000000', '#FFFFFF', '#1E3A8A', '#FFFF00', ...CATALOG_COLOR_PRESETS.map((p) => p.hex)];

  for (const hex of CASES) {
    it(`${hex} reaches 4.5:1 in light and dark`, () => {
      expect(tagContrast(hex, 'light')).toBeGreaterThanOrEqual(4.5);
      expect(tagContrast(hex, 'dark')).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('an extreme color is corrected instead of returned as is', () => {
    expect(tagColors('#FFFF00', 'light').fg).not.toBe('rgb(255 255 0)');
  });

  it('gives different colors per theme for the same hex', () => {
    expect(tagColors('#1E3A8A', 'light').bg).not.toBe(tagColors('#1E3A8A', 'dark').bg);
  });

  it('an invalid hex falls back to the neutral colors without throwing', () => {
    for (const bad of ['', 'rojo', '#FFF', '#GGGGGG']) {
      expect(tagColors(bad, 'light').bg).toContain('hsl(');
    }
  });

  it('offers eight distinct presets', () => {
    expect(new Set(CATALOG_COLOR_PRESETS.map((p) => p.hex)).size).toBe(8);
  });
});
