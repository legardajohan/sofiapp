# Textos legales y de soporte — borradores (MOB-22)

> **BORRADORES. NO PUBLICAR.** Estos textos preparan lo que App Store y Google Play exigen
> (`docs/plans/02-movil.md` §4), pero **no son textos legales aprobados**. Antes de publicarlos en la
> landing (`sofiapp.co`, bloque A′ de MOB-22) hay que:
>
> 1. Completar cada `[POR DEFINIR]` con los datos reales de la empresa. Nada de eso se inventa aquí.
> 2. Hacerlos revisar por quien asesore legalmente a SofiApp (Ley 1581 de 2012, Decreto 1377 de 2013
>    y las transferencias internacionales de datos).
> 3. Confirmar que lo que dicen coincide con lo que hace el sistema el día de la publicación.

| Archivo | Se publica en | Variable del backend |
|---|---|---|
| [`politica-privacidad.md`](politica-privacidad.md) | `https://sofiapp.co/privacidad` (propuesta) | `PRIVACY_POLICY_URL` |
| [`soporte.md`](soporte.md) | `https://sofiapp.co/soporte` (propuesta) | `SUPPORT_EMAIL` (el correo) |
| [`eliminar-cuenta.md`](eliminar-cuenta.md) | `https://sofiapp.co/eliminar-cuenta` (ya citada en `02-movil.md` §4) | `ACCOUNT_DELETION_URL` |

Las tres variables las expone `GET /api/app/config`, y la app las muestra en Ajustes. Configurarlas en
producción es parte del bloque A′ y necesita autorización.

## Fuentes de lo que dicen estos textos

Cada afirmación sale del código o de la documentación del repositorio:

| Tema | Fuente |
|---|---|
| Qué datos van a la IA, a quién y para qué | Aviso de la app (`apps/mobile/src/screens/ai-consent-screen.tsx`, versión `AI_DISCLOSURE_VERSION` de `@sofiapp/shared/account`) y `docs/integrations/llm-provider.md` |
| Push (Expo, FCM, APNs) y qué contiene | `docs/integrations/push.md` («Datos personales») |
| Reportes de errores (Sentry) sin datos personales | `apps/mobile/src/observability/` y `docs/integrations/push.md` |
| Cifrado de campos sensibles | `apps/backend/src/utils/field-crypto.util.ts` |
| Borrado de cuenta | MOB-05 (D1) y AUTH-05; `docs/plans/02-movil.md` §7.1 |
| Infraestructura | `docs/architecture.md` y `docs/00-deploy.md` |
