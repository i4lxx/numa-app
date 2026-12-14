import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { clasificarMensaje, DatosEvento } from "../api/ia";
import { actualizarNotificacionCita, agregarCita, obtenerPerfil } from "../db/database";
import { cancelarNotificacion, programarNotificacion, programarRecordatoriosCita } from "../notificaciones";
import { crearEventoCalendario } from "../calendario";
import { registrarEvento } from "../analytics";
import Ayuda from "../components/Ayuda";
import Icono from "../components/Icono";
import { N, SECCIONES } from "../constants/numa";
import { preguntarNuma } from "../geminiChat";
import { responderLocal } from "../chatLocal";
import { confirmarToma, cuandoTexto } from "../tomas";

type Mensaje = {
  id: string;
  autor: "user" | "numa";
  texto?: string;
  datos?: DatosEvento;
  estado?: "pendiente" | "confirmado" | "cancelado";
  toma?: { medId: number; nombre: string };
};

const SUGERENCIAS = ["¿Qué me toca hoy?", "Ya me tomé mi medicina", "¿Cuántas pastillas me quedan?"];

const NOMBRES_CATEGORIA: Record<string, string> = {
  evento_familiar: "Evento familiar",
  cita_medica: "Cita médica",
  evento_personal: "Evento personal",
  recordatorio_llamada: "Recordatorio de llamada",
};

function idUnico() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function ChatScreen() {
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    {
      id: "bienvenida",
      autor: "numa",
      texto: "Hola, soy Numa. Dime qué quieres que te recuerde (ej. 'recuérdame la cita el martes a las 4pm') y yo me encargo. También puedo decirte qué te toca hoy, registrar que ya te tomaste tu medicina o platicar de lo que quieras.",
    },
  ]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const listRef = useRef<FlatList>(null);

  function agregarMensaje(m: Mensaje) {
    setMensajes((prev) => [...prev, m]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  }

  async function handleEnviar(textoDirecto?: string) {
    const textoUsuario = (textoDirecto ?? texto).trim();
    if (!textoUsuario || cargando) return;

    if (textoDirecto === undefined) setTexto("");
    agregarMensaje({ id: idUnico(), autor: "user", texto: textoUsuario });
    setCargando(true);
    registrarEvento("chat_mensaje_enviado");

    try {
      // Primero, lo que Numa sabe contestar con tus datos (sin internet)
      const local = await responderLocal(textoUsuario);
      if (local) {
        agregarMensaje({
          id: idUnico(),
          autor: "numa",
          texto: local.texto,
          toma: local.toma,
          estado: local.toma ? "pendiente" : undefined,
        });
        registrarEvento("chat_respuesta_local");
        return;
      }

      // La clave de OpenRouter ya es opcional: primero se usa el modo rápido (Gemini)
      const perfil = await obtenerPerfil();
      const datos = await clasificarMensaje(textoUsuario, perfil?.openrouter_api_key);

      if (datos.categoria === "otro") {
        // No es algo para agendar: le preguntamos a Numa de verdad (Gemini)
        try {
          const historialReciente = mensajes
            .filter((m) => m.texto)
            .slice(-8)
            .map((m) => ({ autor: m.autor, texto: m.texto! }));
          const respuestaGemini = await preguntarNuma(textoUsuario, historialReciente);
          agregarMensaje({ id: idUnico(), autor: "numa", texto: respuestaGemini });
        } catch (e: any) {
          agregarMensaje({
            id: idUnico(),
            autor: "numa",
            texto: `No pude responder eso ahora: ${e.message || "intenta de nuevo"}`,
          });
        }
      } else {
        agregarMensaje({
          id: idUnico(),
          autor: "numa",
          datos,
          estado: "pendiente",
        });
      }
    } catch (e: any) {
      agregarMensaje({
        id: idUnico(),
        autor: "numa",
        texto: `No pude procesar eso: ${e.message || "error desconocido"}`,
      });
    } finally {
      setCargando(false);
    }
  }

  async function handleConfirmar(id: string, datos: DatosEvento) {
    try {
      // Se guarda localmente en el celular (ya no depende de internet ni de Render)
      if (datos.fecha) {
        const notas = [datos.detalle, datos.persona ? `Persona: ${datos.persona}` : null]
          .filter(Boolean)
          .join(" · ");

        const idCita = await agregarCita(
          datos.titulo || "Recordatorio",
          datos.fecha,
          datos.hora || "",
          notas
        );

        const fechaHora = new Date(`${datos.fecha}T${datos.hora || "09:00"}:00`);

        // Citas médicas: mismos avisos que en Citas (12 h antes, 1 h antes y a la hora).
        // Lo demás (llamadas, eventos): un aviso a la hora.
        const notifId =
          datos.categoria === "cita_medica"
            ? await programarRecordatoriosCita(datos.titulo || "Cita", fechaHora, datos.persona || null)
            : await programarNotificacion("📅 Recordatorio", datos.titulo || "Recordatorio", fechaHora);
        if (notifId) {
          await actualizarNotificacionCita(idCita, notifId);
          registrarEvento("notificacion_programada", { tipo: "cita_chat" });
        }

        await crearEventoCalendario(datos.titulo || "Recordatorio", fechaHora, notas);
      }

      registrarEvento("chat_evento_confirmado", { categoria: datos.categoria });
      setMensajes((prev) =>
        prev.map((m) => (m.id === id ? { ...m, estado: "confirmado" } : m))
      );
    } catch (e: any) {
      Alert.alert("Error", e.message || "No se pudo guardar. Intenta de nuevo.");
    }
  }

  async function handleConfirmarToma(id: string, medId: number) {
    const r = await confirmarToma(medId);
    setMensajes((prev) => prev.map((m) => (m.id === id ? { ...m, estado: "confirmado" } : m)));
    if (r) {
      let txt = r.terminado
        ? "Listo, registrado. ¡Y terminaste tu tratamiento!"
        : `Listo, registrado. Tu siguiente toma es ${cuandoTexto(r.siguiente!)}; yo te aviso.`;
      if (r.pocas && r.cantidad !== null) {
        txt += r.cantidad === 0 ? " Ojo: ya no te quedan pastillas." : ` Ojo: te quedan ${r.cantidad}.`;
      }
      agregarMensaje({ id: idUnico(), autor: "numa", texto: txt });
    }
  }

  function handleCancelar(id: string) {
    setMensajes((prev) =>
      prev.map((m) => (m.id === id ? { ...m, estado: "cancelado" } : m))
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <Ayuda
        screenKey="chat"
        titulo="Chat con Numa"
        texto="Escríbele como a una persona. Puedes pedirle que agende algo ('recuérdame llamar a mamá el viernes a las 6pm') — te muestra lo que entendió antes de guardar. O simplemente platica con ella: pregúntale para qué sirve un medicamento, o algo que quieras investigar."
      />
      <FlatList
        ref={listRef}
        data={mensajes}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.autor === "user" ? styles.bubbleUser : styles.bubbleNuma,
            ]}
          >
            {item.texto && (
              <Text style={item.autor === "user" ? styles.textoUser : styles.textoNuma}>
                {item.texto}
              </Text>
            )}

            {item.toma && item.estado === "pendiente" && (
              <View style={styles.accionesRow}>
                <Pressable style={styles.botonCancelar} onPress={() => handleCancelar(item.id)}>
                  <Text style={styles.botonCancelarTexto}>No</Text>
                </Pressable>
                <Pressable
                  style={styles.botonConfirmar}
                  onPress={() => handleConfirmarToma(item.id, item.toma!.medId)}
                >
                  <Text style={styles.botonConfirmarTexto}>Sí, registrar</Text>
                </Pressable>
              </View>
            )}
            {item.toma && item.estado === "cancelado" && (
              <Text style={styles.estadoTextoCancelado}>No se registró</Text>
            )}

            {item.datos && (
              <View>
                <Text style={styles.tarjetaIntro}>¡Claro! Esto es lo que entendí:</Text>
                <View style={styles.tarjetaCaja}>
                <Text style={styles.tarjetaTitulo}>
                  {NOMBRES_CATEGORIA[item.datos.categoria] || "Recordatorio"}
                </Text>
                {item.datos.titulo && (
                  <Text style={styles.tarjetaLinea}>{item.datos.titulo}</Text>
                )}
                {item.datos.fecha && (
                  <Text style={styles.tarjetaLinea}>
                    {item.datos.fecha}
                    {item.datos.hora ? ` · ${item.datos.hora}` : ""}
                  </Text>
                )}
                {item.datos.persona && (
                  <Text style={styles.tarjetaLinea}>Para {item.datos.persona}</Text>
                )}
                {item.datos.detalle && (
                  <Text style={styles.tarjetaDetalle}>{item.datos.detalle}</Text>
                )}

                </View>
                {item.estado === "pendiente" && (
                  <View style={styles.accionesRow}>
                    <Pressable
                      style={styles.botonCancelar}
                      onPress={() => handleCancelar(item.id)}
                    >
                      <Text style={styles.botonCancelarTexto}>Cancelar</Text>
                    </Pressable>
                    <Pressable
                      style={styles.botonConfirmar}
                      onPress={() => handleConfirmar(item.id, item.datos!)}
                    >
                      <Text style={styles.botonConfirmarTexto}>Guardar</Text>
                    </Pressable>
                  </View>
                )}
                {item.estado === "confirmado" && (
                  <Text style={styles.estadoTexto}>Guardado. Yo te aviso.</Text>
                )}
                {item.estado === "cancelado" && (
                  <Text style={styles.estadoTextoCancelado}>Cancelado</Text>
                )}
              </View>
            )}
          </View>
        )}
      />

      {cargando && (
        <View style={styles.cargandoBox}>
          <ActivityIndicator color={SECCIONES.chat.color} />
          <Text style={styles.cargandoTexto}>Numa está pensando...</Text>
        </View>
      )}

      {!cargando && (
        <View style={styles.sugerencias}>
          {SUGERENCIAS.map((s) => (
            <Pressable key={s} style={styles.sugerencia} onPress={() => handleEnviar(s)}>
              <Text style={styles.sugerenciaTexto}>{s}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Escríbele a Numa..."
          placeholderTextColor="#8A8F98"
          value={texto}
          onChangeText={setTexto}
          onSubmitEditing={() => handleEnviar()}
          returnKeyType="send"
        />
        <Pressable style={styles.enviarButton} onPress={() => handleEnviar()} accessibilityLabel="Enviar">
          <Icono nombre="enviar" color="#FFFFFF" tamano={20} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo },
  bubble: {
    maxWidth: "85%",
    borderRadius: 22,
    padding: 13,
    marginBottom: 10,
  },
  bubbleUser: {
    backgroundColor: N.acento,
    alignSelf: "flex-end",
    borderBottomRightRadius: 6,
  },
  bubbleNuma: {
    backgroundColor: N.superficie,
    alignSelf: "flex-start",
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: N.borde,
  },
  textoUser: { color: "#fff", fontSize: 15, lineHeight: 21 },
  textoNuma: { color: N.texto, fontSize: 15, lineHeight: 21 },
  tarjetaIntro: { fontSize: 14, color: N.texto, marginBottom: 8 },
  tarjetaCaja: { backgroundColor: "#F5F4FE", borderRadius: 16, padding: 12 },
  tarjetaTitulo: {
    alignSelf: "flex-start",
    fontWeight: "800",
    fontSize: 12,
    color: "#fff",
    backgroundColor: SECCIONES.chat.color,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
    marginBottom: 8,
  },
  tarjetaLinea: { fontSize: 15, fontWeight: "700", color: N.texto, marginBottom: 4 },
  tarjetaDetalle: { fontSize: 14, color: N.texto2, marginBottom: 3 },
  accionesRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  botonCancelar: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: N.bordeSuave,
  },
  botonCancelarTexto: { color: N.texto2, fontWeight: "700", fontSize: 14 },
  botonConfirmar: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SECCIONES.citas.color,
  },
  botonConfirmarTexto: { color: "#fff", fontWeight: "800", fontSize: 14 },
  estadoTexto: { color: SECCIONES.citas.oscuro, fontWeight: "700", marginTop: 8, fontSize: 13 },
  estadoTextoCancelado: { color: N.texto2, marginTop: 8, fontSize: 13 },
  cargandoBox: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 6, gap: 8 },
  cargandoTexto: { color: N.texto2, fontSize: 13 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: N.borde,
    backgroundColor: N.superficie,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: N.borde,
    backgroundColor: N.fondo,
    borderRadius: 999,
    paddingHorizontal: 18,
    minHeight: 48,
    fontSize: 15,
    color: N.texto,
    marginRight: 8,
  },
  sugerencias: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  sugerencia: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#D9D6FB",
    backgroundColor: N.superficie,
    justifyContent: "center",
  },
  sugerenciaTexto: { color: N.acento, fontWeight: "700", fontSize: 13 },
  enviarButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: N.acento,
    alignItems: "center",
    justifyContent: "center",
  },
});
