import PostHog from "posthog-react-native";

// ⚠️ Pon aquí tu Project API Key y API Host de PostHog (Project Settings)
const POSTHOG_API_KEY = "phc_TU_CLAVE_AQUI";
const POSTHOG_HOST = "https://us.i.posthog.com";

let cliente: PostHog | null = null;

/**
 * Solo se llama si el usuario ACEPTÓ las estadísticas en la pantalla de
 * privacidad. Nunca se envían el nombre ni datos de salud: solo un id al
 * azar y el tipo de usuario.
 */
export function iniciarAnalytics(usuarioId: string, tipoUsuario?: string | null) {
  if (cliente) return cliente;

  cliente = new PostHog(POSTHOG_API_KEY, {
    host: POSTHOG_HOST,
  });
  // Por si antes lo había apagado y lo volvió a encender
  cliente.optIn();

  cliente.identify(usuarioId, {
    tipo_usuario: tipoUsuario || "sin_definir",
  });

  return cliente;
}

/** Apaga las estadísticas (cuando el usuario retira su permiso o borra sus datos). */
export function detenerAnalytics() {
  if (!cliente) return;
  try {
    cliente.optOut();
    cliente.reset();
  } catch (e) {
    // no pasa nada si falla, de todos modos dejamos de mandar eventos
  }
  cliente = null;
}

/**
 * Registra un evento. Si analytics no está activo (no dio permiso o la
 * app sigue cargando), no truena, solo lo ignora.
 * ⚠️ Nunca mandes aquí padecimientos, peso, medicamentos ni nada de salud.
 */
export function registrarEvento(nombre: string, propiedades?: Record<string, any>) {
  if (!cliente) return;
  cliente.capture(nombre, propiedades);
}

export function registrarPantalla(nombrePantalla: string) {
  if (!cliente) return;
  cliente.screen(nombrePantalla);
}
