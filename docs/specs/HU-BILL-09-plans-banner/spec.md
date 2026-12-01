# HU-BILL-09 — Aviso de facturación y «Ver planes» en el app shell (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Fila 5 del plan `docs/plans/04-catalogo-planes-y-checkout-simple.md` (alcance §4 «HU-BILL-09»,
> decisión D11). Consume, sin cambiarlos, `GET /api/billing/subscription` (con `daysRemaining` y
> `planName`) y la URL `/settings/billing?plans=open` de **HU-BILL-08**. Rama `feat/HU-BILL-09`,
> apilada sobre `feat/HU-BILL-08`.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Componentes, funciones, tipos, claves de `sessionStorage`,
> comentarios y nombres de tests en inglés. Los valores legados de la respuesta (`estado`, `activa`,
> `vencida`, `sin_plan`, `vigenciaHasta`) se leen solo en el borde. Los textos de la UI, en español.

## Objetivo

Que el **usuario principal** se entere, desde cualquier pantalla y sin que nada se bloquee, de que su
empresa no tiene un plan vigente o de que el plan está por vencer, y que llegue al modal de compra con
un clic («Ver planes» → `/settings/billing?plans=open`). Es solo frontend: sin endpoint nuevo ni cambio
de backend.

## Endpoints

Ninguno nuevo. Solo se consume:

| Método | Ruta | Rol |
|---|---|---|
| GET | `/api/billing/subscription` (existente; ampliado en HU-BILL-08) | `admin` + usuario principal (`requirePrincipal`) |

## Cuándo se muestra el aviso

La regla es una función pura sobre la respuesta de `/subscription` (`ISubscription` de HU-BILL-08):

| Caso | Condición | Texto (español) |
|---|---|---|
| `no-plan` | `estado === 'sin_plan'` | «Aún no tienes un plan. Elige uno para seguir usando SofiApp.» |
| `expired` | `estado === 'vencida'` | «Tu plan {planName} venció el {vigenciaHasta}.» (sin `planName`: «Tu plan venció el …») |
| `expiring` | `estado === 'activa'` y `daysRemaining !== null` y `daysRemaining <= 7` | «Tu plan {planName} vence el {vigenciaHasta}. {Quedan N días · Queda 1 día · Vence hoy}.» |
| (ninguno) | `activa` con `daysRemaining > 7`, o sin datos | no se pinta nada |

- **«Prueba» = `sin_plan`.** D11 nombra tres estados, pero `prueba` es el estado del **tenant**, no de
  la suscripción, y `/subscription` no lo expone. No hace falta: un tenant en `prueba` no tiene
  suscripción (HU-SAAS-05 D6: crear sin plan deja la empresa en `prueba` y sin suscripción; activar
  por pago o a mano la pasa a `activo`), y la lectura perezosa de `obtenerSuscripcion` lo devuelve como
  `sin_plan`. Así se cumple la decisión de Johan sin endpoint nuevo. Un tenant `activo` antiguo sin
  suscripción también verá el aviso `no-plan`, lo cual es correcto: no tiene plan.
- El umbral de 7 días es una constante (`BILLING_NOTICE_THRESHOLD_DAYS = 7`); `0` («Vence hoy») entra.
- `daysRemaining` lo calcula el backend (HU-BILL-08); el frontend no recalcula días. El texto de días
  reutiliza `daysRemainingText` y la fecha `formatDate` de `features/billing/lib/format.ts` (HU-BILL-08).

## Decisiones de diseño (dentro del marco del plan)

1. **Dónde:** una franja delgada en `AppLayout`, dentro de `SidebarInset`, entre el header móvil y el
   `<main>` (no hace scroll con el contenido ni tapa nada). No es modal, no captura el foco, no tiene
   overlay: la app sigue usable (no es paywall, plan 04 §1 «Fuera»).
2. **Quién:** solo si `user.rol === 'admin' && user.esPrincipal === true`. Para cualquier otro usuario
   (no principal, superadmin, sin sesión) la query está deshabilitada (`enabled: false`): no hay
   petición a `/billing/subscription` (que además respondería 403 por `requirePrincipal`).
3. **Misma caché que Facturación:** se usa la misma `queryKey` (`BILLING_KEYS.subscription`) vía
   `useSubscription({ enabled })`. Pagar y volver (`BillingReturnPage` ya invalida la suscripción) hace
   que el aviso desaparezca solo. Un error o la carga no pintan nada (sin esqueleto ni toast).
4. **No se muestra en `/settings/billing` ni en sus subrutas** (`/settings/billing/return`): ahí la
   página ya muestra el estado y los mismos CTA; el aviso sería redundante. La query sí puede seguir
   activa (comparte caché con la página).
5. **Descartar por sesión = por pestaña**, en `sessionStorage`, como `RecordatoriosStack`
   (HU-PDF-02). Clave `sofiapp.billingNotice.dismissed`, valor `"{user.sub}:{kind}"`. Así:
   - recargar la página no lo vuelve a mostrar; abrir otra pestaña o cerrar el navegador, sí;
   - si el caso cambia (de `expiring` a `expired`, por ejemplo) vuelve a aparecer;
   - otro usuario en la misma pestaña no hereda el descarte.
   Si `sessionStorage` falla (modo privado estricto), el descarte vive solo en el estado del componente.
6. **Botón:** «Ver planes» (shadcn `Button` `size="sm"`, `asChild` sobre `Link` a
   `/settings/billing?plans=open`). En los tres casos el texto es el mismo, como pide D11; el modal de
   HU-BILL-08 ya preselecciona lo que corresponda. Descartar: `Button` `variant="ghost"` `size="icon"`
   con ícono `X` y `aria-label="Ocultar aviso"`.
7. **Tono y accesibilidad:** discreto. `no-plan` y `expired` con tokens neutros-informativos
   (`bg-muted`/`text-foreground`, ícono `CreditCard` o `Info` de `lucide-react`); `expiring` con el
   acento `warning` (borde o ícono `text-warning`), sin rojo. Contenedor `role="region"` con
   `aria-label="Aviso de facturación"` (no `role="alert"`: no interrumpe a lectores de pantalla). Texto
   en una línea en escritorio; en móvil el botón baja debajo del texto, sin truncar. Entrada con
   fundido/deslizamiento ≤ 200 ms `ease-out` y `motion-reduce:transition-none`; al descartar, se
   oculta sin salto brusco del layout.

## Criterios de aceptación

1. **Sin plan.** Principal con `estado: 'sin_plan'` → en cualquier pantalla del app shell (p. ej.
   `/inbox`) se ve la región «Aviso de facturación» con «Aún no tienes un plan…» y el botón «Ver planes».
2. **Vencida.** Principal con `estado: 'vencida'`, `planName: 'Pro'` → «Tu plan Pro venció el {fecha}.»
   y «Ver planes».
3. **Por vencer.** Principal con `activa` y `daysRemaining` 7, 1 y 0 → aparece con «Quedan 7 días»,
   «Queda 1 día» y «Vence hoy», respectivamente, y la fecha de `vigenciaHasta`.
4. **Vigente.** Principal con `activa` y `daysRemaining: 8` (o más) → no hay región de aviso.
5. **No principales.** Un `admin` con `esPrincipal: false` (administrador, coordinador o asesor) y un
   `superadmin` no ven el aviso y **no** se hace ninguna petición a `/billing/subscription` (test con el
   mock del `apiClient`: cero llamadas).
6. **Enlace.** Clic en «Ver planes» navega a `/settings/billing?plans=open` y, con la ruta de
   `BillingPage` montada, se abre el modal de compra en el paso 1 (HU-BILL-08 CA 17).
7. **Descartar.** Clic en «Ocultar aviso» lo quita; tras volver a montar el layout en la misma pestaña
   (misma `sessionStorage`) sigue oculto para el mismo usuario y el mismo caso; con otro caso (p. ej. de
   `expiring` a `expired`) o con otro `user.sub`, vuelve a aparecer.
8. **En Facturación no aparece.** En `/settings/billing` y `/settings/billing/return` no se pinta,
   aunque el caso aplique.
9. **Errores y carga.** Con la query cargando o en error no se pinta nada y no hay toast.
10. **No bloquea.** El aviso no es modal: no hay overlay, el foco no se mueve a él y el resto de la
    pantalla sigue operable.
11. **Regla pura.** `getBillingNotice` cubre los vectores de la tabla «Cuándo se muestra» (incluidos
    `daysRemaining` 8 → `null`, 7 → `expiring`, 0 → `expiring`, `activa` con `daysRemaining: null` →
    `null`).
12. **Regla 7 y tema.** Antes de escribir el componente se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`; se usan `Button` (y `Alert` si encaja
    mejor que la franja propia) de `src/components/ui/`; cero colores arbitrarios; legible y prolijo en
    light y dark; foco visible en los dos botones; animación ≤ 200 ms con `motion-reduce`.
13. **Aislamiento.** No hay código de backend nuevo: el aviso lee solo `GET /api/billing/subscription`,
    que toma el `tenantId` del token y ya tiene su test de aislamiento (HU-BILL-08 CA 20: el principal
    de A no ve nada de B). El frontend no envía `tenantId` en ninguna parte.
14. **Calidad.** `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
    `pnpm --filter @sofiapp/web test` en verde. (`pnpm --filter @sofiapp/api typecheck`/`test` sin
    cambios, deben seguir en verde.)

## Fuera

- Paywall, bloqueo o `requireActiveTenant` (plan 04 §1).
- Avisos por correo, WhatsApp o notificación persistente (HU-NOTIF-01): solo la franja en la UI.
- Cambiar `/subscription`, `usePurchaseUrl` o el modal de compra (HU-BILL-08); exponer el estado del
  tenant (`prueba`) en la API.
- Avisos para no principales («pídele al responsable de la cuenta…»).
- Recordar el descarte entre pestañas o dispositivos (sería estado de servidor).

## Tasks (ejecutar con /sdd-implement)

- [x] Regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`
      **antes** de escribir el componente; aplicar sus criterios.
- [x] `apps/frontend/src/features/billing/lib/billing-notice.ts` (NUEVO):
      `BILLING_NOTICE_THRESHOLD_DAYS = 7`;
      `type BillingNoticeKind = 'no-plan' | 'expired' | 'expiring'`;
      `interface BillingNotice { kind; planName: string | null; validUntil: string | null; daysRemaining: number | null }`;
      `getBillingNotice(sub: ISubscription | undefined): BillingNotice | null` (pura, tipo de retorno
      explícito); `isBillingRoute(pathname: string): boolean` (`/settings/billing` y subrutas);
      `dismissKey(userId, kind)` y helpers `readDismissed()`/`writeDismissed()` con `try/catch` sobre
      `sessionStorage`.
- [x] `billing-notice.test.ts` (NUEVO): vectores de CA 11 e `isBillingRoute`.
- [x] `features/billing/hooks/useBilling.ts` (TOCAR): `useSubscription(options?: { enabled?: boolean })`
      que pasa `enabled` a `useQuery` (por defecto `true`; los usos actuales no cambian).
- [x] `features/billing/components/BillingNoticeBanner.tsx` (NUEVO): lee `useAuthStore`, calcula
      `enabled = rol === 'admin' && esPrincipal === true`, `useSubscription({ enabled })`,
      `useLocation()` para ocultarse en rutas de facturación, `getBillingNotice`, el descarte por
      `sessionStorage` y pinta la franja (textos de la tabla; `daysRemainingText`/`formatDate` de
      `lib/format.ts`), «Ver planes» (`Link` a `/settings/billing?plans=open`) y «Ocultar aviso».
- [x] `components/layout/AppLayout.tsx` (TOCAR): montar `<BillingNoticeBanner />` dentro de
      `SidebarInset`, antes de `<main>`.
- [x] `features/billing/components/BillingNoticeBanner.test.tsx` (NUEVO): CA 1–10 con
      `MemoryRouter`, `QueryClientProvider` y el `apiClient` mockeado (CA 5: cero llamadas a
      `/billing/subscription`; CA 6: ruta `/settings/billing` con `BillingPage` y sus mocks de
      HU-BILL-08, se ve el `dialog` del paso 1; limpiar `sessionStorage` en `beforeEach`).
- [x] `apps/frontend/CLAUDE.md` (TOCAR, una línea en «App Shell»): el aviso de facturación vive en
      `AppLayout`, solo para el principal, descartable por pestaña.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
      `pnpm --filter @sofiapp/web test` en verde; `pnpm --filter @sofiapp/api typecheck` sigue en verde.
- [x] Sin Playwright: Johan verifica en el navegador (light y dark, móvil y escritorio, los tres casos).
