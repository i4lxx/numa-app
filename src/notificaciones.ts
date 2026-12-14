import * as Notifications from "expo-notifications";
import * as Speech from "expo-speech";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// ---------- Voz ----------
// Si el usuario activa "Avisos con voz", Numa lee en voz alta el aviso
// (qué medicamento toca, qué cita viene) cuando la notificación llega con la
// app abierta, o cuando el usuario toca la notificación.

const CLAVE_VOZ = "numa_voz";
let vozCache: boolean | null = null;

export async function vozActivada(): Promise<boolean> {
  if (vozCache !== null) return vozCache;
  try {
    vozCache = (await AsyncStorage.getItem(CLAVE_VOZ)) === "1";
  } catch {
    vozCache = false;
  }
  return vozCache;
}

export async function guardarVoz(activa: boolean) {
  vozCache = activa;
  try {
    await AsyncStorage.setItem(CLAVE_VOZ, activa ? "1" : "0");
  } catch {}
}

export function hablar(texto: string) {
  try {
    Speech.stop();
    Speech.speak(texto, { language: "es-MX", rate: 0.9 });
  } catch {}
}

function limpiarParaVoz(texto: string) {
  return texto.replace(/[\p{Extended_Pictographic}️]/gu, "").replace(/\s+/g, " ").trim();
}

// Le dice al sistema cómo comportarse cuando llega una notificación
// mientras la app está abierta (mostrarla igual, con sonido y, si toca, con voz).
Notifications.setNotificationHandler({
  handleNotification: async (notificacion) => {
    const voz = notificacion.request.content.data?.voz;
    if (typeof voz === "string" && (await vozActivada())) hablar(voz);
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

/** Cuando el usuario TOCA una notificación, se lee en voz alta si la voz está activa. */
export function escucharToquesDeNotificacion() {
  return Notifications.addNotificationResponseReceivedListener(async (resp) => {
    const voz = resp.notification.request.content.data?.voz;
    if (typeof voz === "string" && (await vozActivada())) hablar(voz);
  });
}

// ---------- Permisos ----------

export async function pedirPermisoNotificaciones(): Promise<boolean> {
  if (Platform.OS === "android") {
    // Obligatorio en Android: sin esto, las notificaciones se bloquean en silencio
    await Notifications.setNotificationChannelAsync("default", {
      name: "Numa",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const actual = await Notifications.getPermissionsAsync();
  if (actual.status === "granted") return true;
  const pedido = await Notifications.requestPermissionsAsync();
  return pedido.status === "granted";
}

// ---------- Programar / cancelar ----------

/**
 * Programa una notificación para una fecha exacta en el futuro.
 * Regresa el id de la notificación (para poder cancelarla despues),
 * o null si la fecha ya pasó (no tiene caso programarla).
 * `vozTexto` es lo que se dirá en voz alta (si el usuario activó la voz).
 */
export async function programarNotificacion(
  titulo: string,
  cuerpo: string,
  fecha: Date,
  vozTexto?: string,
  extra?: { categoria?: string; data?: Record<string, unknown> }
): Promise<string | null> {
  if (fecha.getTime() <= Date.now()) return null;

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: titulo,
      body: cuerpo,
      sound: true,
      data: { ...(extra?.data || {}), voz: vozTexto || limpiarParaVoz(`${titulo}. ${cuerpo}`) },
      ...(extra?.categoria ? { categoryIdentifier: extra.categoria } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fecha,
    },
  });
  return id;
}

/**
 * Avisos de una cita: 12 horas antes, 1 hora antes y a la hora de la cita.
 * Los que ya pasaron se omiten. Regresa los ids separados por coma (o null).
 */
export async function programarRecordatoriosCita(
  titulo: string,
  fechaHora: Date,
  personaNombre?: string | null
): Promise<string | null> {
  const quien = personaNombre ? ` (${personaNombre})` : "";
  const horaTxt = fechaHora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
  const avisos = [
    { horas: 12, titulo: "📅 Cita en 12 horas", voz: "Tienes una cita en doce horas" },
    { horas: 1, titulo: "📅 Cita en 1 hora", voz: "Tienes una cita en una hora" },
    { horas: 0, titulo: "📅 Es la hora de tu cita", voz: "Es la hora de tu cita" },
  ];

  const ids: string[] = [];
  for (const a of avisos) {
    const cuando = new Date(fechaHora.getTime() - a.horas * 60 * 60 * 1000);
    const id = await programarNotificacion(
      a.titulo,
      `${titulo}${quien} · ${horaTxt}`,
      cuando,
      `${a.voz}${personaNombre ? ` de ${personaNombre}` : ""}: ${limpiarParaVoz(titulo)}`
    );
    if (id) ids.push(id);
  }
  return ids.length ? ids.join(",") : null;
}

// ---------- Botones en las notificaciones de medicamentos ----------
// "Ya la tomé" y "Aún no (10 min)" en el aviso; en el segundo aviso (si no se
// confirmó), también "Avisar a mi familiar" cuando hay un familiar guardado.

export const CATEGORIA_TOMA = "numa_toma";
export const CATEGORIA_TOMA_FAMILIAR = "numa_toma_familiar";

export async function registrarCategoriasDeAvisos() {
  try {
    const basicas = [
      { identifier: "tomada", buttonTitle: "Ya la tomé", options: { opensAppToForeground: true } },
      { identifier: "posponer", buttonTitle: "Aún no (10 min)", options: { opensAppToForeground: true } },
    ];
    await Notifications.setNotificationCategoryAsync(CATEGORIA_TOMA, basicas);
    await Notifications.setNotificationCategoryAsync(CATEGORIA_TOMA_FAMILIAR, [
      ...basicas,
      { identifier: "familiar", buttonTitle: "Avisar a mi familiar", options: { opensAppToForeground: true } },
    ]);
  } catch {}
}

/** Aviso de la próxima toma de un medicamento (con voz: "Es hora de que tomes ..."). */
export async function programarMedicamento(
  nombre: string,
  dosis: string | null | undefined,
  personaNombre: string | null | undefined,
  fecha: Date,
  medId?: number
): Promise<string | null> {
  const detalle = `${nombre}${dosis ? ` (${dosis})` : ""}`;
  const cuerpo = personaNombre ? `${personaNombre}: ${detalle}` : detalle;
  const voz = `Es hora de que ${personaNombre ? `${personaNombre} tome` : "tomes"} ${nombre}${
    dosis ? `, ${dosis}` : ""
  }`;
  return programarNotificacion(
    "💊 Hora de tu medicamento",
    cuerpo,
    fecha,
    voz,
    medId ? { categoria: CATEGORIA_TOMA, data: { tipo: "toma", medId } } : undefined
  );
}

/** Segundo aviso, por si la toma no se confirmó: "¿Ya tomaste ...?". */
export async function programarSeguimientoToma(
  nombre: string,
  personaNombre: string | null | undefined,
  fecha: Date,
  medId: number,
  conFamiliar: boolean
): Promise<string | null> {
  const quien = personaNombre ? `${personaNombre} ya tomó` : "Ya tomaste";
  return programarNotificacion(
    `⏰ ¿${quien} ${nombre}?`,
    "Aún no se ha confirmado esta toma. Toca para confirmarla o posponla.",
    fecha,
    `${quien} ${nombre}? Aún no lo confirmas.`,
    {
      categoria: conFamiliar ? CATEGORIA_TOMA_FAMILIAR : CATEGORIA_TOMA,
      data: { tipo: "toma", medId, seguimiento: true },
    }
  );
}

/** Notificación inmediata (por ejemplo: "se están acabando tus pastillas"). */
export async function avisoInmediato(titulo: string, cuerpo: string) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: titulo, body: cuerpo, sound: true, data: { voz: limpiarParaVoz(`${titulo}. ${cuerpo}`) } },
      trigger: null,
    });
  } catch {}
}

/** Quita de la barra de notificaciones los avisos ya mostrados de un medicamento. */
export async function descartarAvisosDeMedicamento(medId: number) {
  try {
    const presentes = await Notifications.getPresentedNotificationsAsync();
    for (const n of presentes) {
      const d = n.request.content.data as Record<string, unknown> | undefined;
      if (d && Number(d.medId) === medId) {
        await Notifications.dismissNotificationAsync(n.request.identifier);
      }
    }
  } catch {}
}

/** Cancela una o varias notificaciones (ids separados por coma). No truena si ya no existen. */
export async function cancelarNotificacion(id: string | null | undefined) {
  if (!id) return;
  for (const uno of id.split(",")) {
    try {
      await Notifications.cancelScheduledNotificationAsync(uno);
    } catch (e) {
      // ya no existía o ya se disparó, no pasa nada
    }
  }
}
