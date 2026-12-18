// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoyISO } from '../../../lib/format'
import type { Pedido } from '../types'
import { COBRO_VACIO } from '../utils'
import { PedidoPublico } from './PedidoPublico'
import { Pedidos } from './Pedidos'

const pedido = (i: number, extra: Partial<Pedido> = {}): Pedido => ({
  ...COBRO_VACIO, remisionEnviadaAt: null, envio: 0,
  id: `p${i}`, codigo: `P-000${i}`, cliente: `Cliente ${i}`, celular: '3001234567', detalle: `Detalle ${i}`,
  paraCuando: null, items: [], notas: '', entrega: '', estado: 'Pendiente', despachadoAt: null, creadoAt: new Date().toISOString(), ...extra,
})

const svc = vi.hoisted(() => ({
  listarPedidos: vi.fn(),
  cambiarEstadoPedido: vi.fn(async () => {}),
  eliminarPedido: vi.fn(async () => {}),
  editarPedido: vi.fn(async () => {}),
  crearPedido: vi.fn(async () => 'P-0007'),
  listarCatalogo: vi.fn(async () => [
    { slug: 'colombia-lavado', nombre: 'Colombia lavado', categoria: 'Tradicional', descripcion: 'Clásico', notas: 'Caramelo', imagen: '/a.webp', precios: { 125: 0, 340: 30000, 454: 38000, 2500: 0 }, activo: true },
    { slug: 'natural', nombre: 'Natural', categoria: 'Procesos especiales', descripcion: 'Frutal', notas: 'Mora', imagen: '/b.webp', precios: { 340: 50000 }, activo: true },
    { slug: 'agotado', nombre: 'Agotado', categoria: 'Varietales', descripcion: '', notas: '', imagen: '/c.webp', precios: {}, activo: true },
  ]),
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
      cliente: 'Ana Pérez', celular: '3001234567', paraCuando: '', notas: 'para prensa', entrega: 'Calle 5 # 3-2', envio: 0, ...COBRO_VACIO,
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

  it('muestra el pago y los datos de la factura electrónica', async () => {
    const p = pedido(1, { correo: 'ana@x.co', pago: 'Bold', factura: 'Electrónica', docTipo: 'NIT', docNum: '900123456-7', razonSocial: 'La Loma SAS' })
    svc.listarPedidos.mockResolvedValue([p])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const d = await abrir('P-0001')
    expect(d.getByText('La Loma SAS · NIT 900123456-7')).toBeTruthy()
    expect(d.getByText('Link de pago Bold')).toBeTruthy()
    // Sin precios no hay cuenta de cobro.
    expect(d.getByRole('button', { name: 'Cuenta de cobro' })).toHaveProperty('disabled', true)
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

  it('también se puede eliminar un pedido despachado (avisa de la caja menor)', async () => {
    svc.listarPedidos.mockResolvedValue([pedido(1, { estado: 'Despachado', despachadoAt: '2026-12-17T15:00:00Z' })])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const detalle = await abrir('P-0001')
    fireEvent.click(detalle.getByRole('button', { name: 'Eliminar' }))
    expect(detalle.getByText(/también se borra ese ingreso/)).toBeTruthy()
    fireEvent.click(detalle.getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(svc.eliminarPedido).toHaveBeenCalledWith('p1'))
  })

  it('busca por parte del nombre o por la presentación del producto', async () => {
    svc.listarPedidos.mockResolvedValue([
      pedido(1, { cliente: 'María Pérez', items: [{ tipo: 'Café tostado', gramos: 2500, presentacion: 'Grano', cantidad: 1, precio: 1 }] }),
      pedido(2, { cliente: 'Luis Gómez' }),
    ])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    const campo = await screen.findByLabelText('Buscar por cliente, producto o código de pedido')
    const hay = () => screen.queryAllByRole('article').map((a) => a.getAttribute('aria-label'))
    fireEvent.change(campo, { target: { value: 'per mar' } })
    expect(hay()).toEqual(['Pedido P-0001'])
    fireEvent.change(campo, { target: { value: '2500 g' } })
    expect(hay()).toEqual(['Pedido P-0001'])
    fireEvent.change(campo, { target: { value: 'gom' } })
    expect(hay()).toEqual(['Pedido P-0002'])
    fireEvent.change(campo, { target: { value: 'zz' } })
    expect(screen.getByText('No hay pedidos pendientes con «zz».')).toBeTruthy()
  })

  it('sin pendientes lo dice y muestra el link para clientes', async () => {
    svc.listarPedidos.mockResolvedValue([])
    render(<MemoryRouter><Pedidos /></MemoryRouter>)
    expect(await screen.findByText('No hay pedidos pendientes.')).toBeTruthy()
    expect(screen.getByText(/\/solicitud-de-pedido$/)).toBeTruthy()
  })
})

describe('Link público para el cliente', () => {
  it('no envía con datos incompletos', () => {
    render(<PedidoPublico />)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(screen.getByText('Escribe tu nombre.')).toBeTruthy()
    expect(screen.getByText('Agrega al menos un producto a tu pedido.')).toBeTruthy()
    expect(screen.getByText('Elige cómo quieres pagar.')).toBeTruthy()
    // «¿Algo más?» es opcional: no se marca en rojo.
    expect(screen.getByLabelText('¿Algo más? (opcional)').getAttribute('aria-invalid')).toBeNull()
    expect(svc.crearPedido).not.toHaveBeenCalled()
  })

  it('el carrusel pasa de un café a otro y agrega el que se está viendo', async () => {
    render(<PedidoPublico />)
    const carrusel = within(await screen.findByLabelText('Nuestros sabores'))
    fireEvent.click(await carrusel.findByRole('button', { name: 'Ver Natural' }))
    expect(carrusel.getByRole('heading', { name: 'Natural' })).toBeTruthy()
    expect(carrusel.queryByRole('heading', { name: 'Colombia lavado' })).toBeNull()
    fireEvent.click(carrusel.getByRole('button', { name: /^Agregar una bolsa de Natural/ }))
    expect(within(screen.getByRole('region', { name: 'Tu pedido' })).getByText('Café Natural de 340 g, en grano')).toBeTruthy()
    // Al agregar se detiene.
    expect(carrusel.getByRole('button', { name: 'Reanudar el carrusel' })).toBeTruthy()
  })

  it('la vitrina se busca por nombre, sabor o tamaño', async () => {
    render(<PedidoPublico />)
    const campo = await screen.findByLabelText('Buscar café por nombre, sabor o tamaño')
    const cafes = () => screen.queryAllByRole('article').map((a) => a.getAttribute('aria-label'))
    for (const [q, r] of [['lav', ['Colombia lavado']], ['mora', ['Natural']], ['454', ['Colombia lavado']], ['340g', ['Colombia lavado', 'Natural']], ['zz', []]] as const) {
      fireEvent.change(campo, { target: { value: q } })
      expect(cafes()).toEqual(r)
    }
  })

  it('envía el pedido, muestra el número y al hacer otro empieza vacío', async () => {
    render(<PedidoPublico />)
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Ana Pérez' } })
    fireEvent.change(screen.getByLabelText('Tu celular (WhatsApp)'), { target: { value: '300 123 4567' } })
    // Vitrina: solo lo que tiene precio, con su tamaño y su precio.
    const colombia = within(await screen.findByRole('article', { name: 'Colombia lavado' }))
    expect(screen.queryByRole('article', { name: 'Agotado' })).toBeNull()
    expect(colombia.getByText('$ 30.000')).toBeTruthy()
    fireEvent.click(colombia.getByRole('button', { name: '2,5 kg' }))
    expect(colombia.getByText('Por cotizar')).toBeTruthy()
    fireEvent.click(colombia.getByRole('button', { name: '454 g' }))
    expect(colombia.getByText('$ 38.000')).toBeTruthy()
    fireEvent.click(colombia.getByRole('button', { name: 'Molido' }))
    fireEvent.click(colombia.getByRole('button', { name: 'Agregar Colombia lavado' }))
    fireEvent.click(colombia.getByRole('button', { name: 'Agregar Colombia lavado' }))
    const carrito = within(screen.getByRole('region', { name: 'Tu pedido' }))
    expect(carrito.getByText('Café Colombia lavado de 454 g, molido')).toBeTruthy()
    // Línea de $ 76.000 más el envío de $ 15.000, que va siempre.
    expect(carrito.getByText('$ 76.000')).toBeTruthy()
    expect(carrito.getByText('$ 15.000')).toBeTruthy()
    expect(carrito.getByText('$ 91.000')).toBeTruthy()
    // Filtro por categoría.
    fireEvent.click(screen.getByRole('button', { name: 'Procesos especiales' }))
    expect(screen.queryByRole('article', { name: 'Colombia lavado' })).toBeNull()
    expect(screen.getByRole('article', { name: 'Natural' })).toBeTruthy()
    // Lo demás se arma aparte. Las variedades salen de Configuración.
    fireEvent.click(screen.getByRole('button', { name: 'Ver opciones' }))
    fireEvent.click(screen.getByRole('button', { name: 'Café tostado' }))
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Procesos especiales' }))
    expect(await screen.findByRole('button', { name: 'Geisha' })).toBeTruthy()
    const otros = within(screen.getByRole('region', { name: 'Productos' }))
    fireEvent.click(otros.getByRole('button', { name: '454 g' }))
    fireEvent.click(otros.getByRole('button', { name: 'Molido' }))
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
    fireEvent.change(screen.getByLabelText('¿Lo enviamos a otra dirección? (opcional)'), { target: { value: 'Cra 10 # 20-30' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Transferencia Bancolombia' }))
    fireEvent.change(screen.getByLabelText('Correo (opcional)'), { target: { value: 'ana@x.co' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Factura electrónica' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(screen.getByText('Escribe el nombre o la razón social.')).toBeTruthy()
    expect(svc.crearPedido).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '1088123456' } })
    fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Ana Pérez' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('P-0007')).toBeTruthy()
    expect(localStorage.getItem('manolo-pedido-cliente')).toBeNull()
    expect(svc.crearPedido).toHaveBeenCalledWith({
      cliente: 'Ana Pérez', celular: '300 123 4567', detalle: 'para prensa', paraCuando: hoyISO(), entrega: 'Cra 10 # 20-30',
      correo: 'ana@x.co', pago: 'Bancolombia', factura: 'Electrónica', docTipo: 'CC', docNum: '1088123456', razonSocial: 'Ana Pérez',
      items: [
        { tipo: 'Café tostado', producto: 'colombia-lavado', nombre: 'Colombia lavado', gramos: 454, presentacion: 'Molido', cantidad: 2 },
        { tipo: 'Café tostado', gramos: 454, presentacion: 'Molido', variedad: 'Castillo', proceso: 'Lavado', cantidad: 2 },
        { tipo: 'Café en almendra', gramos: null, presentacion: null, variedad: 'Bourbon', proceso: 'Honey', cantidad: 13 },
        { tipo: 'Bolsas para empacar', gramos: 340, presentacion: null, variedad: null, proceso: null, cantidad: 20 },
      ],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Hacer otro pedido' }))
    expect((screen.getByLabelText('Tu nombre') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Tu celular (WhatsApp)') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('¿Lo enviamos a otra dirección? (opcional)') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('¿Algo más? (opcional)') as HTMLTextAreaElement).value).toBe('')
    expect(screen.getByText('Aún no has agregado nada.')).toBeTruthy()
    expect((screen.getByLabelText('¿Para cuándo lo necesitas? (opcional)') as HTMLInputElement).value).toBe(hoyISO())
  }, 20_000)
})
