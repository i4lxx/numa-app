import { useCallback, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  borrarTodo,
  cambiarTipoUsuario,
  guardarApiKey,
  obtenerPerfil,
  Perfil,
  TipoUsuario,
} from "../db/database";
import { PADECIMIENTOS } from "../recomendaciones";
import Ayuda from "../components/Ayuda";
import { revisarActualizaciones } from "../actualizaciones";
import { guardarVoz, hablar, vozActivada } from "../notificaciones";
import { detenerAnalytics, registrarEvento } from "../analytics";
import { guardarFamiliar, obtenerFamiliar } from "../familiar";
import { reprogramarAvisosPendientes } from "../tomas";

const TIPOS: { valor: TipoUsuario; etiqueta: string }[] = [
  { valor: "estudiante", etiqueta: "🎓 Estudiante" },
  { valor: "adulto", etiqueta: "🧑 Adulto" },
  { valor: "adulto_mayor", etiqueta: "👴 Adulto mayor" },
  { valor: "cuidador", etiqueta: "🤝 Cuidador" },
];

function resumenSalud(perfil: Perfil | null) {
  if (!perfil?.consentimiento_salud) return "Sin permiso para datos de salud";
  if (!perfil.salud) return "Aún no lo llenas";
  const s = perfil.salud;
  const nombres = s.padecimientos
    .map((id) => PADECIMIENTOS.find((p) => p.id === id)?.nombre)
    .filter(Boolean) as string[];
  if (s.padecimiento_otro) nombres.push(s.padecimiento_otro);
  const partes = [
    s.edad ? `${s.edad} años` : null,
    s.peso_kg ? `${s.peso_kg} kg` : null,
    s.altura_cm ? `${s.altura_cm} cm` : null,
  ].filter(Boolean);
  return `${partes.join(" · ")}${partes.length ? "\n" : ""}${
    nombres.length ? nombres.join(", ") : "Sin padecimientos"
  }`;
}

export default function AjustesScreen() {
  const router = useRouter();
  const [apiKey, setApiKey] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [voz, setVoz] = useState(false);
  const [tipo, setTipo] = useState<TipoUsuario | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [famNombre, setFamNombre] = useState("");
  const [famTelefono, setFamTelefono] = useState("");
  const [famGuardado, setFamGuardado] = useState(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const perfil = await obtenerPerfil();
        setPerfil(perfil);
        setApiKey(perfil?.openrouter_api_key || "");
        setTipo(perfil?.tipo_usuario || null);
        setVoz(await vozActivada());
        const fam = await obtenerFamiliar();
        setFamNombre(fam?.nombre || "");
        setFamTelefono(fam?.telefono || "");
        setFamGuardado(!!fam);
      })();
    }, [])
  );

  async function handleGuardar() {
    setGuardando(true);
    await guardarApiKey(apiKey.trim());
    setGuardando(false);
    Alert.alert("Listo", "Clave guardada.");
  }

  async function handleFamiliar() {
    const tel = famTelefono.replace(/\D/g, "");
    if (tel && tel.length < 10) {
      Alert.alert("Revisa el número", "Escribe el número completo, de 10 dígitos (o con lada de país).");
      return;
    }
    await guardarFamiliar(tel ? { nombre: famNombre, telefono: famTelefono } : null);
    setFamGuardado(!!tel);
    try {
      await reprogramarAvisosPendientes();
    } catch {}
    registrarEvento("familiar_guardado", { activo: !!tel });
    Alert.alert(
      "Listo",
      tel
        ? "Si no confirmas una toma, en el segundo aviso aparecerá el botón 'Avisar a mi familiar'."
        : "Quitaste a tu familiar de confianza."
    );
  }

  async function handleVoz(activa: boolean) {
    setVoz(activa);
    await guardarVoz(activa);
    registrarEvento("voz_cambiada", { activa });
    if (activa) hablar("Listo, ahora te avisaré en voz alta.");
  }

  function handleBorrarTodo() {
    Alert.alert(
      "¿Borrar todos tus datos?",
      "Se eliminarán tu perfil, medicamentos, citas, personas a cargo, historial y recordatorios de este celular. No se puede deshacer.\n\nLas citas que ya estén en el calendario de tu celular se quedan ahí; bórralas desde tu calendario si quieres.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Borrar todo",
          style: "destructive",
          onPress: async () => {
            try {
              await Notifications.cancelAllScheduledNotificationsAsync();
            } catch {}
            await borrarTodo();
            await AsyncStorage.clear();
            detenerAnalytics();
            router.replace("/onboarding");
          },
        },
      ]
    );
  }

  async function handleTipo(t: TipoUsuario) {
    setTipo(t);
    await cambiarTipoUsuario(t);
    registrarEvento("tipo_usuario_cambiado", { tipo: t });
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 20, paddingTop: 30, paddingBottom: 50 }}
      keyboardShouldPersistTaps="handled"
    >
      <Ayuda
        screenKey="ajustes"
        titulo="Ajustes"
        texto="Aquí cambias tu perfil de salud y tus permisos de privacidad, eliges si Numa te avisa en voz alta, tu tipo de perfil (si cuidas a alguien, elige Cuidador) y guardas tu clave de OpenRouter para que Numa lea recetas y entienda el chat."
      />

      <Pressable style={styles.fila} onPress={() => router.push("/perfil-salud")}>
        <Text style={styles.filaEmoji}>🩺</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.filaTitulo}>Mi perfil de salud</Text>
          <Text style={styles.filaDetalle}>{resumenSalud(perfil)}</Text>
        </View>
        <Text style={styles.flecha}>›</Text>
      </Pressable>
      <Pressable style={[styles.fila, { marginBottom: 24 }]} onPress={() => router.push("/consentimiento")}>
        <Text style={styles.filaEmoji}>🔒</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.filaTitulo}>Permisos de privacidad</Text>
          <Text style={styles.filaDetalle}>
            Datos de salud: {perfil?.consentimiento_salud ? "sí" : "no"} · Estadísticas:{" "}
            {perfil?.analytics_permitido ? "sí" : "no"}
          </Text>
        </View>
        <Text style={styles.flecha}>›</Text>
      </Pressable>

      <Text style={styles.label}>Avisos con voz</Text>
      <View style={styles.vozRow}>
        <Text style={styles.vozTexto}>
          Numa lee en voz alta qué medicamento o cita es cuando llega el aviso con la app abierta, o
          cuando tocas la notificación.
        </Text>
        <Switch value={voz} onValueChange={handleVoz} />
      </View>
      {voz && (
        <Pressable onPress={() => hablar("Es hora de que tomes Paracetamol, quinientos miligramos")}>
          <Text style={styles.link}>▶︎ Probar voz</Text>
        </Pressable>
      )}

      <Text style={[styles.label, { marginTop: 28 }]}>Familiar de confianza</Text>
      <Text style={styles.help}>
        Si no confirmas una toma, Numa te deja escribirle por WhatsApp con un mensaje ya listo para
        que te ayude a recordarla. Tu número no sale de este celular.
      </Text>
      <TextInput
        style={styles.input}
        placeholder="Nombre (ej. Mamá)"
        placeholderTextColor="#8A8F98"
        value={famNombre}
        onChangeText={setFamNombre}
      />
      <TextInput
        style={styles.input}
        placeholder="WhatsApp (10 dígitos)"
        placeholderTextColor="#8A8F98"
        value={famTelefono}
        onChangeText={setFamTelefono}
        keyboardType="phone-pad"
      />
      <Pressable style={styles.button} onPress={handleFamiliar}>
        <Text style={styles.buttonText}>{famGuardado ? "Actualizar familiar" : "Guardar familiar"}</Text>
      </Pressable>

      <Text style={[styles.label, { marginTop: 28 }]}>Tipo de perfil</Text>
      <View style={styles.tiposFila}>
        {TIPOS.map((t) => (
          <Pressable
            key={t.valor}
            style={[styles.ficha, tipo === t.valor && styles.fichaActiva]}
            onPress={() => handleTipo(t.valor)}
          >
            <Text style={[styles.fichaTexto, tipo === t.valor && styles.fichaTextoActivo]}>
              {t.etiqueta}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.help}>
        Con el perfil Cuidador aparece "Personas a cargo" en el inicio, para administrar los
        medicamentos y citas de otra persona.
      </Text>

      <Text style={[styles.label, { marginTop: 28 }]}>Clave de OpenRouter</Text>
      <Text style={styles.help}>
        Numa la usa para leer recetas y entender tus mensajes en el chat. Es gratis, se obtiene en
        openrouter.ai/keys.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="sk-or-v1-..."
        placeholderTextColor="#666"
        value={apiKey}
        onChangeText={setApiKey}
        autoCapitalize="none"
        secureTextEntry
      />

      <Pressable style={styles.button} onPress={handleGuardar} disabled={guardando}>
        <Text style={styles.buttonText}>{guardando ? "Guardando..." : "Guardar"}</Text>
      </Pressable>

      <Pressable onPress={() => Linking.openURL("https://openrouter.ai/keys")}>
        <Text style={styles.link}>Abrir openrouter.ai/keys →</Text>
      </Pressable>

      <Pressable onPress={() => router.push("/legal")}>
        <Text style={[styles.link, { marginTop: 22 }]}>📄 Términos y privacidad</Text>
      </Pressable>

      <Pressable style={styles.updateButton} onPress={() => revisarActualizaciones(false)}>
        <Text style={styles.updateText}>🔄 Buscar actualizaciones</Text>
      </Pressable>

      <Pressable style={styles.borrarButton} onPress={handleBorrarTodo}>
        <Text style={styles.borrarText}>🗑️ Borrar todos mis datos</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
  label: { fontSize: 16, fontWeight: "700", color: "#222", marginBottom: 6 },
  help: { fontSize: 15, color: "#333", marginBottom: 16, lineHeight: 19, marginTop: 8 },
  vozRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  vozTexto: { flex: 1, fontSize: 15, color: "#333", lineHeight: 20 },
  tiposFila: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  ficha: {
    borderWidth: 1,
    borderColor: "#C9D6F5",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: "#fff",
  },
  fichaActiva: { backgroundColor: "#5B52E8", borderColor: "#5B52E8" },
  fichaTexto: { color: "#333", fontSize: 14, fontWeight: "600" },
  fichaTextoActivo: { color: "#fff" },
  input: {
    borderWidth: 1,
    borderColor: "#E4E6EB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: "#fff",
    marginBottom: 14,
  },
  button: {
    backgroundColor: "#1F2A38",
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
    marginBottom: 16,
  },
  buttonText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  link: { color: "#5B8DEF", textAlign: "center", fontSize: 14, marginTop: 4 },
  updateButton: {
    marginTop: 28,
    borderWidth: 1,
    borderColor: "#5B8DEF",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E4E6EB",
    padding: 14,
    marginBottom: 10,
  },
  filaEmoji: { fontSize: 26, marginRight: 12 },
  filaTitulo: { fontSize: 16, fontWeight: "700", color: "#222" },
  filaDetalle: { fontSize: 14, color: "#555", marginTop: 2, lineHeight: 19 },
  flecha: { fontSize: 26, color: "#BBB", marginLeft: 8 },
  borrarButton: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#D64545",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  borrarText: { color: "#D64545", fontWeight: "700", fontSize: 15 },
  updateText: { color: "#5B8DEF", fontWeight: "700", fontSize: 15 },
});
