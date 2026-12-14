import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

type Props = {
  screenKey: string; // identificador único de la pantalla, ej. "medicamentos"
  titulo: string;
  texto: string;
};

/**
 * Icono flotante "?" que, la primera vez que se visita una pantalla,
 * abre automáticamente una ventana explicando qué hacer ahí. Después de
 * la primera vez, el icono se queda disponible para volver a abrirla
 * cuando el usuario quiera.
 */
export default function Ayuda({ screenKey, titulo, texto }: Props) {
  const [visible, setVisible] = useState(false);
  const storageKey = `ayuda_vista_${screenKey}`;

  useEffect(() => {
    (async () => {
      const yaVista = await AsyncStorage.getItem(storageKey);
      if (!yaVista) {
        setVisible(true);
        await AsyncStorage.setItem(storageKey, "1");
      }
    })();
  }, []);

  return (
    <>
      <Pressable style={styles.icono} onPress={() => setVisible(true)}>
        <Text style={styles.iconoTexto}>?</Text>
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.fondo}>
          <View style={styles.tarjeta}>
            <Text style={styles.titulo}>{titulo}</Text>
            <Text style={styles.texto}>{texto}</Text>
            <Pressable style={styles.boton} onPress={() => setVisible(false)}>
              <Text style={styles.botonTexto}>Entendido</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  icono: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E6EB",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
    elevation: 4,
  },
  iconoTexto: { color: "#1F2A38", fontWeight: "800", fontSize: 17 },
  fondo: {
    flex: 1,
    backgroundColor: "rgba(31,42,56,0.55)",
    justifyContent: "center",
    padding: 24,
  },
  tarjeta: { backgroundColor: "#fff", borderRadius: 28, padding: 24 },
  titulo: { fontSize: 21, fontWeight: "800", color: "#222", marginBottom: 10, letterSpacing: -0.3 },
  texto: { fontSize: 16, color: "#4D525B", lineHeight: 23, marginBottom: 22 },
  boton: {
    backgroundColor: "#1F2A38",
    borderRadius: 18,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  botonTexto: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
