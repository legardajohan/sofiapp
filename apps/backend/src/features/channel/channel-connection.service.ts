import { Types } from 'mongoose';
import { metaConnectionClient } from '../../integrations/meta/meta-connection.client.js';
import { publishRealtime } from '../../realtime/realtime.publisher.js';
import {
  findOneAndUpdateScoped,
  findOneScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { decrypt } from '../../utils/crypto.util.js';
import { logger } from '../../utils/logger.js';
import { createNotification } from '../notification/notification.service.js';
import { User } from '../users/user.model.js';
import { MetaIntegration } from './channel.model.js';
import { EXPIRY_NOTICE_DAYS, type ConnectionIssueReason } from './channel-connection.types.js';
import type { IMetaIntegration } from './channel.types.js';

type TenantId = string | Types.ObjectId;

const DAY_MS = 24 * 60 * 60 * 1000;
const RECONNECT_HINT = 'Entra a WhatsApp en SofiApp y vuelve a conectar la cuenta.';

const ISSUE_MESSAGES: Readonly<Record<ConnectionIssueReason, string>> = {
  token_invalid: `La conexión con WhatsApp dejó de ser válida. ${RECONNECT_HINT}`,
  access_lost: `SofiApp ya no tiene acceso a tu cuenta de WhatsApp. ${RECONNECT_HINT}`,
  account_deleted: `Meta informó que tu cuenta de WhatsApp Business fue eliminada. ${RECONNECT_HINT}`,
  account_offboarded: `Tu número salió de la API de WhatsApp. ${RECONNECT_HINT}`,
};

/** Events after which access may be gone. The event is only a hint: `probe` decides. */
const LOSS_EVENTS: Readonly<Record<string, ConnectionIssueReason>> = {
  PARTNER_REMOVED: 'access_lost',
  PARTNER_APP_UNINSTALLED: 'access_lost',
  ACCOUNT_DELETED: 'account_deleted',
  ACCOUNT_OFFBOARDED: 'account_offboarded',
};

/** Events that limit the account without disconnecting it. */
const WARNING_EVENTS: Readonly<Record<string, string>> = {
  DISABLED_UPDATE:
    'Meta cambió el estado de tu cuenta de WhatsApp Business. Revísalo en el administrador de WhatsApp de Meta.',
  ACCOUNT_RESTRICTION:
    'Meta restringió tu cuenta de WhatsApp Business. Revisa el motivo en el administrador de WhatsApp de Meta.',
  ACCOUNT_VIOLATION:
    'Meta informó un incumplimiento de sus políticas en tu cuenta de WhatsApp Business. Revísalo en el administrador de WhatsApp de Meta.',
};

/** Tells the active administrators and the principal user of one company. Never throws. */
async function notifyAdministrators(tenantId: TenantId, message: string): Promise<void> {
  try {
    const recipients = await findScoped(User, tenantId, {
      activo: true,
      eliminado: { $ne: true },
      $or: [{ rolEmpresa: 'administrador' }, { esPrincipal: true }],
    })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    for (const recipient of recipients) {
      const userId = recipient._id.toString();
      await createNotification(tenantId, {
        userId,
        tipo: 'channel_connection',
        conversacionId: null,
        clienteResumen: 'WhatsApp',
        actorId: null,
        actorNombre: 'SofiApp',
        mensaje: message,
      });
      await publishRealtime({
        type: 'notification:new',
        tenantId: tenantId.toString(),
        targetUserId: userId,
        notificationType: 'channel_connection',
        message,
      });
    }
  } catch (err) {
    logger.error('Could not notify a WhatsApp connection change', {
      tenantId: tenantId.toString(),
      error: String(err),
    });
  }
}

/**
 * Marks the connection as broken and warns once. `accessTokenEnc` in the filter makes sure a late
 * failure of the previous credential never marks one that was just reconnected.
 */
async function markIssue(
  tenantId: TenantId,
  accessTokenEnc: string,
  reason: ConnectionIssueReason,
): Promise<void> {
  const marked = await findOneAndUpdateScoped(
    MetaIntegration,
    tenantId,
    { canal: 'whatsapp', accessTokenEnc, connectionIssue: null },
    { $set: { connectionIssue: { reason, detectedAt: new Date() } } },
  ).lean();
  if (!marked) return;
  logger.warn('WhatsApp connection needs attention', { tenantId: tenantId.toString(), reason });
  await notifyAdministrators(tenantId, ISSUE_MESSAGES[reason]);
}

type StoredCredential = Pick<IMetaIntegration, 'phoneNumberId' | 'accessTokenEnc'>;

function findCredential(tenantId: TenantId): Promise<StoredCredential | null> {
  return findOneScoped(MetaIntegration, tenantId, { canal: 'whatsapp' })
    .select('+accessTokenEnc phoneNumberId')
    .lean<StoredCredential>()
    .exec();
}

/** One warning per threshold; the conditional write also covers two workers checking at once. */
async function notifyExpiry(
  tenantId: TenantId,
  accessTokenEnc: string,
  expiresAt: Date,
): Promise<void> {
  const daysLeft = Math.ceil((expiresAt.getTime() - Date.now()) / DAY_MS);
  const threshold = EXPIRY_NOTICE_DAYS.find((days) => daysLeft <= days);
  if (threshold === undefined || daysLeft < 0) return;

  const claimed = await findOneAndUpdateScoped(
    MetaIntegration,
    tenantId,
    {
      canal: 'whatsapp',
      accessTokenEnc,
      $or: [{ expiryNoticeDays: null }, { expiryNoticeDays: { $gt: threshold } }],
    },
    { $set: { expiryNoticeDays: threshold } },
  ).lean();
  if (!claimed) return;

  const when = daysLeft <= 1 ? 'en menos de un día' : `en ${daysLeft} días`;
  await notifyAdministrators(
    tenantId,
    `La conexión con WhatsApp vence ${when}. Vuelve a conectar la cuenta para no interrumpir los mensajes.`,
  );
}

/** Reads and stores when the credential expires. An unanswered question keeps what was known. */
export async function refreshTokenExpiry(tenantId: TenantId): Promise<void> {
  const credential = await findCredential(tenantId);
  if (!credential) return;
  const { accessTokenEnc } = credential;

  const inspection = await metaConnectionClient.inspectToken(decrypt(accessTokenEnc));
  if (!inspection) return;

  await findOneAndUpdateScoped(
    MetaIntegration,
    tenantId,
    { canal: 'whatsapp', accessTokenEnc },
    { $set: { tokenExpiresAt: inspection.expiresAt, tokenCheckedAt: new Date() } },
  ).lean();
  if (inspection.expiresAt) await notifyExpiry(tenantId, accessTokenEnc, inspection.expiresAt);
}

/**
 * Checks with Meta whether the company's connection still works. `hint` names the reason when Meta
 * already announced it by webhook. An unclear answer changes nothing.
 */
export async function checkConnection(
  tenantId: TenantId,
  hint?: ConnectionIssueReason,
): Promise<void> {
  const credential = await findCredential(tenantId);
  if (!credential) return;
  const { accessTokenEnc, phoneNumberId } = credential;

  const probe = await metaConnectionClient.probe(phoneNumberId, decrypt(accessTokenEnc));
  if (probe === 'unknown') return;
  if (probe !== 'ok') {
    await markIssue(tenantId, accessTokenEnc, hint ?? probe);
    return;
  }

  await findOneAndUpdateScoped(
    MetaIntegration,
    tenantId,
    { canal: 'whatsapp', accessTokenEnc, connectionIssue: { $ne: null } },
    { $set: { connectionIssue: null } },
  ).lean();
  await refreshTokenExpiry(tenantId);
}

/** A send was rejected with an invalid credential. Never throws: the send error is the one that counts. */
export async function reportInvalidCredential(tenantId: TenantId): Promise<void> {
  try {
    await checkConnection(tenantId);
  } catch (err) {
    logger.error('Could not check the WhatsApp connection after a rejected send', {
      tenantId: tenantId.toString(),
      error: String(err),
    });
  }
}

/** Applies one `account_update` event to one company. */
export async function applyAccountUpdate(tenantId: TenantId, event: string): Promise<void> {
  const lossReason = LOSS_EVENTS[event];
  if (lossReason) {
    await checkConnection(tenantId, lossReason);
    return;
  }
  const warning = WARNING_EVENTS[event];
  if (warning) {
    await notifyAdministrators(tenantId, warning);
    return;
  }
  logger.info('account_update without action', { tenantId: tenantId.toString(), event });
}

/**
 * **Documented system read without tenant** (like the template sweep): it only returns the ids of the
 * companies with a connected channel. Everything after it is scoped to each one.
 */
export async function listConnectedTenantIds(): Promise<string[]> {
  const ids: Types.ObjectId[] = await MetaIntegration.distinct('tenantId', { activo: true });
  return ids.map(String);
}
