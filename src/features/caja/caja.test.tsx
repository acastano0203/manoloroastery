// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../lib/format'
import { enPeriodo, pesos, saldo, sumar } from './caja'
import { CajaMenor } from './components/CajaMenor'
import * as servicio from './services/cajaService'
import type { Movimiento } from './types'

vi.mock('../../lib/realtime', () => ({ suscribirCambios: () => () => {} }))
vi.mock('../admin/hooks/usePermisos', () => ({ usePermisos: () => ({ veLotes: true, puede: () => true }) }))
vi.mock('./services/cajaService', () => ({
  listarMovimientos: vi.fn(async () => datos), crearMovimiento: vi.fn(async () => {}),
  editarMovimiento: vi.fn(async () => {}), eliminarMovimiento: vi.fn(async () => {}),
}))

const mov = (p: Partial<Movimiento>): Movimiento => ({
  id: 'x', tipo: 'Ingreso', fecha: hoyISO(), concepto: 'x', valor: 1000, metodo: 'Efectivo', loteId: null, pedidoId: null, ...p,
})
const datos = [
  mov({ id: 'a', concepto: 'Lote L-0030 · María', valor: 90000, loteId: 'l1' }),
  mov({ id: 'b', concepto: 'Pedido P-0012 · Ana', valor: 40000, metodo: 'Nequi', pedidoId: 'p1' }),
  mov({ id: 'c', tipo: 'Gasto', concepto: 'Gas', valor: 25000 }),
]
afterEach(() => { cleanup(); vi.clearAllMocks() })
const abrir = async () => { render(<MemoryRouter><CajaMenor /></MemoryRouter>); await screen.findAllByText('Gas') }

describe('cuentas de la caja', () => {
  it('saldo por medio de pago, y negativo si se gastó de más', () => {
    expect(sumar(datos, 'Ingreso')).toBe(130000)
    expect(saldo(datos)).toBe(105000)
    expect(saldo(datos, 'Efectivo')).toBe(65000)
    expect(pesos(saldo([datos[2]]))).toBe('−$ 25.000')
  })

  it('el mes pasado de enero es diciembre', () => {
    expect(enPeriodo('2026-12-31', 'anterior', '2027-01-05')).toBe(true)
    expect(enPeriodo('2027-01-01', 'anterior', '2027-01-05')).toBe(false)
    expect(enPeriodo('2027-01-01', 'mes', '2027-01-05')).toBe(true)
  })
})

describe('pantalla de caja menor', () => {
  it('muestra el saldo y filtra los gastos', async () => {
    await abrir()
    expect(within(screen.getByRole('region', { name: 'Totales' })).getByText('$ 105.000')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Gastos' }))
    expect(screen.queryAllByText('Lote L-0030 · María')).toHaveLength(0)
    expect(screen.getAllByText('Gas').length).toBeGreaterThan(0)
  })

  it('anota un gasto: pide los datos, muestra el error si falla y guarda', async () => {
    await abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Gasto' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Escribe el valor.')).toBeTruthy()
    expect(servicio.crearMovimiento).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '12500' } })
    expect((screen.getByLabelText('Valor') as HTMLInputElement).value).toBe('12.500')
    fireEvent.change(screen.getByLabelText('¿En qué se gastó?'), { target: { value: 'Transporte' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nequi' }))
    vi.mocked(servicio.crearMovimiento).mockRejectedValueOnce(new Error('Failed to fetch'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(/Sin conexión/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(servicio.crearMovimiento).toHaveBeenLastCalledWith('Gasto', { fecha: hoyISO(), concepto: 'Transporte', valor: 12500, metodo: 'Nequi' })
  })

  it('edita y elimina también lo que entró solo, avisando que el lote no cambia', async () => {
    await abrir()
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar Lote L-0030 · María' })[0])
    expect(screen.getByRole('dialog').textContent).toContain('solo cambia la caja menor')
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '80.000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(servicio.editarMovimiento).toHaveBeenCalledWith('a', expect.objectContaining({ valor: 80000 })))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar Lote L-0030 · María' })[0])
    expect(screen.getByRole('alertdialog').textContent).toContain('el lote no se borra')
    expect(servicio.eliminarMovimiento).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(servicio.eliminarMovimiento).toHaveBeenCalledWith(datos[0]))
  })
})
