import { money, norm } from '../../lib/format'
import type { MetodoCaja, Movimiento, TipoMovimiento } from './types'

export type Periodo = 'hoy' | 'mes' | 'anterior' | 'todo'
export const PERIODOS: ReadonlyArray<[Periodo, string]> = [['hoy', 'Hoy'], ['mes', 'Este mes'], ['anterior', 'Mes pasado'], ['todo', 'Todo']]

/** "2026-01" → "2025-12". */
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

export function enPeriodo(fecha: string, p: Periodo, hoy: string): boolean {
  const mes = hoy.slice(0, 7)
  if (p === 'hoy') return fecha === hoy
  if (p === 'mes') return fecha.startsWith(mes)
  if (p === 'anterior') return fecha.startsWith(mesAnterior(mes))
  return true
}

export interface FiltroCaja { tipo: TipoMovimiento | null; metodo: MetodoCaja | null; q: string }

export function filtrarMovimientos(lista: readonly Movimiento[], f: FiltroCaja): Movimiento[] {
  const q = norm(f.q.trim())
  return lista.filter((m) => (!f.tipo || m.tipo === f.tipo) && (!f.metodo || m.metodo === f.metodo) && (!q || norm(m.concepto).includes(q)))
}

/** Suma de los movimientos de ese tipo (y medio de pago, si se dice). */
export const sumar = (lista: readonly Movimiento[], tipo: TipoMovimiento, metodo?: MetodoCaja) =>
  lista.reduce((s, m) => (m.tipo === tipo && (!metodo || m.metodo === metodo) ? s + m.valor : s), 0)

/** Lo que debe haber: ingresos menos gastos. */
export const saldo = (lista: readonly Movimiento[], metodo?: MetodoCaja) => sumar(lista, 'Ingreso', metodo) - sumar(lista, 'Gasto', metodo)

/** "$ 5.000" o "−$ 5.000". */
export const pesos = (n: number) => (n < 0 ? `−${money(-n)}` : money(n))

/** Entró solo, de un lote o de un pedido. */
export const esAutomatico = (m: Pick<Movimiento, 'loteId' | 'pedidoId'>) => Boolean(m.loteId || m.pedidoId)
