import { StyleSheet, Text, View } from "react-native";
import { Seccion } from "../constants/numa";
import Icono, { NombreIcono } from "./Icono";

type Props = {
  seccion: Seccion;
  icono: NombreIcono;
  titulo: string;
  texto: string;
};

/**
 * Encabezado de color de cada sección: ícono, título y una frase de Numa
 * hablando en primera persona. Lleva dos manchas suaves de fondo.
 */
export default function EncabezadoSeccion({ seccion, icono, titulo, texto }: Props) {
  return (
    <View style={[styles.caja, { backgroundColor: seccion.color }]}>
      <View style={[styles.mancha, styles.mancha1]} />
      <View style={[styles.mancha, styles.mancha2]} />
      <View style={styles.iconoCaja}>
        <Icono nombre={icono} color="#FFFFFF" tamano={24} />
      </View>
      <Text style={styles.titulo}>{titulo}</Text>
      <Text style={styles.texto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    borderRadius: 28,
    padding: 20,
    paddingRight: 56, // deja espacio al botón de ayuda
    marginBottom: 18,
    overflow: "hidden",
  },
  mancha: { position: "absolute", backgroundColor: "#FFFFFF" },
  mancha1: {
    width: 180,
    height: 180,
    right: -60,
    top: -70,
    opacity: 0.14,
    borderTopLeftRadius: 90,
    borderTopRightRadius: 70,
    borderBottomLeftRadius: 60,
    borderBottomRightRadius: 100,
  },
  mancha2: {
    width: 90,
    height: 90,
    left: -30,
    bottom: -45,
    opacity: 0.1,
    borderRadius: 45,
    backgroundColor: "#1F2A38",
  },
  iconoCaja: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  titulo: { fontSize: 28, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.6 },
  texto: { fontSize: 15, lineHeight: 21, color: "rgba(255,255,255,0.92)", marginTop: 6 },
});
