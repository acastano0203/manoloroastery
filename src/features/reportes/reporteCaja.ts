// Cálculos del reporte de caja menor. Salen de los movimientos de la caja (ingresos y gastos en efectivo y Nequi).
import { norm } from '../../lib/format'
import { saldo, sumar } from '../caja/caja'
import { METODOS_CAJA, type MetodoCaja, type Movimiento } from '../caja/types'
import { agrupacionDe, etiquetaGrupo, inicioGrupo, siguienteGrupo, type Agrupacion, type Parte, type Rango } from './reportes'

export const RANGOS_CAJA = [
  { id: 'mes', nombre: 'Este mes' },
  { id: 'anterior', nombre: 'Mes pasado' },
  { id: 'tres', nombre: 'Últimos 3 meses' },
  { id: 'anio', nombre: 'Este año' },
  { id: 'todo', nombre: 'Todo' },
] as const
export type RangoCajaId = (typeof RANGOS_CAJA)[number]['id']

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Por meses completos, como se cierra una caja. «Últimos 3 meses»: este y los dos anteriores. */
export function rangoCaja(id: RangoCajaId, movimientos: readonly Pick<Movimiento, 'fecha'>[], hoy: string): Rango {
  const [a, m] = hoy.split('-').map(Number)
  if (id === 'mes') return { desde: iso(new Date(a, m - 1, 1)), hasta: hoy }
  if (id === 'anterior') return { desde: iso(new Date(a, m - 2, 1)), hasta: iso(new Date(a, m - 1, 0)) }
  if (id === 'tres') return { desde: iso(new Date(a, m - 3, 1)), hasta: hoy }
  if (id === 'anio') return { desde: `${a}-01-01`, hasta: hoy }
  return { desde: movimientos.reduce((x, y) => (y.fecha < x ? y.fecha : x), hoy), hasta: hoy }
}

/** Cómo empezó, qué entró, qué salió y cómo quedó. */
export interface Cuadre { nombre: MetodoCaja | 'Total'; inicial: number; ingresos: number; gastos: number; final: number }
export interface PeriodoCaja { inicio: string; nombre: string; ingresos: number; gastos: number; saldo: number }

export interface ResumenCaja {
  /** Efectivo, Nequi y el total. */
  cuadre: Cuadre[]
  total: Cuadre
  agrupacion: Agrupacion
  periodos: PeriodoCaja[]
  /** De dónde vienen los ingresos. */
  origen: Parte[]
  /** En qué se gastó más. Los gastos con el mismo concepto se suman. */
  gastos: Parte[]
  /** Los del período, del más viejo al más nuevo. */
  movimientos: Movimiento[]
}

const veces = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function resumenCaja(todos: readonly Movimiento[], rango: Rango, cuantosGastos = 8): ResumenCaja {
  const antes = todos.filter((m) => m.fecha < rango.desde)
  // Vienen del más nuevo al más viejo.
  const xs = todos.filter((m) => m.fecha >= rango.desde && m.fecha <= rango.hasta).reverse()
  const cuadrar = (nombre: Cuadre['nombre'], metodo?: MetodoCaja): Cuadre => {
    const inicial = saldo(antes, metodo)
    const ingresos = sumar(xs, 'Ingreso', metodo)
    const gastos = sumar(xs, 'Gasto', metodo)
    return { nombre, inicial, ingresos, gastos, final: inicial + ingresos - gastos }
  }
  const total = cuadrar('Total')

  const agrupacion = agrupacionDe(rango)
  const periodos: PeriodoCaja[] = []
  let acumulado = total.inicial
  for (let i = inicioGrupo(rango.desde, agrupacion); i <= rango.hasta; i = siguienteGrupo(i, agrupacion)) {
    const ys = xs.filter((m) => inicioGrupo(m.fecha, agrupacion) === i)
    const ingresos = sumar(ys, 'Ingreso')
    const gastos = sumar(ys, 'Gasto')
    acumulado += ingresos - gastos
    periodos.push({ inicio: i, nombre: etiquetaGrupo(i, agrupacion), ingresos, gastos, saldo: acumulado })
  }

  const ingresos = xs.filter((m) => m.tipo === 'Ingreso')
  const parte = (clave: string, nombre: string, ys: Movimiento[], uno: string, varios: string): Parte =>
    ({ clave, nombre, valor: sumar(ys, 'Ingreso'), detalle: veces(ys.length, uno, varios) })
  const origen = [
    parte('lotes', 'Lotes entregados', ingresos.filter((m) => m.loteId), 'lote', 'lotes'),
    parte('pedidos', 'Pedidos despachados', ingresos.filter((m) => m.pedidoId), 'pedido', 'pedidos'),
    parte('otros', 'Otros ingresos', ingresos.filter((m) => !m.loteId && !m.pedidoId), 'ingreso', 'ingresos'),
  ].filter((p) => p.valor > 0)

  const porConcepto = new Map<string, { nombre: string; valor: number; n: number }>()
  for (const m of xs.filter((x) => x.tipo === 'Gasto')) {
    const clave = norm(m.concepto.trim())
    const g = porConcepto.get(clave) ?? { nombre: m.concepto.trim(), valor: 0, n: 0 }
    porConcepto.set(clave, { ...g, valor: g.valor + m.valor, n: g.n + 1 })
  }
  const gastos = [...porConcepto].map(([clave, g]) => ({ clave, nombre: g.nombre, valor: g.valor, detalle: veces(g.n, 'gasto', 'gastos') }))
    .sort((a, b) => b.valor - a.valor).slice(0, cuantosGastos)

  return { cuadre: [...METODOS_CAJA.map((m) => cuadrar(m, m)), total], total, agrupacion, periodos, origen, gastos, movimientos: xs }
}
