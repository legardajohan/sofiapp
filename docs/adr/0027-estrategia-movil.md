# ADR 0027 — Estrategia móvil: Expo, lógica compartida sin interfaz y reglas de `apps/mobile`

**Estado:** aceptada · **Fecha:** 2026-12-03 · **Contexto:** plan `docs/plans/07-app-movil.md` ·
**Relacionado:** ADR 0002 (transporte del token), ADR 0006 (datos sensibles), ADR 0016 (revocación),
ADR 0018 (accesos iguales), `docs/plans/02-movil.md` (reglas de tiendas, M1–M7)

## Contexto

La Fase 4 (`docs/product.md` §7) lleva SofiApp a iOS y Android. Ya hay monorepo (pnpm + Turborepo) y
la carpeta `apps/mobile` está prevista, pero al revisar `develop` aparecen bloqueos que impiden que
una app nativa funcione hoy:

- **Autenticación solo por cookie.** `authenticate-jwt.middleware.ts` lee únicamente la cookie
  `token`; el `Authorization: Bearer` que promete el ADR 0002 no existe.
- **Sin refresh.** `auth.routes.ts` solo tiene login, me, logout y cambio de contraseña; el token
  dura 8 h. En móvil obligaría a entrar cada jornada.
- **Tiempo real solo por cookie.** El handshake de `realtime/socket.gateway.ts` lee la cookie.
- **Sin push.** No hay modelo de dispositivos ni proveedor; con la app en segundo plano el socket se
  corta y el usuario no se entera.
- **Poco código compartido.** `@sofiapp/shared` es pequeño; los tipos y llamadas al API viven en la
  web (44 archivos de API/tipos y 83 hooks), y la interfaz (~50.000 líneas) depende del navegador
  (Radix, shadcn, Tailwind, `@xyflow`, `@dnd-kit`, `MediaRecorder`).
- **Tiendas.** `02-movil.md` prohíbe vender o invitar a pagar dentro de la app (M1–M3). La
  facturación con Wompi (ADR 0021–0024) es solo web.
- **Audiencia contradictoria.** `CLAUDE.md` decía «asesores» y `product.md`/`02-movil.md` «admin».
- **Suspensión sin efecto.** `requireActiveTenant` no está montado (y bloquearía `prueba`); suspender
  una empresa hoy no bloquea nada, ni en web ni en móvil.

## Decisión

| # | Decisión |
|---|---|
| D1 | **Expo** (último SDK estable al abrir MOB-04), Nueva Arquitectura, `expo-router`, dev builds y EAS. |
| D2 | **Compartir lógica, no interfaz.** `packages/shared` (tipos, Zod, enums), `packages/core` (lógica pura sin DOM ni RN) y `packages/api-client` (funciones del API y hooks de TanStack Query). La extracción es por feature y bajo demanda, migrando la web en el mismo cambio. |
| D3 | **Transporte inyectable** (`HttpTransport`) en `api-client`: web con cookie + CSRF; móvil con access token Bearer en memoria y refresh token en `expo-secure-store`. |
| D4 | **Login móvil separado** (`POST /api/auth/mobile/login`) que devuelve tokens en el cuerpo. `/api/auth/login` de la web sigue entregando solo cookie, para no exponer el token a un XSS. |
| D5 | **Refresh rotativo por dispositivo**, con detección de reutilización (reusar un refresh usado revoca la familia). Cada refresh revalida al usuario; la revocación del ADR 0016 alcanza los refresh tokens. |
| D6 | **Cero facturación en el móvil**: aplica M1–M3 de `02-movil.md` (M3 precisado por D7). Ni pantallas, hooks, llamadas a `/api/billing/*` ni textos de precio o plan. Control en CI (MOB-04). |
| D7 | **Mensaje único de acceso**: ante empresa no habilitada (402 `SUBSCRIPTION_REQUIRED` o `subscriptionRequired` en `/auth/me`: sin plan, plan vencido o empresa suspendida, ADR 0025), usuario desactivado o sesión revocada, *«Tu acceso no está disponible. Contacta al administrador de tu empresa.»* con solo «Cerrar sesión». Nunca se muestra el `message` del 402 (habla de plan). *Enmendada el 2026-12-07, ver «Enmienda».* |
| D8 | **Push mínimo**: payload solo con tipo de evento e IDs (ADR 0006, Ley 1581), detrás de `IPushProvider`. Nunca push de cobro. |
| D9 | **Audiencia**: todos los roles de empresa (`rol: 'admin'` con `rolEmpresa` administrador, coordinador o asesor), por el ADR 0018. El superadmin no usa el móvil. La administración del tenant queda en la web. *Enmendada el 2026-12-11, ver «Enmienda 2».* |
| D10 | **Versión mínima** (`minAppVersion` por plataforma) expuesta por el backend; los cambios del API para el móvil son retrocompatibles. |
| D11 | **Envíos idempotentes**: el envío de mensajes acepta `Idempotency-Key` con alcance por empresa y usuario. |
| D12 | **Idioma**: regla 8 del `CLAUDE.md` (código en inglés; UI y documentación en español). |
| D13 | **Diseño**: NativeWind con los tokens HSL de `apps/frontend/src/index.css` (light y dark) y `react-native-reusables` como equivalente de shadcn. Reglas en `apps/mobile/CLAUDE.md`. |
| D14 | **El bloqueo de empresa no habilitada no es parte de la ruta móvil**: lo resolvió la plataforma (ADR 0025, HU-BILL-10) con el 402 `SUBSCRIPTION_REQUIRED`. El móvil solo lo traduce a D7. *Enmendada el 2026-12-07, ver «Enmienda».* |

## Alternativas

- **B. Expo universal (web + móvil) reemplazando la web actual.** Descartada: obliga a reescribir
  ~50.000 líneas que funcionan y a perder shadcn/Radix y el editor de flujos. Riesgo alto sin
  beneficio para el usuario.
- **C. Capacitor (envolver la web en una app).** Descartada: no es React Native, el chat se siente
  lento, el audio y el push quedan peor, y arriesga el rechazo por funcionalidad mínima de Apple (4.2).
  Solo tendría sentido si el plazo mandara sobre la calidad.
- **D. React Native sin Expo.** Descartada: no aporta frente a Expo con dev builds y suma
  mantenimiento nativo.

## Consecuencias

- El ADR 0002 se actualiza en MOB-01, cuando el Bearer exista con el login móvil separado.
- Aparecen `packages/core` y `packages/api-client` (MOB-03); `docs/architecture.md` ya los refleja.
- `@sofiapp/shared` exporta hoy `billing.ts` desde su raíz. El móvil no debe importarlo; el control
  anti-billing de CI (MOB-04) lo vigila y, si el bundle lo arrastra, se evalúa un subpath de export.
- El código de acceso `SUBSCRIPTION_REQUIRED` vive en `packages/shared/src/access-errors.ts` (y
  `billing.ts` lo reexporta), para que el móvil y los paquetes de cliente lo lean sin billing.
- Las rutas de empresa que agregue la ruta móvil llevan `requireCurrentSubscription` (ADR 0025 §3);
  las de login, refresh y logout móviles no llevan sesión de empresa y no se bloquean, como el login
  web.
- Nuevas colecciones scoped en la ruta (`refresh_tokens`, `device_tokens`, consentimientos de IA) con
  sus tests de aislamiento.
- El superadmin no tiene app; las funciones de administración y facturación siguen solo en la web.
- Las reglas de tiendas no se duplican: siguen en `02-movil.md`, que debe re-verificarse antes de cada
  envío a revisión.

## Enmienda (2026-12-07)

Mientras la ruta móvil estaba abierta, develop aceptó el [ADR 0025](0025-pago-primero-y-bloqueo-por-falta-de-pago.md)
(pago primero): una empresa sin suscripción vigente **o** suspendida recibe `402
{ code: 'SUBSCRIPTION_REQUIRED' }` en toda ruta de empresa no exenta, y `/auth/me` informa
`subscriptionRequired`. Por eso:

- **D7:** una suscripción vencida **sí** deja la app sin acceso. El móvil lo trata como acceso no
  disponible, con el mismo mensaje neutro y sin mostrar el texto del servidor, que menciona el plan.
  Sigue sin haber pantallas, enlaces ni textos de pago (M1–M3).
- **D14:** el contrato `TENANT_SUSPENDED` (403) que esta decisión había reservado se retira sin
  haberse emitido nunca: la suspensión responde el mismo 402.
- Este ADR se numeró 0025 durante su redacción; pasó a 0027 porque develop ya usaba 0025 y 0026.

## Enmienda 2 (2026-12-11)

Con MOB-07 terminado, se decidió llevar al móvil la operación diaria completa y parte de la gestión,
para que el equipo no dependa del computador. **D9** cambia así:

- **Entran al móvil:** el resto de la bandeja (Sofi activa o apagada por conversación, ficha de
  contacto con extracción y resumen de IA, notas y pendientes, campana de notificaciones), Leads,
  Embudo, Organizador, Etapas del embudo, Etiquetas, Campañas (solo seguir y controlar), los cuatro
  Reportes, Usuarios y Asistente IA › Reportes.
- **Siguen solo en la web:** crear campañas, Flujos, WhatsApp y Embedded Signup, Plantillas, Base de
  conocimiento, el resto de Asistente IA (comportamiento, prueba, transferencia), Horarios de envío,
  Fuentes y contexto, y el panel de superadmin.
- **Sin cambios:** D6 y D7 (cero facturación). Lo nuevo no puede mostrar textos de plan: el `429` de
  límite de uso gana un `code: 'USAGE_LIMIT'` que el móvil traduce a un mensaje neutro, y el cupo de
  usuarios se muestra sin mencionar el plan.
- **Accesos:** los mismos de la web por rol de empresa (ADR 0018), con las constantes de
  `@sofiapp/core/roles`; Usuarios solo para administrador y coordinador.
- **Publicación:** la primera versión en tiendas (MOB-09) sale con todo lo anterior.

Ruta y alcance: `docs/plans/07-app-movil.md` §4 y §5.2 (MOB-10 a MOB-19).
