import { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Cita, listarCitasPasadas, listarTomas, Toma } from "../db/database";
import Ayuda from "../components/Ayuda";
import EncabezadoSeccion from "../components/EncabezadoSeccion";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";
import { generarResumenParaDoctor } from "../resumen";
import { registrarEvento } from "../analytics";

type Evento =
  | { tipo: "toma"; fecha: string; data: Toma }
  | { tipo: "cita"; fecha: string; data: Cita };

function formatearFechaHora(iso: string) {
  const fecha = new Date(iso);
  return fecha.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistorialScreen() {
  const [eventos, setEventos] = useState<Evento[]>([]);

  async function compartirResumen() {
    try {
      const texto = await generarResumenParaDoctor(30);
      registrarEvento("resumen_compartido");
      await Share.share({ message: texto, title: "Resumen para mi doctor" });
    } catch {
      Alert.alert("No se pudo compartir", "Intenta de nuevo en un momento.");
    }
  }

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [tomas, citas] = await Promise.all([listarTomas(100), listarCitasPasadas()]);
        const eventosTomas: Evento[] = tomas.map((t) => ({
          tipo: "toma",
          fecha: t.fecha_hora,
          data: t,
        }));
        const eventosCitas: Evento[] = citas.map((c) => ({
          tipo: "cita",
          fecha: `${c.fecha}T${c.hora || "00:00"}`,
          data: c,
        }));
        const todos = [...eventosTomas, ...eventosCitas].sort((a, b) =>
          b.fecha.localeCompare(a.fecha)
        );
        setEventos(todos);
      })();
    }, [])
  );

  return (
    <View style={styles.container}>
      <Ayuda
        screenKey="historial"
        titulo="Historial"
        texto="Aquí ves todo lo que ya pasó: cada vez que marcaste un medicamento como tomado, y tus citas anteriores, ordenadas de la más reciente a la más antigua."
      />
      <FlatList
        data={eventos}
        keyExtractor={(item, i) => `${item.tipo}-${item.data.id}-${i}`}
        contentContainerStyle={{ padding: 20, paddingTop: 16 }}
        ListHeaderComponent={
          <>
            <EncabezadoSeccion
              seccion={SECCIONES.historial}
              icono="historial"
              titulo="Historial"
              texto="Todo lo que ya pasó: tus tomas y tus citas, de la más reciente a la más antigua."
            />
            <Pressable style={styles.resumen} onPress={compartirResumen}>
              <View style={styles.resumenIcono}>
                <Icono nombre="salud" color="#FFFFFF" tamano={22} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.resumenTitulo}>Resumen para tu doctor</Text>
                <Text style={styles.resumenTexto}>
                  Tus medicamentos, tomas y citas de los últimos 30 días, listo para enviar.
                </Text>
              </View>
              <Icono nombre="flecha" color={SECCIONES.historial.oscuro} tamano={18} />
            </Pressable>
          </>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>Aún no hay historial que mostrar</Text>
        }
        renderItem={({ item }) =>
          item.tipo === "toma" ? (
            <View style={styles.row}>
              <View style={[styles.icon, { backgroundColor: SECCIONES.medicamentos.suave }]}>
                <Icono nombre="medicamentos" color={SECCIONES.medicamentos.oscuro} tamano={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.titulo}>{item.data.medicamento_nombre}</Text>
                <Text style={styles.subtitulo}>
                  Tomado el {formatearFechaHora(item.data.fecha_hora)}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              <View style={[styles.icon, { backgroundColor: SECCIONES.citas.suave }]}>
                <Icono nombre="citas" color={SECCIONES.citas.oscuro} tamano={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.titulo}>{item.data.titulo}</Text>
                <Text style={styles.subtitulo}>
                  {item.data.fecha}
                  {item.data.hora ? ` · ${item.data.hora}` : ""}
                </Text>
              </View>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo },
  empty: { textAlign: "center", color: N.texto2, marginTop: 20, fontSize: 15 },
  row: {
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
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  titulo: { fontSize: 16, fontWeight: "800", color: N.texto },
  subtitulo: { fontSize: 14, color: N.texto2, marginTop: 2 },
  resumen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: SECCIONES.historial.suave,
    borderRadius: 22,
    padding: 14,
    marginBottom: 16,
  },
  resumenIcono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: SECCIONES.historial.color,
    alignItems: "center",
    justifyContent: "center",
  },
  resumenTitulo: { fontSize: 16, fontWeight: "800", color: N.texto },
  resumenTexto: { fontSize: 13, color: N.texto2, marginTop: 2, lineHeight: 18 },
});
