# CLAUDE.md — Frontend (apps/frontend)

> Reglas del frontend. SPA React 19 + Vite, alojada en Vercel.

## Skills de diseño — obligatorias (regla del `CLAUDE.md` raíz §7)

Antes de **crear o modificar cualquier componente** de `apps/frontend` hay que invocar estas tres
skills y aplicar lo que dicten. Se invocan *antes* de escribir el código, no como revisión posterior:

| Skill | Qué aporta |
|---|---|
| `emil-design-eng` | Pulido de UI, decisiones de animación y micro-interacción, los detalles invisibles (timing, easing, estados de foco/pending). |
| `impeccable:impeccable` | Auditoría de UX: jerarquía visual, arquitectura de información, carga cognitiva, accesibilidad, estados vacíos/error, copy de interfaz. |
| `frontend-design:frontend-design` | Dirección visual: tipografía, ritmo, decisiones que evitan que la pantalla se lea como un template por defecto. |

Aplica igual a un componente nuevo (`AssignMenu`) que a un retoque de uno existente
(`ConversationList`). Lo que salga de las skills se somete siempre a las reglas de este archivo:
tokens semánticos, UI kit de `src/components/ui/`, light y dark.

**shadcn/ui no es opcional cuando aplica.** Antes de escribir un control a mano (dropdown, select,
diálogo, tooltip, badge, etc.), usar el componente de [shadcn/ui](https://ui.shadcn.com/)
correspondiente: el ya vendorizado en `src/components/ui/`, o instalarlo con la CLI (ver "Cómo
añadir más componentes" abajo) si falta. Un control hecho a mano donde ya existe su equivalente
shadcn es inconsistencia visual, no una decisión de diseño. Todo componente nuevo o modificado
debe quedar terminado en **light y dark** (tokens semánticos, cero `bg-[#...]`) antes de darlo por
cerrado.

## Principios

- React 19 + Vite + **TypeScript `strict`**.
- Estado de UI con **Zustand**; estado de servidor (datos del API) con **TanStack Query**
  (caché, revalidación, estados de carga/error). No mezclar ambos roles.
- **Organización por feature** (igual filosofía que el backend): `src/features/<feature>/`.
- Estilos con Tailwind + shadcn/ui como base de componentes (ver regla arriba). Sin CSS global disperso.
- **Idioma (regla 8 del `CLAUDE.md` raíz, desde 2026-11-28).** Componentes, hooks, funciones, tipos,
  props, archivos, claves de query, rutas de URL y comentarios, en **inglés**. Los textos que lee la
  persona usuaria (etiquetas, toasts, placeholders, mensajes de error) van en **español**. Los campos
  que llegan del backend en español (legado) se leen solo en el borde del feature y no se propagan a
  los nombres propios.

## Componentes reutilizables (UI kit)

- **Base:** [shadcn/ui](https://ui.shadcn.com/) (registry Radix, estilo `new-york`, `baseColor`
  `slate`). Instalado y documentado en `docs/specs/DSN-03-ui-kit-appshell/`.
- **Dónde viven:**
  - `src/components/ui/` — primitivos vendorizados por la CLI de shadcn (`button`, `input`,
    `label`, `textarea`, `checkbox`, `switch`, `select`, `dropdown-menu`, `dialog`, `table`,
    `badge`, `avatar`, `separator`, `tooltip`, `card`, `sonner` (toasts), `skeleton`, `sidebar`,
    `sheet`). Tratarlos como código vendorizado: se editan solo para añadir variantes propias
    (ver `badge.tsx` → variante `success`), no se reestructuran para "arreglar" el patrón
    export-múltiple de shadcn.
  - `src/components/theme/` — `ThemeProvider`/`useTheme` (contexto light/dark/system,
    persistido en `localStorage`) y `ModeToggle` (dropdown para cambiarlo).
  - `src/components/layout/` — el **App Shell**: `AppLayout` (`SidebarProvider` + `AppSidebar` +
    `SidebarInset` con `<Outlet/>`), `AppSidebar` (header con el logo, navegación por grupos),
    `NavUser` (menú de usuario en el footer del sidebar) y `nav-config.ts` (mapa de navegación
    **rol-aware**: cada `NavItem` declara `roles: UserRol[]`; los ítems sin feature implementada
    se marcan `disabled: true` y quedan como esqueleto inerte hasta que el feature exista).
  - `src/lib/utils.ts` — `cn()` (merge de clases Tailwind, usado por todos los componentes).
- **Cómo añadir más componentes:** `pnpm dlx shadcn@3.8.5 add <componente>` desde
  `apps/frontend/`. **Fijar la versión `3.8.5`** (o la que esté vigente en `docs/specs/DSN-03-*`):
  las versiones `4.x` de la CLI asumen Tailwind v4 (colores OKLCH, `@import "tailwindcss"`) y
  **no son compatibles** con este proyecto, que sigue en Tailwind v3.4 con tokens HSL vía
  variables CSS. Tras generar, si el componente trae sus propias variables CSS (como pasó con
  `--sidebar-*`), alinéalas a la paleta de marca en `src/index.css` en vez de dejar los valores
  zinc/slate por defecto de la CLI.
- **Tokens de color:** siguen `docs/specs/INF-03-design-tokens/` — vocabulario semántico (`bg-background`,
  `text-foreground`, `bg-primary`, `bg-muted`, `border-border`, `bg-destructive-subtle`,
  `bg-success`, etc.), **cero utilidades de color arbitrarias** (`bg-[#...]`) en `src/**`. Desde
  DSN-03 los tokens viven como **variables CSS** en `src/index.css` (`:root` = light, `.dark` =
  dark) y `tailwind.config.js` los referencia con `hsl(var(--token))`; ya no son hex estático.
- **Scrollbars (regla global, no negociable):** en toda la app, light y dark, son **delgadas, sin
  flechas arriba/abajo, con pista transparente y pulgar tonal** (`muted-foreground` al 35 %), nunca
  las nativas claras. Viven en un solo lugar, `src/index.css`: `::-webkit-scrollbar*` para
  Chrome/Edge/Safari (único modo de quitar las flechas) y `scrollbar-width`/`scrollbar-color`
  **solo dentro de `@supports (-moz-appearance: none)`** para Firefox. **No** declares las
  propiedades estándar de forma global: en Chrome/Edge 121+ anulan las reglas de WebKit y vuelve la
  barra nativa con flechas. El `ScrollArea` de shadcn (`ui/scroll-area.tsx`) usa el mismo pulgar.
  **Prohibido** declarar scrollbars por componente o con colores fijos: si una vista necesita otro
  aspecto, se ajusta la regla global. Ojo: `:root { color-scheme: light }` está sin capa y le gana a `.dark` de
  `@layer base`; por eso existe `:root.dark { color-scheme: dark }` — no la quites.
- **Notificaciones (HU-NOTIF-01):** la campana vive en el footer del sidebar, junto a `NavUser`
  (`SidebarUserBar`); su panel abre hacia arriba, alineado a la izquierda de la fila. Con
  notificaciones sin leer cambia a `BellRing` + color primario + contador y se sacude al llegar una
  nueva, además del toast.
- **Tema light/dark:** `darkMode: 'class'`. `<ThemeProvider>` envuelve la app en `main.tsx` y
  aplica la clase `.dark`/`.light` en `<html>`. Cualquier vista nueva hereda el tema activo
  automáticamente si usa los tokens semánticos.
  - **`/login` sigue el tema (desde DSN-04):** la ruta ya **no** fuerza light; hereda `.dark`/`.light`
    como el resto de la app y expone un toggle sol/luna (`LoginThemeToggle`) que escribe en el mismo
    `useTheme()` persistido. Esto **supersede** el pin `className="light"` de DSN-02/DSN-03 (ver
    `docs/specs/DSN-04-login-dark-mode/`). El patrón de forzar light en un subárbol puntual
    (`className="light"` re-declarando `:root`) sigue existiendo en `index.css` por si otra vista lo
    necesita, pero el login ya no lo usa.
- **App Shell:** toda pantalla autenticada se monta como hija de `AppLayout` (ver `router.tsx`),
  que ya provee sidebar + `SidebarTrigger` + `Toaster`. Una página nueva **no** necesita volver a
  montar layout: solo se agrega como ruta hija y, si aplica, una entrada en `nav-config.ts`.
  - **Aviso de facturación (HU-BILL-09):** `BillingNoticeBanner` vive en `AppLayout`, antes de `<main>`;
    solo para el usuario principal (`admin` + `esPrincipal`), oculto en `/settings/billing/**` y
    descartable por pestaña (`sessionStorage`). No bloquea nada, y se oculta mientras haya bloqueo.
  - **Bloqueo por falta de pago (HU-BILL-11, ADR 0025 §6):** `AppLayout` decide con
    `resolveSubscriptionGate` (`features/billing/lib/subscription-gate.ts`) leyendo
    `subscriptionRequired` de `GET /auth/me` (`useSession()`, clave `['auth','me']`; **no** de
    `/billing/subscription`). Estados: `loading` (`Loading`), `open`, `locked-principal` y
    `locked-member`. El principal bloqueado ve un shell reducido: `RequireCurrentSubscription`
    redirige todo lo que no sea Facturación a `/settings/billing?plans=open`, y el sidebar pinta
    `aria-disabled` con tooltip todo ítem sin `allowedWithoutSubscription` en `nav-config.ts`. Con el
    bloqueo **no se montan** el socket de sesión, el latido, la campana, `RecordatoriosStack`,
    `GestionPendienteDialogs` ni `BillingNoticeBanner` (sus endpoints responden 402). El no principal
    ve `SubscriptionRequiredScreen`. Es solo presentación: el bloqueo real es el 402 del backend.
  - **Cobro automático (HU-BILL-12):** la sección «Cobro automático» de `/settings/billing`
    (`features/billing/components/auto-renew/`) guarda la tarjeta con el Widget de Wompi en modo
    tokenización (`lib/wompi-tokenize.ts`, ADR 0026 §2). La tarjeta se escribe **solo** en el Widget: el
    token de un uso vive únicamente en variables locales (nunca en Zustand, caché de Query, storage, URL
    ni logs) y no se reenvía nunca. **Prohibido** un formulario propio de tarjeta o llamar a
    `/v1/tokens/cards` desde el SPA; el único `<form>` del flujo es el contenedor oculto del `<script>`
    del Widget, y su envío se intercepta. Requiere `VITE_WOMPI_PUBLIC_KEY`.
  - El `QueryClient` vive en `src/lib/query-client.ts` (no reintenta un 402 `SUBSCRIPTION_REQUIRED`).
- **Login y loader (CSS aislado, no UI kit):** `src/features/auth/**` (incluye
  `SofiAppLogin.{tsx,css}` y `SofiAppWelcomeLoader.{tsx,css}`, con CSS aislado por
  `#sofiapp-login-wrapper` / `#sofiapp-loader-wrapper`) y `src/components/Loading.tsx` **no usan el
  UI kit** ni deben migrarse a él. Desde DSN-04 **sí** tienen rama dark: en `.dark` el lockup cambia
  a un relleno con degradado púrpura↔azul enmascarado por la silueta (estático en el login, animado
  en el loader), conservando el barrido de luz. Al tocar estos archivos, mantené el gating por
  `.dark #sofiapp-*-wrapper …` dentro del scope aislado (no uses utilidades `dark:` de Tailwind:
  el selector de ID gana la cascada y las anularía).

## Una sola puerta de salida HTTP

- Todo el tráfico al API pasa por `src/api/apiClient.ts` (axios), **salvo los features ya
  extraídos a `@sofiapp/api-client`** (MOB-03: auth y sesión), que van por `src/api/auth-client.ts`
  (`CookieCsrfTransport` sobre `fetch`). Los dos comparten `API_BASE_URL`, cookies, CSRF
  (`src/api/cookies.ts`), la regla del 401 (solo cierra una sesión `authenticated`) y la del 402
  `SUBSCRIPTION_REQUIRED` (`notifySubscriptionRequired()`, nunca cierra la sesión). La convivencia
  es temporal y por feature: un feature usa uno u otro, nunca ambos. Los errores de los extraídos
  son `ApiError` (`isApiError`, `apiErrorMessage` de `@sofiapp/api-client`), no `AxiosError`.
- **Bandeja (MOB-06):** la lectura (lista, hilo, marcar leída, `fetchTags`, `fetchTenantUsers*`) va
  por `src/api/inbox-client.ts` (`inboxApi`, `inboxHooks` de `@sofiapp/api-client`, el mismo código
  que el móvil). Desde **MOB-07** también el envío (texto, archivo, nota de voz, plantilla), la
  asignación, las etiquetas y el límite de audio (`conversationActionsApi`). Las subidas reportan su
  progreso por `XMLHttpRequest` (`upload` del `webTransport`). `features/inbox/lib/media.ts` toma
  tipos y topes de `@sofiapp/shared/inbox` y la validación de `@sofiapp/core`. `aperturaDeVentanaCerrada`
  reconoce el 423 tanto de axios como de `ApiError`. La subida de la imagen de cabecera
  (`uploadHeaderImage`) sigue en axios.
  Las claves siguen siendo `['conversations', …]` y `['thread', id]`, pero ahora son
  **`InfiniteData`**: quien escriba en esa caché con `setQueryData` debe recorrer `pages` (ver
  `applyInboxEvent`). `useInboxRealtime` delega en `applyInboxEvent`.
- **Reportes de la IA (MOB-07):** `/settings/assistant/reports` (Asistente IA › Reportes,
  `features/message-reports/`) lista lo que el equipo reportó desde el móvil, con pestañas Pendientes
  y Revisados, «Abrir conversación» y «Marcar como revisado». Desde MOB-19 va por `messageReportsApi`
  (`createMessageReportsApi` de `@sofiapp/api-client`, en `src/api/inbox-client.ts`), y las etiquetas,
  la fecha y la línea de autoría salen de `@sofiapp/core` (las mismas del móvil).
- **Usuarios (MOB-18):** `features/users/api.ts` delega en `usersApi` (`src/api/inbox-client.ts`,
  `createUsersApi` de `@sofiapp/api-client`) con las mismas firmas; los tipos son alias de
  `@sofiapp/shared/users` y los errores se leen con `apiErrorMessage` y `userDependenciesFromError`
  (ya no `axios.isAxiosError`). Las claves siguen bajo `['users']` (`usersKeys`).
- **Etapas y Etiquetas (MOB-15):** `features/estados/api.ts` y `features/tags/api.ts` delegan en
  `catalogApi` (`createCatalogApi`, en `src/api/inbox-client.ts`) con las mismas firmas; los tipos son
  alias de `@sofiapp/shared/catalog`, el orden y la paleta con contraste salen de `@sofiapp/core` y las
  mutaciones invalidan con `invalidateCatalog`. Eliminar una etapa con leads pide la etapa de destino
  (`?moveTo`), y «Archivar» sigue como alternativa.
- La lógica compartida con el móvil (roles, formato, moneda, agenda, grupos de usuarios) se importa
  de `@sofiapp/core`, no de `src/lib/`. Guía de extracción: `apps/mobile/CLAUDE.md` §6.
- **El JWT viaja en una cookie `httpOnly`** que el navegador envía solo (`withCredentials: true`).
  El token **nunca** es accesible por JS, por lo que el store **no lo guarda**: solo guarda el
  usuario/`rol` que devuelve `/api/auth/login` o `/api/auth/me`. El **tenant viaja DENTRO del
  token**; el cliente nunca lo envía aparte. (Ver `docs/adr/0002-auth-token-transport.md`.)
- **CSRF (double-submit):** el backend deja una cookie legible `csrfToken`; el `apiClient` la
  reenvía en el header `X-CSRF-Token` en métodos mutadores (POST/PUT/PATCH/DELETE).
- Interceptor de respuesta (`onResponseError`): `401 → logout()`; `402 SUBSCRIPTION_REQUIRED` →
  `notifySubscriptionRequired()` (el layout revalida `['auth','me']` y, si es el principal,
  `['billing','subscription']`), **nunca** cierra la sesión.

- **Rutas SIN el prefijo `/api`.** `baseURL` ya lo incluye (ver abajo): todo `apiClient.get/post/
  patch/delete(...)` recibe la ruta relativa al recurso, **nunca** empezando en `/api`.
  - ✅ `apiClient.get('/conversations')`, `apiClient.get('/users')`, `apiClient.post('/auth/login')`
  - ❌ `apiClient.get('/api/conversations')` — con `baseURL` resolviendo a `/api` (el caso normal en
    dev sin `.env`), esto pega contra `/api/api/conversations` → `404`. Bug real de HU-OMNI-02:
    `channels/api.ts`, `inbox/api.ts` y `users/api.ts` lo tenían; se corrigió quitando el prefijo.
    Antes de dar por buena una llamada nueva, comparar contra un `api.ts` ya existente (`auth`,
    `admin-plans`, `admin-tenants`, `knowledge-base` son la referencia correcta).

```ts
// El JWT va en cookie httpOnly (no accesible por JS). withCredentials la adjunta en cada request.
// baseURL: sin VITE_API_BASE_URL (dev local sin .env) cae a '/api' — de ahí que las rutas de
// abajo NUNCA repitan ese prefijo.
const apiClient = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api', timeout: 10000, withCredentials: true });
apiClient.interceptors.request.use((c) => {
  const method = (c.method ?? 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    const csrf = getCookie('csrfToken');                 // cookie legible, NO httpOnly
    if (csrf) c.headers['X-CSRF-Token'] = csrf;
  }
  return c;
});
export function onResponseError(e: unknown): Promise<never> {
  // Solo forzar logout+redirect si había sesión autenticada (evita bucle de reload en el probe /auth/me sin sesión).
  if (axios.isAxiosError(e) && e.response?.status === 401 && useAuthStore.getState().status === 'authenticated') {
    useAuthStore.getState().logout();
  } else if (isSubscriptionRequiredError(e)) {
    notifySubscriptionRequired();   // ADR 0025 §6: revalidar, nunca cerrar sesión
  }
  return Promise.reject(e);
}
apiClient.interceptors.response.use((r) => r, onResponseError);
```

> La app **móvil** (Fase 4) no usa cookies: se autentica con `Authorization: Bearer <token>`.
> Esa es la única vía donde el token vive fuera de una cookie. Ver `docs/api-contract.md` §2.

## Autorización en UI (RBAC)

- Guardas de ruta y de componente que **ocultan** acciones según `rol` del usuario.
- La UI nunca es la única defensa: el backend siempre re-valida con `authorize([roles])`.
- Rol → vistas:
  - `superadmin`: panel `/admin` (empresas, planes, ingresos, métricas globales).
  - `admin`: bandeja omnicanal, leads, clientes — todo dentro del tenant. El **rol de empresa**
    (`rolEmpresa`: Administrador/Coordinador/Asesor, `AUTH-04`, ADR 0017) decide el resto con los
    helpers de `lib/roles.ts` (gemelos de `authorize-rol-empresa` del backend) y los guards
    `RequireConfiguracion`, `RequireReportes` y `RequireGestionUsuarios`. Desde `AUTH-05` (ADR 0018)
    configuración, campañas, datos sensibles y reportes son de los **tres roles** (las constantes
    `ROLES_*` de `lib/roles.ts` los listan a todos; se conservan para poder volver a restringir).
    `/settings/users` es de Administrador y Coordinador (este, sobre su equipo y los asesores sin
    coordinador); el Asesor no entra. Qué se ofrece en cada fila lo decide `acciones`, que calcula el
    backend con la matriz de `user.permisos.ts`: la UI no reconstruye esa regla. `rolesQuePuedeCrear`
    y `puedeConcederPermisoAdmin` (gemelos del backend) solo deciden qué opciones mostrar en el
    formulario. "Cambiar mi contraseña" vive en `NavUser` para todo usuario de empresa.

## Tiempo real

- Cliente Socket.IO autenticado; se suscribe a *rooms* del tenant/asesor.
- Eventos `message:new`, `cliente:updated`, `cliente:estado-changed` actualizan la caché de
  TanStack Query (no recargar a mano).

## Vistas núcleo

- **Bandeja omnicanal:** lista lateral de conversaciones (canal, nombre, preview, tag de
  interés) + hilo central de mensajes por `sender`. Filtrada por tenant y asesor.
  - **Multimedia (HU-OMNI-06):** `MessageBubble` ramifica por `tipo` — imagen con lightbox sobre
    `dialog`, video embebido, documento como tarjeta, enlace como tarjeta de dominio— y el composer
    acepta adjuntos por botón y por arrastrar y soltar, con barra de progreso. La proporción del
    hueco se reserva con `aspect-*` de Tailwind (nativo desde v3.4): **no** hace falta el
    `aspect-ratio` de shadcn.
  - **Mensajes de campaña (HU-MARK-05):** `MessageBubble` pinta el texto real de la plantilla y,
    si `origen === 'campana'`, la etiqueta "Campaña" (con el nombre en `Tooltip`) en el slot donde
    va "Sofi". Una plantilla con imagen de cabecera llega con `tipo: 'plantilla'` y se pinta por
    `media.mimeType` (`tipoVisual`). Una plantilla sin texto recuperable dice "Plantilla enviada ·
    contenido no disponible", nunca "Mensaje sin contenido". Los huecos de plantilla del wizard y
    del programador comparten `ParametrosPlantilla` (texto fijo o variable de contacto).
  - **Notas de voz y emojis (HU-OMNI-07):**
    - `ReproductorAudio` sustituye al `<audio controls>` nativo. Tiene una onda decorativa estable
      por mensaje con el `Slider` de shadcn encima (variante `transparente`), y un solo audio suena
      a la vez (`useAudioActivo`, Zustand).
    - En el composer, el botón principal es micrófono con el campo vacío y enviar con texto.
      `useGrabadora` (sobre `MediaRecorder`) **libera siempre el micrófono** y corta al llegar al
      límite del tenant (`useConfigAudio`). `VoiceRecorder` ocupa el lugar del campo mientras se
      graba o se revisa.
    - El selector de emojis es `components/ui/emoji-picker.tsx` (`frimousse`, vendorizado a mano: la
      CLI 3.8.5 no lo trae). Inserta en el cursor y no se cierra al elegir.
    - El Enter del campo ignora `isComposing`, porque el panel de emojis del SO confirma con Enter.
    - Tokens `nota-voz` y `grabacion` en los tres bloques de `index.css`, y fuentes de emoji al
      final del stack tipográfico.
    - El `MessageComposer` lleva `key` por conversación: cambiar de chat descarta una grabación a
      medias.
- **Leads (`/leads`):** dos vistas de la misma cartera, con un toggle `Tabla | Embudo` persistido
  en la URL (`?vista=embudo`):
  - **Tabla** — filtrable y paginada; es la que sirve para recorrer muchos leads.
  - **Embudo** — tablero Kanban agrupado por etapa, con **drag & drop** entre columnas
    (`@dnd-kit`) y también operable por teclado. Desde HU-PIPE-01; **supersede** la regla anterior
    de esta sección, que prohibía el Kanban (ver `docs/adr/0007-tablero-kanban-pipeline.md`).
  - Cambiar de etapa: `PATCH /api/leads/:id/stage` con `{ estado }`. La etapa es la `key` de un
    catálogo **por tenant** (`GET /api/estados`), no un enum del código.
- **Catálogo:** CRUD de ítems.
- **Campañas:** wizard de 3 pasos (filtros con conteo en vivo → plantilla HSM → confirmar) +
  historial.
- **Panel Superadmin:** CRUD de empresas, activación manual de planes, dashboard global (Recharts).

## Verificación

- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde.
