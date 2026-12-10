import type { IConversationResponse, IMessageResponse } from '../features/conversation/conversation.types.js';
import type { ILeadResponse } from '../features/lead/lead.types.js';
import type { SandboxEfecto } from '../features/sandbox/sandbox.types.js';
import type { NotificationTipo } from '../features/notification/notification.types.js';
import type { EstadoCampana, ITotalesCampana } from '../features/campaign/campaign.types.js';
import type {
  EstadoPlantilla,
  IMotivoRechazoResponse,
} from '../features/whatsapp-template/whatsapp-template.types.js';

/** Canal Redis pub/sub que puentea el proceso worker con el gateway del proceso web. */
export const REALTIME_CHANNEL = 'realtime';

/**
 * Eventos de tiempo real. Siempre llevan `tenantId` para que el gateway los emita
 * únicamente al room `tenant:<tenantId>` — nunca en broadcast global.
 */
export type RealtimeEvent =
  | {
      type: 'message:new';
      tenantId: string;
      conversationId: string;
      message: IMessageResponse;
      conversation: IConversationResponse;
    }
  | {
      /**
       * Un mensaje que YA existe cambió (HU-OMNI-06): su media terminó de descargarse, o falló.
       *
       * No se reutiliza `message:new` porque el hilo lo trata como alta y duplicaría la burbuja.
       * El cliente resuelve este evento reemplazando por `id` dentro de la caché del hilo.
       */
      type: 'message:updated';
      tenantId: string;
      conversationId: string;
      message: IMessageResponse;
    }
  | {
      type: 'conversation:updated';
      tenantId: string;
      conversationId: string;
      conversation: IConversationResponse;
    }
  | {
      /**
       * Al desactivar a un usuario (AUTH-03) sus conversaciones se reasignaron a otro admin o
       * volvieron a la bandeja sin asignar. Un solo evento por operación —pueden ser cientos— y la
       * UI invalida la bandeja en vez de parchear fila a fila.
       */
      type: 'conversations:reassigned';
      tenantId: string;
      conversationIds: string[];
      /** `null` = quedaron sin asignar. */
      asesorId: string | null;
    }
  | {
      type: 'conversation:assigned';
      tenantId: string;
      conversationId: string;
      conversation: IConversationResponse;
      /** `null` cuando el cambio fue una desasignación (no hay a quién notificar). */
      targetUserId: string | null;
      /**
       * Quién reasignó. `id: null` es **Sofi**: el handoff automático de HU-IA-03 no lo dispara
       * ninguna persona, y no hay un `User` que ponerle.
       */
      actor: { id: string | null; nombre: string | null };
    }
  | {
      /**
       * Un lead cambió de etapa (HU-PIPE-01). Va al room del tenant entero, no al del asesor: el
       * embudo es una vista compartida y cualquier administrador con el tablero abierto tiene que
       * ver moverse la tarjeta.
       *
       * Solo se emite en un cambio **efectivo**: soltar una tarjeta en la columna de la que salió
       * no mueve nada y no debe hacer parpadear el tablero de los demás.
       */
      type: 'lead:stage-changed';
      tenantId: string;
      leadId: string;
      /** `key` de la etapa de origen y de destino: la UI sabe qué dos columnas refrescar. */
      de: string;
      a: string;
      lead: ILeadResponse;
    }
  | {
      /**
       * Avance de una campaña (HU-MARK-01). Nace en el worker, que es donde se envía, y se emite
       * al room del tenant: la pantalla de campañas es una vista compartida entre administradores.
       *
       * Se manda una vez por lote, no por destinatario: un envío de 10 000 produciría 10 000
       * eventos y lo único que la UI necesita es la barra de progreso moviéndose.
       */
      type: 'campaign:progress';
      tenantId: string;
      campaignId: string;
      estado: EstadoCampana;
      totales: ITotalesCampana;
      /** HU-CONF-01. Retenida por la ventana horaria hasta esta hora (`null` = no lo está). */
      retenidaHasta: string | null;
    }
  | {
      /**
       * Meta cambió el estado de una plantilla (HT-WA-04): llega por el webhook
       * `message_template_status_update` o por la sincronización de respaldo. Va al room del
       * tenant: el catálogo de plantillas es una vista compartida entre administradores.
       */
      type: 'template:status-updated';
      tenantId: string;
      templateId: string;
      status: EstadoPlantilla;
      motivoRechazo: IMotivoRechazoResponse | null;
    }
  | {
      /**
       * HU-IA-08 — un mensaje de la conversación de prueba. Va SOLO a la sala del admin que prueba
       * (`asesor:<ownerId>`): si saliera como `message:new`, la bandeja del tenant lo mostraría.
       */
      type: 'sandbox:message';
      tenantId: string;
      ownerId: string;
      message: IMessageResponse;
    }
  | {
      /** HU-IA-08 — algo que el sistema hizo durante la prueba (lead, asignación, transferencia…). */
      type: 'sandbox:effect';
      tenantId: string;
      ownerId: string;
      efecto: SandboxEfecto;
      at: string;
    }
  | {
      /**
       * HU-PDF-02 — venció el recordatorio de una nota pendiente. Va SOLO al room del autor
       * (`asesor:<targetUserId>`), que es quien recibe el aviso. Sin el texto de la nota: el
       * cliente refetchea `GET /api/organizador/activos` con su propio permiso.
       */
      type: 'pendiente:vencido';
      tenantId: string;
      targetUserId: string;
      notaId: string;
    }
  | {
      /**
       * MOB-05 — a bell notification not tied to a conversation (today only
       * `account_deletion_request`). Goes ONLY to the recipient's room (`asesor:<targetUserId>`), like
       * the notification itself. No PII beyond what the bell already shows to that user.
       */
      type: 'notification:new';
      tenantId: string;
      targetUserId: string;
      notificationType: NotificationTipo;
      message: string;
    }
  | {
      /**
       * HU-PDF-02 — un pendiente se cerró, se pospuso o se reabrió. Al room del tenant: el
       * Organizador y la columna Pendientes del embudo son vistas compartidas, y las demás pestañas
       * del propio usuario retiran el aviso con este mismo evento.
       */
      type: 'pendiente:updated';
      tenantId: string;
      notaId: string;
    };
