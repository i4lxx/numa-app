import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import {
  abrirAjustesHealthConnect,
  haceCuanto,
  leerYoAhora,
  pedirPermisosYoAhora,
  ResultadoYoAhora,
} from "../yoAhora";
import { obtenerPerfil } from "../db/database";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";

const URL_HEALTH_CONNECT =
  "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata";

export default function YoAhoraScreen() {
  const router = useRouter();
  const [datos, setDatos] = useState<ResultadoYoAhora | null>(null);
  const [sinConsentimiento, setSinConsentimiento] = useState(false);
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    const perfil = await obtenerPerfil();
    if (!perfil?.consentimiento_salud) {
      setSinConsentimiento(true);
      setCargando(false);
      return;
    }
    setSinConsentimiento(false);
    const r = await leerYoAhora();
    setDatos(r);
    setCargando(false);
    // Solo el estado, nunca los valores
    registrarEvento("yo_ahora_visto", { estado: r.estado, num_datos: r.lecturas.length });
  }

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [])
  );

  async function handlePermisos() {
    await pedirPermisosYoAhora();
    cargar();
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}
    >
      <Stack.Screen options={{ title: "Yo ahora" }} />
      <Ayuda
        screenKey="yo_ahora"
        titulo="⌚ Yo ahora"
        texto="Aquí ves lo que mide tu reloj o pulsera: ritmo cardiaco, oxigenación, pasos, sueño y más. Numa lo lee desde Health Connect, no lo guarda ni lo manda a ningún lado. Desliza hacia abajo para actualizar."
      />

      {cargando && !datos ? (
        <ActivityIndicator style={{ marginTop: 60 }} size="large" color="#E0708A" />
      ) : sinConsentimiento ? (
        <Mensaje
          emoji="🔒"
          titulo="Necesito tu permiso"
          texto="Para mostrar los datos de tu reloj, primero activa “Usar mis datos de salud” en tus permisos."
          boton="Revisar permisos"
          onPress={() => router.push("/consentimiento")}
        />
      ) : !datos ? null : datos.estado === "no_android" ? (
        <Mensaje
          emoji="📱"
          titulo="Por ahora solo en Android"
          texto="“Yo ahora” lee los datos desde Health Connect, que es de Android. La versión para iPhone (con Apple Salud) viene después."
        />
      ) : datos.estado === "no_instalado" || datos.estado === "actualizar" ? (
        <Mensaje
          emoji="⬇️"
          titulo={datos.estado === "actualizar" ? "Actualiza Health Connect" : "Falta Health Connect"}
          texto="Health Connect es la app de Android donde tu reloj guarda tus datos de salud. Instálala o actualízala desde Play Store y vuelve aquí."
          boton="Abrir Play Store"
          onPress={() => Linking.openURL(URL_HEALTH_CONNECT)}
        />
      ) : datos.estado === "sin_permiso" ? (
        <Mensaje
          emoji="⌚"
          titulo="Conecta tu reloj"
          texto="Dale permiso a Numa de leer tus datos en Health Connect. Tú eliges cuáles compartir y puedes quitarlo cuando quieras."
          boton="Dar permiso"
          onPress={handlePermisos}
        />
      ) : (
        <>
          {datos.estado === "sin_datos" ? (
            <View style={styles.aviso}>
              <Text style={styles.avisoTitulo}>No encontré un reloj mandando datos</Text>
              <Text style={styles.avisoTexto}>
                Revisa que la app de tu reloj (Samsung Health, Fitbit, Mi Fitness, etc.) tenga
                activado compartir con Health Connect, y que el reloj esté sincronizado.
              </Text>
              <Pressable onPress={abrirAjustesHealthConnect}>
                <Text style={styles.link}>Abrir Health Connect →</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.encabezado}>
              {datos.fuente ? <Text style={styles.fuente}>⌚ {datos.fuente}</Text> : null}
              {datos.ultimaLectura ? (
                <Text style={styles.ultima}>
                  Última lectura {haceCuanto(datos.ultimaLectura)}
                </Text>
              ) : null}
            </View>
          )}

          <View style={styles.grid}>
            {datos.lecturas.map((l) => (
              <View key={l.clave} style={styles.tarjeta}>
                <Text style={styles.emoji}>{l.emoji}</Text>
                <Text style={styles.tarjetaTitulo}>{l.titulo}</Text>
                <Text style={styles.valor}>
                  {l.valor}
                  {l.unidad ? <Text style={styles.unidad}> {l.unidad}</Text> : null}
                </Text>
                {l.detalle ? <Text style={styles.detalle}>{l.detalle}</Text> : null}
                {l.hora ? <Text style={styles.hora}>{haceCuanto(l.hora)}</Text> : null}
              </View>
            ))}
          </View>

          <Text style={styles.nota}>
            Los relojes no siempre mandan los datos al instante: algunos sincronizan cada rato
            para ahorrar batería. Estos datos son informativos y no sustituyen a tu médico. Si te
            sientes mal, consulta a un profesional; en una emergencia llama al 911.
          </Text>

          <Pressable onPress={abrirAjustesHealthConnect}>
            <Text style={styles.link}>Cambiar qué datos comparto →</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

function Mensaje({
  emoji,
  titulo,
  texto,
  boton,
  onPress,
}: {
  emoji: string;
  titulo: string;
  texto: string;
  boton?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.mensaje}>
      <Text style={styles.mensajeEmoji}>{emoji}</Text>
      <Text style={styles.mensajeTitulo}>{titulo}</Text>
      <Text style={styles.mensajeTexto}>{texto}</Text>
      {boton && onPress ? (
        <Pressable style={styles.button} onPress={onPress}>
          <Text style={styles.buttonText}>{boton}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
  content: { padding: 20, paddingTop: 30, paddingBottom: 50 },
  encabezado: { marginBottom: 14 },
  fuente: { fontSize: 16, fontWeight: "700", color: "#222" },
  ultima: { fontSize: 14, color: "#666", marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  tarjeta: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  emoji: { fontSize: 26 },
  tarjetaTitulo: { fontSize: 14, color: "#555", marginTop: 6 },
  valor: { fontSize: 28, fontWeight: "700", color: "#222", marginTop: 4 },
  unidad: { fontSize: 15, fontWeight: "500", color: "#777" },
  detalle: { fontSize: 12, color: "#666", marginTop: 4 },
  hora: { fontSize: 12, color: "#999", marginTop: 4 },
  nota: { fontSize: 13, color: "#666", lineHeight: 19, marginTop: 10, marginBottom: 14 },
  link: { color: "#5B8DEF", fontSize: 15, fontWeight: "600", textAlign: "center", marginTop: 6 },
  aviso: {
    backgroundColor: "#FFF6E5",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  avisoTitulo: { fontSize: 16, fontWeight: "700", color: "#222", marginBottom: 6 },
  avisoTexto: { fontSize: 14, color: "#444", lineHeight: 20, marginBottom: 6 },
  mensaje: { alignItems: "center", paddingTop: 50, paddingHorizontal: 10 },
  mensajeEmoji: { fontSize: 56, marginBottom: 12 },
  mensajeTitulo: { fontSize: 22, fontWeight: "700", color: "#222", marginBottom: 8, textAlign: "center" },
  mensajeTexto: { fontSize: 16, color: "#333", textAlign: "center", lineHeight: 22, marginBottom: 22 },
  button: {
    backgroundColor: "#E0708A",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 30,
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
