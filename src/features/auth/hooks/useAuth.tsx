import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { cambiarClave, cerrarSesion, escucharSesion, iniciarSesion, obtenerSesion, vieneDeRecuperar } from '../services/authService'

interface AuthValue {
  sesion: Session | null
  cargando: boolean
  /** Entró con el enlace del correo y todavía no ha puesto su contraseña nueva. */
  recuperando: boolean
  entrar: (correo: string, clave: string) => Promise<void>
  salir: () => Promise<void>
  guardarClave: (clave: string) => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [cargando, setCargando] = useState(true)
  const [recuperando, setRecuperando] = useState(vieneDeRecuperar)

  useEffect(() => {
    obtenerSesion().then((s) => {
      setSesion(s)
      setCargando(false)
    })
    return escucharSesion(setSesion)
  }, [])

  async function guardarClave(clave: string) {
    await cambiarClave(clave)
    setRecuperando(false)
  }

  return (
    <AuthContext.Provider value={{ sesion, cargando, recuperando, entrar: iniciarSesion, salir: cerrarSesion, guardarClave }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
