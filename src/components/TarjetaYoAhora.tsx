import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { haceCuanto, ResultadoYoAhora } from "../yoAhora";

// Orden de prioridad para la tarjeta del inicio (solo cabe lo más importante)
const PRIORIDAD = ["ritmo", "presion", "oxigeno", "pasos", "reposo", "sueno", "temperatura"];

/**
 * Tarjeta compacta para la pantalla de inicio.
 * Solo se dibuja si hay un reloj mandando signos vitales (estado "listo").
 */
export default function TarjetaYoAhora({ datos }: { datos: ResultadoYoAhora | null }) {
  const router = useRouter();
  if (!datos || datos.estado !== "listo") return null;

  const principales = [...datos.lecturas]
    .sort((a, b) => {
      const ia = PRIORIDAD.indexOf(a.clave);
      const ib = PRIORIDAD.indexOf(b.clave);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .slice(0, 4);

  return (
    <Pressable style={styles.caja} onPress={() => router.push("/yo-ahora")}>
      <View style={styles.encabezado}>
        <Text style={styles.titulo}>⌚ Yo ahora</Text>
        <Text style={styles.verTodo}>Ver todo ›</Text>
      </View>

      <View style={styles.grid}>
        {principales.map((l) => (
          <View key={l.clave} style={styles.dato}>
            <Text style={styles.datoTitulo}>
              {l.emoji} {l.titulo}
            </Text>
            <Text style={styles.datoValor}>
              {l.valor}
              {l.unidad ? <Text style={styles.datoUnidad}> {l.unidad}</Text> : null}
            </Text>
          </View>
        ))}
      </View>

      <Text style={styles.pie}>
        {datos.fuente ? `${datos.fuente} · ` : ""}
        {datos.ultimaLectura ? `Última lectura ${haceCuanto(datos.ultimaLectura)}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caja: {
    backgroundColor: "#FFF0F3",
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
  },
  encabezado: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  titulo: {
    fontSize: 14,
    fontWeight: "700",
    color: "#B03A5B",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  verTodo: { fontSize: 14, color: "#B03A5B", fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  dato: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  datoTitulo: { fontSize: 13, color: "#555" },
  datoValor: { fontSize: 24, fontWeight: "700", color: "#222", marginTop: 4 },
  datoUnidad: { fontSize: 14, fontWeight: "500", color: "#777" },
  pie: { fontSize: 12, color: "#776", marginTop: 4 },
});
