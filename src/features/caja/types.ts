export type TipoMovimiento = 'Ingreso' | 'Gasto'
/** Solo lo que se recibe o se paga en efectivo o por Nequi. Bancolombia, Bold y Crédito no pasan por la caja menor. */
export type MetodoCaja = 'Efectivo' | 'Nequi'
export const METODOS_CAJA: readonly MetodoCaja[] = ['Efectivo', 'Nequi']

/** Lo que se escribe en el formulario de un ingreso o un gasto. */
export interface DatosMovimiento {
  /** YYYY-MM-DD */
  fecha: string
  concepto: string
  /** Pesos. */
  valor: number
  metodo: MetodoCaja
}

export interface Movimiento extends DatosMovimiento {
  id: string
  tipo: TipoMovimiento
  /** Lote o pedido del que entró solo. null en los que se escriben a mano. */
  loteId: string | null
  pedidoId: string | null
}
