# META-05 — Requisitos de WhatsApp para los primeros clientes (spec)

**Estado:** implementado

## Objetivo

Cubrir lo que la auditoría ante Meta encontró incompleto para operar con empresas reales: respetar la
baja de campañas, atender solicitudes de borrado, avisar cuando la conexión deja de servir y dejar claro
cómo pedir una persona.

## Alcance y criterios

1. **Baja de campañas.** Un mensaje que sea *únicamente* una petición clara («SALIR», «STOP», «darme de
   baja», «no quiero recibir más mensajes») marca `marketingOptOut` y se confirma al cliente. Una frase
   ambigua («¿a qué hora puedo salir?», «cancelar») no cuenta. La marca se guarda antes que el mensaje,
   para que un reintento no la pierda. Antes de **cada** envío de campaña se vuelve a comprobar: quien se
   dio de baja o fue bloqueado después del lanzamiento queda `omitido`. Los recordatorios de inactividad
   tampoco se le envían. Es por contacto y por empresa.
2. **Borrado de un contacto.** `POST /api/clientes/:id/erasure`, solo Administrador y con confirmación
   escrita. Alcance y límites en `docs/legal/eliminacion-datos-contacto.md`.
3. **Estado de la conexión.** Una revisión diaria, un error 190 al enviar o un evento `account_update`
   hacen que se pruebe la credencial con Meta. Solo una respuesta concluyente marca `connectionIssue`; un
   fallo de red no. Se avisa una vez a los administradores. Se consulta el vencimiento y se avisa a los
   15, 7, 3 y 1 días. Si Meta no informa la fecha, se muestra como desconocida. Una campaña con la
   credencial inválida se pausa y conserva sus pendientes.
4. **Atención humana.** Opción `announceHumanOption`, **apagada por defecto**: la primera respuesta de
   Sofi dice con qué frase pedir una persona, y solo si esa frase de verdad transfiere. La pantalla avisa
   al administrador cuando sus clientes no tienen esa salida.

## Fuera de alcance

- Renovar tokens automáticamente: con la configuración actual de Meta la empresa vuelve a conectar.
- El webhook `user_preferences` de Meta y el retiro de la app por parte del cliente (META-03A).
- Conservar la baja después de un borrado (decisión legal pendiente).

## Tasks

- [x] Baja: detección, registro, confirmación, exclusión en campañas y recordatorios.
- [x] Borrado: servicio, ruta, interfaz y procedimiento.
- [x] Conexión: cliente de Meta, servicio, cola diaria, webhook, avisos e interfaz.
- [x] Atención humana: opción, texto e interfaz.
- [x] Tests de aislamiento de cada punto.
- [ ] Despliegue, y activar la opción de atención humana en cada empresa que pueda atenderla.
