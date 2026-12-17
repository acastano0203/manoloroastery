import { Navigate } from 'react-router-dom'
import { AuthMarco } from '../features/auth/components/AuthMarco'
import { LoginForm } from '../features/auth/components/LoginForm'
import { useAuth } from '../features/auth/hooks/useAuth'

export function LoginPage() {
  const { sesion, cargando } = useAuth()
  if (!cargando && sesion) return <Navigate to="/" replace />
  return (
    <AuthMarco titulo="Registro de tostión" texto="Entra con la cuenta del equipo.">
      <LoginForm />
    </AuthMarco>
  )
}
