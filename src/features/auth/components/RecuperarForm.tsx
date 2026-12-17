import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Field } from '../../../components/ui/Field'
import { TextInput } from '../../../components/ui/TextInput'
import { mensajeError } from '../../../lib/errores'
import { pedirRecuperacion } from '../services/authService'

export function RecuperarForm() {
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      await pedirRecuperacion(correo)
      setEnviado(true)
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-5">
      {enviado ? (
        <Alert kind="ok">Si {correo.trim()} tiene cuenta, le llegará un enlace. Revisa también el correo no deseado.</Alert>
      ) : (
        <>
          <Field label="Correo" htmlFor="correo">
            <TextInput id="correo" type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </Field>
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" size="xxl" disabled={enviando} className="font-bold">
            {enviando ? 'Enviando…' : 'Enviar enlace'}
          </Button>
        </>
      )}
      <Link to="/login" className={buttonClass('link')}>Volver a entrar</Link>
    </form>
  )
}
