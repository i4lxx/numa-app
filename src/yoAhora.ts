import { Platform } from "react-native";

/**
 * "Yo ahora": lee lo que tu reloj/pulsera ya guardó en Health Connect (Android).
 *
 * Numa NO se conecta al reloj por Bluetooth. El reloj manda sus datos a su
 * app (Samsung Health, Fitbit, Google Fit, Mi Fitness...), esa app los pasa
 * a Health Connect y Numa solo los LEE de ahí. No se guardan en Numa ni se
 * mandan a ningún lado: se leen y se muestran en pantalla.
 *
 * Por ahora solo Android. En iPhone esto se haría con HealthKit (pendiente).
 */

// La librería es solo de Android: la cargamos únicamente ahí para que
// iOS y web no truenen al importar este archivo.
function hc(): any {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require("react-native-health-connect");
}

export type Lectura = {
  clave: string;
  emoji: string;
  titulo: string;
  valor: string; // ya formateado, ej. "72"
  unidad: string; // ej. "lpm"
  detalle?: string; // ej. "Hoy: 58–112 lpm"
  hora: Date | null; // cuándo se midió
};

export type EstadoYoAhora =
  | "no_android" // iPhone o web
  | "no_instalado" // el celular no tiene Health Connect
  | "actualizar" // Health Connect necesita actualizarse
  | "sin_permiso" // no ha dado permiso a Numa
  | "sin_datos" // hay permiso pero no hay lecturas recientes (no hay reloj sincronizando)
  | "listo";

export type ResultadoYoAhora = {
  estado: EstadoYoAhora;
  lecturas: Lectura[];
  fuente: string | null; // ej. "Galaxy Watch6 · Samsung Health"
  ultimaLectura: Date | null;
};

// Lo que le pedimos a Health Connect (solo lectura)
const TIPOS = [
  "HeartRate",
  "RestingHeartRate",
  "BloodPressure",
  "OxygenSaturation",
  "HeartRateVariabilityRmssd",
  "RespiratoryRate",
  "BodyTemperature",
  "Steps",
  "ActiveCaloriesBurned",
  "SleepSession",
] as const;

// Valores de SdkAvailabilityStatus de Health Connect
const SDK_DISPONIBLE = 3;
const SDK_REQUIERE_ACTUALIZAR = 2;

// Nombres bonitos para las apps de origen más comunes
const APPS_CONOCIDAS: Record<string, string> = {
  "com.sec.android.app.shealth": "Samsung Health",
  "com.google.android.apps.fitness": "Google Fit",
  "com.fitbit.FitbitMobile": "Fitbit",
  "com.google.android.apps.healthdata": "Health Connect",
  "com.xiaomi.wearable": "Mi Fitness",
  "com.mi.health": "Mi Fitness",
  "com.huami.watch.hmwatchmanager": "Zepp",
  "com.garmin.android.apps.connectmobile": "Garmin Connect",
  "com.withings.wiscale2": "Withings",
  "com.ouraring.oura": "Oura",
  "com.whoop.android": "WHOOP",
};

let inicializado = false;

async function iniciar(): Promise<EstadoYoAhora | null> {
  if (Platform.OS !== "android") return "no_android";
  try {
    const lib = hc();
    const status = await lib.getSdkStatus();
    if (status === SDK_REQUIERE_ACTUALIZAR) return "actualizar";
    if (status !== SDK_DISPONIBLE) return "no_instalado";
    if (!inicializado) {
      inicializado = await lib.initialize();
    }
    return inicializado ? null : "no_instalado";
  } catch (e) {
    console.log("Health Connect no disponible", e);
    return "no_instalado";
  }
}

async function permisosConcedidos(): Promise<Set<string>> {
  try {
    const concedidos: { recordType: string; accessType: string }[] =
      await hc().getGrantedPermissions();
    return new Set(concedidos.filter((p) => p.accessType === "read").map((p) => p.recordType));
  } catch {
    return new Set();
  }
}

/** Abre la ventana de Android para que el usuario elija qué datos compartir. */
export async function pedirPermisosYoAhora(): Promise<boolean> {
  const error = await iniciar();
  if (error) return false;
  try {
    const concedidos = await hc().requestPermission(
      TIPOS.map((recordType) => ({ accessType: "read", recordType }))
    );
    return Array.isArray(concedidos) && concedidos.length > 0;
  } catch (e) {
    console.log("No se pudieron pedir permisos", e);
    return false;
  }
}

/** Abre la configuración de Health Connect (para cambiar permisos o instalarlo). */
export function abrirAjustesHealthConnect() {
  try {
    hc().openHealthConnectSettings();
  } catch {}
}

// ---------- Utilidades ----------

function rango(desde: Date, hasta = new Date()) {
  return {
    timeRangeFilter: {
      operator: "between",
      startTime: desde.toISOString(),
      endTime: hasta.toISOString(),
    },
  };
}

function haceHoras(h: number) {
  return new Date(Date.now() - h * 3600 * 1000);
}

function inicioDeHoy() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function leer(tipo: string, desde: Date): Promise<any[]> {
  try {
    const res = await hc().readRecords(tipo, rango(desde));
    // v2+ regresa { records }, versiones viejas regresaban el arreglo directo
    return Array.isArray(res) ? res : res?.records || [];
  } catch (e) {
    console.log(`No se pudo leer ${tipo}`, e);
    return [];
  }
}

function fechaDe(r: any): Date | null {
  const t = r?.time || r?.endTime || r?.startTime;
  return t ? new Date(t) : null;
}

function masReciente<T>(registros: T[], fecha: (r: T) => Date | null): T | null {
  let mejor: T | null = null;
  let mejorT = -Infinity;
  for (const r of registros) {
    const t = fecha(r)?.getTime() ?? -Infinity;
    if (t > mejorT) {
      mejor = r;
      mejorT = t;
    }
  }
  return mejor;
}

function redondear(n: number, decimales = 0) {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}

/** Saca "Galaxy Watch6 · Samsung Health" de los metadatos del registro */
function describirFuente(r: any): string | null {
  const m = r?.metadata;
  if (!m) return null;
  const modelo = m.device?.model || m.device?.manufacturer || null;
  const app = m.dataOrigin ? APPS_CONOCIDAS[m.dataOrigin] || m.dataOrigin : null;
  if (modelo && app) return `${modelo} · ${app}`;
  return modelo || app;
}

// ---------- Lectura principal ----------

export async function leerYoAhora(): Promise<ResultadoYoAhora> {
  const vacio = (estado: EstadoYoAhora): ResultadoYoAhora => ({
    estado,
    lecturas: [],
    fuente: null,
    ultimaLectura: null,
  });

  const error = await iniciar();
  if (error) return vacio(error);

  const permisos = await permisosConcedidos();
  if (permisos.size === 0) return vacio("sin_permiso");

  const lecturas: Lectura[] = [];
  const registrosVitales: any[] = []; // para saber de dónde vienen y qué tan recientes son
  const hace24h = haceHoras(24);
  const hoy = inicioDeHoy();

  // ---- Ritmo cardiaco ----
  if (permisos.has("HeartRate")) {
    const registros = await leer("HeartRate", hace24h);
    const muestras: { t: Date; bpm: number; r: any }[] = [];
    for (const r of registros) {
      for (const s of r.samples || []) {
        if (s?.time && typeof s.beatsPerMinute === "number") {
          muestras.push({ t: new Date(s.time), bpm: s.beatsPerMinute, r });
        }
      }
    }
    if (muestras.length) {
      muestras.sort((a, b) => a.t.getTime() - b.t.getTime());
      const ultima = muestras[muestras.length - 1];
      const deHoy = muestras.filter((m) => m.t >= hoy).map((m) => m.bpm);
      registrosVitales.push(ultima.r);
      lecturas.push({
        clave: "ritmo",
        emoji: "❤️",
        titulo: "Ritmo cardiaco",
        valor: String(Math.round(ultima.bpm)),
        unidad: "lpm",
        detalle: deHoy.length > 1
          ? `Hoy: ${Math.round(Math.min(...deHoy))}–${Math.round(Math.max(...deHoy))} lpm`
          : undefined,
        hora: ultima.t,
      });
    }
  }

  // ---- Ritmo en reposo ----
  if (permisos.has("RestingHeartRate")) {
    const r = masReciente(await leer("RestingHeartRate", haceHoras(48)), fechaDe);
    if (r && typeof r.beatsPerMinute === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "reposo",
        emoji: "🫀",
        titulo: "Ritmo en reposo",
        valor: String(Math.round(r.beatsPerMinute)),
        unidad: "lpm",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Presión arterial (solo si el reloj o un baumanómetro la registran) ----
  if (permisos.has("BloodPressure")) {
    const r = masReciente(await leer("BloodPressure", haceHoras(72)), fechaDe);
    const sis = r?.systolic?.inMillimetersOfMercury;
    const dia = r?.diastolic?.inMillimetersOfMercury;
    if (typeof sis === "number" && typeof dia === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "presion",
        emoji: "🩺",
        titulo: "Presión arterial",
        valor: `${Math.round(sis)}/${Math.round(dia)}`,
        unidad: "mmHg",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Oxigenación ----
  if (permisos.has("OxygenSaturation")) {
    const r = masReciente(await leer("OxygenSaturation", hace24h), fechaDe);
    if (r && typeof r.percentage === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "oxigeno",
        emoji: "🫁",
        titulo: "Oxigenación",
        valor: String(Math.round(r.percentage)),
        unidad: "%",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Variabilidad del ritmo ----
  if (permisos.has("HeartRateVariabilityRmssd")) {
    const r = masReciente(await leer("HeartRateVariabilityRmssd", haceHoras(48)), fechaDe);
    if (r && typeof r.heartRateVariabilityMillis === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "variabilidad",
        emoji: "📊",
        titulo: "Variabilidad del ritmo",
        valor: String(Math.round(r.heartRateVariabilityMillis)),
        unidad: "ms",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Respiración ----
  if (permisos.has("RespiratoryRate")) {
    const r = masReciente(await leer("RespiratoryRate", haceHoras(48)), fechaDe);
    if (r && typeof r.rate === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "respiracion",
        emoji: "🌬️",
        titulo: "Respiración",
        valor: String(redondear(r.rate, 1)),
        unidad: "rpm",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Temperatura ----
  if (permisos.has("BodyTemperature")) {
    const r = masReciente(await leer("BodyTemperature", hace24h), fechaDe);
    const c = r?.temperature?.inCelsius;
    if (typeof c === "number") {
      registrosVitales.push(r);
      lecturas.push({
        clave: "temperatura",
        emoji: "🌡️",
        titulo: "Temperatura",
        valor: String(redondear(c, 1)),
        unidad: "°C",
        hora: fechaDe(r),
      });
    }
  }

  // ---- Pasos de hoy (se agregan para no contar doble celular + reloj) ----
  if (permisos.has("Steps")) {
    let pasos: number | null = null;
    try {
      const ag = await hc().aggregateRecord({ recordType: "Steps", ...rango(hoy) });
      if (typeof ag?.COUNT_TOTAL === "number") pasos = ag.COUNT_TOTAL;
    } catch {}
    if (pasos === null) {
      const registros = await leer("Steps", hoy);
      if (registros.length) pasos = registros.reduce((s, r) => s + (r.count || 0), 0);
    }
    if (pasos !== null && pasos > 0) {
      lecturas.push({
        clave: "pasos",
        emoji: "👟",
        titulo: "Pasos hoy",
        valor: pasos.toLocaleString("es-MX"),
        unidad: "",
        hora: null,
      });
    }
  }

  // ---- Calorías activas de hoy ----
  if (permisos.has("ActiveCaloriesBurned")) {
    let kcal: number | null = null;
    try {
      const ag = await hc().aggregateRecord({ recordType: "ActiveCaloriesBurned", ...rango(hoy) });
      if (typeof ag?.ACTIVE_CALORIES_TOTAL?.inKilocalories === "number") {
        kcal = ag.ACTIVE_CALORIES_TOTAL.inKilocalories;
      }
    } catch {}
    if (kcal !== null && kcal > 0) {
      lecturas.push({
        clave: "calorias",
        emoji: "🔥",
        titulo: "Calorías activas",
        valor: String(Math.round(kcal)),
        unidad: "kcal",
        hora: null,
      });
    }
  }

  // ---- Sueño de anoche ----
  if (permisos.has("SleepSession")) {
    const r = masReciente(await leer("SleepSession", haceHoras(30)), (s: any) =>
      s?.endTime ? new Date(s.endTime) : null
    );
    if (r?.startTime && r?.endTime) {
      const minutos = (new Date(r.endTime).getTime() - new Date(r.startTime).getTime()) / 60000;
      if (minutos > 0) {
        lecturas.push({
          clave: "sueno",
          emoji: "😴",
          titulo: "Sueño",
          valor: `${Math.floor(minutos / 60)} h ${Math.round(minutos % 60)}`,
          unidad: "min",
          hora: new Date(r.endTime),
        });
      }
    }
  }

  // "Hay un reloj conectado" = hay signos vitales recientes (no solo pasos del celular)
  if (registrosVitales.length === 0) {
    return { ...vacio("sin_datos"), lecturas };
  }

  const masNuevo = masReciente(registrosVitales, fechaDe);
  const ultimaLectura = lecturas
    .map((l) => l.hora)
    .filter((h): h is Date => !!h)
    .sort((a, b) => b.getTime() - a.getTime())[0] || null;

  return {
    estado: "listo",
    lecturas,
    fuente: describirFuente(masNuevo),
    ultimaLectura,
  };
}

/** "hace 5 min", "hace 2 h", "ayer 22:10" */
export function haceCuanto(fecha: Date | null): string {
  if (!fecha) return "";
  const min = Math.round((Date.now() - fecha.getTime()) / 60000);
  if (min < 1) return "justo ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return fecha.toLocaleString("es-MX", { weekday: "short", hour: "2-digit", minute: "2-digit" });
}
