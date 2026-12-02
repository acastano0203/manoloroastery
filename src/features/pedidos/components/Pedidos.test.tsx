// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Pedido } from '../types'
import { PedidoPublico } from './PedidoPublico'
import { Pedidos } from './Pedidos'

const pedido = (i: number, extra: Partial<Pedido> = {}): Pedido => ({
  id: `p${i}`, codigo: `P-000${i}`, cliente: `Cliente ${i}`, celular: '3001234567', detalle: `Detalle ${i}`,
  paraCuando: null, estado: 'Pendiente', despachadoAt: null, creadoAt: new Date().toISOString(), ...extra,
})

const svc = vi.hoisted(() => ({
  listarPedidos: vi.fn(),
  cambiarEstadoPedido: vi.fn(async () => {}),
  eliminarPedido: vi.fn(async () => {}),
  crearPedido: vi.fn(async () => 'P-0007'),
}))
vi.mock('../services/pedidosService', () => svc)
vi.mock('../../../lib/realtime', () => ({ suscribirCambios: () => () => {} }))

afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear() })

describe('Pedidos (equipo)', () => {
  it('lista los pendientes y los marca como despachados', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1), pedido(2), pedido(3, { estado: 'Despachado', despachadoAt: new Date().toISOString() })])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    expect(await screen.findByText('Cliente 1')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Por despachar/ }).textContent).toContain('(2)')
    expect(screen.getByRole('heading', { name: 'Despachados recientes' })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('article', { name: 'Pedido P-0001' })).getByRole('button', { name: /Marcar despachado/ }))
    await waitFor(() => expect(svc.cambiarEstadoPedido).toHaveBeenCalledWith('p1', 'Despachado'))
    fireEvent.click(within(screen.getByRole('article', { name: 'Pedido P-0003' })).getByRole('button', { name: 'Volver a pendiente' }))
    await waitFor(() => expect(svc.cambiarEstadoPedido).toHaveBeenCalledWith('p3', 'Pendiente'))
  })

  it('eliminar pide confirmación', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1)])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const tarjeta = await screen.findByRole('article', { name: 'Pedido P-0001' })
    fireEvent.click(within(tarjeta).getByRole('button', { name: 'Eliminar' }))
    expect(svc.eliminarPedido).not.toHaveBeenCalled()
    fireEvent.click(within(tarjeta).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(svc.eliminarPedido).toHaveBeenCalledWith('p1'))
  })

  it('sin pendientes lo dice y muestra el link para clientes', async () => {
    svc.listarPedidos.mockResolvedValue([])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    expect(await screen.findByText('No hay pedidos pendientes.')).toBeTruthy()
    expect(screen.getByText(/\/pedir$/)).toBeTruthy()
  })
})

describe('Link público para el cliente', () => {
  it('no envía con datos incompletos', () => {
    render(<PedidoPublico />)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(screen.getByText('Escribe tu nombre.')).toBeTruthy()
    expect(svc.crearPedido).not.toHaveBeenCalled()
  })

  it('envía el pedido, muestra el número y recuerda nombre y celular', async () => {
    render(<PedidoPublico />)
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Ana Pérez' } })
    fireEvent.change(screen.getByLabelText('Tu celular (WhatsApp)'), { target: { value: '300 123 4567' } })
    fireEvent.change(screen.getByLabelText('¿Qué necesitas?'), { target: { value: '2 lb molido' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('P-0007')).toBeTruthy()
    expect(svc.crearPedido).toHaveBeenCalledWith({ cliente: 'Ana Pérez', celular: '300 123 4567', detalle: '2 lb molido', paraCuando: '' })
    fireEvent.click(screen.getByRole('button', { name: 'Hacer otro pedido' }))
    expect((screen.getByLabelText('Tu nombre') as HTMLInputElement).value).toBe('Ana Pérez')
    expect((screen.getByLabelText('¿Qué necesitas?') as HTMLTextAreaElement).value).toBe('')
  })
})
