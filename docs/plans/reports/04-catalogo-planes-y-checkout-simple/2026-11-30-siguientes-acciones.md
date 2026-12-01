# Plan 04 — Siguientes acciones y prueba en sandbox de Wompi

> Fecha: 2026-11-30 · Plan: `docs/plans/04-catalogo-planes-y-checkout-simple.md` · Informe de la
> cadena: `2026-11-30-specs-0-5.md` (en esta misma carpeta).

## 1. Estado de la fusión

| Rama | Estado en `develop` |
|---|---|
| `docs/ADR-0024` | Fusionada (`8a3896b`) |
| `feat/HU-SAAS-04` | Fusionada (`5bb4d7a`) |
| `feat/DSN-05` | Fusionada (`a098e14`) |
| `feat/HU-SAAS-05` | Fusionada (`fa57c38`) |
| `feat/HU-BILL-08` | **Pendiente.** Johan decidió fusionarla y probar Wompi después. |
| `feat/HU-BILL-09` | **Pendiente.** Va después de HU-BILL-08. |

En `develop` con las cuatro primeras pasan `typecheck` del api, `build` y `lint` del web.

Para fusionar las dos que faltan, desde `develop` y en este orden:

```
git merge --no-ff feat/HU-BILL-08 -m "Merge branch 'feat/HU-BILL-08' into develop"
git merge --no-ff feat/HU-BILL-09 -m "Merge branch 'feat/HU-BILL-09' into develop"
git push origin develop
```

> Al fusionar HU-BILL-08 sin la prueba, la casilla de CA 19 de
> `docs/specs/HU-BILL-08-simple-billing-checkout/tasks.md` queda abierta. **No se puede ir a producción
> (HT-PAY-06) hasta cerrarla con la sección 3.**

## 2. Checklist de siguientes acciones

En orden:

1. [ ] Fusionar HU-BILL-08 y HU-BILL-09 y hacer push de `develop` (sección 1).
2. [ ] Correr las suites completas en CI o en local:
   - `pnpm --filter @sofiapp/api test`, que tarda unos 17 min.
   - Los tests del web. La suite completa se cuelga por `KnowledgeBasePage.test`, problema previo y
     ajeno a este plan.
3. [ ] **Migrar el catálogo**, después del despliegue del backend:
   - Contra una copia de la base: `pnpm --filter @sofiapp/api migrate:plan-catalog --dry-run`.
   - Revisar el reporte: renombra «Pro» a «Pro (anterior)», asigna niveles, crea Starter, Pro y
     Enterprise y lista los planes sin nivel.
   - Correrlo sin `--dry-run` en el entorno real.
4. [ ] **Cargar el catálogo nuevo** (superadmin → Planes): límites y precios por periodo de Starter, Pro
   y Enterprise. Verificar que Pro quede como «Plan destacado» y activar los tres.
5. [ ] **Pasar las empresas** a los planes nuevos, una por una (superadmin → Empresas → editar →
   «Cambiar plan»). Su vigencia no cambia.
6. [ ] Cuando ninguna empresa use Básico, Estándar ni «Pro (anterior)», desactivarlos o eliminarlos.
7. [ ] **Revisión visual** en light, dark y movimiento reducido (sección 4).
8. [ ] **Prueba en sandbox de Wompi** (sección 3) y anotar el resultado en
   `docs/integrations/wompi.md` §6.

## 3. Prueba en sandbox de Wompi, paso a paso

### 3.1 Qué se quiere comprobar

1. **CA 19 de HU-BILL-08:** que el Widget de Wompi, abierto sin `acceptance_token` (así lo abre
   SofiApp desde HU-BILL-08), le **muestra y exige** al pagador la aceptación de los términos y de la
   autorización de datos de Wompi.
2. De paso, el flujo completo de punta a punta:
   - un pago aprobado activa la suscripción y crea la factura por emitir;
   - un pago rechazado no activa nada;
   - un pago pendiente (PSE) se reconcilia solo.

### 3.2 Crear la cuenta de pruebas (sin Bancolombia)

Para probar en sandbox **no hace falta cuenta en Bancolombia** ni tener el comercio aprobado. La cuenta
bancaria y la validación del comercio solo se exigen para producción, que es HT-PAY-06.

1. Entra a **https://comercios.wompi.co** y elige **Regístrate**. Usa el correo del negocio y completa
   los datos básicos. Con eso se crea el comercio en modo de pruebas.
2. En el panel, activa o ubica el **modo de pruebas (Sandbox)**.
3. Ve a **Desarrolladores** (o *Configuración avanzada → Llaves*) y copia las cuatro llaves de pruebas:

   | Llave en el panel | Prefijo | Variable de SofiApp |
   |---|---|---|
   | Llave pública | `pub_test_…` | `WOMPI_PUBLIC_KEY` (backend) y `VITE_WOMPI_PUBLIC_KEY` (frontend) |
   | Llave privada | `prv_test_…` | `WOMPI_PRIVATE_KEY` |
   | Secreto de eventos | `test_events_…` | `WOMPI_EVENTS_SECRET` |
   | Secreto de integridad | `test_integrity_…` | `WOMPI_INTEGRITY_SECRET` |

> ⚠️ Los nombres exactos de los menús del panel pueden cambiar. Si no encuentras las llaves, búscalas
> en la documentación oficial (https://docs.wompi.co, sección «Ambientes y llaves»). Si el registro te
> pide datos bancarios para el sandbox, anótalo aquí: cambia este paso.

### 3.3 Configurar SofiApp en local

1. En el `.env` del backend (nunca en el repo):

   ```
   WOMPI_ENV=sandbox
   WOMPI_PUBLIC_KEY=pub_test_...
   WOMPI_PRIVATE_KEY=prv_test_...
   WOMPI_EVENTS_SECRET=test_events_...
   WOMPI_INTEGRITY_SECRET=test_integrity_...
   WOMPI_REDIRECT_URL=http://localhost:5173/settings/billing/return
   ```

   El backend no arranca si un prefijo no corresponde a `WOMPI_ENV`. Así se detecta una llave pegada en
   la variable equivocada.
2. En el `.env` del frontend: `VITE_WOMPI_PUBLIC_KEY=pub_test_...`. Solo la pública: el build falla si
   detecta un secreto.
3. Levanta la infraestructura y la app:
   - `docker compose up -d` (Mongo y Redis, si los usas en local);
   - `pnpm --filter @sofiapp/api dev`;
   - el **worker** de BullMQ, con el script de worker de `apps/backend/package.json`. Lo necesitan los
     eventos de pago (cola `payments`) y la conciliación (`payments-reconcile`);
   - `pnpm --filter @sofiapp/web dev`.
4. Comprueba la conexión: entra como superadmin al **panel de la integración** (HU-BILL-01). Debe
   mostrar entorno `sandbox`, las cuatro llaves «presentes y bien formadas» y la prueba de conectividad
   en verde.

### 3.4 (Opcional) Recibir los eventos de Wompi en local

Wompi tiene que poder llamar a `POST /api/webhooks/wompi`, y `localhost` no le sirve.

1. Abre un túnel al puerto del api con `cloudflared tunnel --url http://localhost:<puerto>` o con
   `ngrok http <puerto>`.
2. En el panel de Wompi (sandbox) → **URL de eventos**, pon `https://<tu-túnel>/api/webhooks/wompi`.

Sin túnel también funciona: la pantalla de retorno consulta el estado a Wompi y el barrido de
conciliación (cada 5 min) actualiza los pagos pendientes. El túnel solo sirve para probar el webhook.

### 3.5 Prueba de la aceptación de Wompi (CA 19)

1. Prepara una empresa de prueba con un plan **activo con precio** (por ejemplo Starter mensual) y
   entra con su **usuario principal**.
2. Ve a **Configuración → Facturación**, abre **Ver planes**, elige el plan, completa los datos de
   facturación y marca las **dos** casillas de SofiApp.
3. Pulsa **Pagar**. Se cierra el modal y se abre el Widget de Wompi.
4. Dentro del Widget, comprueba y anota:
   - [ ] ¿Aparece el texto o la casilla de **aceptación de los términos de Wompi**, con enlace?
   - [ ] ¿Aparece la **autorización de tratamiento de datos personales** de Wompi?
   - [ ] Si intentas pagar **sin aceptarla**, ¿el Widget te bloquea?
5. **Resultado:**
   - **Si las tres respuestas son «sí»:** CA 19 cumple. Marca la casilla en `tasks.md` de HU-BILL-08 y,
     en `docs/integrations/wompi.md` §6, reemplaza el «⚠️ Por confirmar en sandbox» por «Confirmado en
     sandbox el AAAA-MM-DD: el Widget muestra y exige la aceptación de Wompi».
   - **Si alguna es «no»:** no se puede ir a producción. Hay que abrir una spec (sugerida:
     `HT-PAY-07-wompi-acceptance-fallback`) para el **respaldo del ADR 0024**: una línea legal en el
     resumen con los enlaces de Wompi, y los tokens vigentes de `/merchants/info` guardados en
     `payments.aceptaciones`. Las casillas siguen siendo dos.

### 3.6 Pruebas de pago (flujo completo)

Datos de prueba que Wompi documenta para sandbox. Confírmalos en https://docs.wompi.co, sección «Datos
de prueba», porque pueden cambiar:

| Medio | Dato | Resultado esperado |
|---|---|---|
| Tarjeta | `4242 4242 4242 4242`, fecha futura, cualquier CVC | `APPROVED` |
| Tarjeta | `4111 1111 1111 1111`, fecha futura, cualquier CVC | `DECLINED` |
| Nequi | `3991111111` | `APPROVED` |
| Nequi | `3992222222` | `DECLINED` |
| PSE | banco de prueba «que aprueba» o «que rechaza» | según el banco elegido; puede quedar `PENDING` un rato |

Para cada caso, verifica:

- [ ] **Aprobado:**
  - la pantalla de retorno muestra el pago aprobado;
  - en Facturación aparece la card del plan contratado con su vigencia y los días restantes (con el
    borde si es Pro);
  - el historial muestra el pago;
  - el superadmin ve una factura «por emitir» (HU-BILL-07);
  - el aviso «Ver planes» desaparece.
- [ ] **Rechazado:** la pantalla de retorno lo informa, la suscripción no cambia y «Intentar de nuevo»
  abre el modal.
- [ ] **PSE pendiente:** queda pendiente y, como mucho unos minutos después (barrido de conciliación),
  pasa a su estado final sin intervención.
- [ ] **Mismo evento dos veces** (solo con túnel): reenvía el evento desde el panel de Wompi y comprueba
  que la vigencia no se suma dos veces.
- [ ] **Regla de nivel:** con un plan Pro vigente, Starter aparece deshabilitado con «Contáctanos para
  bajar de plan».
- [ ] **Mejorar:** con Starter vigente, pagar Pro funciona y la vigencia se suma desde la fecha de fin
  actual.

Al terminar, deja aquí la fecha, quién probó y el resultado de cada caso.

## 4. Revisión visual pendiente (light, dark y movimiento reducido)

- [ ] **Superadmin → Planes:** las cards con el selector de periodo; el precio y «Ahorras N %» cambian
  al cambiar el periodo; Pro tiene el borde animado y «Recomendado».
- [ ] **Superadmin → Empresas → Nueva:** el selector de plan y periodo con «Sin plan»; el halo de Pro
  no queda recortado dentro del modal.
- [ ] **Superadmin → editar empresa:** «Activar o renovar» y «Cambiar plan», que muestra la vigencia
  actual y dice «La vigencia no cambia».
- [ ] **Admin → Facturación:** con plan (card del plan, Renovar o Mejorar, resumen fiscal) y sin plan
  (estado vacío); el modal en sus 3 pasos.
- [ ] **Aviso en el app shell:** aparece sin plan, vencido o con 7 días o menos; «Ocultar aviso»
  funciona; no aparece dentro de Facturación.
- [ ] Con «reducir movimiento» activado en el sistema, el degradado del borde queda quieto.

## 5. Planes propuestos: Starter, Pro y Enterprise

> **Borrador para validar.** Los límites son los de `apps/backend/src/seed/plan-catalog.data.ts`
> (marcador de posición, ya en el código). Los precios, los costos y los descuentos son **propuestas
> mías**, no datos del repo: ajústalos antes de cargarlos en superadmin → Planes. El plan fija el
> precio real en **COP con IVA** por periodo (ADR 0023); el precio en USD es solo referencia de costeo
> (`Plan.precio`).

### 5.1 Starter

| Campo | Valor |
|---|---|
| Descripción | Tu primer embudo en WhatsApp, sin complicarte. Para quien recién empieza a vender por chat. |
| Enfocado en | Emprendedores y equipos de 1 a 3 personas que quieren ordenar sus primeros clientes. |
| Usuarios | 3 |
| Administradores | 3 |
| Mensajes/mes | 1.000 |
| Leads | 500 |
| Campañas/mes | 2 |
| Precio de referencia (USD/mes) | 19 |
| Costo estimado de operación (USD/mes) | ~5 |
| Margen bruto de referencia | ~74 % |
| Nivel (`tier`) | 1 |
| ¿Plan destacado? | No |

### 5.2 Pro

| Campo | Valor |
|---|---|
| Descripción | El plan para crecer: más volumen, más equipo y campañas que venden. |
| Enfocado en | Pymes con un equipo comercial activo que ya vende y necesita coordinarse y escalar. |
| Usuarios | 10 |
| Administradores | 10 |
| Mensajes/mes | 5.000 |
| Leads | 5.000 |
| Campañas/mes | 10 |
| Precio de referencia (USD/mes) | 59 |
| Costo estimado de operación (USD/mes) | ~11 |
| Margen bruto de referencia | ~81 % |
| Nivel (`tier`) | 2 |
| ¿Plan destacado? | **Sí** (borde brillante, «Recomendado») |

### 5.3 Enterprise

| Campo | Valor |
|---|---|
| Descripción | Toda tu operación comercial en un solo lugar, sin techos y con todos los perfiles. |
| Enfocado en | Empresas con varios equipos o sedes y alto volumen de mensajes, leads y campañas. |
| Usuarios | 50 |
| Administradores | 20 |
| Mensajes/mes | 50.000 |
| Leads | 50.000 |
| Campañas/mes | 100 |
| Precio de referencia (USD/mes) | 249 |
| Costo estimado de operación (USD/mes) | ~75 |
| Margen bruto de referencia | ~70 % |
| Nivel (`tier`) | 3 |
| ¿Plan destacado? | No |

### 5.4 Descuento por periodo

Los cuatro periodos de ADR 0023. El descuento es **informativo**: es el ahorro frente a pagar el mensual
los mismos meses (`savingsPct`, que calcula el backend y redondea hacia abajo). Propuesta: **el mismo
porcentaje en los tres planes**, para que el mensaje comercial sea uno solo.

| Periodo | Meses | Descuento | Starter (USD) | Pro (USD) | Enterprise (USD) |
|---|---|---|---|---|---|
| Mensual | 1 | 0 % | 19,00 | 59,00 | 249,00 |
| Trimestral | 3 | 5 % | 54,15 | 168,15 | 709,65 |
| Semestral | 6 | 10 % | 102,60 | 318,60 | 1.344,60 |
| Anual | 12 | 17 % (≈ 2 meses gratis) | 189,24 | 587,64 | 2.480,04 |

Equivalente mensual en el periodo anual: Starter 15,77 · Pro 48,97 · Enterprise 206,67. Sigue por encima
del costo estimado de cada plan.

### 5.5 Supuestos del costo estimado

- **No incluye lo que cobra Meta por los mensajes.** Cada empresa conecta su propia WhatsApp Business
  (modelo BSP) y Meta le factura a ella.
- IA (Gemini Flash): ~1–2 llamadas de ~1.000 tokens por conversación (`docs/integrations/llm-provider.md`).
  Se asume ~30 % de los mensajes como conversaciones nuevas.
- Infraestructura compartida (Droplet, Atlas, Redis, Spaces) repartida por empresa: ~4 USD en Starter, ~8
  en Pro y ~40 en Enterprise, esta última con más almacenamiento de media y soporte.
- No incluye la comisión de Wompi ni la factura DIAN. Las cifras son órdenes de magnitud, no un costeo
  medido: conviene revisarlas con el consumo real de `tenant_usage`.

### 5.6 Dudas para ti

1. **¿Los límites te sirven?** Son los marcadores de posición del seed (copiados de Básico, Estándar y
   Pro). Dime si Starter debería tener menos administradores que usuarios.
2. **¿Los precios USD (19 / 59 / 249) son los que tenías en mente?** Los inventé a partir de un margen
   de ~70–80 %. Para cargarlos hace falta además pasarlos a **COP con IVA**, y para eso necesito la TRM
   que quieras usar.
3. **¿Descuento igual en los tres planes** (5 / 10 / 17 %) o más agresivo en Enterprise?
4. **¿Enterprise sigue con precio fijo** (decisión D1) o prefieres «Contáctanos»? Con 50.000 mensajes/mes
   el costo ya es sensible.
