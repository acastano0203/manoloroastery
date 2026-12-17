// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../../lib/format'
import type { Registro } from '../types'
import { Historial } from './Historial'

const ctx = { registros: [] as Registro[] }
vi.mock('../hooks/useRegistros', () => ({ useRegistros: () => ctx }))
// Siigo: el lote 101 ya se facturó; los demás, pendientes.
const consultar = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, id === 'id-101' ? { id: 'f1', nombre: 'FV-1-3151' } : null])))
vi.mock('../../configuracion/services/siigoService', () => ({ consultarFacturasSiigo: (ids: string[]) => consultar(ids) }))

const lote = (i: number): Registro => ({
  id: `id-${i}`, codigo: `L-${String(i).padStart(4, '0')}`, cliente: `Cliente ${i}`, fecha: hoyISO(), etapa: 'Entregado', estado: 'Enviado',
  siigoFactura: `C-1-${i}`, siigoVenta: null,
  gramos: 1000, n340: 0, n500: 0, n2500: 0, nDrip: 0, pago: 'Efectivo', almacenamiento: null,
  precios: { lb: 3000, p340: 0, p500: 0, p2500: 0, pDrip: 0 },
}) as unknown as Registro

const dibujar = () => render(<MemoryRouter><Historial /></MemoryRouter>)
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Historial', () => {
  it('muestra 10 por página y pasa a la siguiente', () => {
    ctx.registros = Array.from({ length: 23 }, (_, i) => lote(i + 1))
    dibujar()
    expect(screen.getByText('Mostrando 1–10 de 23 lotes')).toBeTruthy()
    // El más nuevo primero (mismo día: por código)
    expect(screen.getAllByRole('link', { name: 'Cliente 23' }).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Página 3' }))
    expect(screen.getByText('Mostrando 21–23 de 23 lotes')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Cliente 1' }).length).toBeGreaterThan(0)
    expect((screen.getByRole('button', { name: 'Página siguiente' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('buscar vuelve a la primera página', () => {
    ctx.registros = Array.from({ length: 23 }, (_, i) => lote(i + 1))
    dibujar()
    fireEvent.click(screen.getByRole('button', { name: 'Página 2' }))
    fireEvent.change(screen.getByLabelText('Buscar por cliente, código de lote o producto'), { target: { value: 'L-0005' } })
    expect(screen.getByText('Mostrando 1–1 de 1 lote')).toBeTruthy()
  })

  it('muestra la factura de Siigo o «Pendiente de factura», y ya no deja reabrir', async () => {
    // Otros ids que en las pruebas de arriba: lo consultado queda en memoria durante la sesión.
    ctx.registros = [lote(101), lote(102), { ...lote(103), siigoVenta: 'FV-2-99' }]
    dibujar()
    // El que ya tiene factura guardada no se consulta.
    await waitFor(() => expect(consultar).toHaveBeenCalledWith(['id-101', 'id-102']))
    expect((await screen.findAllByText('FV-1-3151')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pendiente de factura').length).toBeGreaterThan(0)
    expect(screen.getAllByText('FV-2-99').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Reabrir/ })).toBeNull()
  })
})
