import { describe, expect, it } from 'vitest';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { createCatalogApi, deleteBlockFromError, type CatalogApi } from './catalog.api.js';
import { invalidateCatalog, reorderStagesOptions } from './catalog.hooks.js';
import { catalogKeys } from './catalog.keys.js';
import { createApiError } from './errors.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-15: stages and tags management.

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return [] as T;
      },
    },
  };
}

function stage(id: string, orden: number): ManagedStageDTO {
  return {
    id,
    key: id,
    label: id,
    color: '#475569',
    orden,
    activo: true,
    esDefecto: false,
    esSalida: false,
    esConversion: false,
    leads: 0,
  };
}

describe('catalog API (MOB-15)', () => {
  it('hits the stage routes; usage and moveTo travel only when given', async () => {
    const { transport, requests } = recordingTransport();
    const api = createCatalogApi(transport);
    await api.stages.list();
    await api.stages.list({ withUsage: true });
    await api.stages.create({ label: 'Visita', color: '#2563EB' });
    await api.stages.update('s1', { activo: false });
    await api.stages.reorder(['s2', 's1']);
    await api.stages.remove('s1');
    await api.stages.remove('s1', { moveTo: 's2' });

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /estados',
      'GET /estados?uso=true',
      'POST /estados',
      'PATCH /estados/s1',
      'PATCH /estados/orden',
      'DELETE /estados/s1',
      'DELETE /estados/s1?moveTo=s2',
    ]);
    expect(requests[4]?.body).toEqual({ ids: ['s2', 's1'] });
  });

  it('hits the tag routes and never sends the tenant', async () => {
    const { transport, requests } = recordingTransport();
    const api = createCatalogApi(transport);
    await api.tags.list();
    await api.tags.create({ nombre: 'Urgente', color: '#DC2626' });
    await api.tags.update('t1', { color: '#16A34A' });
    await api.tags.remove('t1');

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /tags',
      'POST /tags',
      'PATCH /tags/t1',
      'DELETE /tags/t1',
    ]);
    expect(JSON.stringify(requests)).not.toContain('tenant');
  });

  it('reads why a stage could not be deleted, and nothing else', () => {
    expect(deleteBlockFromError(createApiError(409, { motivo: 'en_uso', enUso: 3 }))).toEqual({
      reason: 'en_uso',
      inUse: 3,
    });
    expect(deleteBlockFromError(createApiError(409, { motivo: 'entrada' }))).toEqual({
      reason: 'entrada',
      inUse: 0,
    });
    expect(deleteBlockFromError(createApiError(409, { motivo: 'otro' }))).toBeNull();
    expect(deleteBlockFromError(createApiError(400, { motivo: 'en_uso' }))).toBeNull();
    expect(deleteBlockFromError(new Error('boom'))).toBeNull();
  });
});

describe('catalog cache (MOB-15)', () => {
  it('a change marks stages, tags, the board and the leads stale', () => {
    const qc = new QueryClient();
    for (const key of [['estados', 'active'], ['estados', 'uso'], ['tags'], ['pipeline', {}], ['leads', {}], ['lead', 'l1']]) {
      qc.setQueryData(key, []);
    }

    invalidateCatalog(qc);

    for (const key of [['estados', 'active'], ['estados', 'uso'], ['tags'], ['pipeline', {}], ['leads', {}], ['lead', 'l1']]) {
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });

  function reorderWith(reorder: CatalogApi['stages']['reorder']): {
    qc: QueryClient;
    run: (ids: string[]) => Promise<unknown>;
  } {
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const api = { stages: { reorder } } as unknown as CatalogApi;
    const observer = new MutationObserver(qc, reorderStagesOptions(api, qc));
    return { qc, run: (ids) => observer.mutate(ids).catch((e: unknown) => e) };
  }

  it('reordering is optimistic: the new order is in the cache before the answer', async () => {
    let release: (value: ManagedStageDTO[]) => void = () => undefined;
    let sent: () => void = () => undefined;
    const inFlight = new Promise<void>((resolve) => (sent = resolve));
    const { qc, run } = reorderWith(
      () =>
        new Promise((resolve) => {
          release = resolve;
          sent();
        }),
    );
    qc.setQueryData(catalogKeys.stagesWithUsage, [stage('a', 0), stage('b', 1)]);

    const pending = run(['b', 'a']);
    // The request only leaves after `onMutate` patched the cache: still unanswered here.
    await inFlight;

    expect(qc.getQueryData<ManagedStageDTO[]>(catalogKeys.stagesWithUsage)?.map((s) => s.id)).toEqual(['b', 'a']);
    release([stage('b', 0), stage('a', 1)]);
    await pending;
  });

  it('if the API refuses, the previous order comes back', async () => {
    const { qc, run } = reorderWith(() => Promise.reject(createApiError(409, { message: 'No' })));
    qc.setQueryData(catalogKeys.stagesWithUsage, [stage('a', 0), stage('b', 1)]);

    await run(['b', 'a']);

    expect(qc.getQueryData<ManagedStageDTO[]>(catalogKeys.stagesWithUsage)?.map((s) => s.id)).toEqual(['a', 'b']);
  });
});
