import { describe, expect, it } from 'vitest';
import type { ExtractedDataDTO } from '@sofiapp/shared/contacts';
import { confirmationNotice, isConfirmable } from './contact-extraction.js';

const data: ExtractedDataDTO = {
  nombreCompleto: 'Ana Pérez',
  correo: null,
  telefono: '573001112233',
  telefonoOrigen: 'whatsapp',
  interes: 'Curso de inglés',
  confirmados: ['interes'],
  extraidoAt: '2026-12-01T00:00:00Z',
};

describe('isConfirmable', () => {
  it('offers a suggested field with a value', () => {
    expect(isConfirmable(data, 'nombreCompleto')).toBe(true);
  });

  it('skips empty, already confirmed and WhatsApp phone fields', () => {
    expect(isConfirmable(data, 'correo')).toBe(false);
    expect(isConfirmable(data, 'interes')).toBe(false);
    expect(isConfirmable(data, 'telefono')).toBe(false);
    expect(isConfirmable({ ...data, telefonoOrigen: 'conversacion' }, 'telefono')).toBe(true);
  });
});

describe('confirmationNotice', () => {
  it('names applied and skipped fields in one sentence each', () => {
    expect(confirmationNotice({ aplicados: ['nombreCompleto', 'correo'], omitidos: ['interes'] })).toEqual({
      applied: 'El nombre y el correo entraron en la ficha',
      skipped: 'El interés ya estaba registrado; no se sobrescribió.',
    });
  });

  it('returns null for an empty list', () => {
    expect(confirmationNotice({ aplicados: ['telefono'], omitidos: [] })).toEqual({
      applied: 'El teléfono entró en la ficha',
      skipped: null,
    });
  });
});
