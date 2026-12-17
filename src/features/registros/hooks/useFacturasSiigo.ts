import { useCallback, useEffect, useMemo, useState } from 'react'
import { mensajeError } from '../../../lib/errores'
import { consultarFacturasSiigo, type FacturaSiigo } from '../../configuracion/services/siigoService'
import type { Registro } from '../types'

// Lo que ya se consultó en esta sesión. Se vuelve a consultar pasados 5 minutos (o con «Actualizar facturas»),
// también lo facturado: después le pueden hacer una nota crédito.
const VIGENCIA = 5 * 60_000
const consultados = new Map<string, { factura: FacturaSiigo | null; at: number }>()

export type EstadoFactura =
  | ({ tipo: 'facturado' } & Pick<FacturaSiigo, 'nombre' | 'estado' | 'saldo' | 'notas'>)
  | { tipo: 'pendiente' }
  | { tipo: 'consultando' }
  | { tipo: 'sin_consultar'; error: string }
  | { tipo: 'sin_cotizacion' }

/** Factura en Siigo de cada lote enviado, y si sigue vigente o se anuló (nota crédito). */
export function useFacturasSiigo(lotes: readonly Registro[]) {
  const porConsultar = useMemo(
    () => lotes.filter((r) => r.estado === 'Enviado' && r.siigoFactura).map((r) => r.id).sort(),
    [lotes],
  )
  const clave = porConsultar.join(',')
  const [version, setVersion] = useState(0)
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
        // Una función vieja no dice el estado: que se note, en vez de mostrar como vigente una factura anulada.
        if (vigente && faltan.some((id) => r[id] && !r[id].estado)) setError('la función "siigo" publicada en Supabase es una versión anterior y no revisa las notas crédito.')
      })
      .catch((e) => { if (vigente) setError(mensajeError(e)) })
      .finally(() => { if (vigente) setCargando(new Set()) })
    return () => { vigente = false }
  }, [clave, version])

  /** Vuelve a preguntar en Siigo por los que se están viendo. */
  const actualizar = useCallback(() => {
    for (const id of clave.split(',')) consultados.delete(id)
    setVersion((v) => v + 1)
  }, [clave])

  const factura = (r: Registro): EstadoFactura => {
    if (r.estado !== 'Enviado' || !r.siigoFactura) return { tipo: 'sin_cotizacion' }
    const c = consultados.get(r.id)
    if (c?.factura) return { tipo: 'facturado', ...c.factura }
    // Lo último que se guardó en el lote, mientras responde Siigo.
    if (r.siigoVenta) {
      return { tipo: 'facturado', nombre: r.siigoVenta, estado: r.siigoVentaEstado ?? undefined, saldo: r.siigoVentaSaldo ?? undefined, notas: r.siigoNotas ?? undefined }
    }
    if (cargando.has(r.id)) return { tipo: 'consultando' }
    if (c) return { tipo: 'pendiente' }
    if (error) return { tipo: 'sin_consultar', error }
    return { tipo: 'consultando' }
  }
  return { factura, actualizar, cargando: cargando.size > 0, error, hay: porConsultar.length > 0 }
}
