// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../../lib/format'
import type { Movimiento } from '../../caja/types'
import { rangoCaja, resumenCaja } from '../reporteCaja'
import { construirReporteCaja } from '../services/reporteCajaPdf'
import { ReporteCaja } from './ReporteCaja'

const ctx = { movimientos: [] as Movimiento[], cargando: false, error: null as string | null }
vi.mock('../../caja/hooks/useCaja', () => ({ useCaja: () => ctx }))

let n = 0
const mov = (p: Partial<Movimiento>): Movimiento => ({
  id: `m${++n}`, tipo: 'Ingreso', fecha: '2026-12-10', concepto: 'x', valor: 1000, metodo: 'Efectivo', loteId: null, pedidoId: null, ...p,
})
// Del más nuevo al más viejo, como los trae la app.
const datos = [
  mov({ tipo: 'Gasto', fecha: '2026-12-15', concepto: 'gas ', valor: 20000 }),
  mov({ fecha: '2026-12-12', concepto: 'Pedido P-0001', valor: 40000, metodo: 'Nequi', pedidoId: 'p' }),
  mov({ tipo: 'Gasto', fecha: '2026-12-03', concepto: 'Gas', valor: 30000 }),
  mov({ fecha: '2026-12-02', concepto: 'Lote L-0001', valor: 90000, loteId: 'l' }),
  mov({ fecha: '2026-11-20', concepto: 'Base', valor: 10000 }),
]
afterEach(cleanup)

describe('cuentas del reporte de caja', () => {
  it('meses completos, también al cruzar el año', () => {
    expect(rangoCaja('mes', datos, '2026-12-17')).toEqual({ desde: '2026-12-01', hasta: '2026-12-17' })
    expect(rangoCaja('anterior', datos, '2027-01-05')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' })
    expect(rangoCaja('tres', datos, '2027-01-05').desde).toBe('2026-11-01')
    expect(rangoCaja('todo', datos, '2026-12-17').desde).toBe('2026-11-20')
  })

  it('cuadra: inicial + ingresos − gastos = final, por medio y en total', () => {
    const r = resumenCaja(datos, { desde: '2026-12-01', hasta: '2026-12-17' })
    expect(r.cuadre).toEqual([
      { nombre: 'Efectivo', inicial: 10000, ingresos: 90000, gastos: 50000, final: 50000 },
      { nombre: 'Nequi', inicial: 0, ingresos: 40000, gastos: 0, final: 40000 },
      { nombre: 'Total', inicial: 10000, ingresos: 130000, gastos: 50000, final: 90000 },
    ])
    expect(r.periodos.at(-1)!.saldo).toBe(90000)
    expect(r.gastos).toEqual([{ clave: 'gas', nombre: 'Gas', valor: 50000, detalle: '2 gastos' }])
    expect(r.origen.map((p) => [p.clave, p.valor])).toEqual([['lotes', 90000], ['pedidos', 40000]])
  })

  it('el PDF trae cada movimiento y pasa de página si no caben', () => {
    const muchos = Array.from({ length: 120 }, (_, i) => mov({ concepto: `Movimiento ${i}` }))
    const rango = { desde: '2026-12-01', hasta: '2026-12-17' }
    const pdf = new TextDecoder('latin1').decode(construirReporteCaja({ ...resumenCaja(muchos, rango), rango, hoy: '2026-12-17', nombreRango: 'Este mes' }))
    expect(pdf.startsWith('%PDF')).toBe(true)
    expect(pdf).toContain('Movimiento 0')
    expect(pdf).toContain('Movimiento 119')
  })
})

describe('pantalla', () => {
  it('muestra el cuadre del mes y cambia de período', () => {
    ctx.movimientos = [mov({ fecha: hoyISO(), valor: 70000 }), mov({ fecha: '2020-01-01', valor: 5000 })]
    render(<MemoryRouter><ReporteCaja /></MemoryRouter>)
    const total = () => within(screen.getAllByRole('table')[0]).getByRole('row', { name: /^Total/ }).textContent
    expect(total()).toBe('Total$ 5.000$ 70.000$ 0$ 75.000')
    fireEvent.click(screen.getByRole('button', { name: 'Todo' }))
    expect(total()).toBe('Total$ 0$ 75.000$ 0$ 75.000')
  })
})
