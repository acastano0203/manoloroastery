import { useEffect, useMemo, useState } from 'react'
import { mensajeError } from '../../../lib/errores'
import { consultarFacturasSiigo, type FacturaSiigo } from '../../configuracion/services/siigoService'
import type { Registro } from '../types'

// Lo que ya se consultó en esta sesión. Los pendientes se vuelven a consultar pasados 5 minutos
// (las facturas encontradas quedan guardadas en el lote y no se consultan más).
const VIGENCIA = 5 * 60_000
const consultados = new Map<string, { factura: FacturaSiigo | null; at: number }>()

export type EstadoFactura =
  | { tipo: 'facturado'; nombre: string }
  | { tipo: 'pendiente' }
  | { tipo: 'consultando' }
  | { tipo: 'sin_consultar'; error: string }
  | { tipo: 'sin_cotizacion' }

/** Si la cotización de cada lote enviado ya se facturó en Siigo. Consulta solo los que aún no tienen factura. */
export function useFacturasSiigo(lotes: readonly Registro[]) {
  const porConsultar = useMemo(
    () => lotes.filter((r) => r.estado === 'Enviado' && r.siigoFactura && !r.siigoVenta).map((r) => r.id).sort(),
    [lotes],
  )
  const clave = porConsultar.join(',')
  const [, setVersion] = useState(0)
  const [cargando, setCargando] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ids = clave ? clave.split(',') : []
    const faltan = ids.filter((id) => { const c = consultados.get(id); return !c || Date.now() - c.at > VIGENCIA })
    if (!faltan.length) return
    let vigente = true
    setCargando(new Set(faltan))
    setError(null)
    consultarFacturasSiigo(faltan)
      .then((r) => {
        for (const id of faltan) consultados.set(id, { factura: r[id] ?? null, at: Date.now() })
        if (vigente) setVersion((v) => v + 1)
      })
      .catch((e) => { if (vigente) setError(mensajeError(e)) })
      .finally(() => { if (vigente) setCargando(new Set()) })
    return () => { vigente = false }
  }, [clave])

  return (r: Registro): EstadoFactura => {
    if (r.siigoVenta) return { tipo: 'facturado', nombre: r.siigoVenta }
    if (r.estado !== 'Enviado' || !r.siigoFactura) return { tipo: 'sin_cotizacion' }
    const c = consultados.get(r.id)
    if (c?.factura) return { tipo: 'facturado', nombre: c.factura.nombre }
    if (cargando.has(r.id)) return { tipo: 'consultando' }
    if (c) return { tipo: 'pendiente' }
    if (error) return { tipo: 'sin_consultar', error }
    return { tipo: 'consultando' }
  }
}
