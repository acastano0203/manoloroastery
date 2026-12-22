import { useCallback, useEffect, useState } from 'react'
import { mensajeError } from '../../../lib/errores'
import { listarClientesSiigo, type ClienteDeSiigo } from '../services/siigoService'

// Una sola consulta a Siigo para toda la sesión: abrir otro lote no la repite.
// Se vuelve a pedir si pasaron más de 10 minutos o al pulsar «Reintentar».
const VIGENCIA = 10 * 60_000
let cache: { clientes: ClienteDeSiigo[]; at: number } | null = null
let enCurso: Promise<ClienteDeSiigo[]> | null = null

function pedir(forzar = false): Promise<ClienteDeSiigo[]> {
  if (!forzar && cache && Date.now() - cache.at < VIGENCIA) return Promise.resolve(cache.clientes)
  if (!enCurso) {
    enCurso = listarClientesSiigo()
      .then((clientes) => {
        cache = { clientes, at: Date.now() }
        return clientes
      })
      .finally(() => { enCurso = null })
  }
  return enCurso
}

/** Suma a la lista (sin volver a consultar Siigo) un cliente recién creado allá. */
function agregar(lista: ClienteDeSiigo[] | null, c: ClienteDeSiigo): ClienteDeSiigo[] {
  const sin = (lista ?? []).filter((x) => x.identificacion !== c.identificacion)
  return [...sin, c].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Clientes de Siigo para el buscador del lote. Si Siigo falla, el buscador sigue con los clientes de la app. */
export function useClientesSiigo() {
  const [clientes, setClientes] = useState<ClienteDeSiigo[] | null>(cache?.clientes ?? null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(!cache)

  const cargar = useCallback(async (forzar = false) => {
    setCargando(true)
    setError(null)
    try {
      setClientes(await pedir(forzar))
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const agregarCliente = useCallback((c: ClienteDeSiigo) => {
    if (cache) cache = { ...cache, clientes: agregar(cache.clientes, c) }
    setClientes((l) => agregar(l, c))
  }, [])

  return { clientes, error, cargando, reintentar: () => cargar(true), agregarCliente }
}
