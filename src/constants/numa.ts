/**
 * Colores y medidas del diseño de Numa (los mismos de la página web).
 * Cada sección tiene su color principal, una versión suave para fondos
 * y un tono oscuro para textos sobre el fondo suave.
 */
export const N = {
  fondo: "#FAFAFA",
  superficie: "#FFFFFF",
  borde: "#E4E6EB",
  bordeSuave: "#F0F1F4",
  texto: "#222222",
  texto2: "#4D525B",
  marino: "#1F2A38",
  acento: "#5B52E8",
  acentoSuave: "#ECEBFD",
  radio: 24,
  radioChico: 16,
};

export type Seccion = { color: string; suave: string; oscuro: string };

export const SECCIONES = {
  chat: { color: "#6C63FF", suave: "#ECEBFD", oscuro: "#4B42D6" },
  medicamentos: { color: "#5B8DEF", suave: "#E3ECFD", oscuro: "#3D6FD6" },
  citas: { color: "#4CAF93", suave: "#E4F4EE", oscuro: "#2E8A70" },
  escanear: { color: "#F0A24B", suave: "#FDF0E1", oscuro: "#9A5A12" },
  seguimiento: { color: "#E0708A", suave: "#FBE7EC", oscuro: "#A23A55" },
  historial: { color: "#B07CD8", suave: "#F3EAFA", oscuro: "#7A45A6" },
  yoAhora: { color: "#D9534F", suave: "#FBE5E4", oscuro: "#A8322E" },
  personas: { color: "#6C63FF", suave: "#ECEBFD", oscuro: "#4B42D6" },
  ajustes: { color: "#6B7280", suave: "#EEF0F4", oscuro: "#4D525B" },
  admin: { color: "#1F2A38", suave: "#E6E8EC", oscuro: "#1F2A38" },
} satisfies Record<string, Seccion>;

/** Saludo según la hora del día. */
export function saludoDelDia(fecha = new Date()): string {
  const h = fecha.getHours();
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}
