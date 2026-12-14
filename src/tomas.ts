import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { Alert } from "react-native";
import {
  actualizarCantidadMedicamento,
  actualizarProgramacionMedicamento,
  agregarMedicamento,
  listarMedicamentosActivos,
  Medicamento,
  obtenerMedicamento,
  obtenerPerfil,
  registrarToma,
  terminarMedicamento,
  ultimaTomaDe,
} from "./db/database";
import {
  avisoInmediato,
  cancelarNotificacion,
  descartarAvisosDeMedicamento,
  hablar,
  programarMedicamento,
  programarSeguimientoToma,
  vozActivada,
} from "./notificaciones";
import { escribirAFamiliar, obtenerFamiliar } from "./familiar";
import { registrarEvento } from "./analytics";

/**
 * Todo lo que pasa alrededor de una toma de medicamento vive aquí, para que
 * las pantallas y los botones de las notificaciones hagan exactamente lo mismo:
 *
 * - Programar el aviso de la siguiente toma y un segundo aviso 30 min después
 *   ("¿Ya tomaste...?") por si no se confirma.
 * - Confirmar una toma: registrarla, descontar una pastilla, avisar si se están
 *   acabando y programar la siguiente desde ese momento.
 * - Posponer 10 minutos.
 * - Terminar el tratamiento solo cuando pasa su fecha de fin.
 * - Escribirle al familiar de confianza si la toma no se confirma.
 */

const HORA = 60 * 60 * 1000;
export const MINUTOS_POSPONER = 10;
export const MINUTOS_SEGUIMIENTO = 30;

// ---------- Ayudas para las pantallas ----------

/** A partir de cuántas pastillas se avisa que se están acabando (3 días de tratamiento). */
export function umbralPocas(med: Pick<Medicamento, "frecuencia_horas">): number {
  const porDia = Math.max(1, Math.round(24 / Math.max(1, med.frecuencia_horas)));
  return porDia * 3;
}

export function quedanPocas(med: Medicamento): boolean {
  return med.cantidad !== null && med.cantidad !== undefined && med.cantidad <= umbralPocas(med);
}

export function estaActivo(med: Medicamento): boolean {
  return med.activo === null || med.activo === undefined || med.activo === 1;
}

/** "Día 3 de 7" del tratamiento (o null si no tiene duración). */
export function diaDelTratamiento(med: Medicamento): { dia: number; total: number } | null {
  if (!med.duracion_dias) return null;
  const inicio = new Date(med.creado_en).getTime();
  const dia = Math.floor((Date.now() - inicio) / (24 * HORA)) + 1;
  return { dia: Math.min(Math.max(dia, 1), med.duracion_dias), total: med.duracion_dias };
}

export function horaCorta(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "hoy a las 21:00", "mañana a las 09:00" o "15 dic a las 09:00". */
export function cuandoTexto(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 24 * HORA);
  const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (mismoDia(d, hoy)) return `hoy a las ${horaCorta(d)}`;
  if (mismoDia(d, manana)) return `mañana a las ${horaCorta(d)}`;
  const dia = d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  return `${dia} a las ${horaCorta(d)}`;
}

/** "en 4 h 20 min", "en 15 min" o "hace 10 min" (si ya pasó). */
export function faltaTexto(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  const min = Math.round((d.getTime() - Date.now()) / 60000);
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const txt = h > 0 ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
  return min >= 0 ? `en ${txt}` : `hace ${txt}`;
}

// ---------- Programar ----------

async function programarAvisos(med: Medicamento, cuando: Date): Promise<"programado" | "terminado"> {
  await cancelarNotificacion(med.notification_id);

  if (med.fecha_fin && cuando.getTime() > new Date(med.fecha_fin).getTime()) {
    await terminarMedicamento(med.id);
    return "terminado";
  }

  const familiar = await obtenerFamiliar();
  const ids: string[] = [];
  try {
    const aviso = await programarMedicamento(med.nombre, med.dosis, med.persona_nombre, cuando, med.id);
    if (aviso) ids.push(aviso);
    const seguimiento = await programarSeguimientoToma(
      med.nombre,
      med.persona_nombre,
      new Date(cuando.getTime() + MINUTOS_SEGUIMIENTO * 60 * 1000),
      med.id,
      !!familiar
    );
    if (seguimiento) ids.push(seguimiento);
  } catch {
    // sin permiso de notificaciones: igual se guarda cuándo toca
  }
  await actualizarProgramacionMedicamento(med.id, ids.length ? ids.join(",") : null, cuando.toISOString());
  return "programado";
}

export type NuevoMedicamento = {
  nombre: string;
  dosis: string;
  frecuenciaHoras: number;
  personaId?: number | null;
  cantidad?: number | null;
  duracionDias?: number | null;
  /** Cuándo es la primera toma. Si no se dice, una frecuencia después de ahora. */
  primeraToma?: Date;
};

/** Guarda un medicamento nuevo y programa su primer aviso. */
export async function crearMedicamento(datos: NuevoMedicamento): Promise<number> {
  const frecuencia = datos.frecuenciaHoras > 0 ? datos.frecuenciaHoras : 24;
  const id = await agregarMedicamento(datos.nombre, datos.dosis, frecuencia, datos.personaId ?? null, {
    cantidad: datos.cantidad ?? null,
    duracionDias: datos.duracionDias ?? null,
  });
  const med = await obtenerMedicamento(id);
  if (med) {
    const primera = datos.primeraToma ?? new Date(Date.now() + frecuencia * HORA);
    await programarAvisos(med, primera);
  }
  registrarEvento("medicamento_agregado");
  return id;
}

// ---------- Acciones ----------

export type ResultadoToma = {
  med: Medicamento;
  siguiente: Date | null; // null = el tratamiento terminó
  terminado: boolean;
  cantidad: number | null;
  pocas: boolean;
};

/** "Ya la tomé": registra la toma, descuenta una pastilla y programa la siguiente. */
export async function confirmarToma(medId: number): Promise<ResultadoToma | null> {
  const med = await obtenerMedicamento(medId);
  if (!med) return null;

  await registrarToma(med.id, med.persona_nombre ? `${med.nombre} (${med.persona_nombre})` : med.nombre);

  let cantidad = med.cantidad;
  let cruzoUmbral = false;
  if (cantidad !== null && cantidad !== undefined) {
    const nueva = Math.max(0, cantidad - 1);
    const umbral = umbralPocas(med);
    cruzoUmbral = (cantidad > umbral && nueva <= umbral) || (cantidad > 0 && nueva === 0);
    await actualizarCantidadMedicamento(med.id, nueva);
    cantidad = nueva;
  }

  const actualizado: Medicamento = { ...med, cantidad };
  const siguiente = new Date(Date.now() + med.frecuencia_horas * HORA);
  const estado = await programarAvisos(actualizado, siguiente);
  await descartarAvisosDeMedicamento(med.id);

  registrarEvento("toma_registrada"); // sin nombre del medicamento (privacidad)

  if (cruzoUmbral && cantidad !== null) {
    await avisoInmediato(
      cantidad === 0 ? "Se acabaron tus pastillas" : "Se están acabando tus pastillas",
      cantidad === 0
        ? `Ya no te quedan de ${med.nombre}. Consigue más para no saltarte tomas.`
        : `Te quedan ${cantidad} de ${med.nombre}. Consigue más pronto.`
    );
  }
  if (estado === "terminado") {
    await avisoInmediato("Tratamiento terminado", `Terminaste tu tratamiento de ${med.nombre}. ¡Bien hecho!`);
  }

  return {
    med: actualizado,
    siguiente: estado === "terminado" ? null : siguiente,
    terminado: estado === "terminado",
    cantidad,
    pocas: cantidad !== null && cantidad <= umbralPocas(med),
  };
}

/** "Aún no": vuelve a avisar en 10 minutos. */
export async function posponerToma(medId: number, minutos = MINUTOS_POSPONER): Promise<Date | null> {
  const med = await obtenerMedicamento(medId);
  if (!med) return null;
  const cuando = new Date(Date.now() + minutos * 60 * 1000);
  await programarAvisos(med, cuando);
  await descartarAvisosDeMedicamento(med.id);
  registrarEvento("toma_pospuesta");
  return cuando;
}

/** Cambia cuántas pastillas quedan (por ejemplo, al comprar una caja nueva). */
export async function cambiarCantidad(medId: number, cantidad: number | null) {
  await actualizarCantidadMedicamento(medId, cantidad);
}

/** Abre WhatsApp con un mensaje para el familiar de confianza. */
export async function avisarFamiliar(medId: number) {
  const familiar = await obtenerFamiliar();
  if (!familiar) {
    Alert.alert(
      "Sin familiar guardado",
      "Primero agrega a tu familiar de confianza en Ajustes para poder avisarle.",
      [
        { text: "Después", style: "cancel" },
        { text: "Ir a Ajustes", onPress: () => irA("/ajustes") },
      ]
    );
    return;
  }
  const med = await obtenerMedicamento(medId);
  const perfil = await obtenerPerfil();
  const nombreMed = med ? `${med.nombre}${med.dosis ? ` (${med.dosis})` : ""}` : "un medicamento";
  const hora = med?.proxima_toma ? ` de las ${horaCorta(med.proxima_toma)}` : "";
  const saludo = familiar.nombre ? `Hola ${familiar.nombre}` : "Hola";
  const mensaje = med?.persona_nombre
    ? `${saludo}, te escribo desde Numa. ${med.persona_nombre} tiene pendiente su ${nombreMed}${hora} y todavía no se confirma. ¿Me ayudas a recordárselo?`
    : `${saludo}, soy ${perfil?.nombre || "yo"}. Numa me recordó tomar ${nombreMed}${hora} y todavía no lo confirmo. ¿Me ayudas a recordármelo?`;
  registrarEvento("familiar_avisado");
  await escribirAFamiliar(familiar, mensaje);
}

/** Vuelve a programar los avisos pendientes (por ejemplo, al guardar un familiar). */
export async function reprogramarAvisosPendientes() {
  const meds = await listarMedicamentosActivos();
  for (const med of meds) {
    if (med.proxima_toma && new Date(med.proxima_toma).getTime() > Date.now()) {
      await programarAvisos(med, new Date(med.proxima_toma));
    }
  }
}

// ---------- Revisión al abrir la app ----------

let revisando: Promise<void> | null = null;

/**
 * Pone en orden los medicamentos:
 * - termina los tratamientos cuya fecha de fin ya pasó,
 * - calcula la próxima toma de los que se guardaron con una versión anterior,
 * - si una toma se quedó sin confirmar (y ya pasaron sus dos avisos), programa
 *   la siguiente según el horario para que los avisos no se detengan.
 */
export function revisarTratamientos(): Promise<void> {
  if (!revisando) {
    revisando = (async () => {
      try {
        const ahora = Date.now();
        const meds = await listarMedicamentosActivos();
        for (const med of meds) {
          const freq = Math.max(1, med.frecuencia_horas) * HORA;

          if (med.fecha_fin && new Date(med.fecha_fin).getTime() < ahora) {
            await cancelarNotificacion(med.notification_id);
            await terminarMedicamento(med.id);
            continue;
          }

          if (!med.proxima_toma) {
            // Medicamento de una versión anterior: se calcula su próxima toma
            const ultima = await ultimaTomaDe(med.id);
            const base = new Date(ultima ? ultima.fecha_hora : med.creado_en).getTime();
            let siguiente = base + freq * Math.max(1, Math.ceil((ahora - base) / freq));
            if (siguiente <= ahora) siguiente += freq;
            if (med.notification_id) {
              await actualizarProgramacionMedicamento(med.id, med.notification_id, new Date(siguiente).toISOString());
            } else {
              await programarAvisos(med, new Date(siguiente));
            }
            continue;
          }

          const proxima = new Date(med.proxima_toma).getTime();
          const limite = proxima + (MINUTOS_SEGUIMIENTO + 60) * 60 * 1000;
          if (ahora > limite) {
            // Toma no confirmada: la siguiente según su horario
            const saltos = Math.ceil((ahora - proxima) / freq);
            await programarAvisos(med, new Date(proxima + saltos * freq));
          }
        }
      } catch {
        // si algo falla, la app sigue funcionando
      } finally {
        revisando = null;
      }
    })();
  }
  return revisando;
}

// ---------- Respuestas a las notificaciones ----------

function irA(ruta: string, params?: Record<string, string>) {
  setTimeout(() => {
    try {
      router.push((params ? { pathname: ruta, params } : ruta) as any);
    } catch {}
  }, 400);
}

const atendidas = new Set<string>();
const CLAVE_ATENDIDAS = "numa_respuestas_atendidas";

/** Evita atender dos veces la misma respuesta (por ejemplo, al reabrir la app). */
async function yaAtendida(clave: string): Promise<boolean> {
  if (atendidas.has(clave)) return true;
  atendidas.add(clave);
  try {
    const txt = await AsyncStorage.getItem(CLAVE_ATENDIDAS);
    const lista: string[] = txt ? JSON.parse(txt) : [];
    if (lista.includes(clave)) return true;
    await AsyncStorage.setItem(CLAVE_ATENDIDAS, JSON.stringify([...lista, clave].slice(-30)));
  } catch {}
  return false;
}

/** Qué hacer cuando el usuario toca una notificación o uno de sus botones. */
export async function manejarRespuesta(resp: Notifications.NotificationResponse) {
  const clave = `${resp.notification.request.identifier}:${resp.actionIdentifier}`;
  if (await yaAtendida(clave)) return;
  try {
    await Notifications.clearLastNotificationResponseAsync();
  } catch {}

  const data = (resp.notification.request.content.data || {}) as Record<string, unknown>;
  const accion = resp.actionIdentifier;
  const medId = Number(data.medId);

  try {
    await Notifications.dismissNotificationAsync(resp.notification.request.identifier);
  } catch {}

  if (data.tipo === "toma" && medId) {
    if (accion === "tomada") {
      await confirmarToma(medId);
      irA("/toma", { id: String(medId), estado: "tomada" });
    } else if (accion === "posponer") {
      await posponerToma(medId);
      irA("/toma", { id: String(medId), estado: "pospuesta" });
    } else if (accion === "familiar") {
      await avisarFamiliar(medId);
    } else {
      if (typeof data.voz === "string" && (await vozActivada())) hablar(data.voz);
      irA("/toma", { id: String(medId) });
    }
    return;
  }

  if (typeof data.voz === "string" && (await vozActivada())) hablar(data.voz);
}

/** Escucha los toques a notificaciones (y atiende la que abrió la app, si hubo). */
export function escucharNotificaciones() {
  const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
    manejarRespuesta(resp).catch(() => {});
  });
  (async () => {
    try {
      const ultima = await Notifications.getLastNotificationResponseAsync();
      if (ultima) await manejarRespuesta(ultima);
    } catch {}
  })();
  return sub;
}

/** Para pantallas que crean medicamentos desde la receta escaneada. */
export async function crearDesdeReceta(
  meds: { nombre: string; dosis?: string | null; frecuencia_horas?: number | null; duracion_dias?: number | null }[]
) {
  for (const m of meds) {
    await crearMedicamento({
      nombre: m.nombre,
      dosis: m.dosis || "",
      frecuenciaHoras: m.frecuencia_horas || 24,
      duracionDias: m.duracion_dias || null,
    });
  }
}
