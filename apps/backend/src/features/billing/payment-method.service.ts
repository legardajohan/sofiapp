import mongoose, { Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type {
  IPaymentProvider,
  ProviderPaymentSource,
} from '../../integrations/payments/payment-provider.interface.js';
import { brandFromBin, normalizeBrand } from '../../integrations/payments/wompi.payment-source.js';
import {
  createScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { User } from '../users/user.model.js';
import { toPaymentMethodResponse } from './billing.mappers.js';
import { PaymentMethod } from './payment-method.model.js';
import { Subscription } from './subscription.model.js';
import type { AttemptActor } from './billing-attempt.service.js';
import type {
  IPaymentMethod,
  IPaymentMethodResponse,
  IPaymentMethodView,
  SavePaymentMethodDTO,
} from './billing.types.js';

// HU-BILL-04 (ADR 0026 §3–§5): the saved card. The card number never reaches SofiApp: the Widget
// tokenizes it and only the single-use token arrives here.

export type PaymentMethodLean = IPaymentMethod & { _id: Types.ObjectId };

export const SOURCE_POLL_INTERVAL_MS = 2_000;
export const SOURCE_POLL_MAX_MS = 10_000;

const TOKEN_PREFIX = { sandbox: 'tok_test_', production: 'tok_prod_' } as const;
const CARD_NOT_VALIDATED = 'No pudimos validar tu tarjeta. Revisa los datos o usa otra';
const CARD_NEEDS_3DS =
  'Tu banco pide una verificación adicional que aún no admitimos. Prueba con otra tarjeta';

export interface PaymentMethodDeps {
  provider?: IPaymentProvider;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: number } | null)?.code === 11000;
}

/** The active card of the tenant, always scoped. Used by the switch and the renewal. */
export async function getActivePaymentMethod(
  tenantId: string,
  session?: ClientSession,
): Promise<PaymentMethodLean | null> {
  return findOneScoped(PaymentMethod, tenantId, { status: 'active' })
    .session(session ?? null)
    .lean<PaymentMethodLean>()
    .exec();
}

export async function getPaymentMethodView(
  tenantId: string,
  deps: PaymentMethodDeps = {},
): Promise<IPaymentMethodView> {
  const card = await getActivePaymentMethod(tenantId);
  let wompi: IPaymentMethodView['legal']['wompi'] = null;
  try {
    const tokens = await (deps.provider ?? getPaymentProvider()).obtenerTokensAceptacion();
    // Only the permalinks: the tokens are fetched again, server-side, when the card is saved.
    wompi = { termsUrl: tokens.aceptacion.urlTerminos, personalDataUrl: tokens.datosPersonales.urlPolitica };
  } catch (err) {
    // A support read: Wompi being down must not break the billing screen.
    logger.warn('billing: could not read the Wompi acceptance documents', {
      tenantId,
      reason: err instanceof AppError ? err.message : 'unknown',
    });
  }
  return {
    card: card ? toPaymentMethodResponse(card) : null,
    legal: {
      recurring: { url: env.LEGAL_RECURRING_URL, version: env.LEGAL_RECURRING_VERSION },
      wompi,
    },
  };
}

/** Waits (at most 10 s, every 2 s) while the source is PENDING. */
async function settleSource(
  provider: IPaymentProvider,
  source: ProviderPaymentSource,
  deps: Required<Pick<PaymentMethodDeps, 'sleep' | 'now'>>,
): Promise<ProviderPaymentSource> {
  let current = source;
  const start = deps.now();
  while (current.status === 'PENDING' && deps.now() - start < SOURCE_POLL_MAX_MS) {
    await deps.sleep(SOURCE_POLL_INTERVAL_MS);
    current = await provider.getPaymentSource(current.id);
  }
  return current;
}

/**
 * Saves the card (plan §2.7): checks the recurring authorization, creates the Wompi payment source
 * with Wompi's acceptance tokens, and replaces the previous active card in one transaction. It never
 * touches the switch.
 */
export async function savePaymentMethod(
  tenantId: string,
  actor: AttemptActor,
  dto: SavePaymentMethodDTO,
  deps: PaymentMethodDeps = {},
): Promise<IPaymentMethodResponse> {
  if (dto.recurringAuthorizationVersion !== env.LEGAL_RECURRING_VERSION) {
    throw new AppError('La autorización de cobro recurrente cambió; acéptala de nuevo', 409);
  }
  // The stub runs as sandbox.
  const expectedPrefix = TOKEN_PREFIX[env.PAYMENTS_PROVIDER === 'wompi' ? env.WOMPI_ENV : 'sandbox'];
  if (!dto.cardToken.startsWith(expectedPrefix)) {
    throw new AppError('Token de tarjeta inválido', 400);
  }

  const provider = deps.provider ?? getPaymentProvider();
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? Date.now;

  const user = await findByIdScoped(User, tenantId, actor.userId)
    .select('email')
    .lean<{ email: string }>()
    .exec();
  if (!user) throw new AppError('Usuario no encontrado', 404);

  const tokens = await provider.obtenerTokensAceptacion();
  let source: ProviderPaymentSource;
  try {
    source = await provider.createPaymentSource(dto.cardToken, user.email, {
      acceptanceToken: tokens.aceptacion.token,
      personalDataAuthToken: tokens.datosPersonales.token,
    });
    source = await settleSource(provider, source, { sleep, now });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 422) throw new AppError(CARD_NOT_VALIDATED, 422);
    throw err;
  }

  // Decided 2026-12-05: a source still PENDING (3DS challenge) is not saved.
  if (source.status === 'PENDING') throw new AppError(CARD_NEEDS_3DS, 422);
  if (source.status !== 'AVAILABLE') throw new AppError(CARD_NOT_VALIDATED, 422);

  // The POST only returns `public_data.type`: the card data comes from a GET.
  const card = source.card?.last4 ? source.card : (await provider.getPaymentSource(source.id)).card;
  const brand = normalizeBrand(card?.brand ?? null) ?? brandFromBin(card?.bin ?? null);
  if (!brand) throw new AppError('Solo aceptamos tarjetas Visa o Mastercard', 422);
  if (!card?.last4) throw new AppError('La pasarela de pagos respondió con un formato inesperado', 502);

  const acceptedAt = new Date(now());
  const session = await mongoose.startSession();
  // A holder, not a `let`: TypeScript does not see the assignment made inside the callback.
  const holder: { saved: PaymentMethodLean | null } = { saved: null };
  try {
    await session.withTransaction(async () => {
      await findOneAndUpdateScoped(
        PaymentMethod,
        tenantId,
        { status: 'active' },
        {
          $set: {
            status: 'removed',
            removedAt: acceptedAt,
            removedBy: new Types.ObjectId(actor.userId),
          },
        },
        { session },
      ).exec();
      const doc = await createScoped(
        PaymentMethod,
        tenantId,
        {
          provider: 'wompi',
          type: 'CARD',
          providerPaymentSourceId: source.id,
          brand,
          last4: card.last4,
          expMonth: card.expMonth,
          expYear: card.expYear,
          status: 'active',
          acceptance: {
            recurringVersion: dto.recurringAuthorizationVersion,
            acceptedAt,
            ip: actor.ip,
            wompiAcceptanceToken: tokens.aceptacion.token,
            wompiPersonalDataAuthToken: tokens.datosPersonales.token,
          },
          createdBy: new Types.ObjectId(actor.userId),
        },
        { session },
      );
      holder.saved = doc.toObject() as unknown as PaymentMethodLean;
    });
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw new AppError('Ya se está guardando otra tarjeta; intenta de nuevo', 409);
    }
    throw err;
  } finally {
    await session.endSession();
  }
  const result = holder.saved;
  if (!result) throw new Error('billing: saving the payment method produced no document');
  logger.info('billing: payment method saved', {
    tenantId,
    paymentMethodId: result._id.toString(),
  });
  return toPaymentMethodResponse(result);
}

/** Logical delete + switch off, in the same transaction (ADR 0026 §5). */
export async function removePaymentMethod(tenantId: string, actorId: string): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const removed = await findOneAndUpdateScoped(
        PaymentMethod,
        tenantId,
        { status: 'active' },
        {
          $set: {
            status: 'removed',
            removedAt: new Date(),
            removedBy: new Types.ObjectId(actorId),
          },
        },
        { new: true, session },
      )
        .lean<PaymentMethodLean>()
        .exec();
      if (!removed) throw new AppError('No tienes una tarjeta guardada', 404);
      // No upsert: without a subscription there is no switch.
      await findOneAndUpdateScoped(
        Subscription,
        tenantId,
        {},
        { $set: { renovacionAutomatica: false } },
        { session },
      ).exec();
    });
  } finally {
    await session.endSession();
  }
  logger.info('billing: payment method removed', { tenantId });
}
