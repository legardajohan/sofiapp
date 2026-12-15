# MOB-18 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-18-usuarios` en la rama
> `feat/MOB-18` (sale de `mobile`; el PR va hacia `mobile`).

## Implementación

### 1. Paquetes compartidos y backend

- [x] `@sofiapp/shared/users`: DTOs, filtros, esquemas Zod de los cuerpos, cuerpo del 409 y su código
      (D1); export `./users` en `package.json`.
- [x] Backend: `user.validation.ts` compone los esquemas compartidos y `user.types.ts` usa alias, sin
      cambiar reglas ni mensajes.
- [x] `@sofiapp/core/users`: cupo, secciones por rol, texto del límite, alcance del coordinador y
      `retireNeeds` (D3).
- [x] `@sofiapp/api-client`: `createUsersApi`, `usersKeys`, `createUsersHooks` y
      `userDependenciesFromError` (D2).

### 2. Web (sin cambio visible)

- [x] `usersApi` en `src/api/inbox-client.ts`; `features/users/api.ts` delega con las mismas firmas.
- [x] `features/users/types.ts` reexporta de `@sofiapp/shared/users`.
- [x] `useManageUsers.ts` con `usersKeys` e `isApiError`.
- [x] Los tests de `UsersPage` pasan sin tocar sus casos. Solo cambió el fixture del 409, que ahora es un
      `ApiError` (`createApiError`) en vez de un `AxiosError`, porque la llamada ya no va por axios.

### 3. Móvil

- [x] Invocar las skills de la §2 de `apps/mobile/CLAUDE.md` antes de escribir componentes.
- [x] `src/lib/api.ts` (`usersApi`) y `src/lib/errors.ts` (límite de puestos con texto neutro, D10).
- [x] `src/users/hooks.ts`: `usersHooks`, `useCanManageUsers` y destinos.
- [x] Rutas: `users.tsx` → `users/{index,new}.tsx` y `users/[id]/edit.tsx`, con sus `Stack.Screen`.
- [x] Lista (D5): cupo, búsqueda, chips de estado y alcance del coordinador, secciones por rol,
      insignias, cuatro estados.
- [x] Hoja de acciones (D6) solo desde `acciones`; la propia fila solo con «Cambiar mi contraseña».
- [x] Hojas de rol y contraseña; diálogos de desactivar y eliminar con resolución del 409; reactivar
      (D7).
- [x] Formulario a pantalla completa de crear y editar, con confirmación al salir con cambios (D8).
- [x] Solicitudes de borrado: eliminar y descartar (D9).
- [x] Revisar §3: ningún texto de plan, pago ni ampliar.

## Tests

### Backend

- [x] Sin cambios de lógica: `user.isolation`, `user.management.isolation`, `user.permisos`,
      `user.management`, `user.delete`, `user.deletion-requests` y `user.principal` en verde (incluye
      la revocación de sesiones al desactivar, eliminar y cambiar el rol).

### Paquetes

- [x] `shared`: los esquemas aceptan y rechazan lo mismo que antes (casos del backend).
- [x] `core`: etiquetas del cupo con y sin límite, secciones con el principal primero, texto del límite
      sin «plan», `retireNeeds`.
- [x] `api-client`: ruta, método y cuerpo de cada llamada (incluido el `DELETE` con cuerpo), claves y
      `userDependenciesFromError`.

### Móvil (RNTL)

- [x] La hoja de acciones muestra exactamente lo de `acciones`: todas, ninguna y una mezcla.
- [x] El principal no ofrece desactivar ni eliminar.
- [x] Visibilidad: el asesor no ve Usuarios en «Más»; un 403 muestra el mensaje; el coordinador ve
      «Mi equipo» y sus chips de alcance.
- [x] El cupo dice «Usuarios activos: X de Y» y no contiene «plan».
- [x] Crear con el 429 de usuarios muestra el texto neutro.
- [x] Desactivar: confirmación con el aviso de sesiones; 409 → elegir destino → reintento con
      `conversaciones` y `equipo`.
- [x] Eliminar y reactivar; cambiar rol de un coordinador con equipo; restablecer contraseña.
- [x] Formulario: crear y editar, errores por campo, confirmación al salir con cambios.
- [x] Solicitudes: eliminar y descartar con confirmación.

### E2E

- [x] Maestro `users.yaml` escrito: Más → Usuarios → crear un asesor → cambiar su rol → desactivarlo →
      reactivarlo. **Pendiente correrlo** contra un dev build (manual, fuera del CI).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests de la web.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (incluye anti-billing y tokens).
- [x] Checklist PR de `docs/multi-tenancy.md` §9 (sin endpoints nuevos: confirmar que el móvil no manda
      `tenantId` y que la validación compuesta es la misma).
- [ ] Prueba manual en dev build: sesión cerrada en el otro teléfono al desactivar; light y dark.
      **Pendiente** (requiere dev build y dos teléfonos).
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

- Los 12 criterios de `spec.md` se cumplen y cada uno tiene un test o un paso de verificación.
- La web se comporta igual que antes.
- `spec.md` pasa a `**Estado:** implementado`.
