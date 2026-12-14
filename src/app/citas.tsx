import { useCallback, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import {
  actualizarEventoCalendarioCita,
  actualizarNotificacionCita,
  agregarCita,
  Cita,
  eliminarCita,
  listarCitas,
  listarPersonas,
  Persona,
} from "../db/database";
import { cancelarNotificacion, programarRecordatoriosCita } from "../notificaciones";
import { crearEventoCalendario, eliminarEventoCalendario } from "../calendario";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";
import SelectorFechaHora from "../components/SelectorFechaHora";
import SelectorPersona from "../components/SelectorPersona";

/** "Hoy", "Mañana", "En 3 días" o "Pasada" para la etiqueta de cada cita. */
function etiquetaCita(fecha: string): { texto: string; pasada: boolean; hoy: boolean } {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const d = new Date(`${fecha}T00:00:00`);
  const dias = Math.round((d.getTime() - hoy.getTime()) / (24 * 3600 * 1000));
  if (Number.isNaN(dias)) return { texto: "", pasada: false, hoy: false };
  if (dias < 0) return { texto: "Pasada", pasada: true, hoy: false };
  if (dias === 0) return { texto: "Hoy", pasada: false, hoy: true };
  if (dias === 1) return { texto: "Mañana", pasada: false, hoy: false };
  return { texto: `En ${dias} días`, pasada: false, hoy: false };
}

/** "lunes 15 de diciembre" a partir de AAAA-MM-DD. */
function fechaLarga(fecha: string) {
  const d = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(d.getTime())) return fecha;
  return d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
}

export default function CitasScreen() {
  const [citas, setCitas] = useState<Cita[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaId, setPersonaId] = useState<number | null>(null);
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(""); // AAAA-MM-DD
  const [hora, setHora] = useState(""); // HH:MM
  const [notas, setNotas] = useState("");

  const cargar = useCallback(async () => {
    // Primero las próximas (de la más cercana a la más lejana), luego las pasadas
    const todas = await listarCitas();
    const proximas = todas.filter((c) => !etiquetaCita(c.fecha).pasada);
    const pasadas = todas.filter((c) => etiquetaCita(c.fecha).pasada).reverse();
    setCitas([...proximas, ...pasadas]);
    setPersonas(await listarPersonas());
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  async function handleAgregar() {
    if (!titulo.trim() || !fecha) {
      Alert.alert("Falta información", "Escribe el título y elige la fecha.");
      return;
    }

    const horaFinal = hora || "09:00";
    const persona = personas.find((p) => p.id === personaId) || null;
    const id = await agregarCita(titulo.trim(), fecha, hora, notas.trim(), personaId);
    const fechaHora = new Date(`${fecha}T${horaFinal}:00`);

    // Avisos: 12 h antes, 1 h antes y a la hora de la cita
    const ids = await programarRecordatoriosCita(titulo.trim(), fechaHora, persona?.nombre);
    if (ids) {
      await actualizarNotificacionCita(id, ids);
      registrarEvento("notificacion_programada", { tipo: "cita" });
    }

    // Evento en el calendario del celular (iPhone: app Calendario / iCloud)
    const eventoId = await crearEventoCalendario(
      persona ? `${persona.nombre}: ${titulo.trim()}` : titulo.trim(),
      fechaHora,
      notas.trim() || undefined
    );
    if (eventoId) await actualizarEventoCalendarioCita(id, eventoId);

    registrarEvento("cita_agregada");
    setTitulo("");
    setFecha("");
    setHora("");
    setNotas("");
    cargar();
  }

  async function handleEliminar(item: Cita) {
    await cancelarNotificacion(item.notification_id);
    await eliminarEventoCalendario(item.calendario_evento_id);
    await eliminarCita(item.id);
    cargar();
  }

  const formulario = (
    <>
    <EncabezadoSeccion
      seccion={SECCIONES.citas}
      icono="citas"
      titulo="Tus citas"
      texto="Guárdala con fecha y hora. Te aviso antes y la agrego a tu calendario."
    />
    <View style={styles.form}>
      <SelectorPersona personas={personas} valor={personaId} onChange={setPersonaId} />
      <TextInput
        style={styles.input}
        placeholder="Título (ej. Dr. Ramírez)"
        placeholderTextColor="#8A8F98"
        value={titulo}
        onChangeText={setTitulo}
      />
      <SelectorFechaHora modo="fecha" valor={fecha} onChange={setFecha} placeholder="Elegir fecha" />
      <SelectorFechaHora modo="hora" valor={hora} onChange={setHora} placeholder="Elegir hora" />
      <TextInput
        style={styles.input}
        placeholder="Notas (opcional)"
        placeholderTextColor="#8A8F98"
        value={notas}
        onChangeText={setNotas}
      />
      <Pressable style={styles.addButton} onPress={handleAgregar}>
        <Icono nombre="agregar" color="#FFFFFF" tamano={20} />
        <Text style={styles.addButtonText}>Agregar cita</Text>
      </Pressable>
      <Text style={styles.nota}>
        Te aviso 12 horas antes, 1 hora antes y a la hora de la cita.
      </Text>
    </View>
    </>
  );

  return (
    <View style={styles.container}>
      <Ayuda
        screenKey="citas"
        titulo="Citas"
        texto="Agrega tus citas eligiendo la fecha en el calendario y la hora en el reloj. Numa te avisa 12 horas antes, 1 hora antes y a la hora de la cita, y también la agrega a tu calendario del celular."
      />
      <FlatList
        data={citas}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={formulario}
        ListEmptyComponent={<Text style={styles.empty}>Aún no tienes citas guardadas</Text>}
        contentContainerStyle={{ paddingBottom: 40 }}
        renderItem={({ item }) => (
          <View style={[styles.row, etiquetaCita(item.fecha).pasada && { opacity: 0.6 }]}>
            <View style={styles.rowIcono}>
              <Icono nombre="citas" color={SECCIONES.citas.oscuro} tamano={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{item.titulo}</Text>
              <Text style={styles.rowSubtitle}>
                {fechaLarga(item.fecha)}
                {item.hora ? ` · ${item.hora}` : ""}
              </Text>
              {etiquetaCita(item.fecha).texto ? (
                <Text
                  style={[
                    styles.etiqueta,
                    etiquetaCita(item.fecha).hoy && { backgroundColor: SECCIONES.citas.color, color: "#FFFFFF" },
                    etiquetaCita(item.fecha).pasada && { backgroundColor: N.bordeSuave, color: N.texto2 },
                  ]}
                >
                  {etiquetaCita(item.fecha).texto}
                </Text>
              ) : null}
              {item.persona_nombre ? (
                <Text style={styles.rowPersona}>Para {item.persona_nombre}</Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => handleEliminar(item)}
              style={styles.deleteButton}
              accessibilityLabel={`Eliminar ${item.titulo}`}
            >
              <Icono nombre="borrar" color={SECCIONES.seguimiento.oscuro} tamano={20} />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo, paddingTop: 16, paddingHorizontal: 20 },
  form: {
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 16,
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: N.borde,
    backgroundColor: N.fondo,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    fontSize: 15,
    color: N.texto,
  },
  addButton: {
    backgroundColor: SECCIONES.citas.color,
    borderRadius: 18,
    minHeight: 54,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  addButtonText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  nota: { color: N.texto2, fontSize: 13, textAlign: "center", marginTop: 10 },
  empty: { textAlign: "center", color: N.texto2, marginTop: 20, fontSize: 15 },
  row: {
    backgroundColor: N.superficie,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowIcono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: SECCIONES.citas.suave,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 17, fontWeight: "800", color: N.texto },
  rowSubtitle: { fontSize: 14, color: N.texto2, marginTop: 2 },
  rowPersona: { fontSize: 13, color: SECCIONES.citas.oscuro, marginTop: 3, fontWeight: "700" },
  etiqueta: {
    alignSelf: "flex-start",
    marginTop: 6,
    fontSize: 12,
    fontWeight: "800",
    color: SECCIONES.citas.oscuro,
    backgroundColor: SECCIONES.citas.suave,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: SECCIONES.seguimiento.suave,
    alignItems: "center",
    justifyContent: "center",
  },
});
