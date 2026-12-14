import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  actualizarNotificacionMedicamento,
  listarMedicamentos,
  Medicamento,
  registrarToma,
  ultimaTomaDe,
} from "../db/database";
import { cancelarNotificacion, programarMedicamento } from "../notificaciones";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";

type Fila = Medicamento & { ultimaToma: string | null };

function formatearFechaHora(iso: string) {
  const fecha = new Date(iso);
  return fecha.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SeguimientoScreen() {
  const [filas, setFilas] = useState<Fila[]>([]);

  const cargar = useCallback(async () => {
    const meds = await listarMedicamentos();
    const conUltimaToma = await Promise.all(
      meds.map(async (m) => {
        const ultima = await ultimaTomaDe(m.id);
        return { ...m, ultimaToma: ultima ? ultima.fecha_hora : null };
      })
    );
    setFilas(conUltimaToma);
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  async function handleTomado(med: Fila) {
    await registrarToma(
      med.id,
      med.persona_nombre ? `${med.nombre} (${med.persona_nombre})` : med.nombre
    );

    // Cancela el aviso pendiente y programa el de la siguiente dosis
    await cancelarNotificacion(med.notification_id);
    const proximaToma = new Date(Date.now() + med.frecuencia_horas * 60 * 60 * 1000);
    const notifId = await programarMedicamento(
      med.nombre,
      med.dosis,
      med.persona_nombre,
      proximaToma
    );
    await actualizarNotificacionMedicamento(med.id, notifId);

    registrarEvento("toma_registrada"); // sin nombre del medicamento (privacidad)
    if (notifId) registrarEvento("notificacion_programada", { tipo: "medicamento" });

    cargar();
  }

  return (
    <View style={styles.container}>
      <Ayuda
        screenKey="seguimiento"
        titulo="Seguimiento"
        texto="Cada vez que tomes un medicamento, toca 'Tomado' aquí. Numa registra la hora exacta y reprograma tu siguiente aviso automáticamente a partir de ese momento."
      />
      <FlatList
        data={filas}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 20, paddingTop: 16 }}
        ListHeaderComponent={
          <EncabezadoSeccion
            seccion={SECCIONES.seguimiento}
            icono="seguimiento"
            titulo="Seguimiento"
            texto="Toca «Tomado» cuando te tomes una medicina y yo reprogramo tu siguiente aviso."
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            Aún no tienes medicamentos para dar seguimiento
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardIcono}>
              <Icono nombre="medicamentos" color={SECCIONES.medicamentos.oscuro} tamano={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nombre}>{item.nombre}</Text>
              {item.persona_nombre ? (
                <Text style={styles.persona}>Para {item.persona_nombre}</Text>
              ) : null}
              <Text style={styles.detalle}>
                {item.dosis ? `${item.dosis} · ` : ""}cada {item.frecuencia_horas}h
              </Text>
              <Text style={styles.ultima}>
                {item.ultimaToma
                  ? `Última toma: ${formatearFechaHora(item.ultimaToma)}`
                  : "Sin tomas registradas"}
              </Text>
            </View>
            <Pressable style={styles.tomarButton} onPress={() => handleTomado(item)}>
              <Icono nombre="check" color="#FFFFFF" tamano={18} />
              <Text style={styles.tomarText}>Tomado</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo },
  empty: { textAlign: "center", color: N.texto2, marginTop: 20, fontSize: 15 },
  card: {
    backgroundColor: N.superficie,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardIcono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: SECCIONES.medicamentos.suave,
    alignItems: "center",
    justifyContent: "center",
  },
  nombre: { fontSize: 17, fontWeight: "800", color: N.texto },
  detalle: { fontSize: 14, color: N.texto2, marginTop: 2 },
  persona: { fontSize: 13, color: SECCIONES.medicamentos.oscuro, fontWeight: "700", marginTop: 2 },
  ultima: { fontSize: 12, color: SECCIONES.historial.oscuro, fontWeight: "600", marginTop: 4 },
  tomarButton: {
    backgroundColor: SECCIONES.citas.color,
    borderRadius: 16,
    minHeight: 46,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tomarText: { color: "#fff", fontWeight: "800", fontSize: 14 },
});
