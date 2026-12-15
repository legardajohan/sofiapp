# MOB-18 — Plan técnico

> El CÓMO de `spec.md`. La ejecución va en `tasks.md`.

## Archivos a crear / tocar

### Paquetes compartidos

- `packages/shared/src/users/users.schemas.ts` + `index.ts`; `exports["./users"]` en
  `packages/shared/package.json`.
- `packages/core/src/users.ts` + `users.test.ts`; exportar desde `packages/core/src/index.ts`.
- `packages/api-client/src/users.api.ts`, `users.keys.ts`, `users.hooks.ts`, `users.test.ts`;
  exportar desde `packages/api-client/src/index.ts`.

### Backend (sin cambio de reglas)

- `apps/backend/src/features/users/user.validation.ts`: los esquemas de los cuerpos salen de
  `@sofiapp/shared/users`; `params` y `query` se quedan.
- `apps/backend/src/features/users/user.types.ts`: `CreateUserDTO`, `UpdateUserDTO`, `SetUserEstadoDTO`,
  `DeleteUserDTO`, `MoverConversaciones`, `MoverEquipo`, `IAccionesUsuario` e `ICupoUsuarios` pasan a
  ser alias de los compartidos.

### Web (sin cambio visible)

- `apps/frontend/src/api/inbox-client.ts`: `export const usersApi = createUsersApi(webTransport)`.
- `apps/frontend/src/features/users/api.ts`: cada función delega en `usersApi` con su firma actual
  (los tests de `UsersPage` mockean `../api.js` y no cambian). `fetchTenantUsers*` siguen con `inboxApi`.
- `apps/frontend/src/features/users/types.ts`: reexporta de `@sofiapp/shared/users` con sus nombres.
- `apps/frontend/src/features/users/hooks/useManageUsers.ts`: claves de `usersKeys`; `motivoError` y
  `dependenciasDe` con `isApiError`, `apiErrorMessage` y `userDependenciesFromError`.

### Móvil

- `apps/mobile/src/lib/api.ts`: `usersApi`.
- `apps/mobile/src/lib/errors.ts`: el 429 de puestos usa `seatLimitMessage`.
- `apps/mobile/src/users/`:
  - `hooks.ts`: `usersHooks`, `useCanManageUsers` y los destinos de reasignación con
    `inboxHooks.useTenantUsers`.
  - `users-screen.tsx`: cabecera con el cupo, filtros, secciones con FlashList y cuatro estados.
  - `seat-usage.tsx`, `user-row.tsx` y `users-filters.tsx`.
  - `user-actions-sheet.tsx`: las opciones salen de `acciones`.
  - `role-sheet.tsx` (con la resolución del equipo) y `password-sheet.tsx`.
  - `retire-dialog.tsx`: desactivar y eliminar, con conversaciones y equipo; `team-resolution.tsx` y
    `conversations-resolution.tsx`.
  - `deletion-requests.tsx`.
  - `form/user-form-screen.tsx` (crear y editar).
  - `__fakes__/user-fixtures.ts` y `users.test.tsx`.
- Rutas: borrar `app/(app)/users.tsx`; crear `app/(app)/users/index.tsx`, `users/new.tsx` y
  `users/[id]/edit.tsx`; sus `Stack.Screen` en `app/(app)/_layout.tsx`; parchear los tipos de rutas
  (`.expo/types/router.d.ts`, no se versiona).
- `apps/mobile/.maestro/users.yaml`.

### Docs

- `apps/mobile/CLAUDE.md`: estado, sección «Usuarios (MOB-18)» y Maestro.
- `docs/plans/07-app-movil.md`: «Lo que decidió la spec» de MOB-18.

## Contratos

### `@sofiapp/shared/users`

```ts
export const USER_HAS_DEPENDENCIES_CODE = 'USER_HAS_DEPENDENCIES';
export type UserStateFilter = 'true' | 'false' | 'todos';

export interface UserActionsDTO { editar: boolean; contrasena: boolean; estado: boolean; eliminar: boolean }

export interface ManagedUserDTO {
  id: string; tenantId: string | null; nombre: string; email: string; rol: UserRole;
  rolEmpresa?: CompanyRole; coordinadorId: string | null; activo: boolean; esPrincipal: boolean;
  puedeGestionarAdministradores: boolean; createdAt?: string;
  /** Only in management reads: what the viewer may do. Computed by the backend. */
  acciones?: UserActionsDTO;
}

export interface SeatMetricDTO { usado: number; limite: number | null }
export interface SeatUsageDTO { usuarios: SeatMetricDTO; administradores: SeatMetricDTO }

export interface ManageUsersFilters {
  activo: UserStateFilter; rolEmpresa?: CompanyRole; coordinadorId?: string; q?: string;
}

// Zod (moved from user.validation.ts, same rules and messages):
export const moveTeamSchema;            // { accion: 'reasignar', coordinadorDestinoId } | { accion: 'liberar' }
export const moveConversationsSchema;   // { accion: 'reasignar', destinoId } | { accion: 'desasignar' }
export const createUserBodySchema;      // nombre, email, password, rolEmpresa, coordinadorId?, puedeGestionarAdministradores?
export const updateUserBodySchema;      // all optional + equipo?
export const setUserStateBodySchema;    // activo, conversaciones?, equipo?
export const deleteUserBodySchema;      // conversaciones?, equipo?
export const resetUserPasswordBodySchema; // password (min 8)
export type CreateUserBody = z.infer<typeof createUserBodySchema>; // and the others

export interface UserDependenciesDTO {
  code: typeof USER_HAS_DEPENDENCIES_CODE; asignadas: number; flujos: number; asesores: number; message: string;
}
```

`IDeletionRequest` e `IDeletionRequestListItem` siguen en `@sofiapp/shared/account`.

### `@sofiapp/core` (`users`)

- `seatLabel(label, metric)`: «Usuarios activos: 3 de 5»; sin límite, «Usuarios activos: 3».
- `isSeatFull(metric)`.
- `userSectionsByRole(users)`: secciones Administradores, Coordinadores y Asesores, con el principal
  primero y luego por nombre.
- `SEAT_LIMIT_MESSAGE` y `seatLimitMessage(metric: 'usuarios' | 'administradores')`.
- `COORDINATOR_SCOPE_OPTIONS`: «Mi equipo y sin coordinador», «Solo mi equipo», «Solo sin
  coordinador», con su valor de `coordinadorId`.
- `retireNeeds(dependencies)`: qué hay que resolver (conversaciones, equipo).

### `@sofiapp/api-client`

```ts
export interface UsersApi {
  manage(filters: ManageUsersFilters): Promise<ManagedUserDTO[]>;   // GET /users/manage
  seatUsage(): Promise<SeatUsageDTO>;                               // GET /users/cupo
  create(body: CreateUserBody): Promise<ManagedUserDTO>;            // POST /users
  update(id: string, body: UpdateUserBody): Promise<ManagedUserDTO>; // PATCH /users/:id
  setState(id: string, body: SetUserStateBody): Promise<ManagedUserDTO>; // PATCH /users/:id/estado
  resetPassword(id: string, password: string): Promise<void>;       // POST /users/:id/password
  remove(id: string, body: DeleteUserBody): Promise<ManagedUserDTO>; // DELETE /users/:id (body)
  deletionRequests(): Promise<IDeletionRequestListItem[]>;          // GET /users/deletion-requests
  dismissDeletionRequest(id: string): Promise<IDeletionRequest>;    // PATCH .../:id/dismiss
}
export const usersKeys = {
  root: ['users'],
  manage: (f) => ['users', 'manage', f],
  seats: ['users', 'cupo'],
  deletionRequests: ['users', 'deletion-requests'],
};
export function userDependenciesFromError(error: unknown): UserDependenciesDTO | null;
export function createUsersHooks(api: UsersApi): UsersHooks; // useManage, useSeatUsage, useDeletionRequests,
// useCreate, useUpdate, useSetState, useResetPassword, useRemove, useDismissDeletionRequest
```

Las claves coinciden con las que usa hoy la web: la migración no cambia ninguna caché.

### Endpoints (sin cambios)

| Método y ruta | Middlewares |
|---|---|
| `GET /api/users/manage`, `GET /cupo`, `POST /`, `GET\|PATCH\|DELETE /:id`, `PATCH /:id/estado`, `POST /:id/password` | `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) → authorizeRolEmpresa(ROLES_GESTION_USUARIOS) → validate → asyncHandler` |
| `GET /deletion-requests`, `PATCH /deletion-requests/:id/dismiss` | igual, con `authorizeRolEmpresa(['administrador'])` |

## Notas

- **Acciones:** la hoja de acciones es una función pura de `acciones` y de si la fila es la propia;
  se prueba con las combinaciones posibles.
- **409 en dos pasos:** primero se intenta sin resolución; si vuelve `USER_HAS_DEPENDENCIES`, el mismo
  diálogo muestra las secciones que hacen falta según `asignadas > 0` y `asesores > 0`. Si `flujos > 0`,
  avisa que hay flujos que lo nombran, como la web. El reintento manda `conversaciones` y `equipo`.
- **Destinos:**
  - Las conversaciones pueden ir a cualquier usuario activo menos el que se retira
    (`inboxHooks.useTenantUsers()`).
  - El equipo puede ir a los coordinadores activos menos él.
- **Coordinador:** el backend ya recorta la lista. Los chips de alcance mandan `coordinadorId` (el id
  propio o `ninguno`).
- **Formulario:** se siembra una vez desde la fila cacheada (no hay `GET /:id` obligatorio); al guardar
  con éxito invalida `['users']` y vuelve atrás.
- **Límite:** `error.code === 'USAGE_LIMIT'` y `error.data.metric` en `usuarios` o `administradores`
  devuelve `seatLimitMessage`; con otro `metric`, el texto de MOB-08. Las palabras del aviso no chocan
  con el anti-billing.
- **Sin dinero:** ninguna pantalla dice plan, precio ni ampliar. El cupo se titula «Usuarios activos»,
  no «Uso del plan».

## Verificación

- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test`.
- `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de la web.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (anti-billing y tokens).
- Manual en dev build: crear, cambiar rol, desactivar con conversaciones, eliminar y descartar una
  solicitud; la sesión del otro teléfono se cierra; light y dark.
