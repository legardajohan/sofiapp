# MOB-07 — Envío de mensajes y acciones de la conversación (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 7 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D2, D3, D6, D7, D10, D11,
> D12, D13). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 7 y regla 8),
> `apps/mobile/CLAUDE.md` (§2 diseño, §5 datos, §6 extracción), `apps/backend/CLAUDE.md` (patrón de 6
> archivos y cadena de middlewares) y `apps/frontend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como asesor quiero responder desde el móvil con texto, archivos, notas de voz y plantillas, y
gestionar la conversación, para atender sin depender del computador.

## Objetivo

MOB-06 dejó la bandeja y el hilo **en lectura**, en vivo. Esta spec cierra el ciclo de atención en el
móvil:

- **Envíos idempotentes (D11).** Los `POST` de envío aceptan `Idempotency-Key`. Con una red inestable
  el móvil reintenta, y un reintento no puede mandar dos veces el mismo WhatsApp: cuesta dinero al
  tenant y confunde al contacto.
- **Extracción por demanda (D2).** Envío (texto, archivo, nota de voz, plantilla), asignación,
  etiquetas, etapa del lead, plantillas aprobadas y catálogo de etapas pasan a `@sofiapp/shared`,
  `@sofiapp/core` y `@sofiapp/api-client`. La web se migra en el mismo cambio sin cambio visible.
- **Compositor móvil.** Texto, foto o video (`expo-image-picker`), documento
  (`expo-document-picker`), nota de voz AAC (`expo-audio`) y plantillas HSM con sus variables, con
  el estado «enviando» → confirmado y una cola en memoria para cuando no hay red.
- **Acciones de la conversación.** Asignar, traspasar, editar etiquetas y cambiar la etapa del lead
  (o crearlo).
- **Reporte de contenido de IA.** Google Play exige que una app con contenido generado por IA permita
  reportarlo. Un mensaje de Sofi se puede marcar como ofensivo o incorrecto; el administrador lo
  revisa en la web.

### Decisiones (validadas con el usuario el 2026-12-11)

1. **Si Redis cae, la idempotencia falla abierta**: el envío sale y el fallo se registra, igual que
   los limitadores existentes (`apps/backend/CLAUDE.md`). Que un asesor no pueda responder es peor
   que el riesgo de un duplicado durante la caída.
2. **Los reportes se guardan en una colección propia** y el administrador los ve en una lista de la
   web (Asistente IA › Reportes).
3. **Conversación sin lead**: el móvil ofrece «Crear lead» con los datos del contacto y después deja
   elegir la etapa.
4. **La cola sin red vive en memoria**: texto y adjuntos esperan a que vuelva la red y salen con la
   misma `Idempotency-Key`. Si se cierra la app con envíos pendientes, se pierden, y la app lo avisa.

## Alcance

**Incluye**

- Backend: `Idempotency-Key` en `POST /api/conversations/:id/messages`, `.../messages/media`,
  `.../messages/audio` y `POST /api/messages/template`, con alcance por tenant y usuario y TTL.
- Backend: feature nuevo `message-report` (`POST /api/messages/:id/report`, lista y revisión para la
  web).
- `@sofiapp/shared/inbox`: esquemas de los cuerpos de envío y acciones, y los límites de media
  (fuente única, hoy duplicada a propósito entre backend y web).
- `@sofiapp/core`: clasificación y validación de archivos por tipo y tamaño.
- `@sofiapp/api-client`: cabeceras y cuerpo multipart en el transporte, API y hooks de envío y
  acciones con estado optimista.
- Web: envío y acciones por `api-client` (mismo comportamiento, con barra de progreso y avisos);
  página de reportes de IA.
- Móvil: compositor, adjuntos, grabadora, selector de plantillas, hojas de asignación, etiquetas,
  etapa (y «Crear lead»), reporte de mensajes de Sofi, cola en memoria y permisos justificados.
- Maestro: enviar texto y nota de voz.

**Fuera de alcance**

- Cambiar la imagen de cabecera de una plantilla desde el móvil: sale la imagen por defecto. Sigue
  disponible en la web.
- Traspasar a un **grupo** (rol o equipo): la asignación de la bandeja solo admite un usuario. AUTH-06
  aporta el selector agrupado por rol.
- Resumen e extracción de datos con IA, semáforo y el interruptor de Sofi en el móvil.
- Persistir la cola de envíos entre reinicios de la app.
- Grabar video o tomar fotos dentro de la app más allá de lo que ofrece `expo-image-picker`.
- Notificaciones push (MOB-08).

## Criterios de aceptación

1. **Envío con estado.** Texto, imagen, video, documento y nota de voz se envían desde el móvil. El
   mensaje aparece al instante en el hilo como «enviando» y pasa a confirmado con la respuesta del
   servidor. Si falla, queda marcado con el motivo y se puede reintentar o descartar.
2. **Idempotencia.**
   - Un reintento con la misma `Idempotency-Key` (mismo tenant y usuario) produce un solo `Message`
     y un solo envío a WhatsApp, y la respuesta repetida devuelve el mismo mensaje.
   - Si el primer envío sigue en curso, el reintento recibe 409.
   - Un envío fallido libera la clave, para poder reintentarlo.
   - Sin la cabecera, el envío funciona como hoy (la web no tiene que mandarla).
   - Con Redis caído el envío sale igual y el fallo queda en el log, sin datos personales.
3. **Ventana de 24 h.** Con la ventana cerrada (`ventana24hAbierta === false`), el compositor solo
   ofrece plantillas aprobadas, con un campo por variable que hay que llenar antes de enviar. El
   backend sigue rechazando texto y archivos con 422.
4. **Acciones de la conversación.**
   - Asignarse la conversación, asignarla o traspasarla a otro usuario y dejarla sin asignar, con un
     selector agrupado por rol (el principal marcado, AUTH-06).
   - Editar las etiquetas.
   - Cambiar la etapa del lead con un selector del catálogo activo del tenant.
   - Si la conversación no tiene lead, «Crear lead» lo crea con el nombre y el teléfono del contacto
     y deja elegir la etapa.
5. **Reporte de IA.**
   - Un mensaje con `sender: 'bot'` se reporta como «Ofensivo» o «Incorrecto», con un comentario
     opcional.
   - Queda registrado una vez por usuario y mensaje: reportar de nuevo no duplica.
   - Un mensaje que no es de la IA no se puede reportar (422).
   - El administrador ve los reportes del tenant en la web (Asistente IA › Reportes), con el mensaje
     y su conversación, y los marca como revisados.
6. **Límites de archivo.** Tipos y tamaños aceptados iguales a los de la web, que salen de una sola
   definición en `@sofiapp/shared`. Un archivo fuera de límite se avisa antes de subirlo.
7. **Sin red.** Los envíos hechos sin conexión quedan en cola en memoria, se ven como «enviando» y
   salen solos al volver la red, con su misma `Idempotency-Key`. Si la app se cierra con envíos
   pendientes, se pierden; antes de eso se avisa.
8. **Permisos.** Cámara, fotos y micrófono se piden en el momento de usarlos, con textos en español
   que dicen para qué son. Un permiso negado explica cómo activarlo en Ajustes.
9. **Web sin regresión.** La web envía y gestiona conversaciones por `@sofiapp/api-client` con el
   mismo comportamiento: barra de progreso de subida, avisos de error de envío, ventana horaria (423).
   Build, lint y tests de la web en verde.
10. **Diseño.** Las pantallas y hojas nuevas usan `react-native-reusables` donde aplica, tokens
    semánticos, light y dark, áreas táctiles de 44×44 y `accessibilityLabel` en controles sin texto.
11. **Aislamiento multi-tenant y calidad.**
    - Las claves de idempotencia llevan `tenantId` y `userId`: la misma clave usada por otro usuario
      u otro tenant no reutiliza nada.
    - Reportar un mensaje de otro tenant responde 404.
    - La lista y la revisión de reportes solo alcanzan los del tenant del token.
    - Tests de aislamiento y `tsc --noEmit` en verde en backend, web, móvil y paquetes.

## Dependencias

- **MOB-06** (bandeja, hilo, `createInboxHooks`, socket con `message:new`).
- AUTH-06 (selector agrupado por rol, `groupByRole` de `@sofiapp/core`), HT-WA-04 (envío de
  plantillas), HU-OMNI-06/07 (envío de media y nota de voz), HU-PIPE-01 (etapas por tenant).
