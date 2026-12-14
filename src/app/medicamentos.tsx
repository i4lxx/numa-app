import { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { eliminarMedicamento, listarMedicamentos, listarPersonas, Medicamento, Persona } from "../db/database";
import { cancelarNotificacion } from "../notificaciones";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import SelectorPersona from "../components/SelectorPersona";
import { N, SECCIONES } from "../constants/numa";
import {
  cambiarCantidad,
  crearMedicamento,
  cuandoTexto,
  diaDelTratamiento,
  estaActivo,
  faltaTexto,
  quedanPocas,
  umbralPocas,
} from "../tomas";

const M = SECCIONES.medicamentos;

/** Número entero positivo o null si el campo está vacío o no es válido. */
function numeroOpcional(txt: string): number | null {
  const n = parseInt(txt.replace(/\D/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export default function MedicamentosScreen() {
  const router = useRouter();
  const [medicamentos, setMedicamentos] = useState<Medicamento[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaId, setPersonaId] = useState<number | null>(null);
  const [nombre, setNombre] = useState("");
  const [dosis, setDosis] = useState("");
  const [frecuencia, setFrecuencia] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [dias, setDias] = useState("");
  const [yaTomada, setYaTomada] = useState(true);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [valorEdicion, setValorEdicion] = useState("");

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
    if (!nombre.trim() || !frecuencia.trim()) {
      Alert.alert("Falta información", "Escribe el nombre y cada cuántas horas se toma.");
      return;
    }
    const frecuenciaHoras = parseInt(frecuencia, 10) || 24;
    await crearMedicamento({
      nombre: nombre.trim(),
      dosis: dosis.trim(),
      frecuenciaHoras,
      personaId,
      cantidad: numeroOpcional(cantidad),
      duracionDias: numeroOpcional(dias),
      // Si todavía no se la toma, le aviso en un minuto para empezar el horario
      primeraToma: yaTomada ? undefined : new Date(Date.now() + 60 * 1000),
    });
    setNombre("");
    setDosis("");
    setFrecuencia("");
    setCantidad("");
    setDias("");
    setYaTomada(true);
    cargar();
  }

  function handleEliminar(item: Medicamento) {
    Alert.alert("¿Eliminar este medicamento?", `${item.nombre} y sus avisos se borrarán.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          await cancelarNotificacion(item.notification_id);
          await eliminarMedicamento(item.id);
          cargar();
        },
      },
    ]);
  }

  async function guardarCantidad(item: Medicamento) {
    const txt = valorEdicion.trim();
    const n = txt === "" ? null : parseInt(txt.replace(/\D/g, ""), 10);
    await cambiarCantidad(item.id, n === null || !Number.isFinite(n) ? null : n);
    setEditandoId(null);
    cargar();
  }

  const formulario = (
    <>
      <EncabezadoSeccion
        seccion={M}
        icono="medicamentos"
        titulo="Tus medicamentos"
        texto="Agrega cada medicina y yo te aviso a la hora exacta de cada toma. Tú solo confirma."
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
        <View style={styles.filaInputs}>
          <TextInput
            style={[styles.input, styles.inputMitad]}
            placeholder="Dosis (ej. 500mg)"
            placeholderTextColor="#8A8F98"
            value={dosis}
            onChangeText={setDosis}
          />
          <TextInput
            style={[styles.input, styles.inputMitad]}
            placeholder="Cada cuántas horas"
            placeholderTextColor="#8A8F98"
            value={frecuencia}
            onChangeText={setFrecuencia}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.filaInputs}>
          <TextInput
            style={[styles.input, styles.inputMitad]}
            placeholder="Pastillas que tienes"
            placeholderTextColor="#8A8F98"
            value={cantidad}
            onChangeText={setCantidad}
            keyboardType="numeric"
          />
          <TextInput
            style={[styles.input, styles.inputMitad]}
            placeholder="Por cuántos días"
            placeholderTextColor="#8A8F98"
            value={dias}
            onChangeText={setDias}
            keyboardType="numeric"
          />
        </View>
        <Text style={styles.ayudaCampos}>
          Las pastillas y los días son opcionales: con ellos te aviso cuando se estén acabando y cuándo
          termina el tratamiento.
        </Text>

        <Text style={styles.pregunta}>¿Ya te tomaste la primera?</Text>
        <View style={styles.opciones}>
          <Pressable style={[styles.opcion, yaTomada && styles.opcionActiva]} onPress={() => setYaTomada(true)}>
            <Text style={[styles.opcionTexto, yaTomada && styles.opcionTextoActivo]}>Sí, ya me la tomé</Text>
          </Pressable>
          <Pressable style={[styles.opcion, !yaTomada && styles.opcionActiva]} onPress={() => setYaTomada(false)}>
            <Text style={[styles.opcionTexto, !yaTomada && styles.opcionTextoActivo]}>No, avísame ya</Text>
          </Pressable>
        </View>

        <Pressable style={styles.addButton} onPress={handleAgregar}>
          <Icono nombre="agregar" color="#FFFFFF" tamano={20} />
          <Text style={styles.addButtonText}>Agregar medicamento</Text>
        </Pressable>
        <Pressable style={styles.escanear} onPress={() => router.push("/escanear")}>
          <Icono nombre="escanear" color={SECCIONES.escanear.oscuro} tamano={18} />
          <Text style={styles.escanearTexto}>O escanea tu receta</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      <Ayuda
        screenKey="medicamentos"
        titulo="Administrar medicamentos"
        texto="Agrega cada medicamento con su nombre, dosis y cada cuántas horas se toma. Si me dices cuántas pastillas tienes y por cuántos días es, te aviso cuando se estén acabando y termino los avisos al acabar el tratamiento. Cuando llegue el aviso puedes tocar 'Ya la tomé' o 'Aún no' desde la misma notificación."
      />
      <FlatList
        data={medicamentos}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={formulario}
        ListEmptyComponent={<Text style={styles.empty}>Aún no tienes medicamentos guardados</Text>}
        contentContainerStyle={{ paddingBottom: 40 }}
        renderItem={({ item }) => {
          const activo = estaActivo(item);
          const dia = diaDelTratamiento(item);
          const pocas = quedanPocas(item);
          const umbral = umbralPocas(item);
          const barra =
            item.cantidad !== null && item.cantidad !== undefined
              ? Math.min(1, item.cantidad / Math.max(umbral * 3, item.cantidad, 1))
              : null;
          return (
            <View style={[styles.card, !activo && styles.cardTerminada]}>
              <View style={styles.cardArriba}>
                <View style={[styles.rowIcono, !activo && { backgroundColor: N.bordeSuave }]}>
                  <Icono nombre="medicamentos" color={activo ? M.oscuro : N.texto2} tamano={22} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.nombre}</Text>
                  <Text style={styles.rowSubtitle}>
                    {item.dosis ? `${item.dosis} · ` : ""}cada {item.frecuencia_horas} h
                    {item.persona_nombre ? ` · para ${item.persona_nombre}` : ""}
                  </Text>
                </View>
                {activo && item.proxima_toma ? (
                  <Text style={styles.pastillaHora}>
                    {new Date(item.proxima_toma).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                ) : !activo ? (
                  <Text style={styles.pastillaTerminado}>Terminado</Text>
                ) : null}
              </View>

              {activo && item.proxima_toma ? (
                <Text style={styles.detalle}>
                  Próxima toma {cuandoTexto(item.proxima_toma)} ({faltaTexto(item.proxima_toma)})
                </Text>
              ) : null}

              {dia ? (
                <View style={styles.diasFila} accessibilityLabel={`Día ${dia.dia} de ${dia.total}`}>
                  <Text style={styles.detalle}>
                    {activo ? `Día ${dia.dia} de ${dia.total}` : `Tratamiento de ${dia.total} días`}
                  </Text>
                  <View style={styles.segmentos}>
                    {Array.from({ length: Math.min(dia.total, 14) }).map((_, i) => {
                      const hecho = !activo || i < Math.round((dia.dia / dia.total) * Math.min(dia.total, 14));
                      return (
                        <View
                          key={i}
                          style={[styles.segmento, { backgroundColor: hecho ? SECCIONES.escanear.color : "#EEF0F4" }]}
                        />
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {activo && barra !== null ? (
                <View style={{ marginTop: 10 }}>
                  <View style={styles.cantidadFila}>
                    <Text style={[styles.detalle, pocas && { color: SECCIONES.seguimiento.oscuro, fontWeight: "800" }]}>
                      {item.cantidad === 0
                        ? "Se acabaron las pastillas"
                        : `Quedan ${item.cantidad}${pocas ? ": consigue más pronto" : ""}`}
                    </Text>
                    <Pressable
                      onPress={() => {
                        setEditandoId(item.id);
                        setValorEdicion(String(item.cantidad ?? ""));
                      }}
                    >
                      <Text style={styles.enlace}>Actualizar</Text>
                    </Pressable>
                  </View>
                  <View style={styles.barraFondo}>
                    <View
                      style={[
                        styles.barra,
                        {
                          width: `${Math.max(4, barra * 100)}%`,
                          backgroundColor: pocas ? SECCIONES.seguimiento.color : SECCIONES.citas.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              ) : activo ? (
                <Pressable
                  onPress={() => {
                    setEditandoId(item.id);
                    setValorEdicion("");
                  }}
                >
                  <Text style={[styles.enlace, { marginTop: 8 }]}>+ Llevar la cuenta de pastillas</Text>
                </Pressable>
              ) : null}

              {editandoId === item.id ? (
                <View style={styles.edicion}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="¿Cuántas tienes ahora?"
                    placeholderTextColor="#8A8F98"
                    value={valorEdicion}
                    onChangeText={setValorEdicion}
                    keyboardType="numeric"
                    autoFocus
                  />
                  <Pressable style={styles.guardarMini} onPress={() => guardarCantidad(item)}>
                    <Text style={styles.guardarMiniTexto}>Guardar</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.acciones}>
                {activo ? (
                  <Pressable
                    style={styles.accionTomar}
                    onPress={() => router.push({ pathname: "/toma", params: { id: String(item.id) } } as any)}
                  >
                    <Icono nombre="check" color={SECCIONES.citas.oscuro} tamano={18} />
                    <Text style={styles.accionTomarTexto}>Registrar toma</Text>
                  </Pressable>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <Pressable
                  onPress={() => handleEliminar(item)}
                  style={styles.deleteButton}
                  accessibilityLabel={`Eliminar ${item.nombre}`}
                >
                  <Icono nombre="borrar" color={SECCIONES.seguimiento.oscuro} tamano={20} />
                </Pressable>
              </View>
            </View>
          );
        }}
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
  filaInputs: { flexDirection: "row", gap: 10 },
  inputMitad: { flex: 1 },
  ayudaCampos: { fontSize: 13, color: N.texto2, lineHeight: 18, marginBottom: 14 },
  pregunta: { fontSize: 14, fontWeight: "800", color: N.texto, marginBottom: 8 },
  opciones: { flexDirection: "row", gap: 8, marginBottom: 14 },
  opcion: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: N.borde,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  opcionActiva: { backgroundColor: M.suave, borderColor: M.color },
  opcionTexto: { fontSize: 14, fontWeight: "700", color: N.texto2, textAlign: "center" },
  opcionTextoActivo: { color: M.oscuro },
  addButton: {
    backgroundColor: M.color,
    borderRadius: 18,
    minHeight: 54,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  escanear: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: SECCIONES.escanear.suave,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  escanearTexto: { color: SECCIONES.escanear.oscuro, fontWeight: "800", fontSize: 15 },
  empty: { textAlign: "center", color: N.texto2, marginTop: 20, fontSize: 15 },
  card: {
    backgroundColor: N.superficie,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 16,
    marginBottom: 12,
  },
  cardTerminada: { opacity: 0.75 },
  cardArriba: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowIcono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: M.suave,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 17, fontWeight: "800", color: N.texto },
  rowSubtitle: { fontSize: 14, color: N.texto2, marginTop: 2 },
  pastillaHora: {
    fontSize: 13,
    fontWeight: "800",
    color: N.acento,
    backgroundColor: N.acentoSuave,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  pastillaTerminado: {
    fontSize: 12,
    fontWeight: "800",
    color: N.texto2,
    backgroundColor: N.bordeSuave,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  detalle: { fontSize: 13, color: N.texto2, fontWeight: "600", marginTop: 10 },
  diasFila: {},
  segmentos: { flexDirection: "row", gap: 4, marginTop: 6 },
  segmento: { flex: 1, height: 8, borderRadius: 999 },
  cantidadFila: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  enlace: { fontSize: 13, fontWeight: "800", color: N.acento },
  barraFondo: { height: 8, borderRadius: 999, backgroundColor: "#EEF0F4", overflow: "hidden", marginTop: 6 },
  barra: { height: "100%", borderRadius: 999 },
  edicion: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 10 },
  guardarMini: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: N.marino,
    alignItems: "center",
    justifyContent: "center",
  },
  guardarMiniTexto: { color: "#FFFFFF", fontWeight: "800" },
  acciones: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  accionTomar: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: SECCIONES.citas.suave,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  accionTomarTexto: { color: SECCIONES.citas.oscuro, fontWeight: "800", fontSize: 14 },
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: SECCIONES.seguimiento.suave,
    alignItems: "center",
    justifyContent: "center",
  },
});
