/* app.js — Durango Verifica y Reserva (chat web + fichas).
 * Estático, sin dependencias. Toda la configuración variable vive en
 * config.js (window.DVR_CONFIG). El chat habla SOLO con CHAT_API_URL;
 * si está vacío, el chat lo dice (nunca finge responder). Las fichas
 * se leen de FICHAS_URL; si no existe, se muestran huecos visibles
 * en vez de datos inventados. WhatsApp solo aparece si hay un número
 * configurado en config.js (el 1793 está reservado para Siempre
 * Atiende y NO se usa aquí; decisión 27 nov 16:03).
 */
(function () {
  "use strict";
  var CFG = window.DVR_CONFIG || {};
  var CHAT_API_URL = CFG.CHAT_API_URL || "";
  var FICHAS_URL = CFG.FICHAS_URL || "fichas.json";
  var WHATSAPP_LINK = CFG.WHATSAPP_LINK || "";

  // Enlace de WhatsApp solo si hay número configurado; si no, texto
  // plano sin enlazar a ningún número (nunca un número por defecto).
  function htmlWhatsApp() {
    return WHATSAPP_LINK
      ? '<a href="' + WHATSAPP_LINK + '" target="_blank" rel="noopener">WhatsApp</a>'
      : "WhatsApp (canal pendiente de número propio)";
  }

  var sesionId = "web-" + Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 8);

  // ---- Enlace de WhatsApp (configurable) ----
  var cta = document.getElementById("cta-whatsapp");
  if (cta) {
    if (!WHATSAPP_LINK) {
      cta.style.display = "none";
    } else {
      cta.href = WHATSAPP_LINK;
      if (CFG.WHATSAPP_TEXTO_BOTON) cta.textContent = CFG.WHATSAPP_TEXTO_BOTON;
    }
  }

  // ---- Chat web ----
  var log = document.getElementById("chat-log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var boton = form ? form.querySelector("button[type=submit]") : null;
  var estado = document.getElementById("chat-estado");

  function agregarMensaje(texto, clase) {
    var div = document.createElement("div");
    div.className = "msg " + clase;
    div.textContent = texto;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function mensajeSistema(html) {
    var div = document.createElement("div");
    div.className = "msg msg-sistema";
    div.innerHTML = html;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  // Mensaje de bienvenida + estado real del backend.
  agregarMensaje(
    "Hola, soy la guía de Durango Verifica y Reserva. Pregúntame por un " +
    "lugar, un precio, cómo llegar o un plan de medio día. Respondo solo " +
    "con datos verificados: si algo no lo tengo verificado, te lo digo.",
    "msg-guia"
  );
  if (!CHAT_API_URL) {
    mensajeSistema(
      "El chat web todavía no está conectado al backend (falta configurar " +
      "la URL del webhook). Mientras tanto, puedes consultar las fichas " +
      "verificadas de esta página: cada una trae su fuente y su fecha de " +
      "verificación."
    );
    if (estado) estado.textContent = "Chat web: backend pendiente de conectar.";
  } else if (estado) {
    estado.textContent = "Chat web conectado.";
  }

  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var texto = input.value.trim();
      if (!texto) return;
      agregarMensaje(texto, "msg-yo");
      input.value = "";

      if (!CHAT_API_URL) {
        mensajeSistema(
          "No puedo responder desde aquí todavía: el chat web no está " +
          "conectado al backend. Mientras tanto, consulta las fichas " +
          "verificadas de esta página."
        );
        return;
      }

      boton.disabled = true;
      if (estado) estado.textContent = "La guía está buscando en la base verificada…";
      var pensando = agregarMensaje("…", "msg-guia");

      fetch(CHAT_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sesion_id: sesionId, mensaje: texto, tipo: "texto" })
      })
        .then(function (resp) {
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          return resp.json();
        })
        .then(function (data) {
          pensando.remove();
          var div = agregarMensaje(data.respuesta || "(sin respuesta)", "msg-guia");
          if (data.fuentes && data.fuentes.length) {
            var f = document.createElement("span");
            f.className = "fuentes";
            f.textContent = "Fuentes: " + data.fuentes.join(" · ");
            div.appendChild(f);
          }
          // Audio: el contrato del workflow es audio_url como data URI,
          // pero se acepta también audio_base64 (data URI) por defensa.
          var audioSrc = data.audio_url || data.audio_base64 || "";
          if (audioSrc) {
            var audio = document.createElement("audio");
            audio.controls = true;
            audio.src = audioSrc;
            div.appendChild(audio);
          }
          if (estado) estado.textContent = "";
        })
        .catch(function () {
          pensando.remove();
          // WhatsApp solo se ofrece si hay un enlace real configurado;
          // sin número propio, no se dirige al usuario a un canal que
          // no existe.
          var msgError = "No pude conectar con la guía ahora mismo. " +
            "Inténtalo de nuevo";
          if (WHATSAPP_LINK) {
            msgError += " o escríbenos por " + htmlWhatsApp();
          }
          mensajeSistema(msgError + ".");
          if (estado) estado.textContent = "Error de conexión con el backend.";
        })
        .finally(function () { boton.disabled = false; input.focus(); });
    });
  }

  // ---- Foto: subida, redimensionado en cliente y envío ----
  // Contrato: POST { sesion_id, mensaje, tipo: "foto", imagen_base64 }
  // a CHAT_API_URL. imagen_base64 es JPEG sin prefijo data:, lado
  // mayor 1568 px, calidad 0.82 (canvas). Sin CHAT_API_URL el botón
  // se desactiva: el chat no finge responder. La foto no se guarda:
  // solo se muestra como miniatura y se envía en el turno.
  var fotoInput = document.getElementById("chat-foto");
  var fotoBtn = document.getElementById("chat-foto-btn");
  var fotoEstado = document.getElementById("chat-foto-estado");
  var FOTO_LADO_MAX = 1568;
  var FOTO_CALIDAD_JPEG = 0.82;
  var FOTO_MAX_MB = 3; // el nodo n8n rechaza más de 3 MB decodificados

  if (fotoBtn) {
    if (!CHAT_API_URL) {
      fotoBtn.disabled = true;
      fotoBtn.title = "La foto se activa cuando el chat web esté conectado al backend.";
    } else {
      fotoBtn.addEventListener("click", function () {
        if (fotoInput) fotoInput.click();
      });
    }
  }

  function redimensionarFoto(file) {
    // Devuelve una promesa con el JPEG redimensionado en base64 pelado.
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("no se pudo leer la foto")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("la foto no se pudo abrir")); };
        img.onload = function () {
          var escala = Math.min(1, FOTO_LADO_MAX / Math.max(img.width, img.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * escala);
          canvas.height = Math.round(img.height * escala);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          var dataUrl = canvas.toDataURL("image/jpeg", FOTO_CALIDAD_JPEG);
          resolve(dataUrl.split(",")[1]); // base64 pelado, sin "data:image/jpeg;base64,"
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function enviarFoto(base64, caption) {
    // Miniatura en el log (como mensaje propio) + envío al backend.
    var thumb = document.createElement("img");
    thumb.src = "data:image/jpeg;base64," + base64;
    thumb.alt = "Foto enviada por el viajero";
    thumb.style.maxWidth = "100%";
    thumb.style.borderRadius = "8px";
    var div = agregarMensaje(caption ? caption : "(foto)", "msg-yo");
    div.insertBefore(thumb, div.firstChild);

    boton.disabled = true;
    if (fotoBtn) fotoBtn.disabled = true;
    if (estado) estado.textContent = "La guía está viendo tu foto…";
    var pensando = agregarMensaje("…", "msg-guia");

    fetch(CHAT_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sesion_id: sesionId, mensaje: caption || "", tipo: "foto", imagen_base64: base64 })
    })
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.json();
      })
      .then(function (data) {
        pensando.remove();
        var divGuia = agregarMensaje(data.respuesta || "(sin respuesta)", "msg-guia");
        if (data.fuentes && data.fuentes.length) {
          var f = document.createElement("span");
          f.className = "fuentes";
          f.textContent = "Fuentes: " + data.fuentes.join(" · ");
          divGuia.appendChild(f);
        }
        var audioSrc = data.audio_url || data.audio_base64 || "";
        if (audioSrc) {
          var audio = document.createElement("audio");
          audio.controls = true;
          audio.src = audioSrc;
          divGuia.appendChild(audio);
        }
        if (estado) estado.textContent = "";
      })
      .catch(function () {
        pensando.remove();
        mensajeSistema("No pude conectar con la guía ahora mismo. Inténtalo de nuevo.");
        if (estado) estado.textContent = "Error de conexión con el backend.";
      })
      .finally(function () {
        boton.disabled = false;
        if (fotoBtn) fotoBtn.disabled = false;
        input.focus();
      });
  }

  if (fotoInput) {
    fotoInput.addEventListener("change", function () {
      var file = fotoInput.files && fotoInput.files[0];
      fotoInput.value = ""; // permite elegir la misma foto dos veces
      if (!file) return;
      if (!/^image\/(jpeg|jpg|png)$/.test(file.type)) {
        if (fotoEstado) fotoEstado.textContent = "Esa foto no es JPEG ni PNG. Prueba con otra.";
        return;
      }
      if (file.size > FOTO_MAX_MB * 1024 * 1024 * 4) {
        // Margen amplio: el redimensionado baja casi siempre el tamaño;
        // el límite duro (3 MB decodificados) lo aplica el nodo n8n.
        if (fotoEstado) fotoEstado.textContent = "La foto es muy grande (más de 12 MB). Prueba con otra más pequeña.";
        return;
      }
      if (!CHAT_API_URL) {
        mensajeSistema("No puedo responder desde aquí todavía: el chat web no está conectado al backend.");
        return;
      }
      if (fotoEstado) fotoEstado.textContent = "Foto elegida: " + file.name + " — preparándola…";
      var caption = input.value.trim();
      redimensionarFoto(file)
        .then(function (base64) {
          if (fotoEstado) fotoEstado.textContent = "";
          input.value = "";
          enviarFoto(base64, caption);
        })
        .catch(function () {
          if (fotoEstado) fotoEstado.textContent = "No pude preparar esa foto. Prueba con otra.";
        });
    });
  }

  // ---- Botón SOS → abre el chat con la pregunta lista ----
  var sosChat = document.getElementById("sos-chat");
  if (sosChat) {
    sosChat.addEventListener("click", function () {
      if (input) {
        input.value = "Necesito ayuda ahora (SOS).";
        input.focus();
      }
    });
  }

  // ---- Fichas verificadas ----
  var lista = document.getElementById("fichas-lista");
  var estadoAcc = document.getElementById("accesibilidad-estado");

  function tarjetaHueco(nombre, zona, motivo) {
    var art = document.createElement("article");
    art.className = "ficha";
    var h = document.createElement("h3");
    h.textContent = nombre;
    var z = document.createElement("p");
    z.className = "zona";
    z.textContent = zona;
    var s = document.createElement("p");
    var span = document.createElement("span");
    span.className = "sello pendiente";
    span.textContent = "Pendiente de verificación";
    s.appendChild(span);
    var p = document.createElement("p");
    p.textContent = motivo;
    art.appendChild(h); art.appendChild(z); art.appendChild(s); art.appendChild(p);
    return art;
  }

  function tarjetaFicha(f) {
    var art = document.createElement("article");
    art.className = "ficha";
    var h = document.createElement("h3");
    h.textContent = f.nombre || f.id;
    var z = document.createElement("p");
    z.className = "zona";
    z.textContent = (f.zona || "") + (f.categoria ? " · " + f.categoria : "");
    var s = document.createElement("p");
    var span = document.createElement("span");
    if (f.estado_verificacion === "verificado") {
      span.className = "sello";
      span.textContent = "Verificado el " + (f.fecha_verificacion || "—");
    } else {
      span.className = "sello pendiente";
      span.textContent = "Verificación parcial — verificado el " + (f.fecha_verificacion || "—");
    }
    s.appendChild(span);
    var desc = document.createElement("p");
    desc.textContent = f.descripcion_corta || "";
    var dl = document.createElement("dl");
    var campos = [
      ["Horario", f.horario],
      ["Precio", f.precio_texto || (f.precio_mxn != null ? "$" + f.precio_mxn + " MXN" : null)],
      ["Dirección", f.direccion],
      ["Cómo llegar", f.como_llegar],
      ["Teléfono", f.telefono]
    ];
    campos.forEach(function (par) {
      var dt = document.createElement("dt"); dt.textContent = par[0];
      var dd = document.createElement("dd");
      dd.textContent = par[1] || "pendiente de verificación";
      dl.appendChild(dt); dl.appendChild(dd);
    });
    var fuente = document.createElement("p");
    fuente.className = "fuente";
    fuente.textContent = "Fuente: " + (f.fuente || "pendiente de verificación") +
      " · Método: " + (f.metodo_verificacion || "—");
    art.appendChild(h); art.appendChild(z); art.appendChild(s);
    art.appendChild(desc); art.appendChild(dl); art.appendChild(fuente);
    return art;
  }

  function mostrarHuecos() {
    if (!lista) return;
    lista.innerHTML = "";
    // Nombres de lugares del plan de curaduría (investigación §4.1).
    // Sin horarios ni precios: son huecos, no datos.
    var pendientes = [
      ["Catedral de Durango", "Capital", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."],
      ["Teleférico de Durango", "Capital", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."],
      ["Museo Francisco Villa", "Capital", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."],
      ["Puente de Ojuela (Mapimí)", "Mapimí", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."],
      ["Grutas del Rosario (Mapimí)", "Mapimí", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."],
      ["Nombre de Dios (cascadas y mezcal)", "Nombre de Dios", "Ficha en curaduría: horario, precio y teléfono pendientes de verificación en fuente oficial."]
    ];
    pendientes.forEach(function (p) { lista.appendChild(tarjetaHueco(p[0], p[1], p[2])); });
  }

  fetch(FICHAS_URL)
    .then(function (resp) {
      if (!resp.ok) throw new Error("sin fichas");
      return resp.json();
    })
    .then(function (data) {
      var fichas = Array.isArray(data) ? data : data.fichas || [];
      if (!fichas.length) { mostrarHuecos(); return; }
      lista.innerHTML = "";
      fichas.forEach(function (f) { lista.appendChild(tarjetaFicha(f)); });
      // Accesibilidad: contar fichas con revisión hecha.
      var conAcc = fichas.filter(function (f) { return f.accesibilidad; });
      if (estadoAcc) {
        estadoAcc.className = "";
        estadoAcc.textContent = conAcc.length > 0
          ? conAcc.length + " de " + fichas.length + " lugares tienen su revisión de accesibilidad verificada (ver sus fichas)."
          : "Ninguna ficha trae todavía su revisión de accesibilidad: pendiente de verificación en sitio o por llamada.";
      }
    })
    .catch(function () { mostrarHuecos(); });
})();
