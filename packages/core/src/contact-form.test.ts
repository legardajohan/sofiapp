import { describe, expect, it } from 'vitest';
import type { ContactCardDTO, ExtractedDataDTO } from '@sofiapp/shared/contacts';
import {
  buildContactPatch,
  contactFormFromCard,
  hasContactFormErrors,
  validateContactForm,
  type ContactFormValues,
} from './contact-form.js';

function card(overrides: Partial<ContactCardDTO> = {}): ContactCardDTO {
  return {
    id: 'c1',
    nombre: 'Ana',
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    nivelInteres: 'alto',
    objecionPrincipal: null,
    rolContacto: null,
    tags: [],
    asesorId: null,
    ultimoMensajeAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    leadId: null,
    correo: 'ana@empresa.com',
    documento: null,
    atributos: [{ key: 'ciudad', label: 'Ciudad', valor: 'Cali', sensible: false, oculto: false }],
    puedeVerSensibles: true,
    ...overrides,
  };
}

const extracted: ExtractedDataDTO = {
  nombreCompleto: 'Ana Pérez',
  correo: 'otra@empresa.com',
  telefono: '573001112233',
  telefonoOrigen: 'whatsapp',
  interes: null,
  confirmados: [],
  extraidoAt: '2026-12-01T00:00:00Z',
};

function values(overrides: Partial<ContactFormValues> = {}): ContactFormValues {
  return { ...contactFormFromCard(card(), null).values, ...overrides };
}

describe('validateContactForm', () => {
  it('rejects an empty phone and one with a plus sign', () => {
    expect(validateContactForm(values({ telefono: '' }), 'Ana').telefono).toMatch(/vacío/);
    expect(validateContactForm(values({ telefono: '+57 300' }), 'Ana').telefono).toMatch(/Solo dígitos/);
  });

  it('requires the name only when there was one', () => {
    expect(validateContactForm(values({ nombre: ' ' }), 'Ana').nombre).toBeDefined();
    expect(validateContactForm(values({ nombre: '' }), null).nombre).toBeUndefined();
  });

  it('rejects a mistyped email and accepts an empty one', () => {
    expect(validateContactForm(values({ correo: 'ana@' }), 'Ana').correo).toBeDefined();
    expect(validateContactForm(values({ correo: '' }), 'Ana').correo).toBeUndefined();
  });

  it('flags half-written and repeated attributes, and ignores blank rows', () => {
    const errors = validateContactForm(
      values({
        atributos: [
          { key: 'ciudad', label: 'Ciudad', valor: 'Cali', sensible: false },
          { key: '', label: '', valor: '', sensible: false },
          { key: '', label: '', valor: 'x', sensible: false },
          { key: 'ciudad', label: 'Ciudad', valor: 'Bogotá', sensible: false },
          { key: 'edad', label: 'Edad', valor: ' ', sensible: false },
        ],
      }),
      'Ana',
    );
    expect(errors.atributos).toEqual({
      2: 'Elige a qué campo pertenece este valor.',
      3: 'Ya hay un valor para "Ciudad".',
      4: 'Ponle un valor o quita el campo.',
    });
    expect(hasContactFormErrors(errors)).toBe(true);
    expect(hasContactFormErrors(validateContactForm(values(), 'Ana'))).toBe(false);
  });
});

describe('contactFormFromCard', () => {
  it('fills only the gaps from the extraction', () => {
    const { values: v, suggested } = contactFormFromCard(card({ nombre: null, correo: 'ana@empresa.com' }), extracted);
    expect(v.nombre).toBe('Ana Pérez');
    expect(v.correo).toBe('ana@empresa.com');
    expect(suggested).toEqual(['nombre']);
  });

  it('never seeds a masked value', () => {
    const { values: v } = contactFormFromCard(
      card({ puedeVerSensibles: false, correo: 'a••••@empresa.com', documento: '••••1234' }),
      { ...extracted, correo: 'o••••@empresa.com' },
    );
    expect(v.correo).toBe('');
    expect(v.documento).toBe('');
  });
});

describe('buildContactPatch', () => {
  it('is empty when nothing changed', () => {
    expect(buildContactPatch(values(), card())).toEqual({});
  });

  it('sends only what changed, with null to clear', () => {
    expect(
      buildContactPatch(values({ nombre: ' Ana María ', nivelInteres: null, bloqueado: true }), card()),
    ).toEqual({ nombre: 'Ana María', nivelInteres: null, bloqueado: true });
    expect(buildContactPatch(values({ correo: '' }), card())).toEqual({ correo: null });
  });

  it('leaves sensitive fields out without permission', () => {
    const c = card({ puedeVerSensibles: false, correo: 'a••••@empresa.com' });
    expect(buildContactPatch({ ...contactFormFromCard(c, null).values, correo: 'x@y.co' }, c)).toEqual({});
  });

  it('sends the whole attribute list when it changed, without blank rows', () => {
    const patch = buildContactPatch(
      values({
        atributos: [
          { key: 'ciudad', label: 'Ciudad', valor: 'Bogotá ', sensible: false },
          { key: '', label: '', valor: '', sensible: false },
        ],
      }),
      card(),
    );
    expect(patch).toEqual({ atributos: [{ key: 'ciudad', valor: 'Bogotá' }] });
  });
});
