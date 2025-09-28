// index.js — API WhatsApp con comportamiento humano + manejo de “new chat not found”

const express = require("express");
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode");
const fs = require("fs-extra");
const path = require("path");
const puppeteer = require("puppeteer");
const executablePath = puppeteer.executablePath();

const app = express();
const puerto = 3000;

app.get("/favicon.ico", (req, res) => res.status(204).end());
app.set("port", process.env.PORT || puerto);
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ limit: "25mb", extended: true }));
app.use("/static", express.static(__dirname + "/public"));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.listen(app.get("port"), () =>
  console.log("App running on port", app.get("port"))
);

// ---------- Sesiones ----------
const sessionDir = path.join(__dirname, "sessions");
if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

// ---------- Estado global ----------
let clients = {};
const initPromises = new Map(); // promesa viva hasta desconexión
const lastQr = new Map();
const sentHello = new Set();
const activeSends = new Set();

// ---------- Puppeteer ----------
const puppeteerConfig = {
  headless: true,
  executablePath,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--no-first-run",
    "--no-zygote",
    "--disable-gpu",
  ],
};

// ---------- Helpers ----------
function userDataDirFor(clientId) {
  return path.join(sessionDir, clientId, "puppeteer_profile");
}
const digits = (s) => (s || "").toString().replace(/[^\d]/g, "");

// ---------- Limpieza ----------
async function destroyClientSafely(client, clientId) {
  try {
    if (client && typeof client.destroy === "function") {
      await client.destroy();
      console.log(`Cliente ${clientId} destruido correctamente`);
    }
  } catch (e) {
    console.error(`Error al destruir cliente ${clientId}:`, e.message);
  }
}

async function cleanupPuppeteerProcess(clientId) {
  const userDataDir = userDataDirFor(clientId);
  const lockFile = path.join(userDataDir, "SingletonLock");
  try {
    if (await fs.pathExists(lockFile)) {
      await fs.remove(lockFile);
      console.log(`Lock file removido para ${clientId}`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  } catch (e) {
    console.error(`Error limpiando Puppeteer para ${clientId}:`, e.message);
  }
}

async function cleanupSession(clientId) {
  const sessionPath = path.join(sessionDir, clientId);
  const userDataDir = userDataDirFor(clientId);

  await cleanupPuppeteerProcess(clientId);

  try { await fs.remove(sessionPath); console.log(`Session path removido para ${clientId}`); }
  catch (e) { console.error(`[${clientId}] No pude borrar sessionPath:`, e.message); }

  try { await fs.remove(userDataDir); console.log(`User data dir removido para ${clientId}`); }
  catch (e) { console.error(`[${clientId}] No pude borrar user-data-dir:`, e.message); }

  lastQr.delete(clientId);
  sentHello.delete(clientId);
  activeSends.delete(clientId);
  delete clients[clientId];
  initPromises.delete(clientId);
}

// ---------- Cache wwebjs ----------
async function ensureCorrectCacheLocation(clientId) {
  const clientDir = path.join(sessionDir, clientId);
  const correctCachePath = path.join(clientDir, ".wwebjs_cache");
  const wrongCachePath = path.join(__dirname, ".wwebjs_cache");
  try {
    if (await fs.pathExists(wrongCachePath)) {
      if (await fs.pathExists(correctCachePath)) {
        await fs.remove(wrongCachePath);
      } else {
        await fs.move(wrongCachePath, correctCachePath, { overwrite: true });
      }
    }
  } catch (error) {
    console.error(`Error cache ${clientId}:`, error);
  }
}

function watchCacheDirectory() {
  const watchDir = path.join(__dirname, "sessions");
  fs.watch(watchDir, async (eventType, filename) => {
    if (filename === ".wwebjs_cache") {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const ids = Object.keys(clients);
      if (ids.length > 0) await ensureCorrectCacheLocation(ids[0]);
    }
  });
}

// ---------- Validación / creación de chat ----------
async function validatePhoneNumber(client, rawPhone) {
  try {
    const clean = digits(rawPhone);
    if (!clean) return null;
    const numberId = await client.getNumberId(clean); // { _serialized, exists }
    return numberId ? numberId._serialized : null;
  } catch (err) {
    console.error(`validatePhoneNumber(${rawPhone}) error:`, err.message);
    return null;
  }
}

async function createNewChat(client, raw) {
  console.log(`Intentando crear nuevo chat para: ${raw}`);
  try {
    const clean = digits(raw);
    const numberId = await client.getNumberId(clean);
    if (!numberId || (numberId.exists === false)) {
      console.log(`Número ${clean} no tiene WhatsApp`);
      return null;
    }
    const phoneId = numberId._serialized; // ej: 519xxxxxxxx@c.us
    console.log(`Número validado: ${phoneId}`);

    // 1) createChat (si tu versión lo soporta)
    try {
      if (typeof client.createChat === "function") {
        const chat = await client.createChat(phoneId);
        console.log(`Chat creado (createChat): ${chat.id._serialized}`);
        return chat.id._serialized;
      }
    } catch (e) {
      console.log(`createChat no disponible o falló: ${e.message}`);
    }

    // 2) vía contacto
    try {
      const contact = await client.getContactById(phoneId);
      if (contact) {
        await client.sendMessage(contact.id._serialized, ""); // crea el chat
        console.log(`Chat creado vía contacto: ${contact.id._serialized}`);
        return contact.id._serialized;
      }
    } catch (e) {
      console.log(`Método contacto falló: ${e.message}`);
    }

    // 3) último recurso: evaluar en página (puede romper con cambios de WA)
    try {
      if (client.pupPage && typeof client.pupPage.evaluate === "function") {
        const created = await client.pupPage.evaluate((id) => {
          return new Promise((resolve, reject) => {
            try {
              const w = window;
              if (!w.Store || !w.Store.Chat) {
                reject(new Error("WhatsApp Store no disponible"));
                return;
              }
              const found = w.Store.Chat.find((c) => c?.id?._serialized === id);
              if (found) return resolve(found.id._serialized);
              // @ts-ignore APIs internas
              w.Store.Chat.add({
                id,
                isGroup: false,
                isReadOnly: false,
                isArchived: false,
                isPinned: false,
                isMuted: false,
                muteExpiration: 0,
                name: id.split("@")[0],
                notSpam: true,
                contact: { id },
              })
                .then(() => resolve(id))
                .catch(reject);
            } catch (err) {
              reject(err);
            }
          });
        }, phoneId);
        if (created) {
          console.log(`Chat creado por script injection: ${created}`);
          return created;
        }
      }
    } catch (e) {
      console.log(`Script injection falló: ${e.message}`);
    }

    return phoneId; // al menos devuelve el id validado
  } catch (error) {
    console.error(`createNewChat error: ${error.message}`);
    return null;
  }
}

// ---------- ENVÍO ROBUSTO (maneja “new chat not found”) ----------
async function safeSendText(client, toSerialized, text) {
  try {
    const state = await client.getState();
    if (state !== "CONNECTED") {
      console.log(`safeSendText(${toSerialized}): cliente ${state}`);
      return false;
    }

    try {
      await client.sendMessage(toSerialized, text);
      console.log(`safeSendText(${toSerialized}): directo OK`);
      return true;
    } catch (directError) {
      console.log(`safeSendText(${toSerialized}) directo falló: ${directError.message}`);

      if (
        directError.message?.includes("new chat not found") ||
        directError.message?.includes("findChat")
      ) {
        const chatId = await createNewChat(client, toSerialized);
        if (chatId) {
          try {
            await client.sendMessage(chatId, text);
            console.log(`safeSendText(${toSerialized}): enviado a chat nuevo ${chatId}`);
            return true;
          } catch (e) {
            console.log(`safeSendText: reintento chat nuevo falló: ${e.message}`);
            await new Promise((r) => setTimeout(r, 2000));
            try {
              await client.sendMessage(chatId, text);
              console.log(`safeSendText(${toSerialized}): enviado con retraso`);
              return true;
            } catch (e2) {
              console.log(`safeSendText: último intento falló: ${e2.message}`);
            }
          }
        }
      }

      // formatos alternos por si ‘to’ venía raro
      const plain = digits(toSerialized);
      const candidates = Array.from(
        new Set([
          `${plain}@c.us`,
          plain.length === 9 ? `51${plain}@c.us` : `${plain}@c.us`,
        ])
      );
      for (const cand of candidates) {
        if (cand === toSerialized) continue;
        try {
          const id = await createNewChat(client, cand);
          if (id) {
            await client.sendMessage(id, text);
            console.log(`safeSendText: enviado usando formato alterno ${id}`);
            return true;
          }
        } catch (e) {
          console.log(`safeSendText: alterno ${cand} falló: ${e.message}`);
        }
      }
    }

    console.log(`safeSendText(${toSerialized}): todos los métodos fallaron`);
    return false;
  } catch (e) {
    console.error(`safeSendText(${toSerialized}) error general:`, e.message);
    return false;
  }
}

// ---------- COMPORTAMIENTO HUMANO ----------
const HUMAN_BEHAVIOR = {
  BASE_DELAY: 2000,                 // 2s base
  RANDOM_VARIANCE: [500, 3000],     // +0.5–3s
  OCCASIONAL_PAUSE_CHANCE: 0.15,    // 15% pausas adicionales
  OCCASIONAL_PAUSE_RANGE: [8000, 15000], // 8–15s
  SPEED_DECAY: 0.98,                // 2% más lento con cada mensaje
  MIN_DELAY: 1500,                  // 1.5s mínimo
  MAX_DELAY: 8000,                  // 8s máximo
  MAX_CONSECUTIVE_ERRORS: 3,        // 3 errores => cooldown
  ERROR_COOLDOWN: 30000,            // 30s cooldown
};

let currentDelay = HUMAN_BEHAVIOR.BASE_DELAY;
let consecutiveErrors = 0;
let messagesSentInSession = 0;

function getHumanDelay() {
  const [minVar, maxVar] = HUMAN_BEHAVIOR.RANDOM_VARIANCE;
  const randomVariance = Math.random() * (maxVar - minVar) + minVar;
  currentDelay = Math.min(
    Math.max(currentDelay * HUMAN_BEHAVIOR.SPEED_DECAY, HUMAN_BEHAVIOR.MIN_DELAY),
    HUMAN_BEHAVIOR.MAX_DELAY
  );
  const total = currentDelay + randomVariance;

  if (Math.random() < HUMAN_BEHAVIOR.OCCASIONAL_PAUSE_CHANCE) {
    const [minP, maxP] = HUMAN_BEHAVIOR.OCCASIONAL_PAUSE_RANGE;
    const extra = Math.random() * (maxP - minP) + minP;
    console.log(`💭 Pausa humana adicional: ${(extra / 1000).toFixed(1)}s`);
    return total + extra;
  }
  return total;
}

async function sendWithHumanBehavior(client, messages, botPrefix, urlNotificacion, maxMessages) {
  console.log(`${botPrefix}Iniciando envío humano de ${messages.length} mensajes`);

  const results = [];
  let successCount = 0;
  let errorCount = 0;

  currentDelay = HUMAN_BEHAVIOR.BASE_DELAY;
  consecutiveErrors = 0;
  messagesSentInSession = 0;

  for (let i = 0; i < messages.length && i < maxMessages; i++) {
    const m = messages[i];
    const numeroDestino = `${digits(m.numero)}@c.us`;

    console.log(`${botPrefix}Enviando ${i + 1}/${messages.length} a ${numeroDestino}`);
    try {
      const state = await client.getState();
      if (state !== "CONNECTED") throw new Error(`Cliente no conectado: ${state}`);

      const ok = await safeSendText(client, numeroDestino, m.mensaje);
      if (!ok) throw new Error("Fallo de envío");

      consecutiveErrors = 0;
      successCount++;
      messagesSentInSession++;

      results.push({ numero: digits(m.numero), mensaje: m.mensaje, estado: "Enviado" });

      if (urlNotificacion) {
        // aquí podrías hacer fetch/axios al callback si quieres
        console.log(`${botPrefix}Progreso: ${successCount}/${messages.length}`);
      }
    } catch (err) {
      consecutiveErrors++;
      errorCount++;
      console.error(`${botPrefix}❌ Error enviando ${i + 1}:`, err.message);
      results.push({
        numero: digits(m.numero),
        mensaje: m.mensaje,
        estado: `Error: ${err.message}`,
      });

      if (
        err.message.includes("Protocol error") ||
        err.message.includes("Execution context") ||
        err.message.includes("Session closed")
      ) {
        console.error(`${botPrefix}Error crítico, deteniendo`);
        break;
      }
    }

    if (i < messages.length - 1) {
      let delayTime;
      if (consecutiveErrors >= HUMAN_BEHAVIOR.MAX_CONSECUTIVE_ERRORS) {
        delayTime = HUMAN_BEHAVIOR.ERROR_COOLDOWN;
        console.log(`${botPrefix}😤 Pausa por errores: ${delayTime / 1000}s`);
        consecutiveErrors = 0;
      } else {
        delayTime = getHumanDelay();
      }
      console.log(`${botPrefix}⏳ Pausa humana: ${(delayTime / 1000).toFixed(1)}s`);
      await new Promise((r) => setTimeout(r, delayTime));
    }
  }

  const totalProcessed = successCount + errorCount;
  const finalStatus = errorCount === 0 ? "0" : successCount > 0 ? "0" : "-1";

  console.log(`${botPrefix}Envío completado: ${successCount} OK, ${errorCount} errores`);
  return {
    status: finalStatus,
    message: `Procesados: ${totalProcessed}, Exitosos: ${successCount}, Errores: ${errorCount}`,
    data: results,
    summary: {
      total: totalProcessed,
      successful: successCount,
      failed: errorCount,
      sessionMessages: messagesSentInSession,
    },
  };
}

// ---------- Mensaje de prueba ----------
async function sendPredeterminedMessage(client) {
  const ahora = new Date();
  const opcionesFecha = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  const fecha = ahora.toLocaleDateString("es-ES", opcionesFecha);
  const hora = ahora.toLocaleTimeString("es-ES");

  const mensaje =
    "Prueba de sincronización del sistema de notificaciones *IPS CONTROL*\r\n\r\n" +
    "📢 Si puede leer este mensaje significa que el servicio se encuentra sincronizado *GRACIAS POR SU PREFERENCIA*\r\n\r\n" +
    `📅 Fecha de comprobación / sincronización :\r\n\r\n*${fecha}*\r\n\r\n` +
    `⌚ Hora de la sincronización:\r\n\r\n*${hora}*`;

  const testNumber = "51907690125@c.us"; // tu número con país
  console.log(`Enviando mensaje de prueba a ${testNumber}...`);
  const ok = await safeSendText(client, testNumber, mensaje);
  if (!ok) {
    console.log("❌ No se pudo enviar mensaje de prueba, probando alterno");
    const alt = "907690125@c.us";
    await safeSendText(client, alt, mensaje);
  }
  return ok;
}

// ---------- Inicialización del cliente ----------
async function initializeClient(clientId) {
  if (initPromises.has(clientId)) return await initPromises.get(clientId);
  if (clients[clientId]?.info) return clients[clientId];

  const sessionPath = path.join(sessionDir, clientId);
  const cachePath = path.join(sessionPath, ".wwebjs_cache");
  if (!fs.existsSync(sessionPath)) fs.mkdirSync(sessionPath, { recursive: true });

  const initPromise = (async () => {
    await cleanupPuppeteerProcess(clientId);

    const tmpUserDataDir = userDataDirFor(clientId);
    try {
      if (await fs.pathExists(tmpUserDataDir)) await fs.remove(tmpUserDataDir);
      await fs.ensureDir(tmpUserDataDir);
    } catch (e) {
      console.error(`Error preparando userDataDir(${clientId}):`, e.message);
    }

    const client = new Client({
      authStrategy: new LocalAuth({ clientId, dataPath: sessionPath }),
      puppeteer: {
        ...puppeteerConfig,
        args: [
          ...puppeteerConfig.args,
          `--user-data-dir=${tmpUserDataDir}`,
          "--disable-background-timer-throttling",
          "--disable-backgrounding-occluded-windows",
          "--disable-renderer-backgrounding",
          "--no-default-browser-check",
        ],
      },
    });

    clients[clientId] = client;

    client.on("change_state", (s) => console.log(`[${clientId}] state:`, s));
    client.on("disconnected", (r) => console.log(`[${clientId}] disconnected event:`, r));
    client.on("qr", (qr) => { console.log(`QR generado para ${clientId}`); lastQr.set(clientId, qr); });

    client.on("ready", async () => {
      console.log(`Cliente ${clientId} listo!`);
      if (!fs.existsSync(cachePath)) {
        fs.mkdirSync(cachePath, { recursive: true });
        console.log(`Creando carpeta de caché en: ${cachePath}`);
      }
      lastQr.delete(clientId);

      if (!sentHello.has(clientId)) {
        setTimeout(async () => {
          try {
            const ok = await sendPredeterminedMessage(client);
            if (ok) sentHello.add(clientId);
          } catch (e) {
            console.error("No se pudo enviar el mensaje de prueba:", e.message);
          }
        }, 5000);
      }
    });

    client.on("auth_failure", async (msg) => {
      console.error(`Autenticación fallida para ${clientId}: ${msg}`);
      await destroyClientSafely(client, clientId);
      await cleanupSession(clientId);
    });

    client.on("disconnected", async (reason) => {
      console.log(`Cliente ${clientId} desconectado: ${reason}`);
      await destroyClientSafely(client, clientId);

      if (String(reason).toUpperCase().includes("LOGOUT")) {
        await cleanupSession(clientId);
        console.log(`(${clientId}) sesión eliminada. Vuelve a vincular en /scan-qr?clientId=${clientId}`);
      } else {
        lastQr.delete(clientId);
        delete clients[clientId];
        activeSends.delete(clientId);
        sentHello.delete(clientId);
        initPromises.delete(clientId);
      }
    });

    client.on("error", async (err) => {
      console.error(`Error del cliente ${clientId}:`, err);
      await destroyClientSafely(client, clientId);
      await cleanupSession(clientId);
    });

    await client.initialize();
    console.log(`Cliente ${clientId} inicializado correctamente.`);
    return client;
  })();

  initPromises.set(clientId, initPromise);
  try {
    const c = await initPromise;
    return c;
  } catch (e) {
    initPromises.delete(clientId);
    throw e;
  }
}

// ---------- /apinooficial ----------
app.post("/apinooficial", async (req, res) => {
  const {
    clientId,
    phone,
    type,
    message,
    op,
    token_qr,
    mensajes,
    bot,
    intervalo_mensaje,      // ignorado para “humano”
    cantidad_a_notificar,
    url_notificacion,
  } = req.body;

  const botPrefix = bot ? `${bot} : ` : "::::: ";
  const effectiveClientId = clientId || token_qr || "default";
  console.log(`${botPrefix}Procesando /apinooficial id=${effectiveClientId} op=${op}`);

  if (!effectiveClientId) {
    return res.status(400).json({ status: "-1", message: "Falta clientId o token_qr" });
  }

  if (op === "iniciarqr") {
    const url = `/scan-qr?clientId=${encodeURIComponent(effectiveClientId)}`;
    return res.json({ status: "0", message: "Abrir en navegador para vincular", url });
  }

  if (op === "sendmessagewk" || op === "registermessage") {
    try {
      if (activeSends.has(effectiveClientId)) {
        return res.status(409).json({
          status: "-1",
          message: "Cliente enviando mensajes actualmente. Intenta nuevamente.",
        });
      }

      const client = clients[effectiveClientId];
      if (!client || !client.info) {
        return res.status(503).json({
          status: "-1",
          message: `Cliente ${effectiveClientId} no inicializado. Vincula primero en /scan-qr`,
        });
      }

      try {
        const state = await client.getState();
        if (state !== "CONNECTED") {
          return res.status(503).json({ status: "-1", message: `Cliente no conectado (${state}).` });
        }
      } catch {
        return res.status(503).json({ status: "-1", message: "Cliente no disponible." });
      }

      // “Sin límites artificiales”: respeta cantidad_a_notificar o sin tope.
      const maxMessages = cantidad_a_notificar ? parseInt(cantidad_a_notificar, 10) : Number.MAX_SAFE_INTEGER;

      let messagesToSend = [];
      if (Array.isArray(mensajes) && mensajes.length > 0) {
        messagesToSend = mensajes.slice(0, maxMessages).map((msg) => ({
          numero: msg.phone,
          mensaje: msg.message,
          estado: "Pendiente",
        }));
        console.log(`${botPrefix}Inicio envío humano de ${messagesToSend.length} mensajes`);
      } else if (phone && type && message) {
        messagesToSend = [{ numero: phone, mensaje: message, estado: "Pendiente" }];
        console.log(`${botPrefix}Enviando mensaje individual a ${phone}`);
      } else {
        return res.status(400).json({ status: "-1", message: "No hay mensajes válidos para enviar" });
      }

      activeSends.add(effectiveClientId);
      try {
        const result = await sendWithHumanBehavior(
          client,
          messagesToSend,
          botPrefix,
          url_notificacion,
          maxMessages
        );
        console.log(`${botPrefix}Fin envío humano:`, JSON.stringify(result));
        return res.status(200).json(result);
      } finally {
        activeSends.delete(effectiveClientId);
      }
    } catch (err) {
      console.error(`${botPrefix}Error al enviar mensajes:`, err);
      return res.status(500).json({ status: "-1", message: `Error al enviar: ${err.message}` });
    }
  }

  console.log(`${botPrefix}Operación no soportada: ${op}`);
  return res.status(400).json({ status: "-1", message: `Operación no soportada: ${op}` });
});

// ---------- /scan-qr (robusto, no reinicializa si ya está conectado) ----------
app.get("/scan-qr", async (req, res) => {
  const clientId = req.query.clientId || "default";
  console.log(`=== /scan-qr solicitado para: ${clientId} ===`);

  try {
    if (activeSends.has(clientId)) {
      return res.render("show-qr", {
        qrCode: null,
        clientId,
        initialMessage: {
          title: "Sesión ocupada",
          text: "El cliente está enviando mensajes. Vuelve a abrir esta página cuando termine.",
          icon: "info",
        },
      });
    }

    const client = clients[clientId];
    console.log(`${clientId} client exists:`, !!client);

    if (client) {
      console.log(`${clientId} client.info exists:`, !!client.info);

      if (client.info) {
        try {
          const state = await client.getState();
          console.log(`${clientId} estado actual: ${state}`);

          if (state === "CONNECTED") {
            return res.render("show-qr", {
              qrCode: null,
              clientId,
              initialMessage: {
                title: "Api Whatsapp Wisp Lan Pro - Ya activo!",
                text: "Excelente! Ya tienes una sesión de WhatsApp activa y lista para usar.",
                icon: "success",
              },
            });
          } else if (state === "OPENING" || state === "INITIALIZING") {
            return res.render("show-qr", {
              qrCode: null,
              clientId,
              initialMessage: {
                title: "Inicializando...",
                text: `El cliente se está inicializando (${state}). Refresca en unos segundos.`,
                icon: "info",
              },
            });
          } else {
            return res.render("show-qr", {
              qrCode: null,
              clientId,
              initialMessage: {
                title: "Reconectando...",
                text: `Estado actual: ${state}. Puede estar reconectándose automáticamente.`,
                icon: "info",
              },
            });
          }
        } catch (e) {
          console.error(`${clientId} error getState:`, e.message);
          return res.render("show-qr", {
            qrCode: null,
            clientId,
            initialMessage: {
              title: "Error temporal",
              text: "Error verificando estado del cliente. Refresca en unos segundos.",
              icon: "warning",
            },
          });
        }
      } else {
        if (initPromises.has(clientId)) {
          return res.render("show-qr", {
            qrCode: null,
            clientId,
            initialMessage: {
              title: "Inicializando...",
              text: "Inicialización en progreso, espera...",
              icon: "info",
            },
          });
        }
        if (lastQr.has(clientId)) {
          const qr = lastQr.get(clientId);
          return qrcode.toDataURL(qr, (err, url) => {
            if (err) {
              return res.render("show-qr", {
                qrCode: null,
                clientId,
                initialMessage: { title: "Error", text: "Error al generar QR.", icon: "error" },
              });
            }
            return res.render("show-qr", { qrCode: url, clientId, initialMessage: null });
          });
        }
      }
    }

    // No hay cliente funcional: inicializar
    if (initPromises.has(clientId)) {
      try { await initPromises.get(clientId); } catch (e) { console.error(`${clientId} init falló:`, e.message); }
    } else {
      await initializeClient(clientId);
    }

    if (clients[clientId]?.info) {
      return res.render("show-qr", {
        qrCode: null,
        clientId,
        initialMessage: {
          title: "Api Whatsapp Wisp Lan Pro - Listo!",
          text: "Cliente inicializado correctamente.",
          icon: "success",
        },
      });
    }

    if (lastQr.has(clientId)) {
      const qr = lastQr.get(clientId);
      return qrcode.toDataURL(qr, (err, url) => {
        if (err) {
          return res.render("show-qr", {
            qrCode: null,
            clientId,
            initialMessage: { title: "Error", text: "Error generando QR.", icon: "error" },
          });
        }
        return res.render("show-qr", { qrCode: url, clientId, initialMessage: null });
      });
    }

    let responded = false;
    const onQr = (qr) => {
      if (responded) return;
      responded = true;
      try { clients[clientId]?.removeListener("qr", onQr); } catch {}
      qrcode.toDataURL(qr, (err, url) => {
        if (err) {
          return res.render("show-qr", {
            qrCode: null,
            clientId,
            initialMessage: { title: "Error", text: "Error generando QR.", icon: "error" },
          });
        }
        return res.render("show-qr", { qrCode: url, clientId, initialMessage: null });
      });
    };
    clients[clientId]?.once("qr", onQr);

    setTimeout(() => {
      if (responded) return;
      responded = true;
      try { clients[clientId]?.removeListener("qr", onQr); } catch {}
      return res.render("show-qr", {
        qrCode: null,
        clientId,
        initialMessage: {
          title: "Tiempo Agotado",
          text: "No se generó QR. Refresca la página.",
          icon: "error",
        },
      });
    }, 90000);
  } catch (error) {
    console.error(`=== ERROR en /scan-qr para ${clientId}:`, error);
    return res.render("show-qr", {
      qrCode: null,
      clientId,
      initialMessage: {
        title: "Error de Inicialización",
        text: `Error: ${error.message}`,
        icon: "error",
      },
    });
  }
});

// ---------- Healthcheck ----------
app.get("/check-session", async (req, res) => {
  const clientId = req.query.clientId;
  if (!clientId) return res.status(400).json({ status: "-1", message: "El ID del cliente es necesario." });

  const client = clients[clientId];
  if (!client) return res.json({ status: "-1", message: "Cliente no encontrado." });
  if (!client.info) return res.json({ status: "-1", message: "Cliente no autenticado." });

  try {
    const state = await client.getState();
    if (state === "CONNECTED") return res.json({ status: "1", message: "Sesión activa y conectada." });
    return res.json({ status: "0", message: `Sesión autenticada pero estado: ${state}` });
  } catch (error) {
    return res.json({ status: "-1", message: `Error verificando estado: ${error.message}` });
  }
});

// ---------- Debug ----------
app.get("/debug-client", (req, res) => {
  const clientId = req.query.clientId;
  if (!clientId) return res.status(400).json({ error: "clientId requerido" });

  const client = clients[clientId];
  res.json({
    clientId,
    exists: !!client,
    hasInfo: !!client?.info,
    hasInitPromise: initPromises.has(clientId),
    hasQr: lastQr.has(clientId),
    isSending: activeSends.has(clientId),
    sentHelloAlready: sentHello.has(clientId),
    clientKeys: client ? Object.keys(client).slice(0, 5) : null,
  });
});

// ---------- Grupos ----------
app.post("/listgroups", async (req, res) => {
  try {
    const { token_qr } = req.body;
    const client = clients[token_qr];
    if (!client) {
      return res.send({
        status: "1",
        message: "No se puede inicializar la sesión enviada de WhatsApp, genere un nuevo token",
      });
    }
    const chats = await client.getChats();
    const grupos = chats
      .filter((c) => c.isGroup)
      .map((g) => ({ id_grupo: g.id._serialized, nombre_grupo: g.name }));
    return res.send({ status: "0", message: "OK", data: grupos });
  } catch (error) {
    console.error("ERROR listgroups:", error);
    return res.send({ status: "-1", message: `ERROR: ${error.message}` });
  }
});

app.post("/optener_lista_del_grupo", async (req, res) => {
  try {
    const { token_qr, group_id } = req.body;
    const groupId = group_id + "@g.us";
    const client = clients[token_qr];
    if (!client) {
      return res.send({
        status: "1",
        message: "No se puede inicializar la sesión enviada de WhatsApp, genere un nuevo token",
      });
    }
    const chat = await client.getChatById(groupId);
    if (!chat || !chat.isGroup) {
      return res.send({ status: "2", message: "El ID proporcionado no corresponde a un grupo válido" });
    }
    const participants = await chat.participants;
    const memberList = participants.map((p) => ({ numero: p.id.user }));
    return res.send({ status: "0", message: "OK", data: { nombre_grupo: chat.name, miembros: memberList } });
  } catch (error) {
    console.error("ERROR optener_lista_del_grupo:", error);
    return res.send({ status: "-1", message: `ERROR: ${error.message}` });
  }
});

// ---------- Estado rápido ----------
app.get("/status/:clientId", async (req, res) => {
  const clientId = req.params.clientId;
  const client = clients[clientId];

  if (!client) return res.json({ status: "NO_CLIENT", message: "Cliente no existe" });
  if (!client.info) return res.json({ status: "NOT_AUTHENTICATED", message: "No autenticado" });

  try {
    const state = await client.getState();
    return res.json({ status: "OK", state, message: `Estado: ${state}` });
  } catch (e) {
    return res.json({ status: "ERROR", message: e.message });
  }
});

// ---------- Limpieza forzada ----------
app.post("/force-cleanup", async (req, res) => {
  const { clientId } = req.body;
  if (!clientId) return res.status(400).json({ status: "-1", message: "clientId requerido" });

  try {
    if (clients[clientId]) await destroyClientSafely(clients[clientId], clientId);
    await cleanupSession(clientId);
    res.json({ status: "0", message: `Cliente ${clientId} limpiado exitosamente` });
  } catch (error) {
    console.error(`Error limpiando ${clientId}:`, error);
    res.status(500).json({ status: "-1", message: error.message });
  }
});

watchCacheDirectory();
