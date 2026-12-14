import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { DatosReceta, leerRecetaFoto, MedicamentoDetectado } from "../api/ia";
import { obtenerPerfil } from "../db/database";
import { crearDesdeReceta } from "../tomas";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";

export default function EscanearScreen() {
  const router = useRouter();
  const [fotoUri, setFotoUri] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<DatosReceta | null>(null);
  const [segundos, setSegundos] = useState<number | null>(null);

  async function elegirFoto(desdeCamara: boolean) {
    const permiso = desdeCamara
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permiso.granted) {
      Alert.alert("Permiso necesario", "Numa necesita permiso para continuar.");
      return;
    }

    // Calidad 0.5: la foto pesa menos y se sube más rápido, y la letra se sigue leyendo bien
    const resultadoPicker = desdeCamara
      ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 })
      : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5 });

    if (resultadoPicker.canceled) return;

    const asset = resultadoPicker.assets[0];
    setFotoUri(asset.uri);
    setResultado(null);
    setSegundos(null);

    if (!asset.base64) {
      Alert.alert("Error", "No se pudo leer la imagen, intenta de nuevo.");
      return;
    }

    // La clave de OpenRouter ya es opcional: solo se usa si el modo rápido (Gemini) falla
    const perfil = await obtenerPerfil();

    setCargando(true);
    const inicio = Date.now();
    try {
      const datos = await leerRecetaFoto(asset.base64, perfil?.openrouter_api_key);
      setSegundos((Date.now() - inicio) / 1000);
      if (!datos.es_receta || !datos.medicamentos?.length) {
        Alert.alert(
          "No se detectó receta",
          "No parece que esta imagen sea una receta médica. Intenta con una foto más clara."
        );
        setResultado(null);
      } else {
        setResultado(datos);
      }
    } catch (e: any) {
      Alert.alert("Error", e.message || "No se pudo leer la receta, intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  async function handleConfirmar() {
    if (!resultado) return;
    setGuardando(true);
    try {
      // Guarda en el celular y programa los avisos (con la duración de la receta, si viene)
      await crearDesdeReceta(resultado.medicamentos);
      registrarEvento("receta_escaneada", { cantidad_medicamentos: resultado.medicamentos.length });
      Alert.alert(
        "Listo",
        "Guardé tu receta. Te aviso a la hora de cada toma y, si la receta dice por cuántos días, termino los avisos al acabar el tratamiento.",
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch (e: any) {
      Alert.alert("Error", e.message || "No se pudo guardar la receta.");
    } finally {
      setGuardando(false);
    }
  }

  function handleCancelar() {
    setFotoUri(null);
    setResultado(null);
    setSegundos(null);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Ayuda
        screenKey="escanear"
        titulo="Escanear receta"
        texto="Toma o elige una foto de una receta médica. Numa la lee con IA y te muestra los medicamentos que detectó, para que confirmes antes de guardar nada."
      />
      <View style={{ width: "100%" }}>
        <EncabezadoSeccion
          seccion={SECCIONES.escanear}
          icono="escanear"
          titulo="Escanear receta"
          texto="Toma una foto de la receta. La leo y te muestro lo que entendí antes de guardar."
        />
      </View>
      {!fotoUri && (
        <View style={styles.botones}>
          <Pressable style={styles.actionButton} onPress={() => elegirFoto(true)}>
            <View style={styles.actionIcono}>
              <Icono nombre="escanear" color={SECCIONES.escanear.oscuro} tamano={28} />
            </View>
            <Text style={styles.actionText}>Tomar foto</Text>
          </Pressable>
          <Pressable style={styles.actionButton} onPress={() => elegirFoto(false)}>
            <View style={styles.actionIcono}>
              <Icono nombre="galeria" color={SECCIONES.escanear.oscuro} tamano={28} />
            </View>
            <Text style={styles.actionText}>Elegir de galería</Text>
          </Pressable>
        </View>
      )}

      {fotoUri && <Image source={{ uri: fotoUri }} style={styles.preview} />}

      {cargando && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={SECCIONES.escanear.color} />
          <Text style={styles.loadingText}>Leyendo tu receta...</Text>
        </View>
      )}

      {resultado && !cargando && (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>Esto detecté:</Text>
          {segundos !== null && (
            <Text style={styles.tiempo}>Leída en {segundos.toFixed(1)} s</Text>
          )}
          {resultado.medicamentos.map((m: MedicamentoDetectado, i: number) => (
            <View key={i} style={styles.medRow}>
              <Text style={styles.medNombre}>{m.nombre}</Text>
              <Text style={styles.medDetalle}>
                {m.dosis || "sin dosis"} · cada {m.frecuencia_horas || "?"}h
                {m.duracion_dias ? ` · ${m.duracion_dias} días` : ""}
              </Text>
            </View>
          ))}
          {resultado.doctor && <Text style={styles.meta}>Doctor: {resultado.doctor}</Text>}
          {resultado.notas && <Text style={styles.meta}>Nota: {resultado.notas}</Text>}

          <View style={styles.confirmRow}>
            <Pressable style={styles.cancelButton} onPress={handleCancelar}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.confirmButton}
              onPress={handleConfirmar}
              disabled={guardando}
            >
              <Text style={styles.confirmText}>
                {guardando ? "Guardando..." : "Guardar"}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {fotoUri && !cargando && !resultado && (
        <Pressable style={styles.retryButton} onPress={handleCancelar}>
          <Text style={styles.retryText}>Intentar con otra foto</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo },
  content: { padding: 20, paddingTop: 16, alignItems: "center" },
  botones: { width: "100%", flexDirection: "row", gap: 12 },
  actionButton: {
    flex: 1,
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    paddingVertical: 26,
    alignItems: "center",
    borderWidth: 1,
    borderColor: N.borde,
  },
  actionIcono: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: SECCIONES.escanear.suave,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  actionText: { fontSize: 15, fontWeight: "800", color: N.texto },
  preview: {
    width: "100%",
    height: 260,
    borderRadius: N.radio,
    marginBottom: 16,
    resizeMode: "cover",
  },
  loadingBox: { alignItems: "center", marginTop: 20 },
  loadingText: { marginTop: 10, color: N.texto2, fontSize: 15 },
  resultBox: {
    width: "100%",
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 16,
    marginTop: 10,
  },
  resultTitle: { fontSize: 18, fontWeight: "800", marginBottom: 4, color: N.texto },
  tiempo: { fontSize: 13, fontWeight: "700", color: SECCIONES.citas.oscuro, marginBottom: 10 },
  medRow: {
    marginBottom: 8,
    backgroundColor: SECCIONES.escanear.suave,
    borderRadius: 16,
    padding: 12,
  },
  medNombre: { fontSize: 16, fontWeight: "800", color: N.texto },
  medDetalle: { fontSize: 14, color: N.texto2, marginTop: 2 },
  meta: { fontSize: 14, color: N.texto2, marginTop: 4 },
  confirmRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  cancelButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: N.bordeSuave,
  },
  cancelText: { color: N.texto2, fontWeight: "700", fontSize: 15 },
  confirmButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SECCIONES.citas.color,
  },
  confirmText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  retryButton: { marginTop: 20, minHeight: 44, justifyContent: "center" },
  retryText: { color: N.acento, fontWeight: "700", fontSize: 15 },
});
