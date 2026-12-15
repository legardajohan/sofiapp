import { describe, expect, it } from 'vitest';
import {
  isMetaSampleTemplate,
  splitTemplates,
  templateDisplayName,
  templateLanguageLabel,
  templateSegments,
} from './whatsapp-templates.js';

describe('templateDisplayName', () => {
  it('turns the technical name into words and drops the version', () => {
    expect(templateDisplayName('promocion_octubre')).toBe('Promocion octubre');
    expect(templateDisplayName('jaspers_market_image_cta_v1')).toBe('Jaspers market image cta');
    expect(templateDisplayName('hello_world')).toBe('Hello world');
  });

  it('keeps an unusual name readable', () => {
    expect(templateDisplayName('___')).toBe('___');
    expect(templateDisplayName('Bienvenida')).toBe('Bienvenida');
  });
});

describe('isMetaSampleTemplate', () => {
  it("recognizes Meta's samples only", () => {
    expect(isMetaSampleTemplate('hello_world')).toBe(true);
    expect(isMetaSampleTemplate('jaspers_market_plain_text_v1')).toBe(true);
    expect(isMetaSampleTemplate('sample_flight_confirmation')).toBe(true);
    expect(isMetaSampleTemplate('promocion_octubre')).toBe(false);
    expect(isMetaSampleTemplate('hello_world_2')).toBe(false);
  });
});

describe('templateLanguageLabel', () => {
  it('says nothing for Spanish and names other languages', () => {
    expect(templateLanguageLabel('es')).toBeNull();
    expect(templateLanguageLabel('es_CO')).toBeNull();
    expect(templateLanguageLabel('en_US')).toBe('Inglés');
    expect(templateLanguageLabel('ja')).toBe('JA');
  });
});

describe('splitTemplates', () => {
  it('puts own templates first by readable name and samples apart', () => {
    const { own, samples } = splitTemplates([
      { name: 'hello_world' },
      { name: 'promocion_octubre' },
      { name: 'bienvenida' },
      { name: 'jaspers_market_order_confirmation_v1' },
    ]);
    expect(own.map((t) => t.name)).toEqual(['bienvenida', 'promocion_octubre']);
    expect(samples.map((t) => t.name)).toEqual(['hello_world', 'jaspers_market_order_confirmation_v1']);
  });
});

describe('templateSegments', () => {
  it('draws bold without its marks, single or double asterisks', () => {
    expect(templateSegments('Hola *Ana*, mira **esto**!')).toEqual([
      { kind: 'text', text: 'Hola ', bold: false, italic: false },
      { kind: 'text', text: 'Ana', bold: true, italic: false },
      { kind: 'text', text: ', mira ', bold: false, italic: false },
      { kind: 'text', text: 'esto', bold: true, italic: false },
      { kind: 'text', text: '!', bold: false, italic: false },
    ]);
  });

  it('keeps each variable apart, inside bold too', () => {
    expect(templateSegments('Hola {{1}}, tu pedido *{{2}}* llegó')).toEqual([
      { kind: 'text', text: 'Hola ', bold: false, italic: false },
      { kind: 'variable', index: 1, bold: false, italic: false },
      { kind: 'text', text: ', tu pedido ', bold: false, italic: false },
      { kind: 'variable', index: 2, bold: true, italic: false },
      { kind: 'text', text: ' llegó', bold: false, italic: false },
    ]);
  });

  it('reads _italic_ but leaves underscores inside words and unpaired marks as text', () => {
    expect(templateSegments('Es _gratis_ en mi_tienda, 5* y más')).toEqual([
      { kind: 'text', text: 'Es ', bold: false, italic: false },
      { kind: 'text', text: 'gratis', bold: false, italic: true },
      { kind: 'text', text: ' en mi_tienda, 5* y más', bold: false, italic: false },
    ]);
  });

  it('never carries a mark across lines', () => {
    expect(templateSegments('*sin cierre\notra *línea*')).toEqual([
      { kind: 'text', text: '*sin cierre\notra ', bold: false, italic: false },
      { kind: 'text', text: 'línea', bold: true, italic: false },
    ]);
  });
});
