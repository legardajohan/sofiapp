# 02 — App móvil: reglas de App Store y Google Play

> Fase 4 (`docs/product.md` §7): React Native + Expo (`apps/mobile`, `docs/architecture.md`), para
> todos los roles de empresa (ADR 0027, D9). Ruta de specs en `07-app-movil.md`. Este documento fija las restricciones de las tiendas **antes**
> de diseñar la app, para que no se tenga que rehacer el producto. Manda el `CLAUDE.md` raíz.
> Las políticas de Apple y Google cambian a menudo: **re-verificar este documento al abrir la
> Fase 4** y antes de cada envío a revisión. Fecha de la última revisión: 2026-12-27 (MOB-22: checklist de Apple de §4).

## 1. Objetivo y límites

La app es **pública y gratuita** en App Store y Google Play. Los usuarios del tenant inician sesión y
usan el CRM desde el celular. **La suscripción a SofiApp se paga solo en la web** (Wompi,
`docs/plans/01-pasarela.md`). La app no vende nada.

**Fuera:** compras dentro de la app (IAP / Google Play Billing), distribución privada (Custom App de
Apple, Managed Google Play), APK fuera de la tienda y PWA como sustituto.

## 2. Decisiones de base

| # | Decisión |
|---|---|
| M1 | **La facturación vive solo en la web.** Planes, precios, pago, tarjeta suscrita, cobro automático y facturas DIAN existen únicamente en el SPA (`apps/frontend`). La app móvil no los implementa ni los enlaza. |
| M2 | **Cero llamados a pagar dentro de la app (anti-steering).** En la app no aparecen precios, nombres de plan con precio, botones de "pagar", "mejorar plan" o "renovar", enlaces a la página de billing ni textos que remitan a pagar en la web ("renueva en sofiapp.com"). Aplica también a los correos o push que abran la app. |
| M3 | **Acceso no disponible** (empresa no habilitada —sin plan, plan vencido o suspendida: 402 `SUBSCRIPTION_REQUIRED` del ADR 0025—, usuario desactivado o sesión revocada) → mensaje neutro: *"Tu acceso no está disponible. Contacta al administrador de tu empresa."* Sin enlace, sin precio, sin URL de pago y sin el texto del servidor (ADR 0027 D7). |
| M4 | **Base de la exención.** *(MOB-22, 2026-12-27: el enfoque se mantiene; la lectura textual de 3.1.1 y 3.1.3 se re-verifica el día del envío, `docs/store/ios.md` §7.3.)* SofiApp es una herramienta de trabajo vendida a negocios fuera de la app. Apple: 3.1.3(c) *Enterprise Services* y 3.1.3(f) *Free stand-alone apps* (complemento gratuito de una herramienta web paga, sin compras ni llamados a comprar). Google Play: app de solo consumo de un servicio adquirido fuera, sin flujo de compra ni steering. Ver §3. |
| M5 | **Sin registro de empresas en la app.** Los tenants los crea el superadmin (HU-SAAS-01) o el alta web. La app solo tiene **login**: no permite crear una empresa ni una cuenta que lleve a un plan pago. |
| M6 | **Cuentas de desarrollador como organización**, a nombre de la empresa (NIT), con número **D-U-N-S** (gratuito). Apple Developer Program: USD 99/año. Google Play Console: USD 25 una vez. Como organización, Google no exige la prueba cerrada de 12 testers × 14 días. |
| M7 | **El backend ya lo soporta.** La API es la misma del SPA. Las rutas de billing están exentas del bloqueo por pago (ADR 0025 §3), pero **el cliente móvil no las consume**. |

## 3. ¿Puede comprar una persona natural o el dueño de un negocio?

**Sí.** La exención no depende de que el comprador sea una persona jurídica. Depende de dos cosas:

1. **La app no vende nada ni invita a comprar** (M1–M3). Este es el requisito determinante
   (Apple 3.1.3(f), y el criterio equivalente de Google).
2. **El producto es una herramienta de negocio**, no contenido de consumo personal. Un comerciante
   persona natural, o el dueño de un negocio con RUT, que contrata un CRM para atender a sus clientes
   es un **cliente de negocio**.

Lo que **sí** obligaría a usar el cobro de las tiendas es vender o promocionar el plan **dentro** de
la app, o venderlo como producto de consumo individual ("plan personal"). Por eso:

- Los textos comerciales, la web de ventas y los términos hablan de *empresas y negocios*, también
  cuando quien paga es una persona natural con RUT.
- El perfil fiscal acepta NIT y CC (HU-BILL-02). Eso no cambia nada en la app.
- **`/settings/billing` (HU-BILL-02) es solo web.** Ninguna pantalla, componente ni llamada de
  `/api/billing/*` se importa en `apps/mobile` (hoy la app no existe): es la regla M1–M3 aplicada.

## 4. Requisitos de revisión (checklist por tienda)

### Ambas tiendas
- [ ] **Cuenta demo para el revisor** (usuario y contraseña de un tenant de prueba con datos ficticios), activa durante toda la revisión. *MOB-22: seed `seed:review` y procedimiento en `docs/store/ios.md` §7.1; falta crear la empresa en producción (bloque A′).*
- [x] **Notas para el revisor:** "CRM B2B. Las empresas contratan SofiApp por fuera de la app; la app no ofrece compras. Acceso con credenciales que entrega el administrador de la empresa." *Redactadas en inglés en `docs/store/ios.md` §7.2 (MOB-22).*
- [ ] **Política de privacidad pública** (URL estable), coherente con la de Habeas Data de BILL-02. *MOB-22: borrador en `docs/legal/politica-privacidad.md`, sin publicar; faltan los datos de la empresa y la revisión legal.*
- [x] **Borrado de cuenta**: se solicita desde la app (Ajustes → Eliminar cuenta) y se explica en la URL pública `https://sofiapp.co/eliminar-cuenta` de la landing. Lo resuelve un administrador de la empresa con el borrado de AUTH-05; la empresa conserva sus conversaciones y contactos. El usuario principal no se borra así (AUTH-05). MOB-05; texto de la página en `docs/legal/eliminar-cuenta.md` (MOB-22), falta publicarla en la landing.
- [ ] **Divulgación del uso de IA**: los mensajes de los contactos se procesan con un proveedor de IA externo (`ILlmProvider`, Gemini). Se declara en la política y en la app. *En la app: hecho en MOB-05 (aviso antes de la primera bandeja). La política en borrador ya declara a Gemini (MOB-22); falta publicarla.*
- [ ] **Permisos con justificación** solo cuando se usen: notificaciones, micrófono (notas de voz), cámara y galería (adjuntos). Nada de permisos "por si acaso". *iOS (MOB-22): micrófono, cámara y fotos con su motivo; se quitaron el texto de Face ID y el audio en segundo plano, que no se usan. Comprobado en el binario Release de EAS (2026-12-27): sin `NSLocalNetworkUsageDescription` ni modos en segundo plano. Android: MOB-09.*
- [ ] **Soporte**: una URL y un correo de contacto visibles en la ficha. *MOB-22: borrador en `docs/legal/soporte.md`; falta el correo real.*

### Apple App Store
- [ ] **App Privacy** (etiquetas de privacidad) y **privacy manifest** (`PrivacyInfo.xcprivacy`; Expo lo genera, hay que revisar los SDK de terceros). *MOB-22: manifiesto declarado en `app.config.ts` e inventario de SDK en `docs/store/ios.md` §4.2; respuestas de App Privacy preparadas en §4.1. Falta el privacy report del primer archive.*
- [x] **5.1.2 — datos personales a una IA de terceros**: aviso explícito y consentimiento antes de enviar datos al proveedor de IA. MOB-05 (`ai_consents`, con fecha y versión del texto).
- [x] **4.2 — funcionalidad mínima**: app nativa real (React Native), no una web envuelta. *(2026-12-27)*
- [x] **4.8 — Sign in with Apple**: solo es obligatorio si se agrega login con Google, Facebook u otro tercero. Con email y contraseña propios no aplica. *(2026-12-27: no aplica.)*
- [x] **Cifrado (exportación)**: `ITSAppUsesNonExemptEncryption = NO`, solo cifrado del sistema (MOB-22, `docs/store/ios.md` §5).
- [x] **2.5.4 — modos en segundo plano**: ninguno declarado sin uso; se quitó el audio en segundo plano (MOB-22).
- [x] **Requisito de SDK**: Xcode 26 o superior desde el 2026-04-28; EAS compiló con Xcode 27.1 (MOB-21). Re-verificar al enviar.
- [ ] **TestFlight y envío**: bloque B de MOB-22 (cuenta de Apple Developer, APNs, build firmado), paso a paso en `docs/store/ios.md` §9.
- [ ] **Actualizaciones OTA (`expo-updates`)**: permitidas solo para JS y assets que no cambien el propósito de la app ni agreguen funciones que eviten la revisión (incluido billing).

### Google Play
- [ ] Formulario **Data Safety** coherente con la política de privacidad.
- [ ] **Target API level** vigente que exige Play en el momento de publicar.
- [ ] **Contenido generado por IA**: un mecanismo para reportar contenido ofensivo generado por la IA.
- [ ] **Declaraciones de permisos sensibles** si se usan (por ejemplo, el servicio en primer plano para llamadas o audio).

## 5. Impacto en el desarrollo (reglas para el código móvil)

1. **Nada de billing en `apps/mobile`**: ni pantallas, ni hooks, ni llamadas a `/api/billing/*`. Se
   comprueba con lint o grep en CI (prohibido `billing`, `wompi`, `precio`, `plan` con monto en `apps/mobile/src`).
2. **Los componentes compartidos** (`packages/shared`) no traen textos de precios o pagos al bundle móvil.
3. **Errores de acceso** (empresa suspendida, usuario desactivado, sesión revocada) se mapean al
   mensaje neutro de M3, también el 402 `SUBSCRIPTION_REQUIRED` (sin plan o plan vencido), sin mostrar
   su texto. El backend no debe incluir URLs de pago en los mensajes de error que consume el móvil.
4. **Las notificaciones push** que abren la app no hablan de pagos ni de renovación. Los avisos de
   cobro, si algún día existen, van por correo o por la web.
5. **Los deep links** de la app no apuntan a rutas de billing del SPA.

## 6. Distribución

- **Pública** en App Store y Google Play, a nombre de la empresa como desarrollador (M6).
- **Pruebas internas:** TestFlight (iOS) y la pista de prueba interna de Play (Android), solo para QA.
  Las builds de TestFlight caducan a los 90 días.
- **Descartado:** APK desde la web (no sirve en iOS y genera advertencias y pérdida de
  actualizaciones en Android). También el programa Enterprise de Apple, que es solo para empleados
  propios y no para clientes.

## 7. Preguntas abiertas (resolver al abrir la Fase 4)

1. ~~¿Qué pasa con los datos al borrar una cuenta desde la app (usuario asesor frente a usuario principal)?~~
   Resuelta en MOB-05 (D1, 2026-12-10): la app crea una solicitud que un administrador resuelve con el
   borrado lógico de AUTH-05. Se borran el acceso, el nombre y el email; las conversaciones, leads y
   notas se quedan en la empresa. El usuario principal no se borra así: escribe a SofiApp.
2. ~~¿La app móvil incluye funciones de administración del tenant (usuarios, ajustes) o solo la bandeja y los leads?~~
   Resuelta por ADR 0027 (D9): la usan todos los roles de empresa; la administración del tenant
   queda en la web (`07-app-movil.md` §1).
3. ¿Qué nombre comercial y qué categoría lleva la app en las tiendas (sugerido: *Negocios / Productividad*)?
4. ¿Cuándo se tramita el D-U-N-S? Conviene iniciarlo con anticipación porque puede tardar días o semanas.
