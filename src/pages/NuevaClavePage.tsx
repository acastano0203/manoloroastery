import { Link } from 'react-router-dom'
import { buttonClass } from '../components/ui/buttonClass'
import { Loading } from '../components/ui/Loading'
import { AuthMarco } from '../features/auth/components/AuthMarco'
import { NuevaClaveForm } from '../features/auth/components/NuevaClaveForm'
import { useAuth } from '../features/auth/hooks/useAuth'
import { enlaceFallido } from '../features/auth/services/authService'

/** Destino del enlace del correo de recuperación. */
export function NuevaClavePage() {
  const { sesion, cargando } = useAuth()
  if (cargando) return <Loading />
  if (!sesion || enlaceFallido) {
    return (
      <AuthMarco titulo="El enlace no sirve" texto="Ya se usó o venció. Pide uno nuevo y ábrelo apenas llegue.">
        <Link to="/recuperar" className={buttonClass('primary', 'xxl', 'w-full')}>Pedir otro enlace</Link>
      </AuthMarco>
    )
  }
  return (
    <AuthMarco titulo="Contraseña nueva" texto={`Para ${sesion.user.email ?? 'tu cuenta'}`}>
      <NuevaClaveForm />
    </AuthMarco>
  )
}
