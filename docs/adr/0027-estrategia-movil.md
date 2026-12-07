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
| D6 | **Cero facturación en el móvil**: aplica M1–M3 de `02-movil.md` (M3 precisado por D7: una suscripción `vencida` no es un caso de acceso no disponible). Ni pantallas, hooks, llamadas a `/api/billing/*` ni textos de precio o plan. Control en CI (MOB-04). |
| D7 | **Mensaje único de acceso**: ante empresa suspendida, usuario desactivado o sesión revocada, *«Tu acceso no está disponible. Contacta al administrador de tu empresa.»* con solo «Cerrar sesión». Una suscripción `vencida` no cambia nada en el móvil. |
| D8 | **Push mínimo**: payload solo con tipo de evento e IDs (ADR 0006, Ley 1581), detrás de `IPushProvider`. Nunca push de cobro. |
| D9 | **Audiencia**: todos los roles de empresa (`rol: 'admin'` con `rolEmpresa` administrador, coordinador o asesor), por el ADR 0018. El superadmin no usa el móvil. La administración del tenant queda en la web. |
| D10 | **Versión mínima** (`minAppVersion` por plataforma) expuesta por el backend; los cambios del API para el móvil son retrocompatibles. |
| D11 | **Envíos idempotentes**: el envío de mensajes acepta `Idempotency-Key` con alcance por empresa y usuario. |
| D12 | **Idioma**: regla 8 del `CLAUDE.md` (código en inglés; UI y documentación en español). |
| D13 | **Diseño**: NativeWind con los tokens HSL de `apps/frontend/src/index.css` (light y dark) y `react-native-reusables` como equivalente de shadcn. Reglas en `apps/mobile/CLAUDE.md`. |
| D14 | **El bloqueo de empresa suspendida no es parte de la ruta móvil** (HU-SAAS-06, a cargo del equipo de la pasarela). El contrato `TENANT_SUSPENDED` se publica ya en `@sofiapp/shared` y los clientes lo reconocen aunque el backend aún no lo emita. |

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
- `TENANT_SUSPENDED` es contrato desde ya (`packages/shared/src/access-errors.ts`); lo emitirá
  HU-SAAS-06. Hasta entonces el móvil solo reacciona a 401 y a sesión revocada.
- El refresh de MOB-01 deja un único punto de validación de acceso para que HU-SAAS-06 agregue ahí la
  verificación de empresa suspendida.
- Nuevas colecciones scoped en la ruta (`refresh_tokens`, `device_tokens`, consentimientos de IA) con
  sus tests de aislamiento.
- El superadmin no tiene app; las funciones de administración y facturación siguen solo en la web.
- Las reglas de tiendas no se duplican: siguen en `02-movil.md`, que debe re-verificarse antes de cada
  envío a revisión.
