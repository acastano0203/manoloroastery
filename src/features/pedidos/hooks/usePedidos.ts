import { useCallback, useEffect, useMemo, useState } from 'react'
import { mensajeError } from '../../../lib/errores'
import { suscribirCambios } from '../../../lib/realtime'
import { cambiarEstadoPedido, eliminarPedido, listarPedidos } from '../services/pedidosService'
import type { EstadoPedido, Pedido } from '../types'

/** Pedidos pendientes y últimos despachados. Se actualiza solo cuando un cliente monta uno nuevo. */
export function usePedidos() {
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<ReadonlySet<string>>(new Set())

  const recargar = useCallback(async () => {
    try {
      setPedidos(await listarPedidos())
      setError(null)
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void recargar()
    return suscribirCambios('pedidos', recargar)
  }, [recargar])

  const conCurso = useCallback(async (id: string, accion: () => Promise<void>) => {
    setEnCurso((s) => new Set(s).add(id))
    try {
      await accion()
      await recargar()
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setEnCurso((s) => {
        const n = new Set(s)
        n.delete(id)
        return n
      })
    }
  }, [recargar])

  const cambiarEstado = useCallback((id: string, estado: EstadoPedido) => conCurso(id, () => cambiarEstadoPedido(id, estado)), [conCurso])
  const eliminar = useCallback((id: string) => conCurso(id, () => eliminarPedido(id)), [conCurso])

  const pendientes = useMemo(() => pedidos.filter((p) => p.estado === 'Pendiente'), [pedidos])
  const despachados = useMemo(() => pedidos.filter((p) => p.estado === 'Despachado'), [pedidos])

  return { pendientes, despachados, cargando, error, setError, enCurso, cambiarEstado, eliminar }
}
