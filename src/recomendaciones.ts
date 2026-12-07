import type { DatosSalud } from "./db/database";

/**
 * Recomendaciones de bienestar GENERALES según el perfil de salud.
 *
 * Importante: Numa no es doctor. Estos son recordatorios generales y
 * conservadores (los que cualquier guía de salud pública da), nunca
 * dosis, diagnósticos ni cambios de tratamiento. Siempre se muestran
 * junto con el aviso "no sustituye a tu médico".
 */

export const PADECIMIENTOS: { id: string; nombre: string; emoji: string }[] = [
  { id: "diabetes_1", nombre: "Diabetes tipo 1", emoji: "🩸" },
  { id: "diabetes_2", nombre: "Diabetes tipo 2", emoji: "🩸" },
  { id: "hipertension", nombre: "Presión alta (hipertensión)", emoji: "❤️" },
  { id: "artritis", nombre: "Artritis", emoji: "🦴" },
  { id: "asma", nombre: "Asma", emoji: "🫁" },
  { id: "colesterol", nombre: "Colesterol o triglicéridos altos", emoji: "🧈" },
  { id: "renal", nombre: "Enfermedad de los riñones", emoji: "🫘" },
  { id: "corazon", nombre: "Enfermedad del corazón", emoji: "🫀" },
  { id: "tiroides", nombre: "Tiroides (hipo o hipertiroidismo)", emoji: "🦋" },
  { id: "gastritis", nombre: "Gastritis o colitis", emoji: "🍽️" },
];

export type Recomendacion = { emoji: string; texto: string };

// Padecimientos donde el médico suele limitar los líquidos:
// ahí NO damos una cantidad de agua, mandamos a preguntar.
const LIMITAN_LIQUIDOS = ["renal", "corazon"];

const POR_PADECIMIENTO: Record<string, Recomendacion[]> = {
  diabetes_1: [
    { emoji: "🩸", texto: "Revisa tu glucosa en los horarios que te indicó tu médico y anótala." },
    { emoji: "🍬", texto: "Trae contigo algo con azúcar rápida por si te da un bajón de glucosa." },
    { emoji: "🦶", texto: "Revisa tus pies hoy: busca heridas, ampollas o cambios de color." },
  ],
  diabetes_2: [
    { emoji: "🩸", texto: "Si te pidieron medir tu glucosa, hazlo a la misma hora y anótala." },
    { emoji: "🚶", texto: "Una caminata ligera después de comer ayuda a tu cuerpo. ¿Damos una vuelta?" },
    { emoji: "🦶", texto: "Revisa tus pies hoy: busca heridas, ampollas o cambios de color." },
    { emoji: "🥤", texto: "Cambia el refresco o jugo por agua natural." },
  ],
  hipertension: [
    { emoji: "🧂", texto: "Ojo con la sal: prueba la comida antes de agregarle más." },
    { emoji: "📏", texto: "Si te pidieron tomarte la presión, hazlo hoy y anota el resultado." },
    { emoji: "😮‍💨", texto: "Tómate 5 minutos para respirar con calma; el estrés también cuenta." },
  ],
  artritis: [
    { emoji: "🤸", texto: "Mueve tus articulaciones con suavidad un rato; el movimiento ligero ayuda." },
    { emoji: "♨️", texto: "Si amaneces rígido, calienta poco a poco antes de hacer esfuerzo." },
    { emoji: "⚠️", texto: "Si una articulación está muy hinchada, roja o caliente, avísale a tu médico." },
  ],
  asma: [
    { emoji: "💨", texto: "Antes de salir, revisa que traigas tu inhalador de rescate." },
    { emoji: "🌫️", texto: "Si hay mucho humo o polvo, trata de evitarlo hoy." },
  ],
  colesterol: [
    { emoji: "🍳", texto: "Hoy prefiere comida asada, al horno o a la plancha en vez de frita." },
    { emoji: "🥗", texto: "Agrega una porción extra de verduras a tu comida." },
  ],
  renal: [
    { emoji: "💧", texto: "No cambies cuánto líquido tomas sin preguntarle a tu médico." },
    { emoji: "💊", texto: "Evita automedicarte con analgésicos o antiinflamatorios; consulta primero." },
    { emoji: "🧂", texto: "Ojo con la sal y los alimentos procesados." },
  ],
  corazon: [
    { emoji: "💧", texto: "Si te indicaron un límite de líquidos al día, respétalo." },
    { emoji: "🚨", texto: "Si sientes dolor en el pecho o te falta el aire, llama al 911." },
    { emoji: "🧂", texto: "Ojo con la sal: prueba la comida antes de agregarle más." },
  ],
  tiroides: [
    { emoji: "⏰", texto: "Toma tu medicamento de tiroides a la misma hora todos los días, como te indicaron." },
  ],
  gastritis: [
    { emoji: "🍽️", texto: "Evita pasar muchas horas sin comer; mejor porciones pequeñas." },
    { emoji: "🌶️", texto: "Hoy dale un descanso a tu estómago: menos irritantes, café y picante." },
  ],
};

const GENERALES: Recomendacion[] = [
  { emoji: "😴", texto: "Trata de dormir a la misma hora hoy; tu cuerpo lo agradece." },
  { emoji: "🚶", texto: "Muévete un poco: aunque sea una caminata de 15 minutos." },
  { emoji: "🍎", texto: "Incluye una fruta o verdura en tu siguiente comida." },
  { emoji: "📅", texto: "¿Tienes alguna cita pendiente por agendar? Díselo a Numa en el chat." },
];

/** Redondea a medio litro, para que suene natural ("2.5 litros"). */
function redondearMedioLitro(litros: number) {
  return Math.round(litros * 2) / 2;
}

/**
 * Guía general de agua: ~30 ml por kilo de peso (adultos sanos),
 * entre 1.5 y 3 litros. Solo para adultos y si NO tiene un padecimiento
 * donde el médico suele limitar líquidos.
 */
export function aguaSugeridaLitros(salud: DatosSalud | null): number | null {
  if (!salud?.peso_kg || !salud.edad || salud.edad < 18) return null;
  if (salud.padecimientos.some((p) => LIMITAN_LIQUIDOS.includes(p))) return null;
  const litros = (salud.peso_kg * 30) / 1000;
  return redondearMedioLitro(Math.min(Math.max(litros, 1.5), 3));
}

/** Número de día del año, para que las recomendaciones cambien cada día. */
function diaDelAnio(fecha = new Date()) {
  const inicio = new Date(fecha.getFullYear(), 0, 0);
  return Math.floor((fecha.getTime() - inicio.getTime()) / 86400000);
}

/**
 * Devuelve las recomendaciones del día (máximo `cuantas`).
 * Siempre incluye la de agua (o el aviso de preguntar al médico) primero.
 */
export function recomendacionesDelDia(salud: DatosSalud | null, cuantas = 3): Recomendacion[] {
  const resultado: Recomendacion[] = [];

  // 1) Agua
  if (salud?.padecimientos.some((p) => LIMITAN_LIQUIDOS.includes(p))) {
    resultado.push({
      emoji: "💧",
      texto: "Pregúntale a tu médico cuánto líquido puedes tomar al día y sigue esa cantidad.",
    });
  } else {
    const litros = aguaSugeridaLitros(salud);
    resultado.push({
      emoji: "💧",
      texto: litros
        ? `Recuerda tomar alrededor de ${litros} litros de agua hoy, poco a poco durante el día.`
        : "Recuerda tomar agua natural seguido durante el día.",
    });
  }

  // 2) Según sus padecimientos (rotan cada día)
  const dia = diaDelAnio();
  const especificas: Recomendacion[] = [];
  for (const id of salud?.padecimientos || []) {
    const lista = POR_PADECIMIENTO[id];
    if (lista?.length) especificas.push(lista[dia % lista.length]);
  }

  // 3) Adultos mayores
  if (salud?.edad && salud.edad >= 65) {
    especificas.push({
      emoji: "🧍",
      texto: "Al levantarte de la cama o de la silla, hazlo despacio para evitar mareos.",
    });
  }

  // 4) Si escribió "otra" enfermedad, solo un recordatorio general
  if (salud?.padecimiento_otro) {
    especificas.push({
      emoji: "📝",
      texto: `Sigue las indicaciones de tu médico sobre ${salud.padecimiento_otro}.`,
    });
  }

  // Mezcla las específicas según el día para no mostrar siempre las mismas
  const rotadas = especificas.length
    ? [...especificas.slice(dia % especificas.length), ...especificas.slice(0, dia % especificas.length)]
    : [];
  resultado.push(...rotadas);

  // 5) Rellena con generales si faltan
  let i = dia;
  while (resultado.length < cuantas) {
    resultado.push(GENERALES[i % GENERALES.length]);
    i++;
  }

  return resultado.slice(0, cuantas);
}
