import {
  listarCitasPasadas,
  listarCitasProximas,
  listarMedicamentos,
  listarTomasDesde,
  obtenerPerfil,
} from "./db/database";

/**
 * Resumen para llevar a la consulta: qué medicamentos se toman, cuántas tomas
 * se registraron en los últimos días y las citas recientes y próximas.
 * Solo usa lo que el usuario registró en Numa; no interpreta nada médico.
 */
export async function generarResumenParaDoctor(dias = 30): Promise<string> {
  const ahora = new Date();
  const desde = new Date(ahora.getTime() - dias * 24 * 3600 * 1000);
  const [perfil, meds, tomas, pasadas, proximas] = await Promise.all([
    obtenerPerfil(),
    listarMedicamentos(),
    listarTomasDesde(desde.toISOString()),
    listarCitasPasadas(),
    listarCitasProximas(),
  ]);

  const fecha = (d: Date) => d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const lineas: string[] = [];
  lineas.push(`Resumen de Numa${perfil?.nombre ? ` de ${perfil.nombre}` : ""}`);
  lineas.push(`Del ${fecha(desde)} al ${fecha(ahora)}`);
  lineas.push("");

  const activos = meds.filter((m) => m.activo === null || m.activo === 1);
  const terminados = meds.filter((m) => m.activo === 0);

  lineas.push("MEDICAMENTOS ACTUALES");
  if (activos.length === 0) lineas.push("- Ninguno registrado");
  for (const m of activos) {
    // Tomas esperadas en el periodo: desde que se agregó (o desde el inicio del periodo)
    const inicio = Math.max(new Date(m.creado_en).getTime(), desde.getTime());
    const horas = Math.max(0, (ahora.getTime() - inicio) / 3600000);
    const esperadas = Math.max(1, Math.floor(horas / Math.max(1, m.frecuencia_horas)));
    const registradas = tomas.filter((t) => t.medicamento_id === m.id).length;
    const pct = Math.min(100, Math.round((registradas / esperadas) * 100));
    lineas.push(
      `- ${m.nombre}${m.dosis ? ` ${m.dosis}` : ""}, cada ${m.frecuencia_horas} h` +
        `${m.persona_nombre ? ` (para ${m.persona_nombre})` : ""}`
    );
    lineas.push(`  Tomas registradas: ${registradas} de ~${esperadas} esperadas (${pct}%)`);
    if (m.duracion_dias) lineas.push(`  Tratamiento de ${m.duracion_dias} días`);
  }

  if (terminados.length) {
    lineas.push("");
    lineas.push("TRATAMIENTOS TERMINADOS");
    for (const m of terminados) {
      lineas.push(`- ${m.nombre}${m.dosis ? ` ${m.dosis}` : ""}${m.duracion_dias ? ` (${m.duracion_dias} días)` : ""}`);
    }
  }

  const recientes = pasadas.filter((c) => new Date(`${c.fecha}T00:00:00`).getTime() >= desde.getTime());
  lineas.push("");
  lineas.push("CITAS");
  if (recientes.length === 0 && proximas.length === 0) lineas.push("- Sin citas registradas");
  for (const c of recientes) lineas.push(`- ${c.fecha}${c.hora ? ` ${c.hora}` : ""}: ${c.titulo} (pasada)`);
  for (const c of proximas.slice(0, 5)) lineas.push(`- ${c.fecha}${c.hora ? ` ${c.hora}` : ""}: ${c.titulo} (próxima)`);

  lineas.push("");
  lineas.push(
    "Nota: este resumen se hizo con lo que se registró en la app Numa. Los porcentajes son aproximados y no sustituyen la valoración médica."
  );
  return lineas.join("\n");
}
