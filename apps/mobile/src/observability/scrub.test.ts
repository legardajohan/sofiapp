import type { ErrorEvent } from '@sentry/react-native';
import { scrubBreadcrumb, scrubEvent, scrubText, stripQuery } from './scrub';

// MOB-08 criterion 10: no message text, names, phones, emails or tokens reach Sentry.
describe('scrubText', () => {
  it('removes emails, phones, bearer values, JWTs and push tokens', () => {
    const text =
      'ana@empresa.co +57 300 123 4567 Bearer abc.def-123 eyJhbGc.eyJzdWIi.sig ExponentPushToken[xyz] ExpoPushToken[q]';
    const clean = scrubText(text);
    expect(clean).not.toMatch(/ana@|300 123|abc\.def|eyJhbGc|xyz|\[q\]/);
    expect(clean).toContain('[email]');
    expect(clean).toContain('[number]');
    expect(clean).toContain('Bearer [redacted]');
    expect(clean).toContain('[jwt]');
    expect(clean).toContain('[push-token]');
  });

  it('keeps short numbers such as status codes', () => {
    expect(scrubText('HTTP 404 after 3 tries')).toBe('HTTP 404 after 3 tries');
  });
});

describe('stripQuery', () => {
  it('drops the query and the hash', () => {
    expect(stripQuery('https://api.test/api/x?search=Ana#top')).toBe('https://api.test/api/x');
    expect(stripQuery('https://api.test/api/x')).toBe('https://api.test/api/x');
  });
});

describe('scrubEvent', () => {
  it('keeps only the opaque user id, the request shape and scrubbed exception text', () => {
    const event = {
      type: undefined,
      message: 'failed for ana@empresa.co',
      user: { id: 'u1', email: 'ana@empresa.co', username: 'Ana' },
      request: { method: 'POST', url: 'https://api.test/api/clients?phone=3001234567', data: '{"text":"hola"}', headers: { Authorization: 'Bearer t' } },
      extra: { body: 'hola' },
      exception: { values: [{ type: 'Error', value: 'cannot send to 3001234567' }] },
      breadcrumbs: [
        { category: 'console', message: 'Hola Ana' },
        { category: 'fetch', data: { method: 'GET', url: 'https://api.test/api/x?q=Ana', status_code: 200, request_body: 'secret' } },
      ],
    } as unknown as ErrorEvent;

    const clean = scrubEvent(event);

    expect(clean.user).toEqual({ id: 'u1' });
    expect(clean.request).toEqual({ method: 'POST', url: 'https://api.test/api/clients' });
    expect(clean.extra).toBeUndefined();
    expect(clean.message).toBe('failed for [email]');
    expect(clean.exception?.values?.[0]?.value).toBe('cannot send to [number]');
    expect(clean.breadcrumbs).toEqual([
      { category: 'fetch', data: { method: 'GET', url: 'https://api.test/api/x', status_code: 200 } },
    ]);
    expect(JSON.stringify(clean)).not.toMatch(/hola|Ana|secret|3001234567/);
  });
});

describe('scrubBreadcrumb', () => {
  it('drops console breadcrumbs entirely', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'anything' })).toBeNull();
  });
});

// MOB-12 criterion 9: nothing of the contact card (email, document, note text) reaches Sentry.
describe('contact card data (MOB-12)', () => {
  it('drops the note text and the patch body, and masks emails and document numbers', () => {
    const event = {
      type: undefined,
      message: 'PATCH failed for laura@correo.com',
      request: {
        method: 'POST',
        url: 'https://api.test/api/clientes/c1/notas?texto=Llamar',
        data: '{"texto":"Llamar el lunes por la matrícula","documento":"1020304050"}',
      },
      extra: { nota: 'Llamar el lunes por la matrícula' },
      exception: { values: [{ type: 'Error', value: 'document 1020304050 rejected for laura@correo.com' }] },
      breadcrumbs: [
        {
          category: 'xhr',
          data: { method: 'PATCH', url: 'https://api.test/api/clientes/c1?correo=laura@correo.com', status_code: 400, request_body: '{"correo":"laura@correo.com"}' },
        },
      ],
    } as unknown as ErrorEvent;

    const clean = scrubEvent(event);

    expect(clean.request).toEqual({ method: 'POST', url: 'https://api.test/api/clientes/c1/notas' });
    expect(clean.extra).toBeUndefined();
    expect(clean.exception?.values?.[0]?.value).toBe('document [number] rejected for [email]');
    expect(JSON.stringify(clean)).not.toMatch(/laura|1020304050|Llamar|matrícula/);
  });
});

// MOB-13 D12: nothing of a pending task (its text, the reasons, the comment) reaches Sentry.
describe('pending task data (MOB-13)', () => {
  it('drops the close and postpone bodies and the pending text', () => {
    const event = {
      type: undefined,
      message: 'close failed',
      request: {
        method: 'POST',
        url: 'https://api.test/api/organizador/pendientes/64b0f3a2c9e1d4b7a8f0e2c1/cerrar?tz=America/Bogota',
        data: '{"otro":{"texto":"Prefiere correo"},"comentario":"Volver a escribir en enero"}',
      },
      extra: { descripcion: 'Llamar para confirmar la matrícula', motivo: 'Pidió el lunes' },
      breadcrumbs: [
        {
          category: 'xhr',
          data: {
            method: 'POST',
            url: 'https://api.test/api/organizador/pendientes/64b0f3a2c9e1d4b7a8f0e2c1/posponer',
            status_code: 409,
            request_body: '{"motivo":"Pidió el lunes","nuevoDia":"2026-12-21"}',
          },
        },
      ],
    } as unknown as ErrorEvent;

    const clean = scrubEvent(event);

    expect(clean.request).toEqual({
      method: 'POST',
      url: 'https://api.test/api/organizador/pendientes/64b0f3a2c9e1d4b7a8f0e2c1/cerrar',
    });
    expect(clean.extra).toBeUndefined();
    expect(JSON.stringify(clean)).not.toMatch(/Prefiere|enero|matrícula|lunes/);
  });
});
