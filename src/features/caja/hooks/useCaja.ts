import { useCallback, useEffect, useState } from 'react'
import { mensajeError } from '../../../lib/errores'
import { suscribirCambios } from '../../../lib/realtime'
import { listarMovimientos } from '../services/cajaService'
import type { Movimiento } from '../types'

/** Movimientos de la caja menor. Se actualiza sola cuando se entrega un lote o alguien anota un gasto. */
export function useCaja() {
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    try {
      setMovimientos(await listarMovimientos())
      setError(null)
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void recargar()
    return suscribirCambios('caja_menor', recargar)
  }, [recargar])

  /** Hace el cambio y recarga. Devuelve el error, o null si salió bien. */
  const ejecutar = useCallback(async (accion: () => Promise<void>): Promise<string | null> => {
    try {
      await accion()
    } catch (e) {
      return mensajeError(e)
    }
    await recargar()
    return null
  }, [recargar])

  return { movimientos, cargando, error, ejecutar }
}
