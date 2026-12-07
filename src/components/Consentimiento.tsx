import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { Consentimiento as TipoConsentimiento } from "../db/database";
import { PRIVACIDAD_VERSION } from "../privacidad";

type Props = {
  onAceptar: (c: TipoConsentimiento) => void;
  textoBoton?: string;
  guardando?: boolean;
  inicial?: Partial<TipoConsentimiento>;
};

function Casilla({
  marcada,
  onPress,
  titulo,
  detalle,
  obligatoria,
}: {
  marcada: boolean;
  onPress: () => void;
  titulo: string;
  detalle: string;
  obligatoria?: boolean;
}) {
  return (
    <Pressable
      style={[styles.casilla, marcada && styles.casillaActiva]}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
    >
      <View style={[styles.check, marcada && styles.checkActivo]}>
        {marcada && <Text style={styles.checkMarca}>✓</Text>}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.casillaTitulo}>
          {titulo}
          {obligatoria ? <Text style={styles.obligatoria}>  (obligatorio)</Text> : null}
        </Text>
        <Text style={styles.casillaDetalle}>{detalle}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Pantalla de consentimiento: aviso de privacidad (obligatorio),
 * datos de salud (consentimiento expreso, opcional) y estadísticas (opcional).
 */
export default function Consentimiento({ onAceptar, textoBoton, guardando, inicial }: Props) {
  const router = useRouter();
  const [aceptaAviso, setAceptaAviso] = useState(!!inicial?.privacidad_version);
  const [salud, setSalud] = useState(inicial?.consentimiento_salud ?? false);
  const [analytics, setAnalytics] = useState(inicial?.analytics_permitido ?? false);

  return (
    <ScrollView contentContainerStyle={styles.contenido}>
      <Text style={styles.emoji}>🔒</Text>
      <Text style={styles.title}>Tu privacidad</Text>
      <Text style={styles.subtitle}>
        Todo lo que le cuentes a Numa se queda en tu celular. Antes de seguir, elige qué
        nos permites hacer con tus datos.
      </Text>

      <Pressable onPress={() => router.push("/legal")}>
        <Text style={styles.link}>Leer el aviso de privacidad completo →</Text>
      </Pressable>

      <Casilla
        marcada={aceptaAviso}
        onPress={() => setAceptaAviso(!aceptaAviso)}
        titulo="Leí y acepto el aviso de privacidad"
        detalle="Para guardar tus medicamentos, citas y recordatorios en este celular."
        obligatoria
      />

      <Casilla
        marcada={salud}
        onPress={() => setSalud(!salud)}
        titulo="Usar mis datos de salud"
        detalle="Doy mi consentimiento expreso para que Numa guarde mis padecimientos, sexo, edad, peso y altura, lea los datos de mi reloj si lo conecto, y me muestre recomendaciones generales. Si no lo marcas, no te los pediremos."
      />

      <Casilla
        marcada={analytics}
        onPress={() => setAnalytics(!analytics)}
        titulo="Enviar estadísticas anónimas"
        detalle="Nos ayuda a saber qué pantallas se usan para mejorar Numa. Nunca incluye tu nombre ni tu salud."
      />

      <Pressable
        style={[styles.button, (!aceptaAviso || guardando) && styles.buttonDisabled]}
        disabled={!aceptaAviso || guardando}
        onPress={() =>
          onAceptar({
            privacidad_version: PRIVACIDAD_VERSION,
            consentimiento_salud: salud,
            analytics_permitido: analytics,
          })
        }
      >
        <Text style={styles.buttonText}>
          {guardando ? "Guardando..." : textoBoton || "Continuar"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingHorizontal: 26, paddingTop: 60, paddingBottom: 40, alignItems: "center" },
  emoji: { fontSize: 56, marginBottom: 10 },
  title: { fontSize: 26, fontWeight: "700", color: "#222", marginBottom: 8 },
  subtitle: {
    fontSize: 16,
    color: "#333",
    textAlign: "center",
    marginBottom: 14,
    lineHeight: 22,
  },
  link: { color: "#5B8DEF", fontSize: 15, marginBottom: 18, fontWeight: "600" },
  casilla: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E0E0E0",
    padding: 14,
    marginBottom: 12,
  },
  casillaActiva: { borderColor: "#5B8DEF", backgroundColor: "#EEF3FF" },
  check: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#BBB",
    marginRight: 12,
    marginTop: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  checkActivo: { backgroundColor: "#5B8DEF", borderColor: "#5B8DEF" },
  checkMarca: { color: "#fff", fontWeight: "800", fontSize: 16 },
  casillaTitulo: { fontSize: 16, fontWeight: "700", color: "#222" },
  obligatoria: { fontSize: 13, fontWeight: "400", color: "#888" },
  casillaDetalle: { fontSize: 14, color: "#444", marginTop: 4, lineHeight: 19 },
  button: {
    width: "100%",
    backgroundColor: "#5B8DEF",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 10,
  },
  buttonDisabled: { backgroundColor: "#C7D6F5" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
