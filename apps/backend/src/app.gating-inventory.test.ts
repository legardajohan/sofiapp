import { describe, expect, it } from 'vitest';
import { Router } from 'express';
import type { RequestHandler, Router as ExpressRouter } from 'express';
import app from './app.js';
import authRoutes from './features/auth/auth.routes.js';
import billingRoutes from './features/billing/billing.routes.js';
import invoiceRoutes from './features/invoicing/invoice.routes.js';
import userRoutes from './features/users/user.routes.js';
import mediaRoutes from './features/media/media.routes.js';
import { requireTenant } from './middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from './middlewares/require-current-subscription.middleware.js';

// ADR 0025 §3 — the closed list of tenant routes exempt from `requireCurrentSubscription`.
const EXEMPT: ReadonlyArray<readonly [ExpressRouter, string, string]> = [
  [authRoutes, 'post', '/login'],
  [authRoutes, 'get', '/me'],
  [authRoutes, 'post', '/logout'],
  [authRoutes, 'patch', '/me/password'],
  // MOB-10 D8: the same change from the app (under `/api/auth`, exempt like the one above).
  [authRoutes, 'post', '/mobile/password'],
  [billingRoutes, 'get', '/plans'],
  [billingRoutes, 'get', '/subscription'],
  [billingRoutes, 'get', '/fiscal-profile'],
  [billingRoutes, 'put', '/fiscal-profile'],
  [billingRoutes, 'get', '/terms'],
  [billingRoutes, 'post', '/attempts'],
  [billingRoutes, 'get', '/attempts/:reference'],
  [billingRoutes, 'get', '/payments'],
  // HU-BILL-04 (ADR 0026 §10)
  [billingRoutes, 'get', '/payment-method'],
  [billingRoutes, 'post', '/payment-method'],
  [billingRoutes, 'delete', '/payment-method'],
  [billingRoutes, 'patch', '/subscription/auto-renew'],
  [invoiceRoutes, 'get', '/invoices/:invoiceId/files/:kind'],
];

const MIN_GUARDED_ROUTES = 150;

interface RouteLayer {
  route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: unknown }> };
  handle: unknown;
}
interface RouterLike {
  stack: RouteLayer[];
}

function isRouter(handle: unknown): handle is RouterLike {
  return typeof handle === 'function' && Array.isArray((handle as { stack?: unknown }).stack);
}

interface FlatRoute {
  router: unknown;
  method: string;
  path: string;
  chain: unknown[];
}

/** Walks the mounted routers recursively; collects every route plus the `router.use(requireTenant)`s. */
function walk(router: RouterLike, owner: unknown, routes: FlatRoute[], useLayers: string[]): void {
  for (const layer of router.stack) {
    if (layer.route) {
      const chain = layer.route.stack.map((l) => l.handle);
      for (const method of Object.keys(layer.route.methods)) {
        routes.push({ router: owner, method, path: layer.route.path, chain });
      }
    } else if (isRouter(layer.handle)) {
      walk(layer.handle, layer.handle, routes, useLayers);
    } else if (layer.handle === requireTenant) {
      useLayers.push('router.use(requireTenant)');
    }
  }
}

const isExempt = (r: FlatRoute): boolean =>
  EXEMPT.some(([router, method, path]) => router === r.router && method === r.method && path === r.path);

function violations(routes: FlatRoute[], useLayers: string[]): string[] {
  const found: string[] = [...useLayers.map((u) => `${u}: monta la cadena por ruta`)];
  for (const r of routes) {
    const label = `${r.method.toUpperCase()} ${r.path}`;
    const tenantIdx = r.chain.indexOf(requireTenant);
    const subIdx = r.chain.indexOf(requireCurrentSubscription);
    if (isExempt(r)) {
      if (subIdx !== -1) found.push(`${label}: exenta pero lleva requireCurrentSubscription`);
    } else if (tenantIdx !== -1 && r.chain[tenantIdx + 1] !== requireCurrentSubscription) {
      found.push(`${label}: requireTenant sin requireCurrentSubscription justo después`);
    }
  }
  return found;
}

function collectApp(): { routes: FlatRoute[]; useLayers: string[] } {
  const routes: FlatRoute[] = [];
  const useLayers: string[] = [];
  walk((app as unknown as { router: RouterLike }).router, null, routes, useLayers);
  return { routes, useLayers };
}

const noop: RequestHandler = (_req, _res, next) => next();

describe('requireCurrentSubscription inventory (ADR 0025 §3)', () => {
  const { routes, useLayers } = collectApp();

  it('every tenant route has the middleware right after requireTenant, unless exempt', () => {
    expect(violations(routes, useLayers)).toEqual([]);
  });

  it('inspects a meaningful number of guarded routes', () => {
    const guarded = routes.filter((r) => r.chain.includes(requireCurrentSubscription));
    expect(guarded.length).toBeGreaterThanOrEqual(MIN_GUARDED_ROUTES);
  });

  it('every exempt entry names a route that exists', () => {
    for (const [router, method, path] of EXEMPT) {
      const exists = routes.some((r) => r.router === router && r.method === method && r.path === path);
      expect(exists, `${method.toUpperCase()} ${path}`).toBe(true);
    }
  });

  it('canaries: POST /api/users and POST /api/media/:id/reintentar are guarded', () => {
    const find = (router: unknown, method: string, path: string): FlatRoute | undefined =>
      routes.find((r) => r.router === router && r.method === method && r.path === path);
    expect(find(userRoutes, 'post', '/')?.chain).toContain(requireCurrentSubscription);
    expect(find(mediaRoutes, 'post', '/:id/reintentar')?.chain).toContain(requireCurrentSubscription);
  });

  it('detects a tenant route added without the middleware (negative test)', () => {
    const probe = Router();
    probe.get('/probe', noop, requireTenant, noop);
    const probeRoutes: FlatRoute[] = [];
    walk(probe as unknown as RouterLike, probe, probeRoutes, []);
    expect(violations(probeRoutes, [])).toHaveLength(1);
  });

  it('detects router.use(requireTenant) (negative test)', () => {
    const probe = Router();
    probe.use(requireTenant);
    const probeRoutes: FlatRoute[] = [];
    const uses: string[] = [];
    walk(probe as unknown as RouterLike, probe, probeRoutes, uses);
    expect(violations(probeRoutes, uses)).toHaveLength(1);
  });
});
