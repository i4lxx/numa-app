import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Medicamento, obtenerMedicamento } from "../db/database";
import { obtenerFamiliar } from "../familiar";
import {
  avisarFamiliar,
  confirmarToma,
  cuandoTexto,
  MINUTOS_POSPONER,
  posponerToma,
  quedanPocas,
} from "../tomas";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";

type Estado = "aviso" | "tomada" | "pospuesta";

/**
 * Pantalla completa del aviso de toma: se abre al tocar la notificación del
 * medicamento (o sus botones). Permite confirmar, posponer 10 minutos o
 * escribirle al familiar de confianza.
 */
export default function TomaScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; estado?: string }>();
  const medId = Number(params.id);
  const [med, setMed] = useState<Medicamento | null>(null);
  const [estado, setEstado] = useState<Estado>(
    params.estado === "tomada" ? "tomada" : params.estado === "pospuesta" ? "pospuesta" : "aviso"
  );
  const [detalle, setDetalle] = useState<string | null>(null);
  const [hayFamiliar, setHayFamiliar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const pulso = useRef(new Animated.Value(0)).current;

  const cargar = useCallback(async () => {
    if (!medId) return;
    const m = await obtenerMedicamento(medId);
    setMed(m);
    setHayFamiliar(!!(await obtenerFamiliar()));
    if (m && params.estado === "tomada") {
      setDetalle(
        m.proxima_toma ? `Siguiente toma ${cuandoTexto(m.proxima_toma)}.` : "Tu tratamiento terminó."
      );
    }
    if (m && params.estado === "pospuesta" && m.proxima_toma) {
      setDetalle(`Te vuelvo a avisar ${cuandoTexto(m.proxima_toma)}.`);
    }
  }, [medId, params.estado]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(pulso, { toValue: 1, duration: 2200, easing: Easing.out(Easing.ease), useNativeDriver: true })
    );
    anim.start();
    return () => anim.stop();
  }, [pulso]);

  async function handleTomada() {
    if (!med || ocupado) return;
    setOcupado(true);
    const r = await confirmarToma(med.id);
    setOcupado(false);
    if (!r) return;
    setMed(r.med);
    setEstado("tomada");
    let txt = r.terminado
      ? "¡Terminaste tu tratamiento! Ya no te mandaré más avisos de esta medicina."
      : `Siguiente toma ${cuandoTexto(r.siguiente!)}.`;
    if (r.cantidad !== null) {
      txt += r.cantidad === 0 ? " Ya no te quedan pastillas: consigue más." : ` Te quedan ${r.cantidad}.`;
    }
    setDetalle(txt);
  }

  async function handlePosponer() {
    if (!med || ocupado) return;
    setOcupado(true);
    const cuando = await posponerToma(med.id);
    setOcupado(false);
    setEstado("pospuesta");
    setDetalle(cuando ? `Te vuelvo a avisar ${cuandoTexto(cuando)}.` : null);
  }

  const escala = pulso.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.5] });
  const opacidad = pulso.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });

  if (!med) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <Text style={styles.subtitulo}>{medId ? "Cargando..." : "No encontré este medicamento."}</Text>
        <Pressable style={[styles.botonSecundario, { marginTop: 20, alignSelf: "stretch" }]} onPress={() => router.replace("/")}>
          <Text style={styles.botonSecundarioTexto}>Ir al inicio</Text>
        </Pressable>
      </View>
    );
  }

  const nombre = `${med.nombre}${med.dosis ? ` ${med.dosis}` : ""}`;
  const listo = estado === "tomada";
  const colorIcono = listo ? SECCIONES.citas.color : SECCIONES.medicamentos.color;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contenido}>
      <View style={[styles.mancha, styles.mancha1]} />
      <View style={[styles.mancha, styles.mancha2]} />

      <View style={styles.marca}>
        <View style={styles.logo}>
          <Text style={styles.logoLetra}>N</Text>
        </View>
        <Text style={styles.marcaTexto}>Numa</Text>
        <Pressable
          style={styles.cerrar}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          accessibilityLabel="Cerrar"
        >
          <Text style={styles.cerrarTexto}>×</Text>
        </Pressable>
      </View>

      <View style={styles.centro}>
        <View style={styles.iconoZona}>
          {!listo && (
            <Animated.View
              style={[styles.onda, { borderColor: colorIcono, opacity: opacidad, transform: [{ scale: escala }] }]}
            />
          )}
          <View style={[styles.icono, { backgroundColor: colorIcono }]}>
            <Icono nombre={listo ? "check" : "medicamentos"} color="#FFFFFF" tamano={52} />
          </View>
        </View>

        <Text style={styles.etiqueta}>
          {listo ? "Toma registrada" : estado === "pospuesta" ? "Te lo recuerdo en un momento" : "Hora de tu medicamento"}
        </Text>
        <Text style={styles.titulo}>{nombre}</Text>
        {med.persona_nombre ? <Text style={styles.subtitulo}>Para {med.persona_nombre}</Text> : null}
        {detalle ? (
          <Text style={styles.subtitulo}>{detalle}</Text>
        ) : med.proxima_toma ? (
          <Text style={styles.subtitulo}>Tu toma de {cuandoTexto(med.proxima_toma)}.</Text>
        ) : null}
        {!listo && quedanPocas(med) ? (
          <Text style={styles.alerta}>
            {med.cantidad === 0 ? "Ya no te quedan pastillas." : `Te quedan ${med.cantidad}. Consigue más pronto.`}
          </Text>
        ) : null}
      </View>

      <View style={styles.botones}>
        {listo ? (
          <Pressable style={styles.botonPrincipal} onPress={() => router.replace("/")}>
            <Text style={styles.botonPrincipalTexto}>Listo</Text>
          </Pressable>
        ) : (
          <>
            <Pressable style={[styles.botonPrincipal, ocupado && { opacity: 0.6 }]} onPress={handleTomada}>
              <Icono nombre="check" color="#0F2A22" tamano={22} />
              <Text style={styles.botonPrincipalTexto}>Ya la tomé</Text>
            </Pressable>
            {estado === "aviso" && (
              <Pressable style={styles.botonSecundario} onPress={handlePosponer}>
                <Icono nombre="reloj" color="#FFFFFF" tamano={20} />
                <Text style={styles.botonSecundarioTexto}>Aún no, recuérdame en {MINUTOS_POSPONER} min</Text>
              </Pressable>
            )}
            <Pressable style={styles.botonSecundario} onPress={() => avisarFamiliar(med.id)}>
              <Icono nombre="personas" color="#FFFFFF" tamano={20} />
              <Text style={styles.botonSecundarioTexto}>
                {hayFamiliar ? "Avisar a mi familiar" : "Agregar familiar para avisarle"}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.marino },
  contenido: { flexGrow: 1, padding: 24, paddingTop: 60, paddingBottom: 36 },
  mancha: { position: "absolute" },
  mancha1: {
    width: 340,
    height: 340,
    right: -150,
    top: -110,
    backgroundColor: SECCIONES.medicamentos.color,
    opacity: 0.22,
    borderTopLeftRadius: 170,
    borderTopRightRadius: 130,
    borderBottomLeftRadius: 120,
    borderBottomRightRadius: 190,
  },
  mancha2: {
    width: 260,
    height: 260,
    left: -130,
    bottom: 140,
    backgroundColor: SECCIONES.chat.color,
    opacity: 0.2,
    borderRadius: 130,
  },
  marca: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  logoLetra: { color: N.marino, fontWeight: "800", fontSize: 17 },
  marcaTexto: { color: "rgba(255,255,255,0.85)", fontWeight: "700", fontSize: 15, flex: 1 },
  cerrar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  cerrarTexto: { color: "#FFFFFF", fontSize: 26, lineHeight: 28 },
  centro: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 30 },
  iconoZona: { width: 160, height: 160, alignItems: "center", justifyContent: "center", marginBottom: 22 },
  onda: { position: "absolute", width: 150, height: 150, borderRadius: 75, borderWidth: 2 },
  icono: {
    width: 116,
    height: 116,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-6deg" }],
  },
  etiqueta: {
    color: "#A9C3F7",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    textAlign: "center",
  },
  titulo: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    textAlign: "center",
    marginTop: 8,
  },
  subtitulo: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 8,
  },
  alerta: {
    color: "#FFD9A8",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 12,
  },
  botones: { gap: 10 },
  botonPrincipal: {
    minHeight: 60,
    borderRadius: 22,
    backgroundColor: SECCIONES.citas.color,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  botonPrincipalTexto: { color: "#0F2A22", fontSize: 17, fontWeight: "800" },
  botonSecundario: {
    minHeight: 56,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    backgroundColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 14,
  },
  botonSecundarioTexto: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
