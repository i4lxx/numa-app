import { listarCitasDeHoy, listarCitasProximas, listarMedicamentosActivos } from "./db/database";
import { cuandoTexto, horaCorta, quedanPocas } from "./tomas";

/**
 * Preguntas que Numa contesta con los datos del celular, sin internet ni IA:
 * qué toca hoy, cuántas pastillas quedan y "ya me tomé la medicina".
 */
export type RespuestaLocal = {
  texto: string;
  // Cuando el usuario dice que ya se tomó su medicina, se le pide confirmar cuál
  toma?: { medId: number; nombre: string };
};

function normalizar(t: string) {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const QUE_TOCA = /(que me toca|que tengo (hoy|pendiente)|mis pendientes|pendientes de hoy|que medicina(s)? (me toca|tengo)|mi dia|proxima (toma|medicina|pastilla))/;
const YA_TOME = /\b(ya )?me (la |lo |las |los )?tome\b|\bya (la |lo )?tome\b|\bya me tome\b/;
const CUANTAS = /(cuant[ao]s? (pastillas|dosis|medicinas)? ?(me )?quedan|me quedan pastillas|se me acaban)/;

export async function responderLocal(textoUsuario: string): Promise<RespuestaLocal | null> {
  const t = normalizar(textoUsuario);

  const pideRecordatorio = /(recuerda|avisa|agenda|programa|alarma)/.test(t);

  if (YA_TOME.test(t) && !pideRecordatorio) {
    const meds = await listarMedicamentosActivos();
    const conHora = meds.filter((m) => m.proxima_toma);
    if (meds.length === 0) {
      return { texto: "No tienes medicamentos guardados todavía. Agrégalos en Medicamentos y yo te aviso." };
    }
    // La toma más cercana a ahora (antes o después)
    const ahora = Date.now();
    const cercana =
      [...conHora].sort(
        (a, b) =>
          Math.abs(new Date(a.proxima_toma!).getTime() - ahora) -
          Math.abs(new Date(b.proxima_toma!).getTime() - ahora)
      )[0] || meds[0];
    const nombre = `${cercana.nombre}${cercana.dosis ? ` ${cercana.dosis}` : ""}`;
    return {
      texto: `¡Muy bien! ¿Registro tu toma de ${nombre}${
        cercana.proxima_toma ? ` (la de ${horaCorta(cercana.proxima_toma)})` : ""
      }?`,
      toma: { medId: cercana.id, nombre },
    };
  }

  if (CUANTAS.test(t)) {
    const meds = (await listarMedicamentosActivos()).filter((m) => m.cantidad !== null);
    if (meds.length === 0) {
      return {
        texto:
          "No llevo la cuenta de ninguna medicina. En Medicamentos toca «Llevar la cuenta de pastillas» y te aviso cuando se estén acabando.",
      };
    }
    const lineas = meds.map(
      (m) => `• ${m.nombre}: ${m.cantidad === 0 ? "ya no quedan" : `quedan ${m.cantidad}`}${quedanPocas(m) && m.cantidad ? " (consigue más pronto)" : ""}`
    );
    return { texto: `Esto es lo que te queda:\n${lineas.join("\n")}` };
  }

  if (QUE_TOCA.test(t)) {
    const [meds, citasHoy, proximas] = await Promise.all([
      listarMedicamentosActivos(),
      listarCitasDeHoy(),
      listarCitasProximas(),
    ]);
    const partes: string[] = [];
    const conHora = meds.filter((m) => m.proxima_toma);
    if (conHora.length) {
      partes.push(
        "Tus próximas tomas:\n" +
          conHora
            .slice(0, 5)
            .map(
              (m) =>
                `• ${m.nombre}${m.dosis ? ` ${m.dosis}` : ""}${m.persona_nombre ? ` (${m.persona_nombre})` : ""}: ${cuandoTexto(m.proxima_toma!)}`
            )
            .join("\n")
      );
    } else if (meds.length) {
      partes.push(`Tienes ${meds.length} ${meds.length === 1 ? "medicamento" : "medicamentos"} guardados.`);
    }
    if (citasHoy.length) {
      partes.push(
        "Citas de hoy:\n" + citasHoy.map((c) => `• ${c.titulo}${c.hora ? ` a las ${c.hora}` : ""}`).join("\n")
      );
    } else {
      const siguiente = proximas[0];
      if (siguiente) partes.push(`Tu próxima cita: ${siguiente.titulo}, el ${siguiente.fecha}${siguiente.hora ? ` a las ${siguiente.hora}` : ""}.`);
    }
    if (partes.length === 0) return { texto: "Hoy no tienes nada pendiente. ¡Disfruta tu día!" };
    return { texto: partes.join("\n\n") };
  }

  return null;
}
