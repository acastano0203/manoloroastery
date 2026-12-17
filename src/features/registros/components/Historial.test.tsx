// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../../lib/format'
import type { Registro } from '../types'
import { Historial } from './Historial'

const ctx = { registros: [] as Registro[], eliminar: vi.fn(async () => {}) }
const permisos = { admin: false }
vi.mock('../../admin/hooks/usePermisos', () => ({ usePermisos: () => ({ puede: () => permisos.admin }) }))
vi.mock('../hooks/useRegistros', () => ({ useRegistros: () => ctx }))
// Siigo: el lote 101 ya se facturó; los demás, pendientes.
const consultar = vi.fn(async (ids: string[]): Promise<Record<string, object | null>> => Object.fromEntries(ids.map((id) => [id, id === 'id-101' ? { id: 'f1', nombre: 'FV-1-3151' } : null])))
const pedirPdf = vi.fn(async (..._a: unknown[]) => new Blob(['%PDF']))
vi.mock('../../configuracion/services/siigoService', () => ({ consultarFacturasSiigo: (ids: string[]) => consultar(ids), pdfDeSiigo: (...a: unknown[]) => pedirPdf(...a) }))

const lote = (i: number): Registro => ({
  id: `id-${i}`, codigo: `L-${String(i).padStart(4, '0')}`, cliente: `Cliente ${i}`, fecha: hoyISO(), etapa: 'Entregado', estado: 'Enviado',
  siigoFactura: `C-1-${i}`, siigoVenta: null,
  gramos: 1000, n340: 0, n500: 0, n2500: 0, nDrip: 0, pago: 'Efectivo', almacenamiento: null,
  precios: { lb: 3000, p340: 0, p500: 0, p2500: 0, pDrip: 0 },
}) as unknown as Registro

const dibujar = () => render(<MemoryRouter><Historial /></MemoryRouter>)
afterEach(() => { cleanup(); vi.clearAllMocks(); permisos.admin = false })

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
    // El que ya tiene factura también se consulta: pudo quedar anulada.
    await waitFor(() => expect(consultar).toHaveBeenCalledWith(['id-101', 'id-102', 'id-103']))
    expect((await screen.findAllByText('FV-1-3151')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pendiente de factura').length).toBeGreaterThan(0)
    expect(screen.getAllByText('FV-2-99').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Reabrir/ })).toBeNull()
  })

  it('una nota crédito por todo el valor la muestra anulada y en 0, y se puede volver a consultar', async () => {
    ctx.registros = [lote(201), { ...lote(202), siigoVenta: 'FV-2-50', siigoVentaEstado: 'Anulada', siigoNotas: 'NC-1-7' }]
    const respuesta = {
      'id-201': { id: 'a', nombre: 'FV-2-51', estado: 'Parcial', saldo: 4000, notas: 'NC-1-8' },
      'id-202': { id: 'b', nombre: 'FV-2-50', estado: 'Anulada', saldo: 0, notas: 'NC-1-7' },
    }
    consultar.mockResolvedValueOnce(respuesta).mockResolvedValueOnce(respuesta)
    dibujar()
    // Lo guardado se ve sin esperar a Siigo, y no suma en el total (cada lote vale $ 6.000).
    expect(screen.getAllByText('Anulada · queda en $ 0').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/\$ 6\.000/, { selector: 'strong' })).toHaveLength(1)
    expect((await screen.findAllByText('FV-2-51 · nota crédito parcial')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Queda en \$ 4\.000 · NC-1-8/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar facturas' }))
    await waitFor(() => expect(consultar).toHaveBeenCalledTimes(2))
  })

  it('abre el PDF de la factura y el de su nota crédito; sin factura no hay botón', async () => {
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} })
    ctx.registros = [{ ...lote(401), siigoVenta: 'FV-2-50', siigoVentaEstado: 'Anulada', siigoNotas: 'NC-1-7' }, lote(402)]
    consultar.mockResolvedValueOnce({ 'id-401': { id: 'b', nombre: 'FV-2-50', estado: 'Anulada', saldo: 0, notas: 'NC-1-7' }, 'id-402': null })
    dibujar()
    await screen.findAllByText('Pendiente de factura')
    // Tabla y tarjeta: uno en cada una, solo del lote facturado.
    const botones = screen.getAllByRole('button', { name: 'Ver factura' })
    expect(botones).toHaveLength(2)
    fireEvent.click(botones[0])
    expect((await screen.findByRole('link', { name: 'Descargar' })).getAttribute('download')).toBe('FV-2-50.pdf')
    expect(pedirPdf).toHaveBeenLastCalledWith('id-401', undefined)
    pedirPdf.mockRejectedValueOnce(new Error('Siigo no respondió a tiempo.'))
    fireEvent.click(screen.getByRole('button', { name: 'Nota crédito NC-1-7' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Siigo no respondió')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect((await screen.findByRole('link', { name: 'Descargar' })).getAttribute('download')).toBe('NC-1-7.pdf')
    expect(pedirPdf).toHaveBeenLastCalledWith('id-401', 'NC-1-7')
  })

  it('solo quien administra elimina un lote enviado, y con confirmación', async () => {
    ctx.registros = [lote(301)]
    dibujar()
    expect(screen.queryByRole('button', { name: 'Eliminar L-0301' })).toBeNull()
    cleanup()
    permisos.admin = true
    dibujar()
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar L-0301' })[0])
    expect(screen.getByRole('alertdialog').textContent).toContain('En Siigo no se borra la cotización C-1-301')
    expect(ctx.eliminar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(ctx.eliminar).toHaveBeenCalledWith(ctx.registros[0]))
  })
})
