# Architecture Decision Records (ADR)

Registro de decisiones de arquitectura de SofiApp. Cada ADR captura el **contexto**, la
**decisión** y sus **consecuencias**. Una decisión nueva que reemplace a otra crea un ADR nuevo que
marca al anterior como *Reemplazado*.

| # | Título | Estado |
|---|---|---|
| [0001](0001-shared-schema-tenant.md) | Multi-tenancy: shared database / shared schema con `tenantId` | Aceptada |
| [0002](0002-auth-token-transport.md) | Transporte del token de sesión (cookie httpOnly + CSRF) | Aceptada |
| [0003](0003-login-tenant-resolution.md) | Resolución del tenant en el login | Aceptada |
| [0004](0004-realtime-socketio-redis.md) | Transporte de tiempo real (Socket.IO + puente Redis pub/sub) | Aceptada |
| [0005](0005-decimal-money.md) | Dinero con precisión decimal (Decimal128 + decimal.js) | Aceptada |
| [0006](0006-subrol-datos-sensibles.md) | El `subrol` gobierna el acceso a los datos sensibles del contacto | Reemplazado por 0017 |
| [0007](0007-tablero-kanban-pipeline.md) | El embudo vuelve a tener tablero Kanban con drag & drop | Aceptada |
| [0008](0008-almacenamiento-de-media.md) | Almacenamiento de media de conversación tras un puerto con dos adaptadores | Aceptada |
| [0009](0009-transcodificacion-de-audio.md) | Transcodificación de notas de voz con ffmpeg en el backend | Aceptada |
| [0010](0010-modelo-tech-provider.md) | SofiApp opera como Tech Provider frente a Meta, por ahora | Aceptada |
| [0011](0011-reportes-por-subrol.md) | Los reportes de productividad del equipo se restringen por `subrol` | Reemplazado por 0017 |
| [0012](0012-tema-por-conversacion.md) | El tema de cada conversación lo clasifica la IA contra los productos de la KB | Aceptada |
| [0013](0013-pdf-pendientes-sincrono-pdfkit.md) | El PDF de pendientes se genera en el proceso web, síncrono, con pdfkit | Aceptada |
| [0014](0014-ventanas-horarias-de-envio.md) | Ventanas horarias de envío: control único en `sendOutbound` y comportamiento fijo por categoría | Aceptada |
| [0015](0015-catalogo-campos-contacto.md) | Catálogo de campos del contacto y validación de flujos en tres niveles | Aceptada |
| [0016](0016-gestion-usuarios-y-revocacion.md) | Gestión de usuarios por subrol y revocación de sesiones | Aceptada (§1 reemplazada por 0017) |
| [0017](0017-roles-de-empresa.md) | Roles de empresa: Administrador, Coordinador y Asesor | Aceptada (gates y alcance del coordinador reemplazados por 0018) |
| [0018](0018-usuario-principal-y-accesos-iguales.md) | Usuario principal, jerarquía de gestión y accesos iguales | Aceptada |
| [0019](0019-destinos-por-rol.md) | Destinos por rol: grupo de usuarios y resolvedor único | Aceptada |
| [0020](0020-recordatorios-por-barrido.md) | Recordatorios del Organizador: estado derivado en la nota y barrido del worker | Aceptada |
| [0021](0021-modelo-de-cobro-wompi.md) | Modelo de cobro y proveedor de pagos (Wompi) | Aceptada |
| [0022](0022-tenant-por-referencia-wompi.md) | Tenant resuelto por referencia en el webhook de Wompi | Aceptada |
| [0023](0023-periodo-mensual.md) | Periodo de cobro mensual (enmienda D5 de ADR 0021) | Aceptada |
| [0024](0024-catalogo-por-niveles-cambio-de-plan-y-aceptaciones.md) | Catálogo por niveles (`tier`/`featured`), cambio de plan y aceptaciones reducidas (enmienda aceptaciones de ADR 0021, precisa ADR 0023) | Aceptada |
| [0025](0025-pago-primero-y-bloqueo-por-falta-de-pago.md) | Pago primero: alta sin plan, tenant habilitado por suscripción vigente y bloqueo (402) en API, worker y UI (enmienda decisión 6 de ADR 0021) | Aceptada |
| [0026](0026-cobro-automatico-con-fuente-de-pago.md) | Cobro automático con fuente de pago de Wompi: tokenización por Widget, aceptaciones, renovación y fallo (precisa ADR 0024 y D10 del plan 01; amplía las exentas de ADR 0025) | Aceptada |
| [0027](0027-estrategia-movil.md) | Estrategia móvil: Expo, lógica compartida sin interfaz y reglas de `apps/mobile` | Aceptada |

## Convención

- Nombre de archivo: `NNNN-slug-corto.md` (numeración incremental).
- Estados: `Propuesta` · `Aceptada` · `Reemplazado por NNNN` · `Descartada`.
- Plantilla: **Estado** · **Fecha** · **Contexto** · **Decisión** · **Alternativas** ·
  **Consecuencias**.
