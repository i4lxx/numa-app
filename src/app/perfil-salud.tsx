import { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import FormularioSalud from "../components/FormularioSalud";
import { DatosSalud, guardarDatosSalud, obtenerPerfil, Perfil } from "../db/database";
import { registrarEvento } from "../analytics";

export default function PerfilSaludScreen() {
  const router = useRouter();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [guardando, setGuardando] = useState(false);

  useFocusEffect(
    useCallback(() => {
      obtenerPerfil().then(setPerfil);
    }, [])
  );

  function salir() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function handleGuardar(datos: DatosSalud) {
    setGuardando(true);
    await guardarDatosSalud(datos);
    // Solo registramos QUE lo llenó, nunca qué contestó
    registrarEvento("perfil_salud_guardado");
    setGuardando(false);
    Alert.alert("Listo", "Tu perfil de salud quedó guardado.");
    salir();
  }

  if (!perfil) return <View style={styles.container} />;

  // Sin permiso de datos de salud no se pueden pedir
  if (!perfil.consentimiento_salud) {
    return (
      <View style={[styles.container, styles.centro]}>
        <Stack.Screen options={{ title: "Mi perfil de salud" }} />
        <Text style={styles.emoji}>🔒</Text>
        <Text style={styles.texto}>
          Para guardar tu perfil de salud primero necesitas darle permiso a Numa de usar
          tus datos de salud.
        </Text>
        <Pressable style={styles.button} onPress={() => router.push("/consentimiento")}>
          <Text style={styles.buttonText}>Revisar permisos</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: "Mi perfil de salud" }} />
      <FormularioSalud
        inicial={perfil.salud}
        onGuardar={handleGuardar}
        guardando={guardando}
        onSaltar={perfil.salud ? undefined : salir}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
  centro: { alignItems: "center", justifyContent: "center", padding: 30 },
  emoji: { fontSize: 52, marginBottom: 12 },
  texto: { fontSize: 16, color: "#333", textAlign: "center", lineHeight: 22, marginBottom: 20 },
  button: {
    backgroundColor: "#5B8DEF",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 30,
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
