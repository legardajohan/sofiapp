# Dominio — SofiApp

## 1. Glosario

| Término | Definición |
|---|---|
| **Tenant / Empresa** | Entidad comercial que alquila SofiApp. Raíz del aislamiento multi-tenant. |
| **Usuario del panel** | Persona con login. Rol: `superadmin` o `admin`. Un `admin` lleva un **rol de empresa** obligatorio (`AUTH-04`, ADR 0017): **Administrador**, **Coordinador** o **Asesor**; desde `AUTH-05` (ADR 0018) los tres tienen los mismos accesos y solo difieren en a quién gestionan en Usuarios. El **usuario principal** es el Administrador que creó el superadmin con la empresa (uno por tenant, intocable desde la empresa). Un usuario **eliminado** (borrado lógico) está además inactivo y no aparece en listados. Un usuario **inactivo** no puede iniciar sesión, sus sesiones abiertas se revocan al desactivarlo y no puede tener conversaciones asignadas. |
| **Equipo** | Los asesores de un coordinador (`User.coordinadorId`). Nace al crear un asesor desde el coordinador o cuando el Administrador se lo asigna; el Administrador mueve asesores entre equipos o los deja sin coordinador. Un coordinador que se desactiva o deja de serlo no puede dejar a su equipo colgando: pasa a otro coordinador o queda sin coordinador. |
| **Cliente / Prospecto** | Contacto. Entidad de datos (`Cliente`), nunca inicia sesión. Es a la vez el contacto y la conversación. |
| **Lead / Oportunidad** | Intento de venta concreto (`Lead`, HU-CRM-01), creado al convertir una conversación. Único **por teléfono** dentro del tenant, mientras el `Cliente` es único por `metaUserId`: un mismo contacto puede generar varios leads en el tiempo (recompra, segundo producto, ciclo reabierto). |
| **Canal** | Origen de la comunicación: `whatsapp | instagram | messenger | formulario | web`. |
| **WABA** | WhatsApp Business Account; cada tenant conecta la suya (modelo Tech Provider, ADR 0010). |
| **Slot filling** | Extracción por IA de datos del prospecto desde la conversación. |
| **Nivel de interés** | Señal inferida por IA: `frio | tibio | caliente`. |
| **Objeción** | Motivo de duda inferido por IA: `precio | tiempo | confianza | otra`. |
| **Catálogo** | Conjunto de productos/servicios que ofrece el tenant (genérico). |
| **Campaña** | Difusión masiva segmentada a prospectos (remarketing, `HU-MARK-01`). Se segmenta por atributo personalizado del contacto (por ahí entra «grado»), `rolContacto` y **`Lead.semaforo`** —el eje comercial, no la etiqueta del hilo—, combinables. Ciclo: `borrador` → `programada` → `en_curso` ⇄ `pausada` → `completada` \| `cancelada` \| `fallida`. Al lanzar, el segmento se **congela** en `campaign_recipients`: quien entre después en los filtros no se incorpora, porque si no nadie podría decir a cuánta gente se escribió. La cadencia la fija el **tier y la calidad del número**, no el usuario (ver `integrations/meta-whatsapp.md` §5). Desde `HU-MARK-07` la audiencia puede ser también **«mensajes recientes»**: los contactos a quienes el tenant les envió algo en un rango (1 d, 3 d, 7 d o personalizado en la zona del tenant); el rango se congela al crear. Al enviar se puede elegir o crear una **etiqueta** que se pone solo a los enviados con éxito. Ninguna audiencia incluye contactos con baja (`marketingOptOut`) ni **bloqueados** (`Cliente.bloqueado`). |
| **Métricas de campaña** | Desempeño de una campaña por destinatario (`HU-MARK-04`): **enviado** (Meta lo aceptó), **entregado**, **abierto** (`status: read`; **cota inferior**, porque no llega si el contacto apagó las confirmaciones de lectura), **respondido** (escribió después) y **convertido** (su lead entró a una etapa con `esConversion`). Responder implica leído y entregado. |
| **Ventana de atribución** | Plazo tras el envío dentro del cual una respuesta (72 h) o una conversión (14 d) se le apunta a una campaña — siempre a la **última** que recibió el contacto (*last-touch*), nunca a una anterior. Configurable por env (`CAMPAIGN_REPLY_WINDOW_HOURS`, `CAMPAIGN_CONVERSION_WINDOW_DAYS`). |
| **Baja de marketing** | `Cliente.marketingOptOut`. El contacto pidió no recibir campañas; el segmentador lo excluye **siempre**, no es un filtro que se pueda desactivar. Solo se respeta la marca: captarla (formularios, doble opt-in, palabra clave "BAJA") sigue siendo responsabilidad de la empresa. |
| **Flujo** | Grafo de conversación automatizada (constructor visual, `HU-FLOW-01-V2`). Nodos: `mensaje`, `captura`, `condicion`, `intencion`, `kb`, `accion`, `handoff`, `espera` (lo ejecuta `HU-FLOW-02`), `ia` (lo ejecuta `HU-FLOW-03`: conversa varios turnos con el historial real y retoma el flujo por la salida que decide, o por su rama por defecto al agotar `maxTurnos`). **No almacena conocimiento**: los nodos `kb`/`ia` delegan en `AIService` (`chat()`/`extract()`) y los nodos `condicion`/`intencion` no admiten texto de respuesta propio — esa regla es estructural (Zod la exige), no una convención. El estado de ejecución por conversación vive en `FlowState`, una colección propia (no un campo más de `Cliente`). |
| **Tipo de mensaje** | `texto \| enlace \| imagen \| video \| audio \| documento \| sticker \| plantilla \| otro` (`HU-OMNI-06`). **`enlace` es un mensaje CON texto**: es un `texto` que contiene una URL, se clasifica aparte solo para poder pintar la tarjeta de previsualización. Toda decisión de «¿este mensaje se puede leer?» pasa por `esTipoConTexto()`; preguntar `tipo !== 'texto'` haría que compartir un link disparase el acuse de «solo entiendo texto». |
| **Media** | Archivo adjunto a un mensaje, con ciclo propio: `pendiente` → `disponible` \| `fallida`. La descarga desde Meta es asíncrona (cola `media-ingest`), así que el mensaje aparece en la bandeja antes que su archivo. El modelo guarda una **clave de almacenamiento**, nunca una URL: la del hilo se firma en cada lectura (ADR-0008). |
| **HSM** | Plantilla de mensaje aprobada por Meta para envíos proactivos. Cada envío guarda el texto que el cliente leyó (variables ya resueltas) y una foto de la plantilla (`HU-MARK-05`). |
| **Origen del mensaje** | Quién lo originó cuando no basta con `sender`. Hoy solo `campana` (`HU-MARK-05`): una campaña se envía como `sender: 'bot'`, pero la bandeja la etiqueta "Campaña" y no "Sofi", para que el asesor no crea que la IA escribió por su cuenta. |
| **Variable de contacto** | Hueco `{{n}}` de una campaña que se rellena por destinatario con su `nombre` o `telefono` (`HU-MARK-05`). Lleva un texto de respaldo para el contacto que no tiene el dato: Meta rechaza un parámetro vacío. |
| **Nota de contacto** | Asiento de seguimiento que un usuario escribe sobre un contacto (`ContactNote`, HU-CRM-02). Se agrega, no se edita ni se borra: es historial. Su texto se cifra y solo la leen los roles autorizados (Administrador, ADR 0017). |
| **Dato sensible** | Dato personal del contacto que se cifra en reposo y solo se muestra en claro a los roles autorizados (Administrador, ADR 0017): correo, documento, notas y los atributos personalizados marcados `sensible` (HU-CRM-02, ADR 0006). Al resto le llega enmascarado. |
| **Atributo personalizado** | Valor de un **campo personalizado** sobre un contacto (`Cliente.atributos`). Su clave, etiqueta y marca `sensible` salen del catálogo de la empresa (HU-FLOW-05). Sustituye a `customFields`. |
| **Campo personalizado** | Dato propio de una empresa (colegio, ciudad, presupuesto…) definido **una vez** en el catálogo `contact_fields` (clave, etiqueta, tipo, sensible). Lo comparten la ficha del contacto y el nodo `captura`; así cada dato tiene una sola clave. Borrarlo lo **archiva**. |
| **Campo del contacto (fijo)** | Dato con columna propia en la ficha: `nombre`, `correo`, `documento`, `rolContacto`. Un nodo `captura` puede escribir en ellos; el teléfono no (el webhook lo reescribe). |
| **Destino de captura** | Dónde deja su dato un nodo `captura`: solo en una variable del flujo, en un campo fijo del contacto o en un campo personalizado. |
| **Advertencia de flujo** | Problema de conexión o de contenido de un flujo guardado a medias (nodo suelto, rama sin destino, nodo incompleto). No impide guardar, pero impide **activar**. |
| **Periodo de cobro** | Duración de un pago: `mensual` (1 mes), `trimestral` (3), `semestral` (6) o `anual` (12) (ADR 0023). Cada plan declara un precio COP opcional por periodo (`Plan.precios`); es **pagable** si está activo y tiene al menos uno. |
| **Nivel del plan** | Posición del plan en el catálogo (`Plan.tier`, entero ≥ 1): Starter 1, Pro 2, Enterprise 3 (ADR 0024). Ordena el catálogo y decide qué es "mejorar": un plan de nivel mayor. Dos planes pueden compartir nivel. |
| **Plan destacado** | El único plan marcado `Plan.featured` (ADR 0024). Se muestra con el borde brillante y la etiqueta «Recomendado». Depende del campo, nunca del nombre ni del periodo. Marcar uno desmarca el anterior. |
| **Ahorro por periodo** | Descuento informativo de un periodo frente a pagar el mensual los mismos meses (`savingsPct`). Lo calcula solo el backend, redondeado hacia abajo; sin precio mensual no hay ahorro (ADR 0024). No cambia el precio, que sigue fijando el superadmin (ADR 0023). |
| **Cambiar plan** | Acción del superadmin que pasa una empresa a otro plan **sin tocar** su periodo ni su vigencia (`vigenciaDesde`/`vigenciaHasta`). No cobra ni factura, y queda auditada (`planChangedBy`, `planChangedAt`). Sin suscripción no aplica: primero hay que «Activar» (ADR 0024). Distinta de «Activar o renovar», que suma un periodo. |
| **Renovar** | Comprar otro periodo del **mismo** plan. Con el plan vigente, el tiempo se suma desde `vigenciaHasta` (ver **Vigencia**). La hace el admin pagando, el superadmin con «Activar o renovar», o el **cobro automático** con la tarjeta guardada (ver **Renovación (automática)**). |
| **Mejorar (plan)** | Pasar, pagando, a un plan de **nivel mayor** que el vigente. Aplica desde el pago y el tiempo comprado se suma desde `vigenciaHasta`; no hay prorrateo ni crédito. Bajar a un nivel menor no es autoservicio: el backend responde 409 «Para bajar de plan, contáctanos» y lo hace el superadmin con «Cambiar plan» (ADR 0024). Sin plan o con el plan vencido, el admin elige cualquier plan. |
| **Suscripción** | Estado del plan de un tenant (`Subscription`, HT-PAY-04): `sin_plan`, `activa` o `vencida`, con su periodo, su vigencia y su origen (`pago` o `manual`). Una por tenant. Un tenant sin documento está `sin_plan`; una empresa recién creada nace así (ADR 0025). Que venza **no** suspende al tenant (eso lo decide el superadmin, ADR 0021), pero sí lo deja **no habilitado** y bloqueado hasta pagar (ADR 0025). |
| **Tenant habilitado** | Tenant **no** `suspendido` **y** con suscripción vigente: `activa` con `vigenciaHasta` en el futuro (`isSubscriptionCurrent`). Sin gracia ni prueba gratuita: `sin_plan` y `vencida` no están habilitados. Uno no habilitado solo puede pagar: la API responde `402 SUBSCRIPTION_REQUIRED` fuera de la lista de exentas (auth, facturación), el worker no responde con IA ni envía campañas (los entrantes se siguen guardando) y la UI lleva al principal a Facturación. Ver §5octies y ADR 0025. |
| **Factura (DIAN)** | Factura electrónica de un pago aprobado (`Invoice`, HU-BILL-07). Una por pago, creada `pending_issue` en la misma transacción que activa la suscripción (la activación manual del superadmin no factura). El superadmin la emite en el portal gratuito de la DIAN y registra número, CUFE, PDF y XML: pasa a `issued` y es **inmutable** (un error se corrige por fuera con nota crédito). Solo el usuario principal del tenant la descarga, por URL firmada de 5 minutos. |
| **Intento de pago** | Un cobro en Wompi de un plan y un periodo (`Payment`). Nace `PENDIENTE` con el precio congelado y termina en `APROBADO`, `RECHAZADO`, `ANULADO`, `ERROR` o `EXPIRADO`. Solo hay uno `PENDIENTE` por tenant. Su `origin` dice si lo inició el principal en el modal de compra (`checkout`) o el cobro automático (`renewal`). |
| **Medio de pago (tarjeta guardada)** | Tarjeta del tenant guardada como **fuente de pago** de Wompi (`PaymentMethod`, ADR 0026) para el cobro automático. Se escribe en el Widget de Wompi, nunca en SofiApp; SofiApp solo guarda el id de la fuente, la marca, los últimos 4 y el vencimiento si Wompi lo da. Exige la autorización de cobro recurrente de SofiApp (versionada) y las aceptaciones de Wompi. Una activa por tenant: guardar otra reemplaza la anterior y borrarla apaga el **cobro automático**. Solo tarjetas, solo el usuario principal. |
| **Cobro automático** | Switch del usuario principal en Facturación (`subscriptions.renovacionAutomatica`, ADR 0026). Solo se enciende con un **medio de pago** activo (si no, 409). Encendido, SofiApp cobra la **renovación** sola antes de que venza la vigencia. Un fallo o la falta de precio no lo apagan; solo lo apaga el principal o borrar la tarjeta. |
| **Renovación (automática)** | Cobro que crea el worker `RENEWAL_DAYS_BEFORE` días (3 por defecto) antes de `vigenciaHasta`, con el cobro automático encendido: mismo plan y periodo, al precio actual, con la tarjeta guardada. Se confirma y factura como cualquier pago, y la vigencia se suma desde `vigenciaHasta`. Un cobro por ciclo; si se rechaza, **un** reintento a las 24 h y luego aviso en Facturación para pagar a mano. Si el plan no tiene precio para el periodo o está inactivo, no cobra y deja el aviso (`renewalIssue`). Distinta de **Renovar**, que es el pago manual del principal. Ver §5octies y ADR 0026. |
| **Perfil fiscal** | Datos de facturación de la empresa (`tenant.fiscalProfile`): documento (NIT con DV validado, CC, CE o pasaporte), razón social, correo, teléfono, dirección y responsabilidad fiscal del RUT. Lo gestiona solo el usuario principal; cada intento de pago guarda una copia congelada (`payment.fiscalData`) para la factura DIAN. |
| **Referencia de pago** | Identificador opaco y aleatorio del intento (`SOFI-` + 24 caracteres base32). Es única global, no contiene el tenant, y es con lo que el webhook encuentra el pago (ADR 0022). |
| **Vigencia** | Intervalo `vigenciaDesde`–`vigenciaHasta` que cubre el periodo pagado (1, 3, 6 o 12 meses de calendario, en UTC; el día se recorta al último del mes: 31 ene + 1 mes = 28 feb). Pagar o activar a mano antes de vencer la suma desde `vigenciaHasta`, no desde hoy; si ya venció, cuenta desde ahora (HU-BILL-03). Un pago aprobado pasa el tenant de `prueba` a `activo`, pero **nunca** levanta un `suspendido`: el admin ve la nota de contacto y lo reactiva el superadmin. |

## 2. Entidades del dominio

`Tenant`, `Plan`, `User`, `MetaIntegration`, `Cliente`, `Message`, `Tag`, `Lead`, `ContactNote`,
`CatalogItem`, `Campaign`, `AuditEvent`, `Flow`, `FlowState`, `Subscription`, `Payment`,
`PaymentEvent`, `PaymentMethod`. Esquemas en `data-model.md`.

## 3. Estados del prospecto (`estadoComercial`)

```
        ┌──────────────────────────────────────────────────────┐
        ▼                                                      │
   ┌─────────┐    ┌────────────┐    ┌─────────────────┐    ┌─────────┐
   │  nuevo  │──▶ │ en_gestion │──▶ │ pago_pendiente  │──▶ │ pagado  │
   └─────────┘    └────────────┘    └─────────────────┘    └─────────┘
        │                │                   │
        └────────────────┴───────────────────┴──────────▶ ┌──────────┐
                                                           │ perdido  │
                                                           └──────────┘
```

- Default genérico, **configurable por tenant** en una fase posterior.
- `pagado` se establece como **cambio manual de atributo** por un `admin` (no hay verificación de
  comprobante).
- Cada transición es **idempotente** y emite un evento al bus interno para recalcular métricas.

### Reglas de transición

- Toda transición se valida en un servicio puro `changeEstadoComercial(clienteId, tenantId, nuevoEstado)`.
- Transiciones permitidas: ver diagrama. Una transición no permitida lanza `AppError(400)`.
- `perdido` es alcanzable desde cualquier estado activo.

### Etapas del lead: transiciones libres y etapas de salida (HU-PIPE-01)

El diagrama de arriba describe `Cliente.estadoComercial`. La **etapa del lead** (`Lead.estado`) es
otra cosa desde HU-CRM-03: un catálogo **por tenant** (`estados`), no un enum, y por tanto no puede
tener un grafo de transiciones fijo — el `orden` que cada empresa le da a sus etapas es una
narrativa, no una lista de permisos.

Sus reglas son deliberadamente más simples:

- **Entre etapas activas, cualquier movimiento es válido**, incluido retroceder. Corregir un
  arrastre equivocado es una necesidad real; bloquearlo obligaría a tocar la base de datos a mano.
- **Mover a una etapa archivada (`activo: false`) es `400`.** El tablero solo pinta las activas: la
  tarjeta desaparecería sin que nadie pudiera explicar dónde fue a parar. Leer sí las admite —un
  lead puede llevar grabada una etapa que ya no se ofrece—, así que **escribir es más estricto que
  leer**.
- **`Estado.esSalida` marca las etapas terminales.** De fábrica lo son dos, y la distinción entre
  ellas es la que hace accionable un embudo:
  - **`perdido`** — la oportunidad se enfrió: dejó de responder, se agotó el plazo. Se reintenta en
    la siguiente campaña.
  - **`declinado`** — dijo que no. No se reintenta.

  El campo es **descriptivo, no restrictivo**: señala qué columnas cierran el recorrido, pero no
  impide sacar un lead de ellas. Reabrir una oportunidad es una decisión legítima del asesor.

- **Eliminar una etapa con leads exige decir a dónde van** (MOB-15). Sin destino, el borrado se
  rechaza (`409 en_uso`); con uno, todos sus leads pasan a esa etapa activa y luego se borra. Cada
  lead registra el cambio en su historial de etapa, pero **no** cuenta como conversión de campaña:
  reorganizar el embudo es limpieza administrativa, no una venta. Archivar sigue siendo la otra
  salida: los leads conservan su etapa. La etapa de entrada (`nuevo`) no se borra ni se archiva.

## 4. Captura por IA — datos genéricos vs. personalizados

**Lo que la IA captura hoy (HU-IA-06)** son cuatro campos, en `Cliente.datosExtraidos`:
`nombreCompleto`, `correo`, `telefono` e `interes`. Se guardan **aparte** de la ficha y siguen
siendo una sugerencia hasta que alguien la confirma; confirmar nunca sobrescribe un dato que ya
escribió una persona.

> **El «interés» de IA-06 es texto libre**, no una referencia al catálogo: es el producto o servicio
> concreto que el cliente pide, con sus palabras («curso pre-ICFES sabatino»). Al confirmarse aterriza
> como **atributo** del contacto (`key: 'interes'`), el mecanismo de extensión de HU-CRM-02.
>
> **No confundir con `nivelInteres`**, que es la *temperatura* del prospecto (una clave del catálogo
> `contact_options` del tenant) y la produce la semaforización de §5.

- **Aspiracional, todavía sin implementar:** `rolContacto` (`decisor | usuario | desconocido`) e
  `interesItemId` (producto/servicio del catálogo). `rolContacto` existe como campo y lo edita una
  persona, pero **ninguna IA lo escribe**; `interesItemId` y su modelo `CatalogItem` están
  especificados en `docs/data-model.md` y **no existen en el backend**. Ver
  `docs/specs/HU-IA-06-extraccion-datos/spec.md` §«Qué es interés, y por qué».
- **Personalizados (por tenant):** `atributos` (HU-CRM-02), que superan a `customFields` (mapa libre).
  Ejemplo Pre-ICFES: `colegio`, `grado`, `acudienteContacto` viven aquí, no como columnas fijas.

> Qué campos se piden al modelo lo fija el producto (`DATOS_CONTACTO_SLOTS`); lo que cada tenant sí
> puede afinar es **el prompt**, vía su plantilla `extract`.

## 4bis. Cuándo Sofi deja de responder (handoff — HU-IA-03 · HU-IA-07)

Los disparadores se evalúan **en este orden, que es su prioridad**. Si en un mismo turno se cumplen
varios, se ejecuta un solo handoff: el del primero de la lista.

| # | Disparador | Motivo registrado | Cuándo se decide |
|---|---|---|---|
| 1 | Pide hablar con una persona | `explicit_request` | antes de generar |
| 2 | Menciona una palabra clave | `keyword` | antes de generar |
| 3 | **Condiciones propias del admin**, en el orden de su lista | `custom` | antes de generar |
| 4 | Sofi no encuentra la respuesta | `low_confidence` | con la respuesta ya generada |
| 5 | Muestra intención de compra | `intent_purchase` | con la respuesta ya generada |

> **La prioridad entre los cuatro de fábrica la fija el producto, no cada empresa** — así dos tenants
> con la misma configuración se comportan igual, y por eso no hay campo de orden configurable. Las
> condiciones propias van **detrás de ellos** por esa misma razón, y **delante** de los dos últimos
> porque son gratis: se deciden con el texto del cliente, sin llamar al modelo. Si la conversación se
> va a una persona, pagar una generación para tirar la respuesta es gasto y latencia puros.

> **Un solo motivo `custom` para todas las condiciones propias.** Cuál fue viaja aparte, en
> `Cliente.handoffCondicion`, con **el nombre grabado**: si el admin la renombra o la borra, esa
> conversación tiene que seguir diciendo por qué se transfirió entonces.

### A quién le llega

- `primero` — el primer admin activo por orden alfabético. Es el valor de fábrica, y significa que
  **todo el volumen automático cae sobre la misma persona**.
- `menor_carga` (HU-IA-07) — el admin activo con menos conversaciones **sin cerrar** (`estadoComercial`
  distinto de `pagado` y `perdido`, es decir los tres primeros estados de §3). Cuenta también lo
  asignado a mano: la carga de un asesor es la que tiene, venga de donde venga. **Ante un empate gana
  el primero por nombre**, porque el reparto tiene que poder explicársele a quien pregunte.
- `fijo` — un asesor concreto. Si dejó de ser asignable, se cae a `primero` en vez de dejar la
  conversación sin dueño.

> Si la conversación **ya tiene asesor**, transferir no se la quita: el destino solo decide para las
> que no tienen dueño.

### Destino por rol (AUTH-06 · ADR 0019)

Desde AUTH-06 el destino es un **grupo de usuarios** más un criterio, y lo comparten la transferencia
de la IA y los nodos `handoff` / `asignar_asesor` de los flujos:

- **Grupo:** todos · un rol (Asesores, Coordinadores, Administradores, o Administradores **excepto el
  principal**) · el **grupo de un coordinador** (él y sus asesores) · o una persona concreta del grupo
  elegido. Solo cuentan usuarios activos y no eliminados.
- **Criterio («dentro del grupo, se elige a»):** quien tenga menos conversaciones activas, o quien
  tenga **más ventas cerradas en los últimos 30 días** (misma definición de venta que el reporte de
  productividad). Empate → el primero por nombre. Se compara solo dentro del grupo. «El primero por
  orden alfabético» ya no se ofrece, pero las configuraciones que lo tienen guardado siguen valiendo.
- **Solo en línea** (opcional): quien tuvo actividad en SofiApp en los últimos 5 minutos.
- **Si no hay nadie disponible** (reserva): cualquier usuario activo (por defecto), otro grupo, o
  dejarla sin asignar.
- Las tres estrategias anteriores equivalen a: `primero` = cualquier usuario + el primero;
  `menor_carga` = cualquier usuario + menos carga; `fijo` = una persona.
- Un nodo `handoff` sin destino propio usa el de la transferencia (antes la dejaba sin dueño).
- Cambiar el rol de alguien **no** mueve sus conversaciones: solo cambia en qué grupos entra a partir
  de la siguiente asignación.

## 4ter. Horarios de envío (HU-CONF-01)

Cada envío a un cliente declara una **categoría**, y la empresa decide por categoría si sale a
cualquier hora (`libre`) o solo dentro de unas franjas (`restringido`). Todo envío pasa por un único
control, en `sendOutbound`, después de la cuota y antes de llamar a Meta. Lo que pasa fuera de franja
es **fijo por categoría**, no configurable (ADR 0014):

| Categoría | Qué es | De fábrica | Fuera de franja |
|---|---|---|---|
| `asesor` | Texto, media y voz desde la bandeja; `POST /messages/send` | libre | **Bloquear**: 423 con `siguienteApertura`; la bandeja muestra el banner |
| `plantilla_manual` | Plantilla suelta (`POST /messages/template`) | restringido | **Bloquear**: 423 |
| `ia` | Respuestas, handoff, aviso de fallo y acuse de Sofi; flujo en reacción a un entrante | libre | **Descartar y escalar**: no sale y la conversación sube a un asesor |
| `flujo` | Mensaje de un flujo tras un nodo `espera` | restringido | **Reprogramar**: el job `resume` se re-encola hasta la apertura, mismo token |
| `recordatorio` | Recordatorio de la ventana de 24 h | restringido | **Adelantar**: si la ventana vence fuera de horario, sale antes, en el último tramo abierto. Si está en plazo pero aún cerrado, espera a la apertura sin marcar idempotencia |
| `campana` | Lotes de campañas | restringido | **Retener**: el lote se re-encola hasta la apertura; la campaña sigue `en_curso` con `retenidaHasta` |

- La política nace **desactivada**. Franjas de fábrica de las categorías restringidas: lun–sáb 08:00–19:00.
- **Un día local** = sus franjas semanales más la cola de las nocturnas del día anterior; si la fecha
  tiene una **excepción** aplicable a la categoría, manda la excepción sobre el día entero.
- **Siguiente apertura**: se busca en los 14 días siguientes; si no hay, `null` (y los llamadores
  que reprograman reevalúan en 1 h).
- **Plazo efectivo del recordatorio**: el último momento en que todavía se le puede escribir dentro
  del horario antes de que venza la ventana de 24 h — el propio vencimiento si cae dentro del
  horario, o si no el cierre del último tramo abierto antes de él. El recordatorio sale
  `antelacionMinutos` antes de ese plazo. Ejemplo: horario 08:00–19:00, antelación 2 h, ventana que
  vence a las 23:00 → sale desde las 17:00, no se pierde. Si no queda ningún momento abierto antes
  del vencimiento (p. ej. todo el resto de la ventana cae en un festivo cerrado), no hay recordatorio
  posible. Un job que corre con la ventana ya vencida sigue la regla de HU-FLOW-02 (plantilla HSM o 422).
- **Programar una campaña** para una hora cerrada responde 422 con `siguienteApertura`.
- Cada retención deja el log `send_window.retenido` y se audita (`campaign.retenida-horario` una vez
  por transición; `mensaje.retenido-horario` en `flujo`, `recordatorio` e `ia`). Los cambios de la
  configuración se auditan como `send-window.update`.

## 5. Semaforización (HU-OMNI-04)

**Semaforización** es el vocabulario compartido con el que el CRM expresa, de un vistazo, en qué
punto está una conversación. Se materializa como cuatro **etiquetas de sistema** que existen en
todos los tenants, con un identificador estable (`Tag.semaforo`):

| `semaforo` | Nombre sembrado | Color | Significado |
|---|---|---|---|
| `verde` | Avanza | `#16A34A` | Interesado, la conversación progresa |
| `naranja` | Requiere atención | `#EA580C` | Estancada o con una objeción pendiente |
| `rojo` | En riesgo | `#DC2626` | Bloqueada, a punto de perderse |
| `azul` | Informativo | `#2563EB` | Consulta general, sin intención comercial aún |

Reglas:

- El administrador **puede** renombrarlas y recolorearlas: cada empresa habla su propio idioma.
- El administrador **también puede eliminarlas**. La semaforización es un vocabulario que se
  ofrece, no una estructura que se impone: una empresa que no trabaja así no debería cargar con
  cuatro etiquetas que nunca usa. La UI pide confirmación antes de borrar una, porque su efecto
  alcanza módulos que no se ven desde la pantalla de etiquetas.
- Por tanto, **una etiqueta de semáforo puede no existir**. El resto de módulos (CRM-04 métricas,
  IA-05 clasificación automática, MARK-01 segmentación de campañas) las resuelven **por `semaforo`,
  nunca por nombre** — el nombre es mutable —, y deben tolerar que el slug no esté en lugar de
  asumir que las cuatro existen siempre.
- Se siembran **una sola vez** por tenant: al crearlo, o por backfill al arrancar el servidor si es
  anterior a HU-OMNI-04. La marca `Tenant.semaforoTagsSeeded` registra que ya ocurrió, para que el
  backfill no resucite una etiqueta que el administrador borró a propósito. Volver a sembrar un
  tenant ya sembrado no hace nada.

Junto a ellas conviven las etiquetas libres que cada empresa cree (sin `semaforo`). El
comportamiento es el mismo; la única diferencia es que las de semáforo llevan un slug estable y
piden confirmación al borrarse.

### Dos ejes, dos almacenamientos (HU-CRM-04)

La semaforización se aplica sobre **dos cosas distintas**, y conviene no confundirlas:

| | Conversación (HU-OMNI-04) | Lead (HU-CRM-04) |
|---|---|---|
| Qué mide | Salud del hilo | Resultado comercial de la oportunidad |
| Dónde vive | `Cliente.tagIds` → `Tag.semaforo` | `Lead.semaforo` (campo propio) |
| Vocabulario | Las 4 etiquetas de sistema | Catálogo `semaforos` **por tenant** |
| Se puede ampliar | No | **Sí**: la empresa crea los suyos |

Los `label` por defecto difieren porque el eje difiere:

| `key` | Conversación | Lead |
|---|---|---|
| `azul` | Informativo | **Frío** |
| `naranja` | Requiere atención | **Potencial** |
| `verde` | Avanza | **Venta concretada** |
| `rojo` | En riesgo | **Descartado** |

Reglas del catálogo de leads:

- Las **cuatro claves de fábrica** (`azul`, `naranja`, `verde`, `rojo`) coinciden a propósito
  con los slugs de `Tag.semaforo`: es lo que permite sincronizar el semáforo del lead con la
  etiqueta de su conversación, y lo que IA-05 y MARK-01 resolverán.
- Por eso se **renombran y recolorean, pero no se archivan** (`409`). Las que cree la empresa
  sí se archivan. **Nada se borra**: los leads llevan la `key` grabada.
- La **sincronización va en un solo sentido**: el lead manda, la bandeja refleja. Etiquetar la
  conversación desde la bandeja no cambia el semáforo del lead. Es *best-effort*: si la
  etiqueta fue borrada, o si el lead lleva un semáforo propio del tenant (que no tiene
  etiqueta equivalente), la conversación se queda sin chip y **no** es un error.

`verde` se solapa con la etapa `pagado` del pipeline. Es redundancia aceptada: la etapa es un
catálogo que cada empresa amplía a su gusto, y el semáforo es el vocabulario con el que los
módulos transversales hablan entre sí.

### Quién la mueve automáticamente (HU-IA-05)

Todo lo de esta sección es del eje **conversación** de la tabla de arriba: la IA mueve la etiqueta
del hilo, nunca el campo `Lead.semaforo`. Cambiar el semáforo de la oportunidad sigue siendo un acto
humano (`PATCH /api/leads/:id/status`).

La IA clasifica la intención de compra al final de cada ciclo de auto-reply y traduce su resultado
al semáforo con este mapa — **el nivel manda; la objeción solo desempata donde discrimina**:

| `nivelInteres` | sin objeción | con objeción |
|---|---|---|
| `caliente` | `verde` | `verde` |
| `tibio` | `naranja` | `naranja` |
| `frio` | `azul` | `rojo` |

Es la lectura literal de la tabla de arriba: azul es «sin intención comercial aún» —un frío que solo
pregunta— y rojo es ese mismo frío cuando ya planteó una objeción. En caliente y tibio la objeción no
cambia el color: quien pide comprar sigue avanzando aunque mencione el precio.

Reglas de la escritura automática:

- Solo escribe con **confianza ≥ `SEMAFORO_MIN_CONFIANZA`** y al menos
  `SEMAFORO_MIN_TURNOS_CLIENTE` mensajes del cliente. Por debajo **propone**, y la bandeja ofrece
  aplicarlo de un clic. `SEMAFORO_AUTO=off` lo desactiva entero.
- **No pisa a una persona.** Si el semáforo vigente no es el que la propia IA aplicó
  (`Cliente.semaforoIA.aplicado`), lo cambió alguien a mano y desde entonces la IA solo propone.
  Una conversación etiquetada antes de HU-IA-05 no lleva ese rastro, así que cuenta como manual.
- **Sustituye, no reemplaza.** Quita las etiquetas de semáforo y pone la nueva; las etiquetas libres
  de la empresa no se tocan.
- Cada cambio de slug queda en `audit_events` como `cliente.semaforo`, con actor de sistema, la
  confianza y una justificación en una frase. Consultable en
  `GET /api/conversations/:id/classifications`.
- La clasificación corre dentro del ciclo de auto-reply, así que **solo con Sofi encendida**: tras un
  handoff el semáforo vuelve a ser de la persona que tomó la conversación.

## 5bis. Productividad por asesor (HU-REP-01)

Definiciones únicas que usa `GET /api/reports/by-advisor`. Cuadran con la bandeja y el pipeline:

- **Conversación atendida por X en el periodo:** `Cliente` con `asesorId = X` (asesor **actual**),
  que no es de demo (`metaUserId` sin prefijo `demo-`) y tiene al menos un `Message`
  `sender: 'agent'` —respuesta humana, no de Sofi— con `createdAt` en el periodo.
- **Asignadas activas:** `asesorId = X` y `ultimoMensajeAt` en el periodo, haya respondido o no.
- **Venta cerrada por X en el periodo:** lead que **pasó a la etapa `pagado` dentro del periodo**
  (evento de etapa en `audit_events`) y **sigue** en `pagado`; cuenta una vez y se atribuye a su
  `responsableId`, no a quien movió la tarjeta. Es la misma clave `pagado` del tablero global
  (HU-SAAS-03). El semáforo `verde` ("Venta concretada") es una señal, no la venta del reporte.
- **Tasa de cierre:** ventas / conversaciones atendidas (0 sin atendidas). Indicador operativo: una
  venta puede venir de un hilo atendido en otro periodo.
- Lo que no tiene un usuario del tenant (asesor nulo o usuario borrado) se informa como **sin
  asignar**, para que los totales cuadren.

Limitación aceptada: `Message` no registra **qué** usuario respondió, así que una reasignación
dentro del periodo atribuye las respuestas al asesor actual. Solo lo ve el rol Administrador
(ADR 0017; AUTH-05 suma al coordinador sobre su equipo).

**Tiempo activo (HU-REP-06):** tiempo en que el asesor tuvo SofiApp **visible y en uso**: pestaña
visible e interacción (teclado, clic, scroll, toque, foco) en los últimos 5 min. Mientras se cumple,
el navegador late cada 60 s; el servidor acredita cada latido con su propio reloj —lo transcurrido
desde el último latido del asesor, con tope de intervalo + tolerancia—, así que varias pestañas no
suman. Pestaña oculta, equipo suspendido o navegador cerrado dejan de contar en ≤ 1 intervalo. Se
mide desde HU-REP-06: no hay historia anterior. La columna y el KPI usan el mismo rango UTC del
reporte; la gráfica por día/semana (lunes)/mes agrupa en la zona del navegador
(`GET /api/reports/advisor-activity`).

## 5ter. Tasa de escalamiento IA → asesor (HU-REP-02)

Definiciones únicas que usa `GET /api/reports/handoff-rate`. Cuadran con los handoffs registrados:

- **Handoff:** evento `audit_events` `conversation.handoff` (actor `null`, el sistema) que escribe
  la transferencia automática de HU-IA-03/07. **No** se lee `Cliente.handoffAt`: es el estado actual
  y desaparece cuando el asesor le devuelve el hilo a Sofi.
- **Conversación transferida en el periodo:** `Cliente` del tenant, no demo, con al menos un handoff
  con `createdAt` en el periodo. Se cuenta **una vez** aunque haya escalado varias veces (el total de
  eventos se informa aparte); su motivo es el del último handoff del periodo.
- **Conversación con IA en el periodo:** `Cliente` del tenant, no demo, con al menos un `Message`
  `sender: 'bot'` en el periodo **o** transferido en el periodo (el handoff ocurre aunque el aviso de
  transición no se pueda enviar). Un hilo que solo atendieron personas no entra.
- **Tasa de escalamiento:** transferidas / conversaciones con IA (0 sin conversaciones con IA);
  nunca supera 1. Es del periodo, no una cohorte.

No son handoff: apagar la IA a mano (`setIaHabilitada(false)`) ni el aviso por fallo de la IA
(`marcarParaAsesor`), que no deja evento. `recordAuditEvent` es *best-effort*: un evento perdido no
se cuenta. Mismo acceso que el reporte por asesor (ADR 0011).

## 5quater. Productos más consultados (HU-REP-03)

Definiciones únicas que usa `GET /api/reports/top-products` (ADR 0012):

- **Tema de la conversación:** el producto de la tarjeta «Productos y servicios» de la KB que el
  cliente consulta, elegido por la IA de una lista **cerrada** (`Cliente.temaIA`). Uno por
  conversación. Su clave es el nombre normalizado (minúsculas, sin acentos ni espacios repetidos).
- **`otros`:** la conversación está clasificada, pero ningún producto encaja —o la IA no estaba
  segura (`TEMA_MIN_CONFIANZA`)—. `temaIA.clave = null`.
- **Sin clasificar:** la conversación no tiene `temaIA` todavía (la IA no la atendió, tiene pocos
  mensajes o el tenant no ha cargado productos). Se recupera con el backfill `backfill:temas`.
- **Consulta del periodo:** `Cliente` del tenant, no demo, con al menos un `Message`
  `sender: 'user'` con `createdAt` en el periodo. Una conversación es una consulta, escriba lo que
  escriba.
- **Ranking:** las consultas agrupadas por su tema **actual**; `share` = conversaciones del producto /
  clasificadas, con `clasificadas = consultas − sin clasificar`. Σ ranking + resto + otros =
  clasificadas.
- Un producto que ya no está en la KB sigue en el ranking con el nombre guardado y
  `enCatalogo: false`.

Limitación aceptada, igual que el asesor actual de 5bis: si el tema de un hilo cambió, el periodo
anterior se atribuye al tema nuevo. `datosExtraidos.interes` (texto libre) **no** entra al ranking.
Mismo acceso que los demás reportes (ADR 0011).

## 5quinquies. Horas pico de mensajería (HU-REP-04)

Definiciones únicas que usa `GET /api/reports/peak-hours`:

- **Volumen de un bucket:** mensajes del tenant con `createdAt` en ese bucket, de clientes que
  existen y no son demo. Se separan en **entrantes** (`direccion: 'inbound'`, lo que escriben los
  clientes) y **salientes** (respuestas del bot y de los asesores, y envíos de plantilla).
- **Demanda = entrantes.** La hora pico y el día pico se calculan sobre los entrantes, no sobre el
  total: una campaña (HU-MARK-01) guarda un mensaje saliente por destinatario, y un lanzamiento
  masivo convertiría su hora en un "pico" que no es demanda. Empate: gana la hora (o el día) más
  temprano; sin entrantes, no hay pico.
- **Zona horaria del visor.** El navegador envía su zona IANA (`?tz=`) y el reporte agrupa las horas
  **y** delimita los días del periodo en esa zona; sin ella, UTC (el criterio de `admin-metrics`).
  Los instantes guardados no cambian: la zona es solo una lente de lectura. No hay zona por tenant.
- **Por hora del día:** 24 buckets que suman todo el periodo. **Por día:** un bucket por día
  calendario del periodo. Ambos traen los vacíos en 0.

Mismo acceso que los demás reportes (ADR 0011).

## 5sexies. Conversación de prueba (HU-IA-08)

Cada `admin` tiene **una** conversación de prueba: un `Cliente` con `esPrueba: true`,
`pruebaOwnerId` = su `userId` y `metaUserId = "prueba-<userId>"`. Es el chat de «Probar asistente»:
el admin escribe como si fuera un cliente y recibe lo que recibiría por WhatsApp.

- **Mismo pipeline, otro canal.** Entra por la misma decisión flujo-vs-Sofi
  (`responderAutomaticamente`) y sale por el mismo `sendOutbound`; lo único distinto es que el
  proveedor es el sandbox (sin Meta, sin cuota `mensajesMes`, sin ventana de 24 h) y que el tiempo
  real va solo al admin dueño (`sandbox:message` / `sandbox:effect`, room `asesor:<userId>`).
- **Efectos reales.** Crear lead, asignar, etiquetar, cambiar estado, semáforo, extracción y
  transferencia se ejecutan de verdad sobre ese cliente; el lead nace con `esPrueba: true`.
- **Fuera de todo dato de negocio.** `filtroClientesReales()` / `filtroLeadsReales()` los excluyen
  de bandeja, reportes (incluido `contarVentas`), pipeline, conteos por etapa/semáforo, cuota de
  leads, segmentos y campañas, recordatorios y métricas de plataforma. Quien consulte `Cliente` o
  `Lead` para una cifra de negocio y no combine el filtro tiene un bug.
- **Sin avisos reales.** Asignar o transferir la conversación de prueba no notifica al asesor
  destino: la notificación va al admin que prueba, con el prefijo «(prueba)».
- **Ciclo de vida.** «Reiniciar» borra el cliente y todo lo que colgó de él (mensajes, estado del
  flujo, leads de prueba, notas, notificaciones, auditoría). Un barrido diario borra las sesiones
  con más de 7 días sin actividad.
- **Flujo elegible.** `pruebaFlowId` permite probar un flujo inactivo antes de activarlo; `null` usa
  el activo, como un cliente real. Un cliente real nunca resuelve otro flujo que el activo.

## 5septies. Organizador de pendientes (HU-PDF-02)

- **Un recordatorio es una nota pendiente con fecha.** No es una entidad aparte: la nota guarda el
  instante del aviso (`recordatorioAt`, UTC). Sin hora, avisa a las 08:00 de ese día. Una nota sin
  pendiente no avisa nunca.
- **Responsable = autor de la nota**: es quien recibe el aviso y por quien se filtra.
- **Estados (derivados, no almacenados):**

  | Estado | Regla |
  |---|---|
  | PENDIENTE | abierto, aviso en el futuro, nunca pospuesto |
  | VENCIDO | abierto y el aviso ya llegó |
  | POSPUESTO | abierto, pospuesto al menos una vez, aviso en el futuro |
  | CERRADO | cerrado |

- **Transiciones:** PENDIENTE/POSPUESTO → VENCIDO (paso del tiempo) · VENCIDO/PENDIENTE/POSPUESTO →
  POSPUESTO (posponer: motivo + nueva fecha futura) · cualquiera abierto → CERRADO (cerrar: al
  menos un motivo) · CERRADO → abierto (reabrir, HU-PDF-01). Cada una queda en `pendiente_eventos`.
- **Persistencia del aviso:** un vencido sin gestionar se muestra hasta cerrarlo o posponerlo; no
  caduca ni se descarta. El switch del Organizador (por usuario) solo silencia la presentación.

## 5octies. Suscripción y bloqueo por falta de pago (ADR 0025)

Ninguna empresa opera sin una suscripción vigente. La habilitación se deriva en cada petición y en
cada job; no es un campo guardado.

```
alta (superadmin) ──► sin_plan ──pago aprobado──► activa ──vigenciaHasta pasa──► vencida
   [bloqueado]         [bloqueado]                [habilitado]                    [bloqueado]
                                                    ▲                                │
                                                    └────────── pago aprobado ───────┘
```

- **Alta:** el superadmin crea la empresa y su usuario principal, sin plan. Nace `sin_plan`.
- **Activación:** un pago aprobado en Wompi (o «Activar o renovar» del superadmin, como salida
  manual) la pasa a `activa`. Desde ese momento el tenant está habilitado.
- **Vencimiento:** al pasar `vigenciaHasta` el tenant deja de estar habilitado, aunque el barrido aún
  no haya marcado la suscripción `vencida`. Pagar de nuevo la reactiva (la vigencia cuenta desde el
  pago, ver **Vigencia**).
- **Renovación automática (ADR 0026):** con el cobro automático encendido y una tarjeta guardada, el
  worker cobra el mismo plan y periodo `RENEWAL_DAYS_BEFORE` días antes de `vigenciaHasta`. Aprobado,
  la suscripción sigue `activa` y la vigencia se suma desde `vigenciaHasta`, así que el tenant nunca
  se bloquea. Rechazado dos veces (cobro y un reintento a las 24 h), o sin precio para el periodo, no
  hay cobro: Facturación lo avisa y, si nadie paga, la suscripción vence como cualquier otra. No se
  cobra a un tenant `suspendido`.
- **Suspensión:** un tenant `suspendido` está bloqueado aunque su plan esté vigente; solo lo levanta
  el superadmin.
- **Mientras está bloqueado:** solo funcionan entrar, cerrar sesión, cambiar la propia contraseña y
  Facturación (ver planes, perfil fiscal, pagar, historial y facturas). Los mensajes entrantes se
  guardan, pero no hay respuesta automática (IA ni flujos). Una campaña programada que llega a su
  hora queda `fallida` con el motivo «No enviada: plan inactivo.» y no se reintenta al renovar. Una
  campaña `en_curso` pasa a `pausada` con «Pausada: plan inactivo.» en el siguiente lote: no se
  reanuda sola al pagar, el administrador decide si la reanuda o la cancela.

## 6. Invariantes de dominio

1. Un `Cliente` pertenece a exactamente un `Tenant`.
2. Un `Message` pertenece a un `Cliente` y a su mismo `Tenant`.
3. Un `phone_number_id` mapea a exactamente un `Tenant` (vía `MetaIntegration`, único global).
4. Un email de usuario de panel es único **globalmente** (`{ email }` único); el login resuelve el
   tenant del usuario hallado (ADR 0003).
5. El Superadmin no pertenece a ningún tenant (`tenantId = null`).
6. Un `Tag` pertenece a exactamente un `Tenant`, y una conversación solo puede llevar etiquetas
   de su propio tenant (validado antes de escribir en `setConversationTags`).
7. Un `Lead` pertenece a exactamente un `Tenant`, y su `clienteId` es del mismo tenant (validado
   antes de escribir en `createLeadFromConversation`). Su `telefono` es único **por tenant**, nunca
   globalmente: dos empresas pueden trabajar el mismo número sin verse. Borrarlo (`deleteLead`) es
   definitivo y exige un motivo del enum cerrado; libera el teléfono y deja rastro en `AuditEvent`.
   Un lead que se pierde no se borra: pasa a `estado: 'perdido'`.
8. Una `ContactNote` pertenece a exactamente un `Tenant` y su `clienteId` es del mismo tenant
   (validado antes de escribir en `createNota`). Solo la leen los roles autorizados. No se edita
   ni se borra: es un asiento del historial (HU-CRM-02).
9. Un dato sensible del contacto (`correoEnc`, `documentoEnc`, `atributos[].valor` con
   `sensible: true`) **nunca** sale hacia quien no puede verlo, ni por la API ni por
   `audit_events`, donde se guarda como `"[oculto]"`. Editarlo exige un rol autorizado; leerlo sin
   él devuelve el valor enmascarado, nunca vacío (HU-CRM-02, ADR 0006). El cifrado en reposo está
   desactivado: en la base el valor está en claro (ver `docs/data-model.md`).
10. Un `Payment` pertenece a exactamente un `Tenant` y su `reference` es única globalmente. Un
    tenant tiene como máximo un `Payment` en `PENDIENTE`. Un pago en estado terminal **no cambia**
    nunca: una anulación de Wompi sobre un pago `APROBADO` se registra como `requiere_revision` y la
    resuelve el superadmin (HT-PAY-04, ADR 0021).
