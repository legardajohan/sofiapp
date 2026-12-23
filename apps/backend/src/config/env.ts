import { z } from 'zod';
import { validarEntornoPagos } from './payments-env.js';
import { reconcileEnvShape } from './reconcile-env.js';
import { invoiceEnvShape } from './invoice-env.js';
import { isRenewalRetryInsideWindow, renewalEnvShape } from './renewal-env.js';

// Meta exige App Secret, Verify Token y clave de cifrado del token por tenant para operar el
// canal de WhatsApp de verdad; sin ellos el webhook falla en runtime (403 en todo o arranque
// silenciosamente roto). Solo se relajan a opcionales en `test`, donde `vitest.config.ts` ya las
// define con valores fijos.
const isTest = process.env['NODE_ENV'] === 'test';
const requiredInRuntime = <T extends z.ZodTypeAny>(schema: T): T | z.ZodOptional<T> =>
  isTest ? schema.optional() : schema;

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().url().optional(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('8h'),
  // Mobile sessions (MOB-01, ADR 0027): short access token + rotating refresh token per device.
  JWT_MOBILE_ACCESS_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/).default('15m'),
  MOBILE_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  // Mobile app config (MOB-05, ADR 0027 D10): the oldest app version each store build may run. Bump
  // it on a release that breaks older clients. `0.0.0` = no minimum.
  MOBILE_MIN_APP_VERSION_IOS: z.string().regex(/^\d+\.\d+\.\d+$/).default('0.0.0'),
  MOBILE_MIN_APP_VERSION_ANDROID: z.string().regex(/^\d+\.\d+\.\d+$/).default('0.0.0'),
  // Support contact shown by the app (principal user who wants to delete the account, MOB-05 D1).
  SUPPORT_EMAIL: z.string().email().optional(),
  // Public account deletion page on the landing (MOB-05 D3), e.g. https://sofiapp.co/eliminar-cuenta.
  ACCOUNT_DELETION_URL: z.string().url().optional(),
  // Expo Push Service (MOB-02). Optional: only needed if "enhanced push security" is enabled.
  EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
  CSRF_SECRET: z.string().min(32),
  MONGODB_URI: z.string().min(1),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  META_APP_SECRET: requiredInRuntime(z.string().min(1)),
  META_VERIFY_TOKEN: requiredInRuntime(z.string().min(1)),
  // Embedded Signup (HT-WA-03): con el App Secret canjea el `code` del popup por el token del tenant.
  // Opcional a propósito: sin él el resto de la app arranca y solo ese endpoint responde 503.
  META_APP_ID: z.string().min(1).optional(),
  // v19.0 quedó fuera de soporte; confirmar la vigente en developers.facebook.com/docs/graph-api/changelog
  // antes de subirla de nuevo (verificado v26.0, vigente al 2026-08, fecha de este cambio).
  META_GRAPH_VERSION: z.string().default('v26.0'),
  TENANT_TOKEN_ENC_KEY: requiredInRuntime(
    z.string().regex(/^[0-9a-fA-F]{64}$/, 'Must be 64 hex characters (32 bytes)'),
  ),
  // Cifrado en reposo de los datos personales del contacto (HU-CRM-02). **Ya no se usa para
  // escribir**: el cifrado está desactivado y los campos se guardan en claro (ver
  // `utils/field-crypto.util`). Sigue aquí para poder LEER lo que quedó cifrado en bases donde sí
  // llegó a escribirse; sin ella, esos valores heredados se devuelven ilegibles pero nada falla.
  // Clave SEPARADA de la de los tokens de Meta: rotar una no obliga a rotar la otra.
  DATA_ENC_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'Must be 64 hex characters (32 bytes)')
    .optional(),

  // LLM / Gemini — sin fallback: el proceso aborta si GEMINI_API_KEY falta
  LLM_PROVIDER: z.enum(['gemini']).default('gemini'),
  GEMINI_API_KEY: z.string().min(1),
  // `gemini-2.5-flash` (y `-flash-lite`) devuelven 404 "no longer available to new users" con API
  // keys creadas recientemente: siguen apareciendo en ListModels pero están cerrados a proyectos
  // nuevos. Verificado contra la API el 2026-07-26.
  GEMINI_MODEL: z.string().default('gemini-3.6-flash'),
  // 45 s, no 15 s: `gemini-3.6-flash` razona antes de responder y gasta tokens de *thinking* que no
  // aparecen en `promptTokens`/`completionTokens`. Un resumen de 11 mensajes medido contra la API
  // real tardó 6,9 / 22,8 / 25,9 s — con 15 s abortaba dos de cada tres veces, y el abort no es
  // reintentable (`isRetryable` solo cubre 429/5xx), así que fallaba de una.
  LLM_TIMEOUT_MS: z.coerce.number().positive().default(45000),
  AI_CACHE_TTL_CHAT_S: z.coerce.number().positive().default(3600),
  AI_CACHE_TTL_CLASSIFY_S: z.coerce.number().positive().default(7200),
  // Ventana de agrupación del auto-reply (HU-IA-02). Los mensajes de un mismo cliente que caen en
  // la misma ventana producen UNA sola respuesta, en vez de una por mensaje: escribir en tres
  // mensajes seguidos es lo normal en WhatsApp, y contestarlos por separado es ruido.
  // Es también latencia deliberada que el cliente percibe, así que súbela con cuidado: 8 s cubren
  // el tecleo de una ráfaga sin que la respuesta deje de sentirse inmediata.
  AI_REPLY_WINDOW_MS: z.coerce.number().positive().default(8000),

  // Semaforización automática por intención de compra (HU-IA-05).
  // Interruptor como enum y NO como booleano: `z.coerce.boolean()` convierte la cadena "false" en
  // `true` (toda cadena no vacía es truthy), que es justo el fallo que un kill-switch no se puede
  // permitir. No hay ningún booleano en este archivo; esto no abre el precedente.
  SEMAFORO_AUTO: z.enum(['on', 'off']).default('on'),
  // Confianza mínima para que la IA ESCRIBA el semáforo. Por debajo solo propone, y la franja de la
  // bandeja ofrece aplicarlo a mano.
  // OJO: escala propia del modelo (él mismo la reporta), SIN relación con KB_MIN_SCORE ni con
  // FAQ_MATCH_THRESHOLD, que son similitudes de coseno normalizadas. Calibrar mirando la bitácora
  // de GET /api/conversations/:id/classifications, nunca a ojo.
  SEMAFORO_MIN_CONFIANZA: z.coerce.number().min(0).max(1).default(0.7),
  // Turnos del CLIENTE que tiene que haber antes de tocar el semáforo. Con 1, un "hola" suelto
  // clasifica como frío y pintaría de azul cada conversación nueva: ruido en toda la bandeja.
  SEMAFORO_MIN_TURNOS_CLIENTE: z.coerce.number().int().positive().default(2),

  // Extracción automática de datos de contacto (HU-IA-06).
  // Enum y no booleano, por el mismo motivo que SEMAFORO_AUTO: "false" coaccionado a booleano da
  // `true` y el kill-switch dejaría de existir justo cuando hace falta.
  EXTRACT_AUTO: z.enum(['on', 'off']).default('on'),
  // Turnos del CLIENTE antes de extraer sola. Con 1, un "hola" suelto dispara una llamada al modelo
  // que no puede encontrar nada: se paga y se tira.
  EXTRACT_MIN_TURNOS_CLIENTE: z.coerce.number().int().positive().default(2),
  // Techo del transcript que se le manda al modelo al extraer. Bastante más que los 10 del
  // auto-reply —aquí importa no perder un correo dictado al principio del hilo— y bastante menos
  // que una conversación real de meses, que no cabe en la ventana ni sale a cuenta.
  EXTRACT_MAX_MENSAJES: z.coerce.number().int().positive().default(60),

  // Tema por conversación para «Productos más consultados» (HU-REP-03). Enum y no booleano, por el
  // mismo motivo que SEMAFORO_AUTO. Apagarlo también frena el backfill: comparten el guard.
  TEMA_AUTO: z.enum(['on', 'off']).default('on'),
  // Mensajes del CLIENTE antes de clasificar. Con 1, un "hola" suelto acabaría siempre en `otros`.
  TEMA_MIN_TURNOS_CLIENTE: z.coerce.number().int().positive().default(2),
  // Por debajo, el tema se guarda como `otros`: un producto adivinado ensucia más el ranking que
  // una conversación sin producto. Escala propia del modelo, igual que SEMAFORO_MIN_CONFIANZA.
  TEMA_MIN_CONFIANZA: z.coerce.number().min(0).max(1).default(0.6),
  // Freno de coste: mensajes nuevos del cliente desde la última clasificación antes de repetirla…
  TEMA_RECLASIFICAR_CADA: z.coerce.number().int().positive().default(3),
  // …y cuántos cuando el tema ya salió igual dos veces seguidas (`repeticiones >= 2`).
  TEMA_RECLASIFICAR_ESTABLE: z.coerce.number().int().positive().default(15),

  // TRM oficial USD/COP — Superintendencia Financiera vía datos.gov.co (recurso 32sa-8pi3, SODA API).
  TRM_DATASET_URL: z
    .string()
    .url()
    .default('https://www.datos.gov.co/resource/32sa-8pi3.json'),
  TRM_HTTP_TIMEOUT_MS: z.coerce.number().positive().default(8000),

  // Knowledge Base / RAG (HU-KB-01)
  GEMINI_EMBED_MODEL: z.string().default('gemini-embedding-001'),
  KB_EMBED_DIM: z.coerce.number().positive().default(768),
  KB_CHUNK_SIZE: z.coerce.number().positive().default(1000),
  KB_CHUNK_OVERLAP: z.coerce.number().nonnegative().default(150),
  KB_VECTOR_INDEX: z.string().default('kb_chunks_vector'),
  KB_RETRIEVAL_K: z.coerce.number().positive().default(5),
  // Umbral de relevancia del RAG (HU-IA-01). MISMA ESCALA que FAQ_MATCH_THRESHOLD: Atlas normaliza
  // el coseno a (1 + cos) / 2, así que 0.75 ≈ coseno 0.50. A propósito más laxo que el 0.85 de FAQ:
  // allí un match dispara una respuesta literal (caro equivocarse), aquí un chunk solo entra en el
  // contexto y el system prompt ya obliga a decir "no tengo información" si no alcanza.
  // Calibrar con src/scripts/kb-smoke-retrieval.ts, nunca a ojo.
  KB_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.75),

  // FAQ semántica (HU-KB-02) — cortocircuito del LLM por coincidencia de preguntas frecuentes.
  // OJO con la escala: Atlas normaliza el coseno a (1 + cos) / 2, así que 0.85 ≈ coseno 0.70.
  // Calibrar con POST /api/kb/faqs/test, nunca a ojo.
  FAQ_VECTOR_INDEX: z.string().default('kb_faqs_vector'),
  FAQ_MATCH_THRESHOLD: z.coerce.number().min(0).max(1).default(0.85),
  // Margen mínimo del mejor candidato sobre el segundo (HU-KB-02-V2). MISMA escala normalizada que
  // FAQ_MATCH_THRESHOLD, así que 0.02 aquí ≈ 0.04 de coseno crudo. El embedding mide cercanía
  // TEMÁTICA, no intención: cuando dos FAQs de temas distintos compiten por la misma pregunta
  // ("¿a qué hora abren?" contra horarios Y contra precios) quedan empatadas dentro de esa franja,
  // y responder literal ahí es apostar. Sin segundo candidato (tenant con una sola FAQ activa) la
  // señal PASA: no hay ambigüedad que medir. Calibrar con POST /api/kb/faqs/test, nunca a ojo.
  FAQ_MATCH_MIN_MARGIN: z.coerce.number().min(0).max(1).default(0.02),
  // Coincidencia léxica mínima entre la pregunta entrante y la de la FAQ, medida sobre el conjunto
  // MÁS PEQUEÑO de tokens significativos (sin tildes, sin palabras vacías, con el plural recortado).
  // 0.2 ≈ "al menos una palabra clave de cada cinco". Escala propia, SIN relación con las dos de
  // arriba. No cuesta ni una llamada a Gemini: es texto→tokens. Deliberadamente severo, porque los
  // dos errores no cuestan igual — un falso negativo solo manda la pregunta al LLM, que la responde
  // igual pagando tokens; un falso positivo manda al prospecto una respuesta literal equivocada con
  // la firma de la empresa. Súbelo si aún se cuelan confusiones; bájalo si se pierden paráfrasis
  // legítimas ("¿cuánto vale?" contra la FAQ "¿Cuál es el precio del curso?", que no comparten
  // ninguna palabra). Con 0 en ambos, el matching vuelve exactamente al comportamiento anterior.
  FAQ_MATCH_MIN_OVERLAP: z.coerce.number().min(0).max(1).default(0.2),
  // Preguntas frecuentes ACTIVAS que un tenant debe sostener (HU-KB-02-V3). El cortocircuito de FAQ
  // existe para no pagar tokens en lo que más preguntan; con la lista vacía no ahorra nada, así que
  // esto es un piso y no una sugerencia. Se comprueba ANTES de desactivar o eliminar una FAQ activa,
  // nunca al crear ni al editar: al mínimo se sube escribiendo, no borrando. Un tenant por debajo
  // (datos previos) puede crear y editar sin límite, pero no bajar más — y como editar el texto
  // nunca se bloquea, una FAQ equivocada se corrige en el sitio sin tener que borrarla.
  // Con 0 la regla queda desactivada por completo, sin desplegar código.
  FAQ_MIN_ACTIVAS: z.coerce.number().int().nonnegative().default(5),

  // HU-FLOW-02 — recordatorios de inactividad. La cadencia del barrido debe quedar bastante por
  // debajo de la antelación por defecto del recordatorio (120 min) para que la franja no se
  // escape entre dos pasadas.
  REMINDER_SWEEP_INTERVAL_MS: z.coerce.number().positive().default(600_000),
  REMINDER_SWEEP_BATCH: z.coerce.number().positive().default(200),

  // HU-PDF-02 — barrido del Organizador: cada cuánto se buscan recordatorios vencidos (precisión
  // del aviso en vivo) y cuántos se procesan por pasada.
  ORGANIZADOR_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  ORGANIZADOR_SWEEP_BATCH: z.coerce.number().int().positive().default(500),

  // HU-REP-06 — tiempo activo del asesor. Cada cuánto late una pestaña activa y cuánto retraso se le
  // perdona a un latido antes de tratar el hueco como inactividad. Deben coincidir con las
  // constantes del frontend (`features/activity`): si el navegador late más despacio que esto, cada
  // latido parecería el primero tras un hueco y el tiempo saldría recortado.
  ACTIVITY_HEARTBEAT_MS: z.coerce.number().int().positive().default(60_000),
  ACTIVITY_TOLERANCIA_MS: z.coerce.number().int().nonnegative().default(30_000),

  // HU-MARK-01 — campañas. Los cuatro primeros gobiernan el *pacing*: cuánto se manda de golpe,
  // cada cuánto como mínimo, qué fracción del tier de Meta se considera gastable y cada cuánto se
  // vuelve a preguntar por el tier del número.
  CAMPAIGN_BATCH_SIZE: z.coerce.number().int().positive().default(25),
  CAMPAIGN_MIN_INTERVAL_MS: z.coerce.number().int().positive().default(1000),
  // Fracción del límite del tier que la plataforma se permite gastar. **No es 1** a propósito: el
  // tier es un techo duro de Meta y agotarlo al milímetro deja al tenant sin margen para los
  // recordatorios de HU-FLOW-02 ni para un envío manual urgente, que salen del mismo cupo.
  CAMPAIGN_SAFETY_MARGIN: z.coerce.number().min(0).max(1).default(0.8),
  // Cada cuánto se vuelve a sondear tier/calidad en Meta. Una hora: cambian en escalas de días.
  CAMPAIGN_TIER_TTL_MS: z.coerce.number().int().positive().default(3_600_000),
  // Red de seguridad frente al límite de ~80 msg/s de la Graph API (meta-whatsapp.md §5).
  // Deliberadamente muy por debajo: una campaña no tiene ninguna prisa.
  CAMPAIGN_MAX_PER_SECOND: z.coerce.number().int().positive().default(10),
  // Cadencia del barrido que levanta las campañas programadas. Un minuto: es la resolución con la
  // que el usuario elige la hora de inicio.
  CAMPAIGN_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  // HT-WA-04 — cada cuánto se pregunta a Meta por las plantillas que siguen en revisión (respaldo
  // del webhook `message_template_status_update`). 30 min por defecto.
  TEMPLATE_SYNC_INTERVAL_MS: z.coerce.number().int().positive().default(1_800_000),
  // HU-MARK-04 — ventanas de atribución *last-touch*. Una respuesta o una conversión se le apunta a
  // la campaña más reciente que le escribió al contacto solo si ocurre dentro de la ventana: sin
  // ella, quien vuelve seis meses después contaría como éxito de una campaña ya olvidada.
  CAMPAIGN_REPLY_WINDOW_HOURS: z.coerce.number().int().positive().default(72),
  CAMPAIGN_CONVERSION_WINDOW_DAYS: z.coerce.number().int().positive().default(14),
  // HU-MARK-07 — tope del rango personalizado de la audiencia "mensajes recientes", en días.
  CAMPAIGN_AUDIENCE_MAX_DAYS: z.coerce.number().int().positive().default(90),

  // ─── Media de la conversación (HU-OMNI-06, ADR-0008) ─────────────────────────────
  // `local` por defecto: el entorno de desarrollo no necesita credenciales ni infraestructura
  // nueva (docker-compose solo levanta Redis) y los tests corren sin tocar nada.
  MEDIA_DRIVER: z.enum(['local', 'spaces']).default('local'),
  /** Solo driver `local`. Relativa al cwd del proceso; va en `.gitignore`. */
  MEDIA_LOCAL_DIR: z.string().default('./var/media'),
  /**
   * Clave HMAC de las URLs firmadas de media. Es lo único que separa un archivo de un cliente de
   * ser público, así que no tiene fallback: el proceso aborta si falta fuera de `test`.
   */
  MEDIA_URL_SECRET: requiredInRuntime(
    z.string().regex(/^[0-9a-f]{64}$/i, 'Debe ser 64 caracteres hexadecimales (32 bytes)'),
  ),
  /** Vida del token de la URL que se pinta en el hilo. Una hora: dura lo que dura mirar la bandeja. */
  MEDIA_URL_TTL_S: z.coerce.number().int().positive().default(3600),
  /** Vida de la URL prefirmada de Spaces a la que redirige `GET /api/media/:id`. */
  MEDIA_SIGNED_URL_TTL_S: z.coerce.number().int().positive().default(300),
  // Límites por tipo. Los de Meta son el techo; estos son iguales o menores, nunca mayores.
  MEDIA_MAX_BYTES_IMAGEN: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  MEDIA_MAX_BYTES_VIDEO: z.coerce.number().int().positive().default(16 * 1024 * 1024),
  MEDIA_MAX_BYTES_AUDIO: z.coerce.number().int().positive().default(16 * 1024 * 1024),
  /**
   * Meta admite 100 MB en documentos, pero el multipart entra en memoria (`memoryStorage`) y
   * 100 MB × N subidas simultáneas es un OOM esperando. 16 MB es el techo mientras la subida no
   * pase por disco; subirlo exige `diskStorage`, no solo cambiar este número.
   */
  MEDIA_MAX_BYTES_DOCUMENTO: z.coerce.number().int().positive().default(16 * 1024 * 1024),
  /**
   * Kill-switch de la descarga de media entrante. **Enum y no booleano**: `z.coerce.boolean()`
   * convierte la cadena `"false"` en `true`, que es justo el fallo que un interruptor de emergencia
   * no se puede permitir. Mismo criterio que `SEMAFORO_AUTO` y `EXTRACT_AUTO`.
   */
  MEDIA_INGEST_ENABLED: z.enum(['on', 'off']).default('on'),
  /**
   * Rutas a los binarios de ffmpeg/ffprobe (HU-OMNI-07, ADR-0009). Opcionales: por defecto se usan
   * los que descargan `ffmpeg-static` / `ffprobe-static` al instalar. Solo hacen falta si el
   * despliegue instala con `--ignore-scripts` y se usa el ffmpeg del sistema.
   */
  FFMPEG_PATH: z.string().optional().transform((v) => v || undefined),
  FFPROBE_PATH: z.string().optional().transform((v) => v || undefined),
  SPACES_ENDPOINT: z.string().url().optional(),
  SPACES_REGION: z.string().optional(),
  SPACES_BUCKET: z.string().optional(),
  SPACES_KEY: z.string().optional(),
  SPACES_SECRET: z.string().optional(),

  // ─── Pasarela de pagos (HT-PAY-01) ───────────────────────────────────────────────
  // `stub` por defecto: desarrollo y tests arrancan sin llaves. Las llaves son opcionales en el
  // esquema base a propósito (como `SPACES_*`): su obligatoriedad depende de PAYMENTS_PROVIDER y
  // vive en el `superRefine` (`validarEntornoPagos`).
  PAYMENTS_PROVIDER: z.enum(['wompi', 'stub']).default('stub'),
  WOMPI_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  WOMPI_PUBLIC_KEY: z.string().min(1).optional(),
  WOMPI_PRIVATE_KEY: z.string().min(1).optional(),
  WOMPI_EVENTS_SECRET: z.string().min(1).optional(),
  WOMPI_INTEGRITY_SECRET: z.string().min(1).optional(),
  WOMPI_REDIRECT_URL: z.string().url().optional(),
  WOMPI_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  // URL publica de ESTE backend (HU-BILL-01): con ella el panel de pagos muestra la URL de eventos
  // que se registra a mano en Wompi. Opcional: sin ella el panel la marca como no configurada.
  API_PUBLIC_URL: z.string().url().optional(),

  // ─── Tenant billing (HU-BILL-02) ─────────────────────────────────────────────────
  // SofiApp legal documents: URL and current version. Bumping a version forces re-acceptance.
  LEGAL_TERMS_URL: z.string().url().default('https://landing-page-sofiapp-final.vercel.app/#terminos'),
  LEGAL_PRIVACY_URL: z.string().url().default('https://landing-page-sofiapp-final.vercel.app/#terminos'),
  LEGAL_DATA_POLICY_URL: z.string().url().default('https://landing-page-sofiapp-final.vercel.app/#terminos'),
  LEGAL_TERMS_VERSION: z.string().min(1).default('2026-11'),
  LEGAL_POLICY_VERSION: z.string().min(1).default('2026-11'),
  // Lifetime (minutes) of the signed payment attempt sent to Wompi.
  BILLING_CHECKOUT_TTL_MIN: z.coerce.number().int().min(5).max(120).default(30),

  // ─── Seguridad HTTP (HT-PAY-05) ──────────────────────────────────────────────────
  // Saltos de proxy de confianza para `req.ip`: 1 con Nginx, 2 con Cloudflare proxied delante de
  // Nginx. Confiar en X-Forwarded-For sin acotar permitiría falsificar la IP y esquivar el límite.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  // Webhook de Wompi: peticiones por IP y minuto. Falla abierto si Redis cae (ver rate-limit).
  RATE_LIMIT_WEBHOOK_PAGOS_MAX: z.coerce.number().int().positive().default(120),
  // Creación de intentos de pago: por tenant del token y 10 min.
  RATE_LIMIT_INTENTOS_MAX: z.coerce.number().int().positive().default(10),
  // Mobile login (MOB-01): attempts per IP + email every 15 min (CGNAT-safe key).
  RATE_LIMIT_MOBILE_LOGIN_MAX: z.coerce.number().int().positive().default(10),

  // ─── Payment reconciliation (HT-PAY-03) ──────────────────────────────────────────
  ...reconcileEnvShape,

  // ─── DIAN invoice (HU-BILL-07) ───────────────────────────────────────────────────
  ...invoiceEnvShape,

  // ─── Automatic renewal (HU-BILL-04, ADR 0026) ────────────────────────────────────
  ...renewalEnvShape,

  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('lax'),
  SUPERADMIN_EMAIL: z.string().email().optional(),
  SUPERADMIN_PASSWORD: z.string().min(8).optional(),
  SALT_ROUNDS: z.coerce.number().default(12),
}).superRefine((valores, ctx) => {
  // HU-BILL-04: names the variable only, never its value.
  if (!isRenewalRetryInsideWindow(valores)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['RENEWAL_RETRY_AFTER_HOURS'],
      message: 'Must be lower than RENEWAL_DAYS_BEFORE × 24.',
    });
  }

  // Pagos primero: el `return` temprano de Spaces cortaría el resto del refinamiento.
  for (const incidencia of validarEntornoPagos(valores)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [incidencia.path],
      message: incidencia.message,
    });
  }

  // Las credenciales de Spaces solo son obligatorias si se eligió ese driver. Declararlas
  // `required` a secas obligaría a todo entorno de desarrollo a inventarse un bucket.
  if (valores.MEDIA_DRIVER !== 'spaces') return;

  const requeridas = [
    'SPACES_ENDPOINT',
    'SPACES_REGION',
    'SPACES_BUCKET',
    'SPACES_KEY',
    'SPACES_SECRET',
  ] as const;

  for (const clave of requeridas) {
    if (!valores[clave]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [clave],
        message: 'Obligatoria cuando MEDIA_DRIVER=spaces.',
      });
    }
  }
});

export type Env = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:\n', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: Env = parsed.data;
