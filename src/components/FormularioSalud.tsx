import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { DatosSalud, Sexo } from "../db/database";
import { PADECIMIENTOS } from "../recomendaciones";

type Props = {
  inicial?: DatosSalud | null;
  onGuardar: (datos: DatosSalud) => void;
  textoBoton?: string;
  guardando?: boolean;
  onSaltar?: () => void; // si se pasa, muestra "Lo lleno después"
};

const SEXOS: { valor: Sexo; texto: string; emoji: string }[] = [
  { valor: "hombre", texto: "Hombre", emoji: "👨" },
  { valor: "mujer", texto: "Mujer", emoji: "👩" },
  { valor: "no_decir", texto: "Prefiero no decir", emoji: "🤐" },
];

/** Convierte "72,5" o "72.5" en número; vacío o inválido → null */
function aNumero(texto: string): number | null {
  const n = parseFloat(texto.replace(",", "."));
  return isNaN(n) ? null : n;
}

export default function FormularioSalud({
  inicial,
  onGuardar,
  textoBoton,
  guardando,
  onSaltar,
}: Props) {
  const [sexo, setSexo] = useState<Sexo | null>(inicial?.sexo ?? null);
  const [edad, setEdad] = useState(inicial?.edad ? String(inicial.edad) : "");
  const [peso, setPeso] = useState(inicial?.peso_kg ? String(inicial.peso_kg) : "");
  const [altura, setAltura] = useState(inicial?.altura_cm ? String(inicial.altura_cm) : "");
  const [padecimientos, setPadecimientos] = useState<string[]>(inicial?.padecimientos ?? []);
  const [ninguna, setNinguna] = useState(
    !!inicial && inicial.padecimientos.length === 0 && !inicial.padecimiento_otro
  );
  const [tieneOtra, setTieneOtra] = useState(!!inicial?.padecimiento_otro);
  const [otra, setOtra] = useState(inicial?.padecimiento_otro ?? "");

  const edadNum = aNumero(edad);
  const pesoNum = aNumero(peso);
  const alturaNum = aNumero(altura);

  // Validaciones sencillas para evitar errores de dedo
  const errores: string[] = [];
  if (edad && (edadNum === null || edadNum < 1 || edadNum > 120)) errores.push("Revisa tu edad.");
  if (peso && (pesoNum === null || pesoNum < 2 || pesoNum > 350)) errores.push("Revisa tu peso (en kg).");
  if (altura && (alturaNum === null || alturaNum < 40 || alturaNum > 250))
    errores.push("Revisa tu altura (en cm, ej. 165).");

  const eligioPadecimiento = ninguna || padecimientos.length > 0 || (tieneOtra && otra.trim());
  const puedeGuardar = !!sexo && !!edadNum && errores.length === 0 && !!eligioPadecimiento;

  function togglePadecimiento(id: string) {
    setNinguna(false);
    setPadecimientos((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function elegirNinguna() {
    setNinguna(true);
    setPadecimientos([]);
    setTieneOtra(false);
    setOtra("");
  }

  function handleGuardar() {
    onGuardar({
      sexo,
      edad: edadNum ? Math.round(edadNum) : null,
      peso_kg: pesoNum,
      altura_cm: alturaNum,
      padecimientos: ninguna ? [] : padecimientos,
      padecimiento_otro: !ninguna && tieneOtra && otra.trim() ? otra.trim() : null,
    });
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <Text style={styles.emoji}>🩺</Text>
        <Text style={styles.title}>Cuéntame de ti</Text>
        <Text style={styles.subtitle}>
          Con esto te doy recordatorios y consejos a tu medida. Solo se guarda en tu celular.
        </Text>

        {/* ---- Sexo ---- */}
        <Text style={styles.label}>Sexo</Text>
        <View style={styles.fila}>
          {SEXOS.map((s) => (
            <Pressable
              key={s.valor}
              style={[styles.chipGrande, sexo === s.valor && styles.chipActivo]}
              onPress={() => setSexo(s.valor)}
            >
              <Text style={styles.chipEmoji}>{s.emoji}</Text>
              <Text style={[styles.chipTexto, sexo === s.valor && styles.chipTextoActivo]}>
                {s.texto}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* ---- Edad, peso, altura ---- */}
        <View style={styles.fila}>
          <View style={styles.campo}>
            <Text style={styles.label}>Edad</Text>
            <TextInput
              style={styles.input}
              placeholder="años"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={edad}
              onChangeText={setEdad}
              maxLength={3}
            />
          </View>
          <View style={styles.campo}>
            <Text style={styles.label}>Peso</Text>
            <TextInput
              style={styles.input}
              placeholder="kg"
              placeholderTextColor="#888"
              keyboardType="decimal-pad"
              value={peso}
              onChangeText={setPeso}
              maxLength={5}
            />
          </View>
          <View style={styles.campo}>
            <Text style={styles.label}>Altura</Text>
            <TextInput
              style={styles.input}
              placeholder="cm"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={altura}
              onChangeText={setAltura}
              maxLength={3}
            />
          </View>
        </View>
        <Text style={styles.ayuda}>Peso y altura son opcionales, pero con el peso te calculo tu agua.</Text>

        {/* ---- Padecimientos ---- */}
        <Text style={[styles.label, { marginTop: 18 }]}>¿Tienes alguna de estas?</Text>
        <Text style={styles.ayuda}>Puedes elegir varias.</Text>

        <View style={styles.listaChips}>
          <Pressable
            style={[styles.chip, ninguna && styles.chipActivo]}
            onPress={elegirNinguna}
          >
            <Text style={[styles.chipTexto, ninguna && styles.chipTextoActivo]}>✅ Ninguna</Text>
          </Pressable>
          {PADECIMIENTOS.map((p) => {
            const activo = padecimientos.includes(p.id);
            return (
              <Pressable
                key={p.id}
                style={[styles.chip, activo && styles.chipActivo]}
                onPress={() => togglePadecimiento(p.id)}
              >
                <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]}>
                  {p.emoji} {p.nombre}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            style={[styles.chip, tieneOtra && styles.chipActivo]}
            onPress={() => {
              setNinguna(false);
              setTieneOtra(!tieneOtra);
            }}
          >
            <Text style={[styles.chipTexto, tieneOtra && styles.chipTextoActivo]}>➕ Otra</Text>
          </Pressable>
        </View>

        {tieneOtra && (
          <TextInput
            style={[styles.input, { marginTop: 10 }]}
            placeholder="Escribe cuál (ej. migraña, lupus...)"
            placeholderTextColor="#888"
            value={otra}
            onChangeText={setOtra}
            maxLength={60}
          />
        )}

        {errores.map((e) => (
          <Text key={e} style={styles.error}>
            {e}
          </Text>
        ))}

        <Pressable
          style={[styles.button, (!puedeGuardar || guardando) && styles.buttonDisabled]}
          disabled={!puedeGuardar || guardando}
          onPress={handleGuardar}
        >
          <Text style={styles.buttonText}>
            {guardando ? "Guardando..." : textoBoton || "Guardar"}
          </Text>
        </Pressable>

        {onSaltar && (
          <Pressable onPress={onSaltar} disabled={guardando}>
            <Text style={styles.skip}>Lo lleno después</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingHorizontal: 22, paddingTop: 50, paddingBottom: 40 },
  emoji: { fontSize: 52, textAlign: "center", marginBottom: 6 },
  title: { fontSize: 26, fontWeight: "700", color: "#222", textAlign: "center", marginBottom: 6 },
  subtitle: { fontSize: 15, color: "#333", textAlign: "center", marginBottom: 20, lineHeight: 21 },
  label: { fontSize: 16, fontWeight: "700", color: "#222", marginBottom: 8 },
  ayuda: { fontSize: 13, color: "#666", marginBottom: 8 },
  fila: { flexDirection: "row", gap: 8, marginBottom: 12 },
  campo: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    backgroundColor: "#fff",
    color: "#222",
  },
  chipGrande: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E0E0E0",
    backgroundColor: "#fff",
  },
  chipEmoji: { fontSize: 24, marginBottom: 4 },
  listaChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#E0E0E0",
    backgroundColor: "#fff",
  },
  chipActivo: { borderColor: "#5B8DEF", backgroundColor: "#EEF3FF" },
  chipTexto: { fontSize: 15, color: "#333", textAlign: "center" },
  chipTextoActivo: { color: "#2F5FC4", fontWeight: "700" },
  error: { color: "#D64545", fontSize: 14, marginTop: 8 },
  button: {
    backgroundColor: "#5B8DEF",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 24,
    marginBottom: 14,
  },
  buttonDisabled: { backgroundColor: "#C7D6F5" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  skip: { color: "#999", fontSize: 14, textAlign: "center" },
});
