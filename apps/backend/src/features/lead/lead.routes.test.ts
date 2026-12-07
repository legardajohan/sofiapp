import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

// Mock de las colas BullMQ: evita conexión a Redis al importar `app`.
vi.mock('../../config/queues.js', () => ({
  KB_INDEX_QUEUE_NAME: 'kb-index',
  KB_INDEX_JOB_NAME: 'index-document',
  INBOUND_QUEUE_NAME: 'inbound-messages',
  AI_REPLY_QUEUE_NAME: 'ai-reply',
  AI_REPLY_JOB_NAME: 'auto-reply',
  inboundQueue: { add: vi.fn() },
  aiReplyQueue: { add: vi.fn().mockResolvedValue(undefined) },
  kbIndexQueue: { add: vi.fn().mockResolvedValue(undefined) },
}));

// El cambio de etapa publica un evento de tiempo real (HU-PIPE-01). Sin este mock, `publishRealtime`
// abre una conexion Redis real que, con `maxRetriesPerRequest: null`, encola el comando para
// siempre en vez de fallar: el test se queda colgado hasta el timeout. Mismo mock que usan los
// tests de `conversation`.
vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));

import app from '../../app.js';
import { createScoped } from '../../repositories/base.repository.js';
import { Cliente } from '../cliente/cliente.model.js';
import { User } from '../users/user.model.js';
import { Lead } from './lead.model.js';
import { Estado } from '../estado/estado.model.js';
import { Semaforo } from '../semaforo/semaforo.model.js';
import { seedEstados } from '../../seed/seed-estados.js';
import { seedSemaforos } from '../../seed/seed-semaforos.js';
import { enableTenantForTest, enabledRandomTenantId } from '../billing/billing.test-helpers.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';

const ACTOR = '507f1f77bcf86cd799439012';

function makeToken(tenantId: string | null, rol: string): string {
  return jwt.sign(
    { sub: ACTOR, tenantId, email: 'u@e.com', nombre: 'U', rol, activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
}

/** POST pasa por el guard CSRF (double-submit): cookie legible + header con el mismo valor. */
function post(token: string, body: Record<string, unknown>): request.Test {
  return request(app)
    .post('/api/leads')
    .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
    .set('X-CSRF-Token', CSRF)
    .send(body);
}

/** DELETE también pasa por el guard CSRF. El motivo viaja en la query, no en el cuerpo. */
function del(token: string, id: string, motivo?: string): request.Test {
  const url = motivo ? `/api/leads/${id}?motivo=${motivo}` : `/api/leads/${id}`;
  return request(app)
    .delete(url)
    .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
    .set('X-CSRF-Token', CSRF);
}

/** PATCH tambien pasa por el guard CSRF. La URL completa porque hay varias rutas PATCH. */
function patch(token: string, url: string, body: Record<string, unknown>): request.Test {
  return request(app)
    .patch(url)
    .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
    .set('X-CSRF-Token', CSRF)
    .send(body);
}

async function crearCliente(tenantId: Types.ObjectId): Promise<string> {
  const doc = await createScoped(Cliente, tenantId, {
    metaUserId: 'wa_routes',
    telefono: '573001112233',
    nombre: 'Ana',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    tagIds: [],
  });
  return String(doc._id);
}

describe('POST /api/leads — cadena de middlewares y contrato HTTP', () => {
  let tenantId: Types.ObjectId;
  let clienteId: string;

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Cliente.deleteMany({});
    await User.deleteMany({});
    await Lead.syncIndexes();

    tenantId = new Types.ObjectId();
    await enableTenantForTest(tenantId.toString());
    clienteId = await crearCliente(tenantId);
    await createScoped(User, tenantId, {
      _id: new Types.ObjectId(ACTOR),
      nombre: 'Carolina',
      email: 'carolina@empresa.test',
      passwordHash: 'x',
      rol: 'admin', rolEmpresa: 'administrador',
      activo: true,
    });
  });

  it('sin CSRF → 403 antes de llegar a autenticar', async () => {
    // `csrfGuard` es middleware de app y corre ANTES de la cadena de la ruta, así que un POST sin
    // el double-submit nunca alcanza `authenticateJWT`.
    const res = await request(app).post('/api/leads').send({});
    expect(res.status).toBe(403);
  });

  it('con CSRF pero sin JWT → 401 (la ruta está montada y autentica)', async () => {
    const res = await request(app)
      .post('/api/leads')
      .set('Cookie', `csrfToken=${CSRF}`)
      .set('X-CSRF-Token', CSRF)
      .send({});
    expect(res.status).toBe(401);
  });

  it('rol superadmin (no admin) → 403', async () => {
    const res = await post(makeToken(tenantId.toString(), 'superadmin'), {
      nombre: 'Ana',
      telefono: '573001112233',
      clienteId,
    });
    expect(res.status).toBe(403);
  });

  it('body inválido → 400 con el detalle de Zod', async () => {
    const res = await post(makeToken(tenantId.toString(), 'admin'), { nombre: '', telefono: '1' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Error de validación.');
  });

  it('admin → 201 con el lead y su trazabilidad', async () => {
    const res = await post(makeToken(tenantId.toString(), 'admin'), {
      nombre: 'Ana Pérez',
      telefono: '+57 300 111 2233',
      clienteId,
    });

    expect(res.status).toBe(201);
    // El teléfono llega normalizado a solo dígitos.
    expect(res.body.telefono).toBe('573001112233');
    expect(res.body.estado).toBe('nuevo');
    expect(res.body.contacto.id).toBe(clienteId);
    expect(res.body.origen.conversacionId).toBe(clienteId);
    expect(res.body.origen.convertidoPor).toEqual({ id: ACTOR, nombre: 'Carolina' });
  });

  it('duplicado → 409 y el `leadId` existente LLEGA en el cuerpo (AppError.details)', async () => {
    const token = makeToken(tenantId.toString(), 'admin');
    const primero = await post(token, { nombre: 'Ana', telefono: '573001112233', clienteId });
    expect(primero.status).toBe(201);

    const segundo = await post(token, {
      nombre: 'Ana otra vez',
      telefono: '573001112233',
      clienteId,
    });
    expect(segundo.status).toBe(409);
    expect(segundo.body.message).toBe('Ya existe un lead con ese teléfono.');
    // Sin esto la UI no podría ofrecer "Ver lead existente".
    expect(segundo.body.leadId).toBe(primero.body.id);
  });
});

describe('GET /api/leads/:id', () => {
  it('sin JWT → 401', async () => {
    const res = await request(app).get(`/api/leads/${new Types.ObjectId().toString()}`);
    expect(res.status).toBe(401);
  });

  it('id con formato inválido → 400', async () => {
    const res = await request(app)
      .get('/api/leads/no-es-un-objectid')
      .set('Cookie', `token=${makeToken(await enabledRandomTenantId(), 'admin')}`);
    expect(res.status).toBe(400);
  });

  it('un lead de otro tenant → 404, nunca 403', async () => {
    const tenantA = new Types.ObjectId();
    const clienteA = await crearCliente(tenantA);
    const creado = await createScoped(Lead, tenantA, {
      nombre: 'Solo de A',
      telefono: '573004445566',
      clienteId: new Types.ObjectId(clienteA),
      responsableId: new Types.ObjectId(ACTOR),
      estado: 'nuevo',
      origen: {
        tipo: 'conversacion',
        conversacionId: new Types.ObjectId(clienteA),
        convertidoPor: new Types.ObjectId(ACTOR),
        convertidoAt: new Date(),
      },
    });

    const res = await request(app)
      .get(`/api/leads/${String(creado._id)}`)
      .set('Cookie', `token=${makeToken(await enabledRandomTenantId(), 'admin')}`);

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/leads/:id — borrado con motivo obligatorio', () => {
  let tenantId: Types.ObjectId;
  let clienteId: string;
  let token: string;

  async function crearLead(owner: Types.ObjectId, cliente: string): Promise<string> {
    const doc = await createScoped(Lead, owner, {
      nombre: 'Ana Pérez',
      telefono: '573001112233',
      clienteId: new Types.ObjectId(cliente),
      responsableId: new Types.ObjectId(ACTOR),
      estado: 'nuevo',
      origen: {
        tipo: 'conversacion',
        conversacionId: new Types.ObjectId(cliente),
        convertidoPor: new Types.ObjectId(ACTOR),
        convertidoAt: new Date(),
      },
    });
    return String(doc._id);
  }

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Cliente.deleteMany({});
    await User.deleteMany({});
    await Lead.syncIndexes();

    tenantId = new Types.ObjectId();
    await enableTenantForTest(tenantId.toString());
    clienteId = await crearCliente(tenantId);
    token = makeToken(tenantId.toString(), 'admin');
  });

  it('sin CSRF → 403 antes de llegar a autenticar', async () => {
    const res = await request(app).delete(`/api/leads/${new Types.ObjectId().toString()}`);
    expect(res.status).toBe(403);
  });

  it('con CSRF pero sin JWT → 401', async () => {
    const res = await request(app)
      .delete(`/api/leads/${new Types.ObjectId().toString()}?motivo=spam`)
      .set('Cookie', `csrfToken=${CSRF}`)
      .set('X-CSRF-Token', CSRF);
    expect(res.status).toBe(401);
  });

  it('rol superadmin (no admin) → 403', async () => {
    const id = await crearLead(tenantId, clienteId);
    const res = await del(makeToken(tenantId.toString(), 'superadmin'), id, 'spam');
    expect(res.status).toBe(403);
  });

  it('sin motivo → 400: el borrado nunca queda sin explicación', async () => {
    const id = await crearLead(tenantId, clienteId);
    const res = await del(token, id);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Error de validación.');
    // Y no borró nada.
    expect(await Lead.countDocuments({ _id: new Types.ObjectId(id) })).toBe(1);
  });

  it('motivo fuera del enum → 400', async () => {
    const id = await crearLead(tenantId, clienteId);
    const res = await del(token, id, 'porque-si');

    expect(res.status).toBe(400);
    expect(await Lead.countDocuments({ _id: new Types.ObjectId(id) })).toBe(1);
  });

  it('admin con motivo válido → 204 y el lead desaparece', async () => {
    const id = await crearLead(tenantId, clienteId);
    const res = await del(token, id, 'duplicado');

    expect(res.status).toBe(204);
    expect(await Lead.countDocuments({ _id: new Types.ObjectId(id) })).toBe(0);
  });

  it('los cinco motivos del contrato se aceptan', async () => {
    for (const motivo of ['duplicado', 'spam', 'prueba', 'sin_respuesta', 'no_interesado']) {
      const id = await crearLead(tenantId, clienteId);
      const res = await del(token, id, motivo);
      expect(res.status, `motivo ${motivo}`).toBe(204);
    }
  });

  it('un lead de otro tenant → 404, nunca 403, y sigue existiendo', async () => {
    const tenantA = new Types.ObjectId();
    const clienteA = await crearCliente(tenantA);
    const id = await crearLead(tenantA, clienteA);

    const res = await del(makeToken(await enabledRandomTenantId(), 'admin'), id, 'spam');

    expect(res.status).toBe(404);
    expect(await Lead.countDocuments({ _id: new Types.ObjectId(id) })).toBe(1);
  });
});

describe('GET /api/leads — contrato HTTP del listado (HU-CRM-03)', () => {
  let tenantId: Types.ObjectId;
  let token: string;

  /** GET no pasa por el guard CSRF: solo necesita la cookie de sesión. */
  function list(query = ''): request.Test {
    return request(app)
      .get(`/api/leads${query}`)
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`]);
  }

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Cliente.deleteMany({});
    await User.deleteMany({});
    await Lead.syncIndexes();

    tenantId = new Types.ObjectId();
    await enableTenantForTest(tenantId.toString());
    token = makeToken(tenantId.toString(), 'admin');

    // El pipeline es un catálogo por tenant (HU-CRM-03); sin él, `?estado=` no resuelve la clave.
    await Estado.deleteMany({});
    await seedEstados(tenantId);

    // La semaforización también es un catálogo por tenant (HU-CRM-04).
    await Semaforo.deleteMany({});
    await seedSemaforos(tenantId);

    const clienteId = await crearCliente(tenantId);
    await createScoped(User, tenantId, {
      _id: new Types.ObjectId(ACTOR),
      nombre: 'Carolina',
      email: 'carolina@empresa.test',
      passwordHash: 'x',
      rol: 'admin', rolEmpresa: 'administrador',
      activo: true,
    });

    await post(token, {
      nombre: 'Ana Pérez',
      telefono: '573001112233',
      clienteId,
    }).expect(201);
  });

  it('responde 200 con la forma paginada canónica', async () => {
    const res = await list().expect(200);

    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      nombre: 'Ana Pérez',
      telefono: '573001112233',
      estado: 'nuevo',
      responsable: { id: ACTOR, nombre: 'Carolina' },
      // Un lead recién convertido nace sin clasificar.
      semaforo: null,
      resumen: null,
    });
    expect(res.body.data[0].conversacionId).toEqual(expect.any(String));
  });

  it('aplica los defaults de Zod cuando no llega ningún parámetro', async () => {
    // Los defaults viven en `req.validatedQuery`; leer `req.query` los perdería (Express 5).
    const res = await list().expect(200);
    expect(res.body.page).toBe(1);
    expect(res.body.limit).toBe(20);
  });

  it('respeta `page` y `limit` de la query', async () => {
    const res = await list('?page=2&limit=5').expect(200);
    expect(res.body).toMatchObject({ page: 2, limit: 5, total: 1, data: [] });
  });

  it('rechaza un `limit` por encima del tope con 400', async () => {
    await list('?limit=999').expect(400);
  });

  it('un `estado` que no está en el catálogo del tenant devuelve página vacía, no 400', async () => {
    // Dejó de ser un enum cerrado: las etapas son datos del tenant (HU-CRM-03), así que Zod ya no
    // puede saber cuáles existen. Mismo criterio que el semáforo cuya etiqueta se borró: página
    // vacía, nunca el listado sin filtrar ni un 500.
    const res = await list('?estado=archivado').expect(200);

    expect(res.body).toMatchObject({ data: [], total: 0 });
  });

  it('un `semaforo` que no está en el catálogo devuelve página vacía, no 400', async () => {
    // Mismo criterio que `?estado=`: desde HU-CRM-04 los semáforos son un catálogo del tenant,
    // así que Zod ya no puede saber cuáles existen. Devolver el listado sin filtrar sería lo
    // peor posible — el usuario pidió acotar y recibiría todo.
    const res = await list('?semaforo=morado').expect(200);

    expect(res.body).toMatchObject({ data: [], total: 0 });
  });

  it('PATCH /:id/status cambia el semáforo y lo devuelve resuelto', async () => {
    const { body: creado } = await list().expect(200);
    const leadId = creado.data[0].id as string;

    const res = await patch(token, `/api/leads/${leadId}/status`, { semaforo: 'verde' }).expect(
      200,
    );

    expect(res.body.semaforo).toMatchObject({ key: 'verde', label: 'Venta concretada' });
  });

  it('PATCH /:id/status rechaza un semáforo fuera del catálogo con 400', async () => {
    const { body: creado } = await list().expect(200);
    const leadId = creado.data[0].id as string;

    await patch(token, `/api/leads/${leadId}/status`, { semaforo: 'morado' }).expect(400);
  });

  it('PATCH /:id/status rechaza llaves que no son suyas con 400', async () => {
    // El body tiene UNA llave: colar `estado` aquí es la puerta de atrás del endpoint de etapa.
    const { body: creado } = await list().expect(200);
    const leadId = creado.data[0].id as string;

    await patch(token, `/api/leads/${leadId}/status`, {
      semaforo: 'verde',
      estado: 'pagado',
    }).expect(400);
  });

  it('PATCH /:id/status de un lead inexistente es 404', async () => {
    const ajeno = new Types.ObjectId().toString();

    await patch(token, `/api/leads/${ajeno}/status`, { semaforo: 'verde' }).expect(404);
  });

  it('GET /:id/historial responde la forma paginada canónica', async () => {
    const { body: creado } = await list().expect(200);
    const leadId = creado.data[0].id as string;
    await patch(token, `/api/leads/${leadId}/status`, { semaforo: 'rojo' }).expect(200);

    const res = await request(app)
      .get(`/api/leads/${leadId}/historial`)
      .set('Cookie', [`token=${token}`])
      .expect(200);

    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(res.body.data[0]).toMatchObject({ de: null, a: 'rojo' });
  });

  it('GET /:id/historial de un lead inexistente es 404', async () => {
    const ajeno = new Types.ObjectId().toString();

    await request(app)
      .get(`/api/leads/${ajeno}/historial`)
      .set('Cookie', [`token=${token}`])
      .expect(404);
  });

  it('rechaza un rango de fechas invertido con 400', async () => {
    const res = await list('?desde=2026-08-31&hasta=2026-08-01').expect(400);
    expect(res.body.message).toBe('Error de validación.');
  });

  it('acepta el rango en el orden correcto', async () => {
    await list('?desde=2026-08-01&hasta=2026-08-31').expect(200);
  });

  it('rechaza un `asesor` que no es un ObjectId con 400', async () => {
    await list('?asesor=carolina').expect(400);
  });

  it('sin cookie de sesión responde 401', async () => {
    await request(app).get('/api/leads').expect(401);
  });

  it('rol superadmin (no admin) → 403', async () => {
    const superadmin = makeToken(tenantId.toString(), 'superadmin');
    await request(app)
      .get('/api/leads')
      .set('Cookie', [`token=${superadmin}`, `csrfToken=${CSRF}`])
      .expect(403);
  });
});

describe('HU-PIPE-01 — contrato HTTP del embudo', () => {
  let tenantId: Types.ObjectId;
  let token: string;
  let leadId: string;

  /** PATCH pasa por el guard CSRF (double-submit): cookie legible + header con el mismo valor. */
  function patchStage(t: string, id: string, body: Record<string, unknown>): request.Test {
    return request(app)
      .patch(`/api/leads/${id}/stage`)
      .set('Cookie', [`token=${t}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send(body);
  }

  function get(t: string, url: string): request.Test {
    return request(app).get(url).set('Cookie', [`token=${t}`]);
  }

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Cliente.deleteMany({});
    await User.deleteMany({});
    await Estado.deleteMany({});
    await Lead.syncIndexes();
    await Estado.syncIndexes();

    tenantId = new Types.ObjectId();
    await enableTenantForTest(tenantId.toString());
    token = makeToken(tenantId.toString(), 'admin');
    await seedEstados(tenantId);

    const clienteId = await crearCliente(tenantId);
    await createScoped(User, tenantId, {
      _id: new Types.ObjectId(ACTOR),
      nombre: 'Carolina',
      email: 'carolina@empresa.test',
      passwordHash: 'x',
      rol: 'admin', rolEmpresa: 'administrador',
      activo: true,
    });

    const creado = await post(token, {
      nombre: 'Ana Pérez',
      telefono: '573001112233',
      clienteId,
    });
    leadId = creado.body.id;
  });

  // ─── PATCH /api/leads/:id/stage ──────────────────────────────────────────────

  it('mueve el lead y devuelve 200 con el lead actualizado', async () => {
    const res = await patchStage(token, leadId, { estado: 'en_gestion' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('en_gestion');
  });

  it('una llave de más en el body es 400: `.strict()` cierra la puerta de atrás', async () => {
    const res = await patchStage(token, leadId, { estado: 'en_gestion', responsableId: ACTOR });

    expect(res.status).toBe(400);
  });

  it('una etapa archivada es 400', async () => {
    await Estado.updateOne({ tenantId, key: 'pagado' }, { $set: { activo: false } });

    const res = await patchStage(token, leadId, { estado: 'pagado' });

    expect(res.status).toBe(400);
  });

  it('un lead de otro tenant es 404, nunca 403', async () => {
    const otro = makeToken(await enabledRandomTenantId(), 'admin');

    const res = await patchStage(otro, leadId, { estado: 'pagado' });

    expect(res.status).toBe(404);
  });

  it('sin CSRF es 403, antes incluso de mirar el body', async () => {
    const res = await request(app)
      .patch(`/api/leads/${leadId}/stage`)
      .set('Cookie', [`token=${token}`])
      .send({ estado: 'en_gestion' });

    expect(res.status).toBe(403);
  });

  it('un superadmin no entra: la ruta es del tenant', async () => {
    const res = await patchStage(makeToken(null, 'superadmin'), leadId, { estado: 'en_gestion' });

    expect([401, 403, 500]).toContain(res.status);
  });

  it('`PATCH /api/leads/:id` (HU-CRM-03) SIGUE funcionando: la ruta nueva no la rompe', async () => {
    const res = await request(app)
      .patch(`/api/leads/${leadId}`)
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send({ estado: 'pagado' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('pagado');
  });

  // ─── GET /api/leads/:id/historial-etapa ──────────────────────────────────────

  it('el historial de etapa responde paginado', async () => {
    await patchStage(token, leadId, { estado: 'en_gestion' });

    const res = await get(token, `/api/leads/${leadId}/historial-etapa`);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].a).toBe('en_gestion');
  });

  // ─── GET /api/pipeline ───────────────────────────────────────────────────────

  it('devuelve el tablero con una columna por etapa activa', async () => {
    const res = await get(token, '/api/pipeline');

    expect(res.status).toBe(200);
    expect(res.body.columnas).toHaveLength(6);
    expect(res.body.limit).toBe(20);
  });

  it('`?estado=` es 400: el tablero ya agrupa por etapa', async () => {
    const res = await get(token, '/api/pipeline?estado=nuevo');

    expect(res.status).toBe(400);
  });

  it('`?limit=` por encima del techo es 400', async () => {
    const res = await get(token, '/api/pipeline?limit=99');

    expect(res.status).toBe(400);
  });

  it('sin JWT es 401', async () => {
    const res = await request(app).get('/api/pipeline');

    expect(res.status).toBe(401);
  });
});
