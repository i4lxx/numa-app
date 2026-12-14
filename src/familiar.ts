import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, Linking } from "react-native";

/**
 * Familiar de confianza: a quien Numa le puede avisar por WhatsApp (o SMS)
 * cuando una toma no se confirma. Se guarda solo en este celular.
 */
export type Familiar = { nombre: string; telefono: string };

const CLAVE = "numa_familiar";

export async function obtenerFamiliar(): Promise<Familiar | null> {
  try {
    const txt = await AsyncStorage.getItem(CLAVE);
    if (!txt) return null;
    const f = JSON.parse(txt) as Familiar;
    return f?.telefono ? f : null;
  } catch {
    return null;
  }
}

export async function guardarFamiliar(f: Familiar | null) {
  try {
    if (!f || !f.telefono.trim()) await AsyncStorage.removeItem(CLAVE);
    else
      await AsyncStorage.setItem(
        CLAVE,
        JSON.stringify({ nombre: f.nombre.trim(), telefono: f.telefono.trim() })
      );
  } catch {}
}

/** Deja solo dígitos; si es un número de México de 10 dígitos le agrega el 52. */
export function telefonoInternacional(telefono: string): string {
  const digitos = telefono.replace(/\D/g, "");
  if (digitos.length === 10) return `52${digitos}`;
  return digitos;
}

/** Abre WhatsApp con el mensaje listo para enviar (si no se puede, abre SMS). */
export async function escribirAFamiliar(familiar: Familiar, mensaje: string) {
  const numero = telefonoInternacional(familiar.telefono);
  const texto = encodeURIComponent(mensaje);
  try {
    await Linking.openURL(`https://wa.me/${numero}?text=${texto}`);
  } catch {
    try {
      await Linking.openURL(`sms:${numero}?body=${texto}`);
    } catch {
      Alert.alert("No se pudo abrir", "No encontré WhatsApp ni mensajes en este celular.");
    }
  }
}
