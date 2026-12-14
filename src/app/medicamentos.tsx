import { useCallback, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import {
  actualizarNotificacionMedicamento,
  agregarMedicamento,
  eliminarMedicamento,
  listarMedicamentos,
  listarPersonas,
  Medicamento,
  Persona,
} from "../db/database";
import { cancelarNotificacion, programarMedicamento } from "../notificaciones";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";
import SelectorPersona from "../components/SelectorPersona";

export default function MedicamentosScreen() {
  const [medicamentos, setMedicamentos] = useState<Medicamento[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaId, setPersonaId] = useState<number | null>(null);
  const [nombre, setNombre] = useState("");
  const [dosis, setDosis] = useState("");
  const [frecuencia, setFrecuencia] = useState("");

  const cargar = useCallback(async () => {
    setMedicamentos(await listarMedicamentos());
    setPersonas(await listarPersonas());
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  async function handleAgregar() {
    if (!nombre.trim() || !frecuencia.trim()) return;
    const frecuenciaHoras = parseInt(frecuencia, 10) || 24;
    const persona = personas.find((p) => p.id === personaId) || null;

    const id = await agregarMedicamento(nombre.trim(), dosis.trim(), frecuenciaHoras, personaId);

    // Programa el aviso de la primera próxima toma, a partir de ahora
    const proximaToma = new Date(Date.now() + frecuenciaHoras * 60 * 60 * 1000);
    const notifId = await programarMedicamento(
      nombre.trim(),
      dosis.trim(),
      persona?.nombre,
      proximaToma
    );
    if (notifId) {
      await actualizarNotificacionMedicamento(id, notifId);
      registrarEvento("notificacion_programada", { tipo: "medicamento" });
    }
    registrarEvento("medicamento_agregado");

    setNombre("");
    setDosis("");
    setFrecuencia("");
    cargar();
  }

  async function handleEliminar(item: Medicamento) {
    await cancelarNotificacion(item.notification_id);
    await eliminarMedicamento(item.id);
    cargar();
  }

  const formulario = (
    <>
      <EncabezadoSeccion
        seccion={SECCIONES.medicamentos}
        icono="medicamentos"
        titulo="Tus medicamentos"
        texto="Agrega cada medicina y yo te aviso a la hora exacta de cada toma."
      />
      <View style={styles.form}>
        <SelectorPersona personas={personas} valor={personaId} onChange={setPersonaId} />
        <TextInput
          style={styles.input}
          placeholder="Nombre (ej. Paracetamol)"
          placeholderTextColor="#8A8F98"
          value={nombre}
          onChangeText={setNombre}
        />
        <TextInput
          style={styles.input}
          placeholder="Dosis (ej. 500mg)"
          placeholderTextColor="#8A8F98"
          value={dosis}
          onChangeText={setDosis}
        />
        <TextInput
          style={styles.input}
          placeholder="Cada cuántas horas (ej. 8)"
          placeholderTextColor="#8A8F98"
          value={frecuencia}
          onChangeText={setFrecuencia}
          keyboardType="numeric"
        />
        <Pressable style={styles.addButton} onPress={handleAgregar}>
          <Icono nombre="agregar" color="#FFFFFF" tamano={20} />
          <Text style={styles.addButtonText}>Agregar medicamento</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      <Ayuda
        screenKey="medicamentos"
        titulo="Administrar medicamentos"
        texto="Aquí agregas cada medicamento con su nombre, dosis y cada cuántas horas se toma. Numa te va a avisar solo cuando toque la siguiente dosis (y puede decirte en voz alta qué medicamento es, desde Ajustes). Para borrar uno, toca 'Eliminar' en la lista."
      />
      <FlatList
        data={medicamentos}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={formulario}
        ListEmptyComponent={<Text style={styles.empty}>Aún no tienes medicamentos guardados</Text>}
        contentContainerStyle={{ paddingBottom: 40 }}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowIcono}>
              <Icono nombre="medicamentos" color={SECCIONES.medicamentos.oscuro} tamano={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{item.nombre}</Text>
              <Text style={styles.rowSubtitle}>
                {item.dosis ? `${item.dosis} · ` : ""}cada {item.frecuencia_horas}h
              </Text>
              {item.persona_nombre ? (
                <Text style={styles.rowPersona}>Para {item.persona_nombre}</Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => handleEliminar(item)}
              style={styles.deleteButton}
              accessibilityLabel={`Eliminar ${item.nombre}`}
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
    backgroundColor: SECCIONES.medicamentos.color,
    borderRadius: 18,
    minHeight: 54,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  addButtonText: { color: "#fff", fontWeight: "800", fontSize: 16 },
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
    backgroundColor: SECCIONES.medicamentos.suave,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 17, fontWeight: "800", color: N.texto },
  rowSubtitle: { fontSize: 14, color: N.texto2, marginTop: 2 },
  rowPersona: { fontSize: 13, color: SECCIONES.medicamentos.oscuro, marginTop: 3, fontWeight: "700" },
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: SECCIONES.seguimiento.suave,
    alignItems: "center",
    justifyContent: "center",
  },
});
