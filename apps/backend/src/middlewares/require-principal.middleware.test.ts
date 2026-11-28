import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { crearUsuario } from '../features/users/user.test-helpers.js';
import { requirePrincipal } from './require-principal.middleware.js';

const mockRes = (): Response => {
  const res = { status: vi.fn(), json: vi.fn() } as unknown as Response;
  (res.status as ReturnType<typeof vi.fn>).mockReturnValue(res);
  return res;
};

const requestFor = (sub: string, tenantId: string | null): Request =>
  ({
    user: { sub, tenantId: tenantId ? new Types.ObjectId(tenantId) : null, rol: 'admin' },
  }) as unknown as Request;

describe('requirePrincipal (HU-BILL-02)', () => {
  it('the principal user passes', async () => {
    const tenantId = new Types.ObjectId().toHexString();
    const u = await crearUsuario(tenantId, { esPrincipal: true });
    const next = vi.fn() as unknown as NextFunction;
    const res = mockRes();
    await requirePrincipal(requestFor(u.id, tenantId), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('an admin who is not the principal user → 403', async () => {
    const tenantId = new Types.ObjectId().toHexString();
    const u = await crearUsuario(tenantId, { esPrincipal: false });
    const next = vi.fn() as unknown as NextFunction;
    const res = mockRes();
    await requirePrincipal(requestFor(u.id, tenantId), res, next);
    expect((res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('no tenant (superadmin) → 403', async () => {
    const next = vi.fn() as unknown as NextFunction;
    const res = mockRes();
    await requirePrincipal(requestFor(new Types.ObjectId().toHexString(), null), res, next);
    expect((res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('a principal user of ANOTHER tenant does not pass (read scoped to the token tenant)', async () => {
    const tenantA = new Types.ObjectId().toHexString();
    const tenantB = new Types.ObjectId().toHexString();
    const fromB = await crearUsuario(tenantB, { esPrincipal: true });
    const next = vi.fn() as unknown as NextFunction;
    const res = mockRes();
    await requirePrincipal(requestFor(fromB.id, tenantA), res, next);
    expect((res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('a deactivated principal user → 403', async () => {
    const tenantId = new Types.ObjectId().toHexString();
    const u = await crearUsuario(tenantId, { esPrincipal: true, activo: false });
    const next = vi.fn() as unknown as NextFunction;
    const res = mockRes();
    await requirePrincipal(requestFor(u.id, tenantId), res, next);
    expect((res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(403);
  });
});
