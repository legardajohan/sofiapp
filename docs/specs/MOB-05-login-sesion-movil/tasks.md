# MOB-05 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-05`, creada desde `mobile`;
> el PR va hacia `mobile`.

## Implementación

### 0. Rama
- [x] `git switch -c feat/MOB-05` desde `mobile`.

### 1. Paquetes compartidos
- [x] `shared`: `SESSION_REVOKED_CODE` en `access-errors.ts`, re-exportado en `./auth`.
- [x] `shared/src/account/` + `exports["./account"]`: `AI_DISCLOSURE_VERSION`, `aiConsentBodySchema`,
      `IAiConsentStatus`, `DELETION_REQUEST_STATUSES`, `IDeletionRequest`, `IDeletionRequestListItem`,
      `IAppConfig`.
- [x] `core`: `compareVersions` e `isBelowMinimum` con tests (iguales, menor, mayor, entrada inválida → `false`).
- [x] `api-client`: `createAccountApi`, `createAppConfigApi` (`authenticated: false`) y sus tests.
- [x] `api-client`: `sessionEndedReason` con `code`; `bearer.transport` usa la respuesta del refresh
      para el `reason`. Tests: refresh `401 SESSION_REVOKED` → `revoked`; refresh vencido → `expired`.

### 2. Backend — config
- [x] `config/env.ts` (*`.env.example` pendiente: una regla de permisos impide leerlo; agregar a mano las 4 variables*): `MOBILE_MIN_APP_VERSION_IOS`, `MOBILE_MIN_APP_VERSION_ANDROID` (semver,
      default `0.0.0`), `SUPPORT_EMAIL` y `ACCOUNT_DELETION_URL` (opcionales); `privacyPolicyUrl`
      reutiliza `LEGAL_PRIVACY_URL`. `.env.example` comentado.

### 3. Backend — `app-config`
- [x] `app-config.types.ts` → `app-config.service.ts` → `app-config.controller.ts` →
      `app-config.routes.ts` (`GET /`, público).

### 4. Backend — `account` (patrón de 6 archivos)
- [x] `account.types.ts`: DTOs como alias de `@sofiapp/shared/account`; `IAiConsent`, `IDeletionRequestDoc`.
- [x] `ai-consent.model.ts` (`ai_consents`) y `deletion-request.model.ts`
      (`account_deletion_requests`) con `tenantId` requerido e índices del plan (único parcial
      `pending`).
- [x] `account.validation.ts`: `aiConsentSchema` (`body: aiConsentBodySchema`).
- [x] `account.service.ts`: `getAiConsentStatus`, `acceptAiConsent` (409 por versión),
      `getPendingDeletionRequest`, `requestAccountDeletion` (403 principal, idempotente, auditoría,
      notificación), `completeDeletionRequests`. Solo `*Scoped`.
- [x] `account.controller.ts`: delgados, sin `try/catch`; `201`/`200` según `created`.
- [x] `account.routes.ts`: middlewares de la tabla del plan (todas con `requireCurrentSubscription`, D9).

### 5. Backend — `users` y `notification`
- [x] `notification`: tipo `account_deletion_request`, `conversacionId` opcional en modelo, tipos y
      `toNotificationResponse`.
- [x] `users`: `listPendingDeletionRequests`, `dismissDeletionRequest` (404 si no es pendiente del
      tenant); rutas `GET /deletion-requests` y `PATCH /deletion-requests/:id/dismiss` solo para administradores;
      validación del `id`.
- [x] `retirarUsuario` (modo `eliminar`): `completeDeletionRequests` dentro de la transacción.

### 6. Backend — `SESSION_REVOKED`
- [x] `refresh-token.service.ts`: código en token revocado sin usar y en `assertRefreshAccess`.
- [x] `authenticate-jwt.middleware.ts`: `code` en el 401 «Sesión revocada.».

### 7. Montaje
- [x] `app.ts`: `app.use('/api/app', appConfigRoutes)` y `app.use('/api/account', accountRoutes)`,
      después de `csrfGuard` y antes de `errorHandler`.

### 8. Móvil — base
- [x] Dependencias: `expo-secure-store`, `expo-application`, `expo-crypto`, `expo-splash-screen` (si
      no viene), `zustand`, `@tanstack/react-query`; plugin de secure-store en `app.config.ts`;
      `extra.iosAppStoreId: null`.
- [x] Componentes de reusables por CLI: `input`, `label`, `alert-dialog`.
- [x] `src/config/env.ts`, `src/lib/api.ts` (transporte + `authApi`, `accountApi`, `appConfigApi`),
      `src/lib/query-client.ts` (`focusManager` ↔ `AppState`).
- [x] `src/session/`: `secure-token-store.ts`, `device-id.ts`, `session.store.ts`, `bootstrap.ts`,
      `use-me.ts`.

### 9. Móvil — rutas y pantallas
- [x] Invocar las skills de diseño (*solo `frontend-design` está instalada; `emil-design-eng` e `impeccable` no existen en el entorno*) (`emil-design-eng`, `impeccable:impeccable`,
      `frontend-design:frontend-design`) antes de escribir las pantallas.
- [x] `app/_layout.tsx` con `Stack.Protected`; `(auth)/login`; `(app)/_layout` (redirección al aviso
      de IA), `index` (bandeja de destino), `settings`, `ai-consent`; `access-unavailable`,
      `update-required`; vista `offline`.
- [x] Borrar `app/index.tsx` y `showcase-screen` (con su test).
- [x] Revisar todos los textos contra M2/M3 (sin plan, pago, suscripción, renovar ni «web»).

### 10. Web
- [x] Invocar las skills de diseño de la regla 7 antes de tocar componentes.
- [x] Notificaciones: render del tipo nuevo y navegación a `/settings/users`; `conversacionId: string | null`.
- [x] `/settings/users`: sección «Solicitudes de eliminación» (listar, eliminar con el diálogo de
      AUTH-05, descartar), con su api y hooks.

### 11. Documentación
- [x] `docs/data-model.md`: `ai_consents`, `account_deletion_requests`, `notifications.tipo`.
- [x] `docs/api-contract.md`: endpoints nuevos y `code: 'SESSION_REVOKED'`.
- [x] `docs/plans/02-movil.md`: §7.1 resuelta (D1 de esta spec); marcar en §4 borrado, divulgación
      de IA y 5.1.2.
- [x] `docs/plans/07-app-movil.md` §7: pregunta de MOB-05 cerrada.
- [x] `apps/mobile/CLAUDE.md`: estado («login en MOB-05») y §4 con `SESSION_REVOKED`.

## Tests

### Aislamiento (obligatorio) — `account.isolation.test.ts`, `user.deletion-requests.test.ts`
- [x] El consentimiento de un usuario de A no aparece en `GET /api/account/ai-consent` de un usuario de
      B, ni con el mismo `userId` en otro tenant.
- [x] `GET /api/users/deletion-requests` con un admin de B no lista solicitudes de A.
- [x] `PATCH /api/users/deletion-requests/:idDeA/dismiss` con un admin de B → `404`, y la solicitud
      sigue `pending`.
- [x] Eliminar un usuario de B no completa solicitudes de A.
- [x] La notificación de una solicitud de A solo llega a administradores de A.

### Backend — casos
- [x] `GET /api/app/config` sin sesión → `200` con los valores del entorno y defaults
      (`accountDeletionUrl: null` si no está configurada).
- [x] Consentimiento: sin aceptar → `acceptedVersion: null`; aceptar → guarda fecha y versión;
      repetir → idempotente; versión vieja → `409`; tenant bloqueado → `402`.
- [x] Borrado: crea `201`; repetir → `200` con la misma; principal → `403` con el correo de soporte;
      tenant bloqueado → `402`; notifica a administradores + principal sin duplicar; auditoría.
- [x] Un coordinador o asesor recibe `403` en las rutas de `users` (solo administradores).
- [x] `deleteTenantUser` marca `completed`; descartar → `dismissed`.
- [x] Refresh: usuario desactivado → `401` con `SESSION_REVOKED`; familia revocada por
      `revokeUserSessions` → `SESSION_REVOKED`; vencido o reusado → sin código. `authenticateJWT`
      revocado → `code`.

### Móvil — RNTL (`await` en `render`/`fireEvent`)
- [x] Login: validación, éxito → bandeja (o aviso de IA), `401` genérico, `403` superadmin, `429`.
- [x] Restauración: refresh guardado → sesión sin login; sin refresh → login; sin red → «Reintentar».
- [x] Acceso no disponible: 402, `subscriptionRequired`, `SESSION_REVOKED`; solo «Cerrar sesión»; no
      muestra el texto del servidor. Refresh vencido → login.
- [x] Consentimiento: se muestra con versión distinta; aceptar envía `AI_DISCLOSURE_VERSION` y entra.
- [x] Versión mínima: menor → pantalla de actualizar; config caída → sigue.
- [x] Ajustes: solicitud con confirmación, estado pendiente, mensaje de principal; enlaces de
      privacidad y borrado visibles solo con URL.
- [x] Logout: llama a `mobileLogout`, limpia secure store y caché, también sin red.
- [x] `SecureTokenStore`: el access token nunca se escribe en secure store.

### E2E
- [x] (*escrito; correrlo a mano con un dev build*) `apps/mobile/.maestro/login-logout.yaml`: login → aviso de IA → bandeja → ajustes → cerrar sesión.

## Verificación final
- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm --filter @sofiapp/core test lint` y `pnpm --filter @sofiapp/api-client test lint` en verde.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde (anti-billing y tokens).
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y test de la web en verde.
- [ ] Prueba manual en el emulador de Android (recorrido del plan).
- [ ] Landing (externa): `https://sofiapp.co/eliminar-cuenta` publicada con el contenido mínimo del
      `spec.md`, sin precios ni botones de compra; `ACCOUNT_DELETION_URL` configurada en el entorno.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: modelos con `tenantId` requerido e indexado,
      solo `*Scoped`, `tenantId` del token, tests de aislamiento.
- [x] `git status` sin capturas (`*.png`/`*.jpg`) sueltas.

## Definición de "hecho"
- Los 13 criterios del `spec.md` se cumplen y tienen test que los respalda (el 9 y el 12, revisión
  visual y de la landing).
- `spec.md` en **Estado:** implementado.
- PR de `feat/MOB-05` hacia `mobile` con merge commit.
