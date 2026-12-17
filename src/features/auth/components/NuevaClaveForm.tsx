import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Field } from '../../../components/ui/Field'
import { TextInput } from '../../../components/ui/TextInput'
import { mensajeError } from '../../../lib/errores'
import { useAuth } from '../hooks/useAuth'
import { CLAVE_MINIMA } from '../services/authService'

export function NuevaClaveForm() {
  const { guardarClave } = useAuth()
  const navigate = useNavigate()
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (clave.length < CLAVE_MINIMA) return setError(`La contraseña debe tener mínimo ${CLAVE_MINIMA} caracteres.`)
    if (clave !== repetida) return setError('Las contraseñas no coinciden.')
    setError(null)
    setGuardando(true)
    try {
      await guardarClave(clave)
      navigate('/', { replace: true })
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-5">
      <Field label="Contraseña nueva" htmlFor="clave" hint={`Mínimo ${CLAVE_MINIMA} caracteres.`}>
        <TextInput id="clave" type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
      </Field>
      <Field label="Repite la contraseña" htmlFor="repetida">
        <TextInput id="repetida" type="password" autoComplete="new-password" required value={repetida} onChange={(e) => setRepetida(e.target.value)} />
      </Field>
      {error && <Alert kind="error">{error}</Alert>}
      <Button type="submit" size="xxl" disabled={guardando} className="font-bold">
        {guardando ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  )
}
