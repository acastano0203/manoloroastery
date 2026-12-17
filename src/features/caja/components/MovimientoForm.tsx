import { useId, useState, type FormEvent } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Field } from '../../../components/ui/Field'
import { OptionGroup } from '../../../components/ui/OptionGroup'
import { TextInput } from '../../../components/ui/TextInput'
import { hoyISO, miles, soloDigitos } from '../../../lib/format'
import { esAutomatico } from '../caja'
import { METODOS_CAJA, type DatosMovimiento, type MetodoCaja, type Movimiento, type TipoMovimiento } from '../types'
import { Ventana } from './Ventana'

interface Props {
  tipo: TipoMovimiento
  /** El que se corrige. Vacío: uno nuevo. */
  movimiento?: Movimiento
  onCerrar: () => void
  /** Devuelve el error, o null si se guardó. */
  onGuardar: (d: DatosMovimiento) => Promise<string | null>
}

/** Anotar o corregir un ingreso o un gasto. */
export function MovimientoForm({ tipo, movimiento: m, onCerrar, onGuardar }: Props) {
  const id = useId()
  const [valor, setValor] = useState(m ? miles(m.valor) : '')
  const [concepto, setConcepto] = useState(m?.concepto ?? '')
  const [metodo, setMetodo] = useState<MetodoCaja>(m?.metodo ?? 'Efectivo')
  const [fecha, setFecha] = useState(m?.fecha ?? hoyISO())
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const gasto = tipo === 'Gasto'

  const pesos = Number(soloDigitos(valor))
  const errores = {
    valor: pesos > 0 ? '' : 'Escribe el valor.',
    concepto: concepto.trim().length >= 2 ? '' : gasto ? 'Escribe en qué se gastó.' : 'Escribe de qué es el ingreso.',
    fecha: !fecha ? 'Elige la fecha.' : fecha > hoyISO() ? 'La fecha no puede ser después de hoy.' : '',
  }
  const ver = (e: string) => intentado && e

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setIntentado(true)
    if (errores.valor || errores.concepto || errores.fecha) return
    setError(null)
    setGuardando(true)
    const fallo = await onGuardar({ fecha, concepto: concepto.trim(), valor: pesos, metodo })
    setGuardando(false)
    if (fallo) setError(fallo)
    else onCerrar()
  }

  return (
    <Ventana titulo={`${m ? 'Editar' : 'Nuevo'} ${gasto ? 'gasto' : 'ingreso'}`} onCerrar={onCerrar}>
      <form onSubmit={(e) => void guardar(e)} noValidate className="flex flex-col gap-4">
        {m && esAutomatico(m) && (
          <p className="m-0 rounded-lg bg-rocio-claro px-3 py-2 text-[15px] text-pizarra">
            Entró solo, de un {m.loteId ? 'lote' : 'pedido'}. Lo que cambies aquí solo cambia la caja menor.
          </p>
        )}
        <Field label="Valor" htmlFor={`${id}-v`} error={ver(errores.valor)}>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-3.5 text-lg text-pizarra-suave">$</span>
            <TextInput id={`${id}-v`} inputMode="numeric" autoComplete="off" autoFocus placeholder="0" maxLength={15} value={valor} error={ver(errores.valor)}
              className="pl-9 tabular-nums" onChange={(e) => { const d = soloDigitos(e.target.value); setValor(d ? miles(Number(d)) : '') }} />
          </div>
        </Field>
        <Field label={gasto ? '¿En qué se gastó?' : '¿De qué es?'} htmlFor={`${id}-c`} error={ver(errores.concepto)}>
          <TextInput id={`${id}-c`} maxLength={200} placeholder={gasto ? 'Ej: Gas, transporte, bolsas' : 'Ej: Base para la caja'} value={concepto}
            error={ver(errores.concepto)} onChange={(e) => setConcepto(e.target.value)} />
        </Field>
        <OptionGroup label={gasto ? 'Se pagó con' : 'Se recibió por'} options={METODOS_CAJA} value={metodo} onChange={setMetodo} />
        <Field label="Fecha" htmlFor={`${id}-f`} error={ver(errores.fecha)}>
          <TextInput id={`${id}-f`} type="date" max={hoyISO()} value={fecha} error={ver(errores.fecha)} onChange={(e) => setFecha(e.target.value)} />
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" size="lg" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </form>
    </Ventana>
  )
}
