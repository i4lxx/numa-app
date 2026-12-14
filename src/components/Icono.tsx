import { SymbolView } from "expo-symbols";
import { StyleProp, ViewStyle } from "react-native";

/**
 * Íconos de línea de Numa. En iPhone usa SF Symbols y en Android
 * Material Symbols (ya vienen con expo-symbols, no hace falta instalar nada).
 */
const ICONOS = {
  inicio: { ios: "house", android: "home" },
  chat: { ios: "bubble.left", android: "chat_bubble" },
  medicamentos: { ios: "pills", android: "medication" },
  citas: { ios: "calendar", android: "calendar_month" },
  escanear: { ios: "camera", android: "photo_camera" },
  galeria: { ios: "photo", android: "image" },
  seguimiento: { ios: "chart.line.uptrend.xyaxis", android: "trending_up" },
  historial: { ios: "clock.arrow.circlepath", android: "history" },
  yoAhora: { ios: "applewatch", android: "watch" },
  personas: { ios: "person.2", android: "group" },
  persona: { ios: "person", android: "person" },
  ajustes: { ios: "gearshape", android: "settings" },
  admin: { ios: "flask", android: "science" },
  salud: { ios: "heart.text.square", android: "health_and_safety" },
  check: { ios: "checkmark", android: "check" },
  agregar: { ios: "plus", android: "add" },
  borrar: { ios: "trash", android: "delete" },
  flecha: { ios: "chevron.right", android: "chevron_right" },
  enviar: { ios: "arrow.up", android: "arrow_upward" },
  reloj: { ios: "clock", android: "schedule" },
  idea: { ios: "lightbulb", android: "lightbulb" },
  ayuda: { ios: "questionmark", android: "question_mark" },
  fiesta: { ios: "sparkles", android: "celebration" },
} as const;

export type NombreIcono = keyof typeof ICONOS;

type Props = {
  nombre: NombreIcono;
  color?: string;
  tamano?: number;
  style?: StyleProp<ViewStyle>;
};

export default function Icono({ nombre, color = "#222222", tamano = 22, style }: Props) {
  const n = ICONOS[nombre];
  return (
    <SymbolView
      name={{ ios: n.ios, android: n.android, web: n.android } as any}
      tintColor={color}
      size={tamano}
      style={[{ width: tamano, height: tamano }, style]}
    />
  );
}
