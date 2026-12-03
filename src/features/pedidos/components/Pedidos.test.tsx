// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../../lib/format'
import type { Pedido } from '../types'
import { PedidoPublico } from './PedidoPublico'
import { Pedidos } from './Pedidos'

const pedido = (i: number, extra: Partial<Pedido> = {}): Pedido => ({
  id: `p${i}`, codigo: `P-000${i}`, cliente: `Cliente ${i}`, celular: '3001234567', detalle: `Detalle ${i}`,
  paraCuando: null, items: [], notas: '', entrega: '', estado: 'Pendiente', despachadoAt: null, creadoAt: new Date().toISOString(), ...extra,
})

const svc = vi.hoisted(() => ({
  listarPedidos: vi.fn(),
  cambiarEstadoPedido: vi.fn(async () => {}),
  eliminarPedido: vi.fn(async () => {}),
  editarPedido: vi.fn(async () => {}),
  crearPedido: vi.fn(async () => 'P-0007'),
  obtenerOpcionesPedido: vi.fn(async () => ({ variedades: ['Castillo', 'Bourbon', 'Geisha'] })),
}))
vi.mock('../services/pedidosService', () => svc)
vi.mock('../../configuracion/services/siigoService', () => ({
  listarClientesSiigo: vi.fn(async () => [
    { identificacion: '900123456', nombre: 'CAFÉ LA ESQUINA SAS', tipoDoc: 'NIT', numDoc: '900123456-7', celular: '3109876543', correo: '' },
  ]),
}))
vi.mock('../../../lib/realtime', () => ({ suscribirCambios: () => () => {} }))

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo

afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear() })

/** Toca la tarjeta del pedido y devuelve la ventana de detalle. */
const abrir = async (codigo: string) => {
  fireEvent.click(within(await screen.findByRole('article', { name: `Pedido ${codigo}` })).getByRole('button'))
  return within(screen.getByRole('dialog'))
}

describe('Pedidos (equipo)', () => {
  it('lista los pendientes con su estado y los marca como despachados desde el detalle', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1), pedido(2), pedido(3, { estado: 'Despachado', despachadoAt: new Date().toISOString() })])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    expect(await screen.findByText('Cliente 1')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Por despachar/ }).textContent).toContain('(2)')
    expect(screen.getByRole('heading', { name: 'Despachados recientes' })).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'Pedido P-0001' })).getByText('Pendiente')).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'Pedido P-0003' })).getByText('Despachado')).toBeTruthy()
    fireEvent.click((await abrir('P-0001')).getByRole('button', { name: /Marcar despachado/ }))
    await waitFor(() => expect(svc.cambiarEstadoPedido).toHaveBeenCalledWith('p1', 'Despachado'))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const d3 = await abrir('P-0003')
    expect(decodeURIComponent(d3.getByRole('link', { name: 'Avisar despacho por WhatsApp' }).getAttribute('href')!)).toContain('ya fue despachado')
    fireEvent.click(d3.getByRole('button', { name: 'Volver a pendiente' }))
    await waitFor(() => expect(svc.cambiarEstadoPedido).toHaveBeenCalledWith('p3', 'Pendiente'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('la tarjeta muestra el total; el detalle, los productos con precio y el cliente de Siigo por el celular', async () => {
    svc.listarPedidos.mockResolvedValue([
      pedido(1, {
        celular: '3109876543', notas: 'para prensa', entrega: 'Cra 10 # 20-30',
        items: [
          { tipo: 'Café tostado', gramos: 500, presentacion: 'Molido', cantidad: 2, precio: 30000 },
          { tipo: 'Bolsas para empacar', gramos: 340, presentacion: null, cantidad: 10, precio: 1500 },
          { tipo: 'Café en almendra', gramos: null, presentacion: null, cantidad: 3, precio: null },
        ],
      }),
      pedido(2),
    ])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const tarjeta = within(await screen.findByRole('article', { name: 'Pedido P-0001' }))
    expect(tarjeta.getByText('3 productos')).toBeTruthy()
    expect(tarjeta.getByText('Cra 10 # 20-30')).toBeTruthy()
    expect(tarjeta.getByText('$ 75.000')).toBeTruthy()
    const t1 = await abrir('P-0001')
    expect(t1.getByText('Café tostado de 500 g, molido')).toBeTruthy()
    expect(t1.getByText('2 unidades × $ 30.000')).toBeTruthy()
    expect(t1.getByText('$ 60.000')).toBeTruthy()
    expect(t1.getByText('$ 15.000')).toBeTruthy()
    expect(t1.getByText('$ 75.000')).toBeTruthy()
    expect(t1.getByText(/1 producto no tiene precio/)).toBeTruthy()
    expect(t1.getByText(/para prensa/)).toBeTruthy()
    expect(t1.getByText('Cra 10 # 20-30')).toBeTruthy()
    const wa = t1.getByRole('link', { name: 'Confirmar por WhatsApp' }).getAttribute('href')!
    expect(wa).toMatch(/^https:\/\/wa\.me\/573109876543\?text=/)
    expect(decodeURIComponent(wa)).toContain('Total: $ 75.000')
    expect(await t1.findByText('CAFÉ LA ESQUINA SAS · NIT 900123456-7')).toBeTruthy()
    fireEvent.click(t1.getByRole('button', { name: 'Cerrar' }))
    const t2 = await abrir('P-0002')
    expect(t2.getByText('Detalle 2')).toBeTruthy()
    expect(t2.getByText('No hay un cliente en Siigo con este celular.')).toBeTruthy()
  })

  it('edita el pedido: cliente, cantidades y precio de cada línea', async () => {
    svc.listarPedidos.mockResolvedValue([
      pedido(1, {
        notas: 'para prensa',
        items: [
          { tipo: 'Café tostado', gramos: 500, presentacion: 'Molido', cantidad: 2, precio: 30000 },
          { tipo: 'Café en almendra', gramos: null, presentacion: null, cantidad: 3, precio: null },
        ],
      }),
    ])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const d = await abrir('P-0001')
    fireEvent.click(d.getByRole('button', { name: 'Editar' }))
    fireEvent.change(d.getByLabelText('Cliente'), { target: { value: 'Ana Pérez' } })
    fireEvent.change(d.getByLabelText('Sitio de entrega (opcional)'), { target: { value: 'Calle 5 # 3-2' } })
    fireEvent.change(d.getByLabelText('Precio de Café en almendra'), { target: { value: '25.000' } })
    fireEvent.click(d.getByRole('button', { name: 'Más de Café tostado de 500 g, molido' }))
    expect(d.getByText('$ 165.000')).toBeTruthy()
    fireEvent.click(d.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(svc.editarPedido).toHaveBeenCalledWith('p1', {
      cliente: 'Ana Pérez', celular: '3001234567', paraCuando: '', notas: 'para prensa', entrega: 'Calle 5 # 3-2',
      items: [
        { tipo: 'Café tostado', gramos: 500, presentacion: 'Molido', cantidad: 3, precio: 30000 },
        { tipo: 'Café en almendra', gramos: null, presentacion: null, cantidad: 3, precio: 25000 },
      ],
    }))
    expect(await d.findByRole('button', { name: 'Editar' })).toBeTruthy()
  })

  it('al editar no deja guardar sin nombre', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1)])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const d = await abrir('P-0001')
    fireEvent.click(d.getByRole('button', { name: 'Editar' }))
    fireEvent.change(d.getByLabelText('Cliente'), { target: { value: '' } })
    fireEvent.click(d.getByRole('button', { name: 'Guardar cambios' }))
    expect(d.getByText('Escribe el nombre del cliente.')).toBeTruthy()
    expect(svc.editarPedido).not.toHaveBeenCalled()
  })

  it('eliminar pide confirmación', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1)])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const detalle = await abrir('P-0001')
    fireEvent.click(detalle.getByRole('button', { name: 'Eliminar' }))
    expect(svc.eliminarPedido).not.toHaveBeenCalled()
    fireEvent.click(detalle.getByRole('button', { name: 'Sí, eliminar' }))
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
    expect(screen.getByText('Agrega al menos un producto a tu pedido.')).toBeTruthy()
    // «¿Algo más?» es opcional: no se marca en rojo.
    expect(screen.getByLabelText('¿Algo más? (opcional)').getAttribute('aria-invalid')).toBeNull()
    expect(svc.crearPedido).not.toHaveBeenCalled()
  })

  it('envía el pedido, muestra el número y al hacer otro empieza vacío', async () => {
    render(<PedidoPublico />)
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Ana Pérez' } })
    fireEvent.change(screen.getByLabelText('Tu celular (WhatsApp)'), { target: { value: '300 123 4567' } })
    // Las variedades salen de Configuración.
    expect(await screen.findByRole('button', { name: 'Geisha' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '454 g' }))
    fireEvent.click(screen.getByRole('button', { name: 'Molido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al pedido' }))
    expect(screen.getByText('Café tostado Castillo lavado de 454 g, molido')).toBeTruthy()
    expect(screen.getByLabelText('Cantidad de Café tostado Castillo lavado de 454 g, molido')).toHaveProperty('value', '2')
    fireEvent.click(screen.getByRole('button', { name: 'Café en almendra' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bourbon' }))
    fireEvent.click(screen.getByRole('button', { name: 'Honey' }))
    fireEvent.change(screen.getByLabelText('¿Cuántos kilos?'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al pedido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Más de Café en almendra Bourbon honey' }))
    expect(screen.getByLabelText('Cantidad de Café en almendra Bourbon honey')).toHaveProperty('value', '13')
    fireEvent.click(screen.getByRole('button', { name: 'Bolsas para empacar' }))
    expect(screen.getByLabelText('¿Cuántas bolsas?')).toBeTruthy()
    expect(screen.queryByText('¿En grano o molido?')).toBeNull()
    expect(screen.queryByText('Variedad')).toBeNull()
    expect(screen.queryByText('Proceso')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '340 g' }))
    fireEvent.change(screen.getByLabelText('¿Cuántas bolsas?'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al pedido' }))
    expect(screen.getByText('Bolsa para empacar de 340 g')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('¿Algo más? (opcional)'), { target: { value: 'para prensa' } })
    fireEvent.change(screen.getByLabelText('¿Dónde lo entregamos? (opcional)'), { target: { value: 'Cra 10 # 20-30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('P-0007')).toBeTruthy()
    expect(localStorage.getItem('manolo-pedido-cliente')).toBeNull()
    expect(svc.crearPedido).toHaveBeenCalledWith({
      cliente: 'Ana Pérez', celular: '300 123 4567', detalle: 'para prensa', paraCuando: hoyISO(), entrega: 'Cra 10 # 20-30',
      items: [
        { tipo: 'Café tostado', gramos: 454, presentacion: 'Molido', variedad: 'Castillo', proceso: 'Lavado', cantidad: 2 },
        { tipo: 'Café en almendra', gramos: null, presentacion: null, variedad: 'Bourbon', proceso: 'Honey', cantidad: 13 },
        { tipo: 'Bolsas para empacar', gramos: 340, presentacion: null, variedad: null, proceso: null, cantidad: 20 },
      ],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Hacer otro pedido' }))
    expect((screen.getByLabelText('Tu nombre') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Tu celular (WhatsApp)') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('¿Dónde lo entregamos? (opcional)') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('¿Algo más? (opcional)') as HTMLTextAreaElement).value).toBe('')
    expect(screen.getByText('Aún no has agregado nada.')).toBeTruthy()
    expect((screen.getByLabelText('¿Para cuándo lo necesitas? (opcional)') as HTMLInputElement).value).toBe(hoyISO())
  })
})
