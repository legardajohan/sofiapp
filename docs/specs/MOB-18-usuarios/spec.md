# MOB-18 — Usuarios: panel completo y solicitudes de borrado (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 17 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 8), `apps/mobile/CLAUDE.md`
> (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y `apps/backend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como administrador quiero gestionar los usuarios de mi empresa desde el celular, para dar y quitar
accesos de inmediato.

## Objetivo

Hoy `/users` en el móvil es provisional (`ComingSoon`, MOB-10). Su entrada en «Más» ya está filtrada
por `USER_MANAGEMENT_ROLES` (administrador y coordinador), y tocar la notificación
`account_deletion_request` ya abre `/users`. La web tiene el panel completo en
`apps/frontend/src/features/users/` (axios) sobre estos endpoints, todos con `authorize(['admin'])`,
`requireCurrentSubscription` y el tenant del token:

| Endpoint | Para qué | Quién |
|---|---|---|
| `GET /api/users/manage?activo&rolEmpresa&coordinadorId&q` | Lista de gestión; cada fila trae `acciones` | Administrador; coordinador sobre su equipo y los asesores sin coordinador |
| `GET /api/users/cupo` | Uso de puestos (usuarios y administradores) | Igual |
| `POST /api/users` · `PATCH /api/users/:id` | Crear · editar y cambiar el rol | Igual |
| `PATCH /api/users/:id/estado` | Desactivar o reactivar | Igual |
| `POST /api/users/:id/password` | Restablecer la contraseña | Igual |
| `DELETE /api/users/:id` | Eliminar (borrado lógico) | Igual |
| `GET /api/users/deletion-requests` · `PATCH .../:id/dismiss` | Solicitudes de borrado hechas desde la app | Solo administrador |

Qué puede hacer quien mira sobre cada persona lo calcula el backend (`user.permisos.ts`) y llega en
`acciones { editar, contrasena, estado, eliminar }`. El backend ya:

- cierra todas las sesiones de la persona al desactivarla, eliminarla, cambiarle el rol o
  restablecerle la contraseña (`revokeUserSessions`);
- responde `409 USER_HAS_DEPENDENCIES` con `{ asignadas, flujos, asesores }` cuando hay conversaciones
  o equipo por resolver;
- responde `429 USAGE_LIMIT` con `metric: 'usuarios' | 'administradores'` al llegar al límite. Su
  mensaje habla del plan: el móvil nunca lo muestra (§3).

**El backend no cambia de comportamiento.** Solo compone en su validación los esquemas que pasan a
`@sofiapp/shared`.

MOB-18 lleva el panel al celular: extrae tipos y API a los paquetes compartidos y migra la web sin
cambio visible.

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/users` (subruta nueva).**
  - Pasan ahí el DTO del usuario gestionado (con `acciones`), el del cupo, los filtros de la lista, los
    cuerpos de crear, editar, cambiar el estado, eliminar y restablecer la contraseña, las opciones de
    mover conversaciones y equipo, y el cuerpo del 409 con su código.
  - Los esquemas Zod de los cuerpos se mueven ahí; `user.validation.ts` los compone sin cambiar reglas
    ni mensajes, y los DTOs del backend pasan a ser alias.
  - Los campos legados en español se quedan (regla 8).
- **D2 — API a `@sofiapp/api-client`.**
  - `createUsersApi` (una función por endpoint), `usersKeys` con la raíz `['users']` y
    `createUsersHooks`.
  - La raíz `['users']` es la misma de la web y de `inboxKeys.users`: invalidarla refresca también los
    selectores de personas.
  - Las mutaciones invalidan `['users']` y, si movieron conversaciones, la bandeja.
  - `userDependenciesFromError` lee el 409.
  - **La web se migra** sin cambio visible: `features/users/api.ts` delega con las mismas firmas, y sus
    hooks leen los errores con `isApiError`.
- **D3 — Lógica a `@sofiapp/core` (`users`).**
  - Etiqueta y estado del cupo, sin «plan».
  - Secciones por rol con el principal primero.
  - El texto neutro del límite.
  - La etiqueta del alcance del coordinador.
  - Se reutilizan `creatableRoles`, `canGrantAdminPermission`, `canManageUsers` y
    `COMPANY_ROLE_LABEL`, que ya están en core.
- **D4 — Navegación.**
  - `/users` (lista), `/users/new` y `/users/[id]/edit` (formulario a pantalla completa).
  - Todas con cabecera nativa. El título es «Usuarios» para el administrador y «Mi equipo» para el
    coordinador.
- **D5 — Lista.**
  - **Cabecera:** el cupo; si hay límite, «Usuarios activos: X de Y» y «Administradores: X de Y». Sin
    límite, solo el conteo, sin explicar por qué.
  - **Filtros:** búsqueda por nombre o correo y chips Activos, Inactivos y Todos. El coordinador además
    elige entre «Mi equipo y sin coordinador», «Solo mi equipo» y «Solo sin coordinador».
  - **Agrupación:** secciones por rol (administradores, coordinadores, asesores). Cada fila muestra
    nombre, correo e insignias «Principal» e «Inactivo»; el asesor muestra además su coordinador.
  - **Pantalla:** FlashList y cuatro estados: cargando, error con «Reintentar», vacío y contenido.
- **D6 — Acciones por fila, solo desde `acciones`.**
  - Un botón por fila abre una hoja con las acciones que el backend permite: `editar` → «Editar datos»
    y «Cambiar rol»; `contrasena` → «Restablecer contraseña»; `estado` → «Desactivar» o «Reactivar»;
    `eliminar` → «Eliminar».
  - Si todas son `false` (o no llegan), la fila no tiene botón.
  - En la propia fila solo aparece «Cambiar mi contraseña», que lleva a Ajustes (MOB-10).
  - La app **no** recalcula permisos. El principal queda protegido porque el backend no le da `estado`
    ni `eliminar`.
- **D7 — Hojas y confirmaciones.**
  - **Cambiar rol:** los roles de `creatableRoles` y, para un asesor, su coordinador. Si es un
    coordinador con equipo, el 409 pide en la misma hoja a dónde va el equipo (otro coordinador o
    ninguno) y reintenta. Avisa que se cerrarán sus sesiones.
  - **Restablecer contraseña:** nueva y confirmación, mínimo 8 caracteres. Avisa que se cerrarán sus
    sesiones.
  - **Desactivar y eliminar:** diálogo destructivo con el nombre de la persona y el aviso de que sus
    sesiones se cierran en todos sus dispositivos. Con el 409 pide resolver lo pendiente y reintenta:
    las conversaciones van a otra persona activa o quedan sin asignar; el equipo va a otro coordinador
    o queda sin coordinador.
  - **Reactivar:** directo, sin confirmación (es reversible).
- **D8 — Formulario a pantalla completa.**
  - Campos: nombre, correo, contraseña (solo al crear), rol (`creatableRoles`), coordinador (solo para
    un asesor) y «Puede gestionar administradores» (solo si `canGrantAdminPermission` y el rol es
    administrador).
  - Errores por campo con los mensajes del backend.
  - Al salir con cambios sin guardar pide confirmación (`usePreventRemove`, como la ficha de contacto).
  - Vuelve atrás solo cuando el API confirma.
- **D9 — Solicitudes de borrado (solo administrador).**
  - Una tarjeta al inicio de la lista muestra cada solicitud con nombre, rol y fecha.
  - «Eliminar cuenta» abre el flujo de eliminar de D7, siempre que la persona siga en la lista con
    `acciones.eliminar`; si no, el botón no aparece.
  - «Descartar» pide confirmación.
  - Eliminar a la persona cierra su solicitud en el backend.
- **D10 — Límite, errores y acceso.**
  - `mobileErrorMessage` reconoce el `429 USAGE_LIMIT` de usuarios o administradores y devuelve
    «Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a otra
    persona.» (o el gemelo para administradores). No menciona plan, pago ni ampliar; el resto del 429
    conserva el texto de MOB-08.
  - **Acceso:** `useCanManageUsers` (`canManageUsers`). Sin rol, o ante un 403, se muestra «La gestión
    de usuarios no está disponible para tu rol».
  - El móvil nunca envía `tenantId`.

## Alcance

**Incluye**

- `@sofiapp/shared/users`, `@sofiapp/core` (`users`) y `@sofiapp/api-client` (users), con tests.
- Backend: composición de los esquemas compartidos en `user.validation.ts`, sin cambio de reglas.
- Web migrada sin cambio visible.
- Móvil: lista con cupo, filtros y secciones; hoja de acciones por fila; hojas de rol y contraseña;
  diálogos de desactivar y eliminar con resolución de pendientes; reactivar; formulario de crear y
  editar; solicitudes de borrado; textos neutros del límite.
- Tests RNTL y Maestro `users.yaml`.

**Fuera**

- Cambios de permisos o de la matriz `user.permisos.ts` (la decide el backend).
- La edición del usuario principal desde la app (el backend no la permite a nadie del tenant).
- Auditoría de usuarios, importación masiva e invitaciones por correo.
- Ampliar el cupo o cualquier mención de planes (§3).

## Criterios de aceptación

1. La lista agrupa por rol y marca al principal y a los inactivos. El coordinador ve su equipo y los
   asesores sin coordinador. El asesor no ve Usuarios, ni en «Más» ni por ruta.
2. El cupo se muestra como «Usuarios activos: X de Y» y «Administradores: X de Y», sin mencionar planes
   ni pagos.
3. El administrador crea, edita, cambia el rol, restablece la contraseña, desactiva, reactiva y elimina
   usuarios. Desactivar, eliminar y descartar una solicitud piden confirmación.
4. Las acciones de cada fila son exactamente las que el backend devuelve en `acciones`.
5. El usuario principal no ofrece desactivar ni eliminar.
6. Desactivar, eliminar o cambiar el rol avisa en la app que se cierran las sesiones de esa persona en
   todos sus dispositivos, y el backend las cierra (sus tests de revocación en verde).
7. Con conversaciones asignadas o equipo a cargo, desactivar, eliminar o cambiar el rol pide resolverlos
   y reintenta.
8. Las solicitudes de borrado de cuenta se atienden (eliminar) o descartan desde la app.
9. Al llegar al límite de usuarios o de administradores, el aviso es neutro y no habla del plan. El
   anti-billing del lint del móvil pasa.
10. La web no cambia (build, lint y tests de `UsersPage` sin tocarlos); `shared`, `core` y `api-client`
    tienen tests.
11. Todo queda prolijo en light y dark con los tokens. La lista tiene los cuatro estados.
12. **Aislamiento:** todo opera solo sobre usuarios del tenant del token. `user.isolation`,
    `user.management.isolation`, `user.permisos`, `user.management`, `user.delete` y
    `user.deletion-requests` en verde; `pnpm --filter @sofiapp/api typecheck` en verde.

## Dependencias

- **MOB-10:** «Más» por rol, la notificación de solicitud de borrado y «Cambiar mi contraseña».
- **MOB-05:** solicitudes de borrado de cuenta desde la app.
- **MOB-12:** patrón de edición a pantalla completa. **MOB-17:** `Chips`.
- **Backend existente:** AUTH-03 a AUTH-06 (gestión, roles, principal, permisos y equipos).
