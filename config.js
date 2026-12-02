/* config.js — TODA la configuración variable de Durango Verifica y Reserva.
 *
 * Nada de lo de aquí va cableado en el HTML ni en app.js: cambia estos
 * valores y la landing cambia con ellos. Al desplegar en Cloudflare Pages
 * (proyecto NUEVO), este archivo se edita con los valores reales.
 *
 * NINGÚN valor de este archivo es una credencial: no hay llaves, tokens
 * ni contraseñas. La URL del backend es la del webhook de n8n (pública
 * por diseño del webhook, sin secretos en la query).
 */
window.DVR_CONFIG = {
  // Nombre de trabajo del producto (puede renombrarse).
  NOMBRE_PRODUCTO: "Durango Verifica y Reserva",

  // Número de WhatsApp del producto: PENDIENTE de asignar (marcador).
  // DECISIÓN 27 nov 16:03: el +52 614 156 1793 queda RESERVADO para
  // Siempre Atiende (en revisión en Meta) y NO se usa en este producto.
  // El enlace de prueba para el formulario es el chat web; el canal
  // WhatsApp se conecta con su propio número cuando el usuario lo decida.
  // NUNCA poner aquí el 1793 ni ningún otro número no asignado.
  WHATSAPP_NUMERO: "",
  WHATSAPP_LINK: "",
  WHATSAPP_TEXTO_BOTON: "Escríbenos por WhatsApp",

  // Endpoint del chat web: URL del webhook de n8n (workflow NUEVO).
  // PENDIENTE: se rellena cuando se cree el workflow en n8n.
  // Mientras esté vacío, el chat muestra que el backend aún no está
  // conectado (sin ofrecer WhatsApp: el número propio está pendiente
  // de asignar; nunca finge responder).
  CHAT_API_URL: "https://n8n-production-7d085ab6.up.railway.app/webhook/dvr-chat-web",

  // Índice de fichas verificadas (JSON generado a partir de data/fichas/
  // al desplegar). Si no existe, la sección de fichas muestra huecos
  // visibles "pendiente de verificación" en vez de datos inventados.
  FICHAS_URL: "fichas.json",

  // Contacto humano de derivación (SOS y escalado).
  // PENDIENTE: quién atiende, horario y canal.
  HUMANO_DERIVACION: "",

  // Números SOS verificados (ver docs/SOS.md). No añadir más números
  // aquí hasta que estén verificados en fuente oficial.
  SOS_NUMEROS: [
    { numero: "911", nombre: "Emergencias", descripcion: "Policía, ambulancia, bomberos y Protección Civil." },
    { numero: "078", nombre: "Ángeles Verdes", descripcion: "Asistencia turística en carretera." }
  ]
};
