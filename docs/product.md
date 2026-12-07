# Especificaciones Generales — SofiApp

> Documento maestro de producto. Describe **qué** es SofiApp, su alcance, roles, módulos y
> fases. Es la referencia general del proyecto. Las decisiones técnicas viven en
> `architecture.md`, `data-model.md` y `multi-tenancy.md`.

## 1. Visión

SofiApp es un **CRM SaaS multi-inquilino** que cualquier **entidad comercial** puede alquilar
para captar prospectos, conversar con ellos de forma automatizada con IA a través de canales de
mensajería (WhatsApp, Instagram, Facebook Messenger), y cerrarlos en venta. Opera como
**proveedor de tecnología (Tech Provider)** frente a Meta: cada empresa conecta su propia cuenta de
WhatsApp Business API, y le paga su consumo directamente a Meta (ver ADR 0010).

**Generalización clave:** SofiApp NO está atado al nicho Pre-ICFES. El dominio se modela de
forma genérica (prospectos, productos/servicios, estados comerciales). Los datos específicos de
un vertical (p. ej. "colegio" o "grado" en un instituto) se capturan como **campos
personalizados por tenant**, no como columnas fijas del esquema.

## 2. Modelo de negocio (multi-tenant SaaS)

- Un único despliegue sirve a múltiples empresas (tenants).
- Aislamiento de datos por discriminador `tenantId` (base compartida, esquema compartido).
- Dominio único (p. ej. `sofiapp.com`). El tenant del usuario se resuelve en el login a partir
  del JWT; **no** hay subdominios por empresa.
- **Pago primero** (ADR 0025, sustituye a la activación 100 % manual del MVP). El alta es así:
  1. El Superadministrador crea la empresa y su **usuario principal**, sin plan.
  2. El usuario principal entra y aterriza en Facturación, con el resto de la app deshabilitado.
  3. Elige su plan y periodo y paga en Wompi (ADR 0021).
  4. El pago aprobado activa la suscripción y se habilita todo: si la empresa aún no conectó
     WhatsApp, la lleva a configurarlo; si ya lo hizo, al inicio.
- **Sin suscripción vigente no se opera.** No hay periodo de gracia ni prueba gratuita. Una empresa
  sin plan o con el plan vencido solo puede pagar: el principal ve Facturación; el resto de sus
  usuarios ve «Tu empresa no tiene un plan activo, contacta a tu administrador». Los mensajes de sus
  clientes se siguen guardando, pero la IA no responde y las campañas no salen.
- La **activación manual** del Superadministrador («Activar o renovar», «Cambiar plan») se conserva
  como salida para transferencias y cortesías, desde el detalle de la empresa, nunca al crearla.

## 3. Roles y permisos

SofiApp distingue **usuarios del panel** (con login) del **cliente final**, que es una entidad
de datos y nunca accede a la plataforma.

| Rol | Función | Accede al panel | Notas |
|---|---|---|---|
| **Superadministrador** | Dueño de la plataforma. Crea empresas (tenants) **sin plan** junto con su usuario principal, las suspende, activa planes a mano como excepción (la empresa paga su plan, ADR 0025), ve métricas globales cross-tenant. | Sí | `User` **global sin `tenantId`**; sus rutas saltan `requireTenant`. |
| **Administrador** | Crea y gestiona Coordinadores y Asesores (alta, edición, contraseña, activar/desactivar, eliminar) y reparte asesores entre coordinadores. A otros Administradores solo si el usuario principal le concede el permiso **gestionar administradores**. El **usuario principal** es el Administrador que crea el superadmin al dar de alta la empresa: nadie de la empresa lo toca, él solo cambia su contraseña con la actual y, si la olvida, solo el superadmin la restablece. | Sí | `rolEmpresa: 'administrador'` (+ `esPrincipal`, `puedeGestionarAdministradores`; `AUTH-05`, ADR 0018). |
| **Coordinador** | Opcional: una empresa puede no tener ninguno. Crea asesores (para su equipo, otro o ninguno) y gestiona a los de **su equipo y a los que no tienen coordinador**; puede moverlos a otro coordinador. | Sí | `rolEmpresa: 'coordinador'`. |
| **Asesor** | Usa todo el panel igual que los demás roles, pero **no entra a Usuarios**. Puede tener coordinador o no. | Sí | `rolEmpresa: 'asesor'`, con `coordinadorId` opcional (su equipo). |
| **Cliente final / Prospecto** | Lead. Interactúa por WhatsApp/IG/Messenger/web. | **No** | Se modela como documento `Cliente`; nunca inicia sesión. |

> **Cambio respecto al backlog original:** el rol *Verificador de Pagos* se **elimina**. No hay
> verificación de comprobantes; marcar a un cliente como pagado es un simple cambio de atributo
> que hace un `admin` (ver §5, Módulo de estados).
>
> **Roles de empresa (`AUTH-04`, ADR 0017):** todo usuario de un tenant sigue siendo `rol: 'admin'`
> para el login; lo que define qué puede hacer es `rolEmpresa` (Administrador > Coordinador > Asesor),
> que reemplaza a los subroles de `AUTH-02` (Director y Gerente → Administrador, Coordinador →
> Coordinador, Secretaria → Asesor). El campo `asesorId` en `Cliente`/conversaciones conserva su
> nombre y referencia al usuario asignado a la conversación.
>
> **Accesos iguales (`AUTH-05`, ADR 0018):** los tres roles ven y hacen lo mismo en bandeja, leads,
> contactos, datos sensibles, reportes, configuración y campañas. La única diferencia es la gestión de
> usuarios. Eliminar un usuario es un borrado lógico: desaparece, libera su puesto del plan y su email,
> y el historial conserva su nombre.

## 4. Captura de datos por IA (alto valor)

El motor de IA (Gemini 1.5 Flash) hace **slot filling** sobre la conversación y separa:

- **Datos declarados** por el prospecto → extracción directa. Core genérico: nombre, rol del
  contacto (decisor/usuario), producto/servicio de interés. Vertical-específicos → campos
  personalizados del tenant.
- **Señales inferidas** por la IA → clasificación:
  - **Nivel de interés** (`frio | tibio | caliente`) para optimizar gasto en campañas.
  - **Objeción principal** (`precio | tiempo | confianza | otra`) para que el asesor cierre con
    el argumento correcto.

## 5. Módulos funcionales (alcance MVP, ya ajustado)

| Módulo | Estado | Descripción |
|---|---|---|
| **INF — Infraestructura y Multi-Tenancy** | MVP | Monorepo, modelo de Tenant, middleware de resolución, esquemas con `tenantId`, deploy, CI/CD. |
| **AUTH — Autenticación y RBAC** | MVP | JWT con alcance de tenant, motor RBAC (`superadmin`/`admin` + roles de empresa Administrador/Coordinador/Asesor — `AUTH-04`), gestión de usuarios internos por empresa (alta, edición, rol, equipos de coordinador, activar/desactivar con revocación inmediata de sesión — `AUTH-03`/`AUTH-04`). |
| **SAAS — Panel Superadmin** | MVP | CRUD de empresas (alta sin plan con usuario principal, ADR 0025), activación manual de planes como excepción, métricas globales cross-tenant. |
| **M01 — Bandeja Omnicanal (Meta)** | MVP | Webhook multi-tenant, Embedded Signup por empresa, envío outbound, normalización IG/FB, UI de bandeja. |
| **M02 — Gestión de prospectos por ESTADOS** | MVP | CRUD tenant-scoped, transición de `estadoComercial`, dashboard de conversión. Etapas configurables por tenant (HU-CRM-03) y **embudo con tablero Kanban y drag&drop** (HU-PIPE-01, ver ADR 0007). |
| **M04 — Motor de IA (Gemini)** | MVP | Slot filling, lead scoring (frío/tibio/caliente), detección de objeción, actualización dinámica, worker BullMQ. |
| **M08 — Catálogo (productos/servicios)** | MVP | CRUD genérico de ítems del catálogo (antes "cursos"), asociación al prospecto. |
| **M07 — Campañas de Remarketing** | Fase 3 — **implementado** (HU-MARK-01) | Segmentación por atributo personalizado, rol y semáforo comercial; encolamiento masivo (BullMQ) con pacing atado al tier y la calidad del número de WhatsApp; wizard de 3 pasos, historial y progreso en vivo. Programación con imagen (HU-MARK-03). Métricas de entrega, apertura, respuesta y conversión por campaña y resumen del período (HU-MARK-04). |
| **M06 — Constructor Visual de Flujos** | **Fase 3 (recomendado)** | Canvas React Flow + runtime server-side. Mayor riesgo técnico; se difiere para no comprometer el MVP. |

> **Nota sobre fases:** la columna "Estado" usa la numeración de fases de §7. "MVP" agrupa las
> Fases 0–2 (INF, AUTH, SAAS, M01, M02, M08, M04); M07 y M06 son post-MVP (Fase 3) y el móvil es
> Fase 4. La numeración es por **dependencia**, no por fecha.

### Módulos eliminados respecto al material original
- **Kanban (M02 original):** se eliminó del MVP y se reemplazó por gestión basada en estados del
  cliente. **Reincorporado en HU-PIPE-01** una vez que el catálogo de etapas por tenant y el cambio
  de etapa ya estaban construidos: el tablero pasó a ser una vista más, no un módulo. Ver
  `docs/adr/0007-tablero-kanban-pipeline.md`.
- **Verificación de Pagos (M03):** eliminado. Solo un atributo `estadoComercial = pagado`.
- **Caché Semántica Redis (M05):** omitida en el MVP (Redis se mantiene solo como broker de colas).

## 6. Estados del prospecto (`estadoComercial`)

Conjunto por defecto, **configurable por tenant** en una fase posterior:

```
nuevo → en_gestion → pago_pendiente → pagado
                  ↘ perdido
```

- `nuevo`: lead recién entrado por cualquier canal.
- `en_gestion`: un `admin` (asesor asignado) en conversación/asesoría.
- `pago_pendiente`: acordada la compra, esperando confirmación.
- `pagado`: cierre ganado (cambio manual de atributo por un `admin`).
- `perdido`: descartado.

Cada transición emite un evento asíncrono para recalcular métricas de conversión.

## 7. Fases sugeridas (Sr. Architect)

> Las estimaciones de cronograma del backlog original quedan **fuera de alcance** (ajustadas por
> el cliente). Se proponen fases por dependencia, no por fecha.

- **Fase 0 — Cimientos:** INF + AUTH + SAAS. Sin esto nada es multi-tenant ni seguro.
- **Fase 1 — Núcleo CRM:** M01 (omnicanal) + M02 (estados) + M08 (catálogo).
- **Fase 2 — Inteligencia:** M04 (IA: slot filling, scoring, objeciones).
- **Fase 3 — Crecimiento:** M07 (campañas, cerrado en HU-MARK-01) y M06 (flujos visuales).
- **Fase 4 — Móvil:** React Native (Expo) para todos los roles de empresa (administrador,
  coordinador y asesor) que atienden la bandeja (ADR 0027; ruta en `docs/plans/07-app-movil.md`).

## 8. Riesgos principales

1. **Fuga de datos cross-tenant** (severidad máxima): mitigado por el repositorio tenant-safe y
   tests de aislamiento obligatorios. Ver `multi-tenancy.md`.
2. **Políticas de Meta** sobre difusiones masivas: una infracción puede suspender la WABA de una
   empresa. Probar con números sandbox; respetar rate limits.
3. **Runtime del constructor de flujos (M06):** el componente más complejo; por eso se difiere a
   Fase 3.
4. **Datos sensibles / menores:** si un tenant maneja datos de menores, aplican obligaciones de
   tratamiento de datos (en Colombia, Ley 1581 de Habeas Data). Pendiente de confirmación del
   cliente; el modelo deja espacio para consentimiento y retención.
