import { AuthMarco } from '../features/auth/components/AuthMarco'
import { RecuperarForm } from '../features/auth/components/RecuperarForm'

export function RecuperarPage() {
  return (
    <AuthMarco titulo="Recuperar contraseña" texto="Te enviamos un enlace para crear una nueva.">
      <RecuperarForm />
    </AuthMarco>
  )
}
