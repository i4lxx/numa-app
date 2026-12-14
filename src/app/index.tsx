import { useCallback, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Cita,
  hoyLocal,
  listarCitasDeHoy,
  listarMedicamentosActivos,
  listarTomas,
  Medicamento,
  obtenerPerfil,
  Perfil,
  Toma,
} from "../db/database";
import { N, saludoDelDia, Seccion, SECCIONES } from "../constants/numa";
import Icono, { NombreIcono } from "../components/Icono";
import { registrarEvento } from "../analytics";
import { activarAdmin, esAdmin } from "../admin";
import Ayuda from "../components/Ayuda";
import { PRIVACIDAD_VERSION } from "../privacidad";
import { Recomendacion, recomendacionesDelDia } from "../recomendaciones";
import { leerYoAhora, ResultadoYoAhora } from "../yoAhora";
import TarjetaYoAhora from "../components/TarjetaYoAhora";
import { confirmarToma, cuandoTexto, quedanPocas, revisarTratamientos } from "../tomas";

type ItemMenu = { label: string; icono: NombreIcono; seccion: Seccion; route: string };

const MENU_ITEMS: ItemMenu[] = [
  { label: "Chat con Numa", icono: "chat", seccion: SECCIONES.chat, route: "/chat" },
  { label: "Medicamentos", icono: "medicamentos", seccion: SECCIONES.medicamentos, route: "/medicamentos" },
  { label: "Citas", icono: "citas", seccion: SECCIONES.citas, route: "/citas" },
  { label: "Escanear receta", icono: "escanear", seccion: SECCIONES.escanear, route: "/escanear" },
  { label: "Yo ahora", icono: "yoAhora", seccion: SECCIONES.yoAhora, route: "/yo-ahora" },
  { label: "Seguimiento", icono: "seguimiento", seccion: SECCIONES.seguimiento, route: "/seguimiento" },
  { label: "Historial", icono: "historial", seccion: SECCIONES.historial, route: "/historial" },
  { label: "Ajustes", icono: "ajustes", seccion: SECCIONES.ajustes, route: "/ajustes" },
];

const ITEM_PERSONAS: ItemMenu = { label: "Personas a cargo", icono: "personas", seccion: SECCIONES.personas, route: "/personas" };
const ITEM_ADMIN: ItemMenu = { label: "Modo administrador", icono: "admin", seccion: SECCIONES.admin, route: "/admin" };

/** Fecha local (AAAA-MM-DD) de un momento guardado en ISO. */
function fechaLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function horaCorta(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "3 medicamentos y 1 cita" con singular y plural bien puestos. */
function resumenDelDia(meds: number, citas: number) {
  const partes: string[] = [];
  if (meds > 0) partes.push(`${meds} ${meds === 1 ? "medicamento" : "medicamentos"}`);
  if (citas > 0) partes.push(`${citas} ${citas === 1 ? "cita" : "citas"}`);
  if (partes.length === 0) return "Hoy no tienes pendientes. ¡Disfruta tu día!";
  return `Hoy tienes ${partes.join(" y ")}. Yo te aviso.`;
}

export default function HomeScreen() {
  const router = useRouter();
  const [nombre, setNombre] = useState<string | null>(null);
  const [medicamentos, setMedicamentos] = useState<Medicamento[]>([]);
  const [citasHoy, setCitasHoy] = useState<Cita[]>([]);
  const [listo, setListo] = useState(false);
  const [verPersonas, setVerPersonas] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [toques, setToques] = useState(0);
  const [perfilActual, setPerfilActual] = useState<Perfil | null>(null);
  const [recomendaciones, setRecomendaciones] = useState<Recomendacion[]>([]);
  const [reloj, setReloj] = useState<ResultadoYoAhora | null>(null);
  const [tomasHoy, setTomasHoy] = useState<Toma[]>([]);
  const [avisoToma, setAvisoToma] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const perfil = await obtenerPerfil();
        if (!perfil) {
          router.replace("/onboarding");
          return;
        }
        // Usuarios de versiones anteriores, o si cambió el aviso: pedir permiso otra vez
        if (perfil.privacidad_version !== PRIVACIDAD_VERSION) {
          router.replace("/consentimiento");
          return;
        }
        setPerfilActual(perfil);
        setRecomendaciones(
          recomendacionesDelDia(perfil.consentimiento_salud ? perfil.salud : null)
        );
        setNombre(perfil.nombre);
        setVerPersonas(perfil.tipo_usuario === "cuidador");
        setAdmin(await esAdmin());
        await revisarTratamientos();
        setMedicamentos(await listarMedicamentosActivos());
        setCitasHoy(await listarCitasDeHoy());
        const hoy = hoyLocal();
        setTomasHoy((await listarTomas(100)).filter((t) => fechaLocal(t.fecha_hora) === hoy));
        setListo(true);
        registrarEvento("pantalla_vista", { pantalla: "inicio" });

        // Datos del reloj: se cargan después para no frenar la pantalla.
        // La tarjeta solo aparece si hay un reloj mandando signos vitales.
        if (Platform.OS === "android" && perfil.consentimiento_salud) {
          leerYoAhora().then(setReloj).catch(() => setReloj(null));
        } else {
          setReloj(null);
        }
      })();
    }, [])
  );

  if (!listo) return <View style={styles.container} />;

  // Truco para ti: toca 7 veces el título "Numa" para activar el modo administrador
  async function handleToqueTitulo() {
    const n = toques + 1;
    if (n >= 7) {
      setToques(0);
      await activarAdmin(true);
      setAdmin(true);
      Alert.alert("Modo administrador", "Activado. Ahora ves la tarjeta de pruebas en el menú.");
    } else {
      setToques(n);
    }
  }

  const items = [
    ...MENU_ITEMS.slice(0, 7),
    ...(verPersonas ? [ITEM_PERSONAS] : []),
    MENU_ITEMS[7],
    ...(admin ? [ITEM_ADMIN] : []),
  ];

  const sinPendientes = medicamentos.length === 0 && citasHoy.length === 0;

  const ultimaToma = tomasHoy[0];
  const proxima = medicamentos.find((m) => m.proxima_toma) || null;
  const atrasada = proxima?.proxima_toma ? new Date(proxima.proxima_toma).getTime() < Date.now() : false;

  async function handleYaLaTome() {
    if (!proxima) return;
    const r = await confirmarToma(proxima.id);
    if (r) {
      setAvisoToma(
        r.terminado
          ? `¡Terminaste tu tratamiento de ${proxima.nombre}!`
          : `Registré tu ${proxima.nombre}. Siguiente ${cuandoTexto(r.siguiente!)}.`
      );
    }
    setMedicamentos(await listarMedicamentosActivos());
    const hoy = hoyLocal();
    setTomasHoy((await listarTomas(100)).filter((t) => fechaLocal(t.fecha_hora) === hoy));
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.mancha, styles.mancha1]} />
      <View style={[styles.mancha, styles.mancha2]} />
      <Ayuda
        screenKey="inicio"
        titulo="Bienvenido a Numa"
        texto="Aquí ves de un vistazo lo que tienes pendiente hoy (medicamentos y citas). Abajo, cada tarjeta te lleva a una función distinta: chatea con Numa, administra medicamentos, agrega citas, escanea recetas, da seguimiento o consulta tu historial."
      />

      <Pressable onPress={handleToqueTitulo} style={styles.marca}>
        <View style={styles.logo}>
          <Text style={styles.logoLetra}>N</Text>
        </View>
        <Text style={styles.marcaTexto}>Numa</Text>
      </Pressable>

      <Text style={styles.saludo}>
        {saludoDelDia()}
        {nombre ? `, ${nombre}` : ""}
      </Text>
      <Text style={styles.resumen}>{resumenDelDia(medicamentos.length, citasHoy.length)}</Text>

      {/* ---- Tarjeta principal: próxima toma ---- */}
      <View style={styles.heroe}>
        <View style={styles.heroeMancha} />
        <View style={styles.anillo}>
          <Text style={styles.anilloNumero}>{tomasHoy.length}</Text>
          <Text style={styles.anilloTexto}>{tomasHoy.length === 1 ? "toma hoy" : "tomas hoy"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          {proxima ? (
            <>
              <Text style={styles.heroeEtiqueta}>{atrasada ? "Toma pendiente" : "Próxima toma"}</Text>
              <Text style={styles.heroeTitulo} numberOfLines={2}>
                {proxima.nombre}
                {proxima.dosis ? ` ${proxima.dosis}` : ""}
              </Text>
              <Text style={styles.heroeDetalle}>
                {proxima.persona_nombre ? `${proxima.persona_nombre} · ` : ""}
                {atrasada ? "Era " : ""}
                {cuandoTexto(proxima.proxima_toma!)}
              </Text>
              <Pressable style={styles.heroeBoton} onPress={handleYaLaTome}>
                <Icono nombre="check" color={N.marino} tamano={16} />
                <Text style={styles.heroeBotonTexto}>Ya la tomé</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.heroeEtiqueta}>Tus tomas</Text>
              <Text style={styles.heroeTitulo} numberOfLines={2}>
                {ultimaToma ? ultimaToma.medicamento_nombre : "Sin medicamentos por ahora"}
              </Text>
              <Text style={styles.heroeDetalle}>
                {ultimaToma ? `Última a las ${horaCorta(ultimaToma.fecha_hora)}` : "Agrega uno y yo te aviso"}
              </Text>
              <Pressable style={styles.heroeBoton} onPress={() => router.push("/medicamentos")}>
                <Icono nombre="agregar" color={N.marino} tamano={16} />
                <Text style={styles.heroeBotonTexto}>Agregar medicamento</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
      {avisoToma ? (
        <View style={styles.avisoToma}>
          <Icono nombre="check" color={SECCIONES.citas.oscuro} tamano={18} />
          <Text style={styles.avisoTomaTexto}>{avisoToma}</Text>
        </View>
      ) : null}

      {/* ---- Tu día ---- */}
      <View style={styles.seccionTitulo}>
        <Text style={styles.h2}>Tu día</Text>
        <Pressable onPress={() => router.push("/historial")}>
          <Text style={styles.enlace}>Ver historial</Text>
        </Pressable>
      </View>
      <View style={styles.dia}>
        {sinPendientes ? (
          <View style={styles.vacio}>
            <View style={[styles.cuadro, { backgroundColor: N.acentoSuave }]}>
              <Icono nombre="fiesta" color={N.acento} tamano={20} />
            </View>
            <Text style={styles.vacioTexto}>No tienes pendientes por hoy</Text>
          </View>
        ) : (
          <>
            {medicamentos.map((m, i) => (
              <View
                key={`med-${m.id}`}
                style={[styles.fila, (i < medicamentos.length - 1 || citasHoy.length > 0) && styles.filaLinea]}
              >
                <View style={[styles.cuadro, { backgroundColor: SECCIONES.medicamentos.suave }]}>
                  <Icono nombre="medicamentos" color={SECCIONES.medicamentos.oscuro} tamano={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filaTitulo}>
                    {m.nombre}
                    {m.dosis ? ` ${m.dosis}` : ""}
                  </Text>
                  <Text style={styles.filaDetalle}>
                    {m.persona_nombre ? `${m.persona_nombre} · ` : ""}cada {m.frecuencia_horas} h
                    {quedanPocas(m) ? ` · quedan ${m.cantidad}` : ""}
                  </Text>
                </View>
                {m.proxima_toma ? (
                  <Text style={[styles.pastilla, { color: N.acento, backgroundColor: N.acentoSuave }]}>
                    {horaCorta(m.proxima_toma)}
                  </Text>
                ) : null}
              </View>
            ))}
            {citasHoy.map((c, i) => (
              <View key={`cita-${c.id}`} style={[styles.fila, i < citasHoy.length - 1 && styles.filaLinea]}>
                <View style={[styles.cuadro, { backgroundColor: SECCIONES.citas.suave }]}>
                  <Icono nombre="citas" color={SECCIONES.citas.oscuro} tamano={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filaTitulo}>{c.titulo}</Text>
                  <Text style={styles.filaDetalle}>
                    {c.persona_nombre ? `${c.persona_nombre} · ` : ""}Cita de hoy
                  </Text>
                </View>
                {c.hora ? (
                  <Text style={[styles.pastilla, { color: SECCIONES.citas.oscuro, backgroundColor: SECCIONES.citas.suave }]}>
                    {c.hora}
                  </Text>
                ) : null}
              </View>
            ))}
          </>
        )}
      </View>

      <TarjetaYoAhora datos={reloj} />

      {/* ---- Recomendaciones personalizadas ---- */}
      {perfilActual?.consentimiento_salud && !perfilActual.salud ? (
        <Pressable style={styles.completarBox} onPress={() => router.push("/perfil-salud")}>
          <View style={[styles.cuadro, { backgroundColor: SECCIONES.escanear.suave }]}>
            <Icono nombre="salud" color={SECCIONES.escanear.oscuro} tamano={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.completarTitulo}>Completa tu perfil de salud</Text>
            <Text style={styles.completarTexto}>
              Así te doy consejos a tu medida, como cuánta agua tomar.
            </Text>
          </View>
          <Icono nombre="flecha" color={SECCIONES.escanear.oscuro} tamano={18} />
        </Pressable>
      ) : null}

      <View style={styles.recoBox}>
        <View style={styles.recoEncabezado}>
          <Icono nombre="idea" color={N.acento} tamano={18} />
          <Text style={styles.recoTitle}>Para ti hoy</Text>
        </View>
        {recomendaciones.map((r) => (
          <View key={r.texto} style={styles.recoRow}>
            <Text style={styles.recoIcon}>{r.emoji}</Text>
            <Text style={styles.recoText}>{r.texto}</Text>
          </View>
        ))}
        <Text style={styles.recoAviso}>Consejos generales. No sustituyen a tu médico.</Text>
      </View>

      <Text style={[styles.h2, { marginBottom: 12 }]}>¿Qué hacemos?</Text>
      <View style={styles.grid}>
        {items.map((item) => (
          <Pressable
            key={item.label}
            style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.97 }] }]}
            onPress={() => router.push(item.route as any)}
          >
            <View style={[styles.cardIcono, { backgroundColor: item.seccion.suave }]}>
              <Icono nombre={item.icono} color={item.seccion.oscuro} tamano={24} />
            </View>
            <Text style={styles.cardLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.fondo },
  content: { paddingTop: 64, paddingHorizontal: 20, paddingBottom: 48 },
  mancha: { position: "absolute" },
  mancha1: {
    width: 300,
    height: 300,
    right: -120,
    top: -100,
    backgroundColor: "#E3ECFD",
    borderTopLeftRadius: 150,
    borderTopRightRadius: 120,
    borderBottomLeftRadius: 110,
    borderBottomRightRadius: 170,
  },
  mancha2: {
    width: 220,
    height: 220,
    left: -130,
    top: 170,
    backgroundColor: N.acentoSuave,
    borderTopLeftRadius: 130,
    borderTopRightRadius: 90,
    borderBottomLeftRadius: 100,
    borderBottomRightRadius: 120,
  },
  marca: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start", marginBottom: 20 },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: N.marino,
    alignItems: "center",
    justifyContent: "center",
  },
  logoLetra: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  marcaTexto: { fontSize: 21, fontWeight: "800", color: N.marino, letterSpacing: -0.4 },
  saludo: { fontSize: 30, fontWeight: "800", color: N.texto, letterSpacing: -0.8, lineHeight: 35 },
  resumen: { fontSize: 15, color: N.texto2, marginTop: 6, marginBottom: 20, lineHeight: 21 },
  heroe: {
    backgroundColor: N.marino,
    borderRadius: 28,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    overflow: "hidden",
    marginBottom: 24,
  },
  heroeMancha: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "#6C63FF",
    opacity: 0.35,
    right: -55,
    bottom: -80,
  },
  anillo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 9,
    borderColor: SECCIONES.medicamentos.color,
    alignItems: "center",
    justifyContent: "center",
  },
  anilloNumero: { color: "#FFFFFF", fontSize: 26, fontWeight: "800", lineHeight: 30 },
  anilloTexto: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700" },
  heroeEtiqueta: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  heroeTitulo: { color: "#FFFFFF", fontSize: 18, fontWeight: "800", marginTop: 4 },
  heroeDetalle: { color: "rgba(255,255,255,0.85)", fontSize: 14, marginTop: 2 },
  heroeBoton: {
    marginTop: 12,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 16,
    minHeight: 42,
  },
  heroeBotonTexto: { color: N.marino, fontWeight: "800", fontSize: 14 },
  avisoToma: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: SECCIONES.citas.suave,
    borderRadius: 16,
    padding: 12,
    marginTop: -12,
    marginBottom: 20,
  },
  avisoTomaTexto: { flex: 1, color: SECCIONES.citas.oscuro, fontWeight: "700", fontSize: 14 },
  seccionTitulo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 10,
  },
  h2: { fontSize: 19, fontWeight: "800", color: N.texto, letterSpacing: -0.3 },
  enlace: { fontSize: 14, fontWeight: "700", color: N.acento },
  dia: {
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    borderWidth: 1,
    borderColor: N.borde,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 16,
  },
  fila: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  filaLinea: { borderBottomWidth: 1, borderBottomColor: N.bordeSuave },
  cuadro: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  filaTitulo: { fontSize: 15, fontWeight: "700", color: N.texto },
  filaDetalle: { fontSize: 13, color: N.texto2, marginTop: 2 },
  pastilla: {
    fontSize: 12,
    fontWeight: "800",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  vacio: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  vacioTexto: { fontSize: 15, fontWeight: "600", color: N.texto },
  completarBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: SECCIONES.escanear.suave,
    borderRadius: N.radio,
    padding: 16,
    marginBottom: 16,
  },
  completarTitulo: { fontSize: 16, fontWeight: "800", color: N.texto },
  completarTexto: { fontSize: 14, color: N.texto2, marginTop: 2 },
  recoBox: {
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 18,
    marginBottom: 26,
  },
  recoEncabezado: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  recoTitle: { fontSize: 16, fontWeight: "800", color: N.texto },
  recoRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 6 },
  recoIcon: { fontSize: 18, marginRight: 10, marginTop: 1 },
  recoText: { fontSize: 15, color: N.texto, flex: 1, lineHeight: 21 },
  recoAviso: { fontSize: 12, color: N.texto2, marginTop: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  card: {
    width: "48%",
    backgroundColor: N.superficie,
    borderRadius: N.radio,
    borderWidth: 1,
    borderColor: N.borde,
    padding: 16,
    minHeight: 120,
    justifyContent: "space-between",
    marginBottom: 12,
  },
  cardIcono: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  cardLabel: { fontSize: 15, fontWeight: "800", color: N.texto, marginTop: 14 },
});
