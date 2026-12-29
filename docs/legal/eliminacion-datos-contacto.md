# Eliminación de los datos de un contacto

> Procedimiento de operación (META-05). No es un concepto jurídico. Lo marcado como **decisión
> pendiente** lo debe resolver SofiApp con su asesoría legal antes de prometerlo en la política pública.

## Quién hace qué

- La **empresa** cliente de SofiApp decide sobre los datos de sus contactos. Ella recibe la solicitud,
  comprueba que quien la hace es el titular y ejecuta el borrado.
- **SofiApp** le da la herramienta y reenvía a la empresa las solicitudes que lleguen a
  `contacto@sofiapp.co`.

## Pasos

1. **Recibir.** Anotar fecha, canal y empresa. Si la persona no sabe qué empresa tiene sus datos,
   preguntarle por qué número le escribieron.
2. **Comprobar la identidad.** Lo más simple es que la solicitud llegue por la misma conversación de
   WhatsApp. Si llega por otro medio, pedirle que la confirme desde ese número. No pedir copia del
   documento de identidad si no hace falta.
3. **Borrar.** Un Administrador abre la conversación → *Ficha del contacto* → **Eliminar datos del
   contacto** → escribe `ELIMINAR`.
4. **Responder** a la persona, contándole también qué se conserva (tabla siguiente).
5. **Guardar constancia.** La bitácora registra `cliente.erased` con quién lo hizo, cuándo y cuántos
   elementos, sin datos de la persona.

**Mientras esta versión no esté publicada**, el paso 3 no existe en producción. La solicitud se registra,
se detiene el envío de campañas (opción de la ficha «no recibir campañas») y se informa a la persona de
que el borrado está en trámite. No confirmar un borrado que no se ha hecho.

## Qué ocurre con cada dato

| Dato | Resultado |
|---|---|
| Ficha, mensajes, archivos del chat, notas, recordatorios, estado del flujo y notificaciones | Se borran |
| Leads | Se conservan sin nombre, teléfono ni correo, para no alterar los totales de ventas |
| Destinatarios de campañas | Se conservan sin teléfono ni vínculo; los pendientes ya no se envían |
| Bitácora de auditoría | Se conserva el evento (qué y cuándo); se vacía su contenido |
| Imágenes de campañas y plantillas | Se conservan: son de la empresa, no de la persona |

## Qué NO se borra en el momento

- **Copias de seguridad** de la base de datos: conservan el dato hasta que se renuevan. Si se restaura
  una, hay que repetir los borrados posteriores a su fecha (se listan con `cliente.erased`).
- **Tareas terminadas en Redis:** guardan el contenido de los últimos mensajes procesados hasta que
  otros más nuevos los desplazan.
- **Caché de respuestas de la IA:** hasta 2 horas.
- **Meta (WhatsApp) y el proveedor de IA** conservan sus propias copias según sus políticas.
- **Textos libres de otros registros:** si alguien escribió el nombre de la persona en la nota de *otro*
  contacto, ese texto no se detecta.

Al borrar la ficha también desaparece la marca de «no recibir campañas». Si la empresa vuelve a importar
el número o la persona escribe de nuevo, se crea un contacto nuevo sin esa marca.

## Decisiones pendientes (legales)

1. Plazo de respuesta que se promete y qué pasa si la empresa no contesta a tiempo.
2. Si debe conservarse un identificador irreversible del teléfono para respetar la baja de campañas
   después del borrado.
3. Cuánto tiempo se conservan los leads anonimizados, la bitácora y las copias de seguridad.
4. Si alguna empresa tiene obligación de conservar conversaciones (contables, contractuales).
