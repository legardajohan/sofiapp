import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { DatosCheckout } from '../../integrations/payments/payment-provider.interface.js';
import {
  countScoped,
  findOneScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { aCentavos } from '../../services/pricing/money.util.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { Plan } from '../plan/plan.model.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Payment } from './payment.model.js';
import { crearPagoPendiente, obtenerPagoPorReferencia, transicionarPago } from './payment.service.js';
import { aIntentoEstado, aPagoHistorial, aPaymentResponse } from './billing.mappers.js';
import { reservarConsulta } from './billing-consulta.throttle.js';
import { obtenerSnapshotFiscal } from './billing-perfil.service.js';
import { validarAceptaciones } from './billing-terminos.service.js';
import type {
  CrearIntentoDTO,
  IDatosFiscales,
  IIntentoEstado,
  IPagosPaginados,
  IPayment,
  IPaymentResponse,
} from './billing.types.js';

type PagoLean = IPayment & { _id: Types.ObjectId };

/** Un pendiente solo se reutiliza si le queda más de esto: el widget necesita tiempo para pagar. */
const MIN_RESTANTE_REUTILIZAR_MS = 5 * 60_000;

export interface ActorIntento {
  userId: string;
  ip: string;
}

/** La referencia viaja en la URL de retorno; el id de transacción lo agrega Wompi y se ignora. */
function conReferencia(base: string | undefined, reference: string): string {
  const url = new URL(base ?? 'http://localhost/');
  url.searchParams.set('ref', reference);
  return url.toString();
}

function mismoSnapshot(a: IDatosFiscales | undefined, b: IDatosFiscales): boolean {
  if (!a) return false;
  return (
    a.tipoDocumento === b.tipoDocumento &&
    a.numeroDocumento === b.numeroDocumento &&
    (a.dv ?? null) === (b.dv ?? null) &&
    a.razonSocial === b.razonSocial &&
    a.correoFacturacion === b.correoFacturacion &&
    a.telefono === b.telefono &&
    a.direccion === b.direccion &&
    a.departamento === b.departamento &&
    a.municipio === b.municipio &&
    [...a.responsabilidadesFiscales].sort().join() === [...b.responsabilidadesFiscales].sort().join()
  );
}

function firmar(pago: IPaymentResponse, expiraEn: Date): Promise<DatosCheckout> {
  return getPaymentProvider().crearIntento({
    reference: pago.reference,
    amountInCents: pago.amountInCents,
    expiraEn,
    redirectUrl: conReferencia(env.WOMPI_REDIRECT_URL, pago.reference),
  });
}

/**
 * Decisión 7: un solo PENDIENTE por tenant. Devuelve los datos del Widget si se puede reutilizar el
 * pendiente; `null` si ya no estorba (expirado o aplicado) y hay que crear uno nuevo.
 */
async function resolverPendienteprevio(
  tenantId: string,
  deseado: { planId: string; periodo: string; amountInCents: number; fiscal: IDatosFiscales },
): Promise<DatosCheckout | null> {
  const previo = await findOneScoped(Payment, tenantId, { estado: 'PENDIENTE' })
    .lean<PagoLean>()
    .exec();
  if (!previo) return null;

  const restante = previo.expiraEn.getTime() - Date.now();
  if (
    previo.planId.toString() === deseado.planId &&
    previo.periodo === deseado.periodo &&
    previo.amountInCents === deseado.amountInCents &&
    mismoSnapshot(previo.datosFiscales, deseado.fiscal) &&
    restante > MIN_RESTANTE_REUTILIZAR_MS
  ) {
    return firmar(aPaymentResponse(previo), previo.expiraEn);
  }

  const tx = await getPaymentProvider().buscarPorReferencia(previo.reference);
  if (!tx) {
    await transicionarPago(tenantId, previo._id.toString(), 'EXPIRADO', { origen: 'consulta' });
    return null;
  }
  if (tx.estado === 'PENDIENTE') throw new AppError('Tienes un pago en proceso', 409);
  await aplicarTransaccionProveedor(tenantId, previo._id.toString(), tx, 'consulta');
  return null;
}

/**
 * Crea el intento de pago. El monto sale SIEMPRE del plan (D3): el DTO no tiene ningún importe.
 */
export async function crearIntento(
  tenantId: string,
  actor: ActorIntento,
  dto: CrearIntentoDTO,
): Promise<DatosCheckout> {
  // `Plan` es catálogo global: no lleva scope.
  const plan = await Plan.findOne({ _id: dto.planId, activo: true }).lean().exec();
  if (!plan) throw new AppError('El plan no está disponible', 409);
  const precio = plan.precios?.[dto.periodo];
  if (precio === undefined || precio === null) {
    throw new AppError('El plan no está disponible en ese periodo', 409);
  }
  const precioTotalCop = precio.toString();
  const amountInCents = aCentavos(precioTotalCop);

  const fiscal = await obtenerSnapshotFiscal(tenantId);
  if (!fiscal) throw new AppError('Completa tus datos de facturación', 409);

  await validarAceptaciones(dto.aceptaciones);

  const reutilizado = await resolverPendienteprevio(tenantId, {
    planId: dto.planId,
    periodo: dto.periodo,
    amountInCents,
    fiscal,
  });
  if (reutilizado) return reutilizado;

  const expiraEn = new Date(Date.now() + env.BILLING_CHECKOUT_TTL_MIN * 60_000);
  const pago = await crearPagoPendiente(tenantId, {
    planId: dto.planId,
    planVersion: plan.numeroVersion ?? 1,
    periodo: dto.periodo,
    precioTotalCop,
    aceptaciones: { ...dto.aceptaciones, aceptadoEn: new Date(), ip: actor.ip },
    datosFiscales: fiscal,
    expiraEn,
    intentadoPor: actor.userId,
  });
  return firmar(pago, expiraEn);
}

async function nombrePlan(planId: string): Promise<string> {
  const plan = await Plan.findById(planId).select('nombre').lean<{ nombre: string }>().exec();
  return plan?.nombre ?? '—';
}

/**
 * Estado real de un intento del tenant del token. Si sigue PENDIENTE consulta a Wompi (a lo sumo
 * cada 5 s) y aplica con la función única de HT-PAY-02. Ningún query param de la URL de retorno
 * decide nada. Si Wompi falla se devuelve lo guardado: el polling no debe romper la pantalla.
 */
export async function consultarIntento(
  tenantId: string,
  reference: string,
): Promise<IIntentoEstado> {
  let pago = await obtenerPagoPorReferencia(tenantId, reference);

  if (pago.estado === 'PENDIENTE' && (await reservarConsulta(pago._id))) {
    try {
      const tx = await getPaymentProvider().buscarPorReferencia(reference);
      if (tx) {
        await aplicarTransaccionProveedor(tenantId, pago._id, tx, 'consulta');
        pago = await obtenerPagoPorReferencia(tenantId, reference);
      }
    } catch (err) {
      logger.warn('billing: no se pudo consultar el estado del pago en la pasarela', {
        paymentId: pago._id,
        motivo: err instanceof Error ? err.message : 'desconocido',
      });
    }
  }
  return aIntentoEstado(pago, await nombrePlan(pago.planId));
}

export async function listarPagos(
  tenantId: string,
  page: number,
  limit: number,
): Promise<IPagosPaginados> {
  const [docs, total] = await Promise.all([
    findScoped(Payment, tenantId)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<PagoLean[]>()
      .exec(),
    countScoped(Payment, tenantId).exec(),
  ]);

  const ids = [...new Set(docs.map((d) => d.planId.toString()))];
  const planes = ids.length
    ? await Plan.find({ _id: { $in: ids } })
        .select('nombre')
        .lean<{ _id: Types.ObjectId; nombre: string }[]>()
        .exec()
    : [];
  const nombres = new Map(planes.map((p) => [p._id.toString(), p.nombre]));

  return {
    data: docs.map((d) =>
      aPagoHistorial(aPaymentResponse(d), nombres.get(d.planId.toString()) ?? '—'),
    ),
    page,
    limit,
    total,
  };
}
