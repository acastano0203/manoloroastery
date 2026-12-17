import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../../lib/supabase'
import { mensajeError } from '../../../lib/errores'

export const CLAVE_MINIMA = 8

// El enlace del correo llega con los datos en el hash (#...&type=recovery, o #error=... si venció).
// Se lee al cargar la app porque Supabase limpia el hash al abrir la sesión.
const hash = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.slice(1))
export const vieneDeRecuperar = hash.get('type') === 'recovery'
export const enlaceFallido = hash.has('error') || hash.has('error_code')

export async function obtenerSesion(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function escucharSesion(alCambiar: (s: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => alCambiar(sesion))
  return () => data.subscription.unsubscribe()
}

export async function iniciarSesion(correo: string, clave: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave })
  if (error) {
    throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : error.message)
  }
}

/** Envía el correo con el enlace a /nueva-clave. Por seguridad, Supabase no dice si el correo existe. */
export async function pedirRecuperacion(correo: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(correo.trim(), {
    redirectTo: `${window.location.origin}/nueva-clave`,
  })
  if (!error) return
  if (error.status === 429) throw new Error('Se enviaron demasiados correos. Espera un rato e intenta de nuevo.')
  if (error.code === 'email_address_not_authorized') throw new Error('El servidor de correo no puede enviar a esa dirección. Avísale al administrador.')
  throw new Error(mensajeError(error))
}

/** Cambia la contraseña del usuario con sesión (el enlace del correo abre una). */
export async function cambiarClave(clave: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: clave })
  if (!error) return
  if (error.code === 'same_password') throw new Error('La contraseña nueva debe ser distinta a la anterior.')
  if (error.code === 'weak_password') throw new Error('Esa contraseña es muy débil. Prueba con una más larga, con letras y números.')
  throw new Error(mensajeError(error))
}

export async function cerrarSesion(): Promise<void> {
  await supabase.auth.signOut()
}
