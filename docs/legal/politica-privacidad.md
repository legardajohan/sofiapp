# Política de privacidad y tratamiento de datos personales de SofiApp

> **BORRADOR MOB-22 — NO PUBLICAR.** Falta completar los `[POR DEFINIR]` y la revisión legal
> (ver `docs/legal/README.md`). La estructura sigue la Ley 1581 de 2012 y el Decreto 1377 de 2013.

**Versión:** [POR DEFINIR] · **Vigente desde:** [POR DEFINIR]

## 1. Quién es el responsable

- **Razón social:** [POR DEFINIR]
- **NIT:** [POR DEFINIR]
- **Domicilio:** [POR DEFINIR]
- **Correo para consultas y reclamos de datos personales:** [POR DEFINIR]
- **Teléfono:** [POR DEFINIR]

SofiApp es un CRM que usan las empresas para atender a sus clientes por WhatsApp, en la web y en la
app móvil (iOS y Android).

## 2. Dos papeles distintos según el dato

| Datos | Papel de SofiApp | Quién decide sobre ellos |
|---|---|---|
| Cuentas de las personas que trabajan en una empresa cliente (administradores, coordinadores y asesores) | **Responsable** | SofiApp |
| Contactos de cada empresa cliente: las personas que le escriben por WhatsApp, sus mensajes, leads y notas | **Encargado**, por cuenta de la empresa | La empresa cliente, que es la responsable frente a sus contactos |

[POR DEFINIR con asesoría legal: el contrato de transmisión de datos con las empresas clientes y su
referencia aquí.]

## 3. Qué datos tratamos

**Cuentas de usuario de la empresa:**
- Nombre, correo electrónico, rol en la empresa y contraseña, que se guarda solo como hash.
- En la app móvil: un identificador de instalación, la plataforma (iOS o Android) y, si la persona da
  permiso, el token para enviarle notificaciones.
- Actividad en la plataforma (tiempo activo por hora), para los reportes de productividad de su
  empresa.
- Su aceptación del aviso de inteligencia artificial, con la fecha y la versión del texto.

**Contactos de la empresa cliente (como encargado):**
- Nombre, teléfono, mensajes de texto, notas de voz, imágenes, videos y documentos que el contacto
  intercambia con la empresa.
- Los datos que la empresa registra en la ficha (por ejemplo correo o documento de identidad),
  etiquetas, etapa comercial, notas y pendientes.
- Los datos sensibles de la ficha (correo, documento y notas) se guardan cifrados.

**La app móvil no usa** ubicación, contactos del teléfono, identificador publicitario ni rastreo entre
apps o sitios de terceros.

## 4. Para qué los usamos

1. Prestar el servicio: iniciar sesión, mostrar y enviar mensajes, gestionar leads, notas y pendientes.
2. Avisar con notificaciones push de mensajes nuevos, asignaciones y recordatorios, si la persona lo
   permite.
3. Que el asistente de IA («Sofi») responda a los contactos, sugiera respuestas, resuma conversaciones
   y califique leads (ver §5).
4. Generar los reportes de la empresa (productividad, escalamiento, productos, horas pico).
5. Detectar y corregir fallas de la app.
6. Cumplir obligaciones legales.

**No usamos** estos datos para publicidad ni los vendemos.

## 5. Inteligencia artificial (Google Gemini)

Para que Sofi funcione, SofiApp envía al modelo de IA **Gemini, de Google**:
- los mensajes de los contactos y el historial de la conversación;
- el nombre y el teléfono del contacto.

Se usa para responder, sugerir respuestas, extraer datos de la conversación que una persona confirma
después, clasificar el interés y el tema, y resumir. Antes de ver la bandeja por primera vez, cada
usuario de la app acepta un aviso que lo explica (versión del texto: `2026-12-10`). SofiApp no usa
estos datos para publicidad.

[POR DEFINIR con asesoría legal: las condiciones de Google sobre conservación y uso de los datos
enviados por API, en la versión del contrato que tenga SofiApp.]

## 6. Con quién compartimos datos (encargados y transferencias)

Todos actúan por cuenta de SofiApp y solo para prestar el servicio:

| Proveedor | Para qué | Dónde trata los datos |
|---|---|---|
| Meta Platforms (WhatsApp Business API) | Recibir y enviar los mensajes de WhatsApp de cada empresa | [POR DEFINIR] |
| Google (Gemini) | Asistente de IA (§5) | [POR DEFINIR] |
| MongoDB, Inc. (MongoDB Atlas) | Base de datos | [POR DEFINIR: región del clúster] |
| DigitalOcean (servidores y Spaces) | Servidores de la plataforma y archivos de las conversaciones | Estados Unidos (servidores); Spaces: [POR DEFINIR] |
| Cloudflare | DNS y protección del dominio | [POR DEFINIR] |
| Vercel | Aplicación web | [POR DEFINIR] |
| Expo (Expo, Inc.), con Apple (APNs) y Google (Firebase Cloud Messaging) | Notificaciones push. Solo reciben un texto fijo y el ID del evento, nunca el contenido de un mensaje ni datos del contacto | Estados Unidos |
| Sentry (Functional Software, Inc.) | Reportes de errores de la app, sin datos personales: se borran correos, teléfonos, tokens y contenidos antes de enviarlos | [POR DEFINIR] |
| Wompi | Pagos de la suscripción, **solo en la web**. La app móvil no procesa pagos | Colombia |

Varias de estas transferencias son internacionales. [POR DEFINIR con asesoría legal: base de la
transferencia internacional según la Ley 1581 y la autorización correspondiente.]

## 7. Cuánto tiempo los conservamos

- Cuentas de usuario: mientras la cuenta esté activa. Al eliminarla se borran el acceso, el nombre y
  el correo (§9).
- Datos de los contactos: lo que defina la empresa cliente, mientras tenga el servicio. [POR DEFINIR:
  plazo de conservación después de terminar el contrato.]
- Reportes de errores: [POR DEFINIR, según la configuración de Sentry].

## 8. Seguridad

Las conexiones viajan cifradas (HTTPS). En el teléfono, la sesión se guarda en el almacenamiento seguro
del sistema (Keychain en iOS, Keystore en Android). Cada empresa solo accede a sus propios datos.

## 9. Tus derechos y cómo ejercerlos

Puedes conocer, actualizar, rectificar y suprimir tus datos, revocar la autorización y presentar quejas
ante la Superintendencia de Industria y Comercio.

- **Eliminar tu cuenta:** desde la app, en Ajustes › Eliminar cuenta, o como se explica en
  `https://sofiapp.co/eliminar-cuenta`.
- **Si eres contacto de una empresa** que usa SofiApp, tu solicitud va primero a esa empresa, que es la
  responsable de tus datos. SofiApp la apoya como encargado.
- **Consultas y reclamos:** [POR DEFINIR: correo y plazos de respuesta según la Ley 1581].

## 10. Menores de edad

SofiApp es una herramienta para empresas. No está dirigida a menores de edad.

## 11. Cambios a esta política

Publicaremos cada versión con su fecha. Si cambia lo que se envía al proveedor de IA, la app vuelve a
pedir la aceptación del aviso.
