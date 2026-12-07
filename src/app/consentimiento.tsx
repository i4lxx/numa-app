import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import Consentimiento from "../components/Consentimiento";
import { Consentimiento as TipoConsentimiento, guardarConsentimiento, obtenerPerfil, Perfil } from "../db/database";
import { detenerAnalytics, iniciarAnalytics } from "../analytics";

/**
 * Para usuarios que ya tenían Numa antes de esta versión, o cuando cambia
 * el aviso de privacidad (PRIVACIDAD_VERSION). También se abre desde Ajustes.
 */
export default function ConsentimientoScreen() {
  const router = useRouter();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    obtenerPerfil().then(setPerfil);
  }, []);

  async function handleAceptar(c: TipoConsentimiento) {
    setGuardando(true);
    await guardarConsentimiento(c);
    if (perfil) {
      if (c.analytics_permitido) iniciarAnalytics(perfil.usuario_id, perfil.tipo_usuario);
      else detenerAnalytics();
    }
    setGuardando(false);

    // Si aceptó usar datos de salud pero aún no los llena, lo mandamos a llenarlos
    if (c.consentimiento_salud && !perfil?.salud) {
      router.replace("/perfil-salud");
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  if (!perfil) return <View style={styles.container} />;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Consentimiento
        onAceptar={handleAceptar}
        guardando={guardando}
        textoBoton="Guardar"
        inicial={
          perfil.privacidad_aceptada_en
            ? {
                privacidad_version: perfil.privacidad_version || undefined,
                consentimiento_salud: perfil.consentimiento_salud,
                analytics_permitido: perfil.analytics_permitido,
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
});
