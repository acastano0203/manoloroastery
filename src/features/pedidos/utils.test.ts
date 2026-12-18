import { describe, expect, it } from 'vitest'
import { COBRO_VACIO, leerItems, precioVitrina, tamanosVenta, validarCobro, armarDetalle, leerPreciosPedido, leerVariedades, mensajeConfirmacion, precioDeLista, celularLimpio, haceCuanto, urgencia, validarPedido, totalPedido } from './utils'

const cobro = { ...COBRO_VACIO, correo: 'ana@x.co', pago: 'Efectivo' as const }

describe('pedidos: utilidades', () => {
  it('valida nombre, celular, detalle y fecha', () => {
    expect(validarPedido({ ...cobro, cliente: 'A', celular: '123', items: [], detalle: 'x', paraCuando: '2026-12-01', entrega: '' }, '2026-12-02')).toEqual({
      cliente: 'Escribe tu nombre.',
      celular: 'Escribe un celular de 10 dígitos que empiece por 3.',
      items: 'Agrega al menos un producto a tu pedido.',
      paraCuando: 'La fecha debe ser de hoy en adelante.',
    })
    expect(validarPedido({ ...cobro, cliente: 'Ana', celular: '300 123 4567', items: [], detalle: '2 lb molido', paraCuando: '', entrega: '' }, '2026-12-02')).toEqual({})
  })

  it('arma el detalle con los cafés elegidos y las notas', () => {
    const items = [
      { tipo: 'Café tostado' as const, gramos: 340, presentacion: 'Molido' as const, cantidad: 2 },
      { tipo: 'Café tostado' as const, gramos: 2500, presentacion: 'Grano' as const, cantidad: 1 },
      { tipo: 'Café en almendra' as const, gramos: null, presentacion: null, cantidad: 3 },
      { tipo: 'Bolsas para empacar' as const, gramos: 500, presentacion: null, cantidad: 10 },
    ]
    expect(armarDetalle({ items, detalle: ' para prensa ' })).toBe(
      '• 2 unidades de café tostado de 340 g, molido\n• 1 unidad de café tostado de 2,5 kg, en grano\n• 3 kg de café en almendra\n• 10 bolsas para empacar de 500 g\n\nNotas: para prensa')
    expect(armarDetalle({ items: [], detalle: '2 lb molido' })).toBe('2 lb molido')
    expect(armarDetalle({ items: [
      { tipo: 'Café tostado', gramos: 454, presentacion: 'Grano', variedad: 'Bourbon', proceso: 'Natural', cantidad: 1 },
      { tipo: 'Café en almendra', gramos: null, presentacion: null, variedad: 'Castillo', proceso: 'Honey', cantidad: 5 },
    ], detalle: '' })).toBe('• 1 unidad de café tostado Bourbon natural de 454 g, en grano\n• 5 kg de café en almendra Castillo honey')
    expect(validarPedido({ ...cobro, cliente: 'Ana', celular: '3001234567', items, detalle: '', paraCuando: '', entrega: '' }, '2026-12-02')).toEqual({})
  })

  it('arma el mensaje de confirmación para el cliente', () => {
    const p = {
      ...COBRO_VACIO, remisionEnviadaAt: null, envio: 0,
      id: 'p1', codigo: 'P-0012', cliente: 'Ana Pérez', celular: '3001234567', detalle: '', paraCuando: '2026-12-24',
      items: [
        { tipo: 'Café tostado' as const, gramos: 500, presentacion: 'Molido' as const, cantidad: 2, precio: 30000 },
        { tipo: 'Café en almendra' as const, gramos: null, presentacion: null, cantidad: 3, precio: null },
      ],
      notas: 'para prensa', entrega: 'Cra 10 # 20-30', estado: 'Pendiente' as const, despachadoAt: null, creadoAt: '2026-12-03T10:00:00Z',
    }
    const m = mensajeConfirmacion(p)
    expect(m).toContain('Hola Ana, recibimos tu pedido P-0012 en Don Manolo.')
    expect(m).toContain('• 2 unidades de café tostado de 500 g, molido — $ 60.000')
    expect(m).toContain('• 3 kg de café en almendra\n')
    expect(m).toContain('Total: $ 60.000')
    expect(m).toContain('Entrega: Cra 10 # 20-30')
    expect(m).toContain('Notas: para prensa')
    expect(mensajeConfirmacion({ ...p, items: [], detalle: '2 lb molido', notas: '', entrega: '', paraCuando: null })).not.toContain('Total')

    const d = mensajeConfirmacion({ ...p, estado: 'Despachado', despachadoAt: '2026-12-03T15:00:00Z' })
    expect(d).toContain('Hola Ana, tu pedido P-0012 de Don Manolo ya fue despachado.')
    expect(d).toContain('Total: $ 60.000')
    expect(d).toContain('Te enviamos por aquí la factura y la remisión del pedido.')
    expect(d).not.toContain('recibimos tu pedido')
  })

  it('limpia el celular: quita +57 y espacios', () => {
    expect(celularLimpio('+57 300 123 4567')).toBe('3001234567')
    expect(celularLimpio('300-123-4567')).toBe('3001234567')
  })

  it('dice hace cuánto llegó', () => {
    const ahora = new Date('2026-12-02T15:00:00Z').getTime()
    expect(haceCuanto('2026-12-02T14:59:40Z', ahora)).toBe('hace un momento')
    expect(haceCuanto('2026-12-02T14:35:00Z', ahora)).toBe('hace 25 min')
    expect(haceCuanto('2026-12-02T10:00:00Z', ahora)).toBe('hace 5 h')
    expect(haceCuanto('2026-11-29T15:00:00Z', ahora)).toBe('hace 3 días')
  })

  it('marca los que son para hoy o ya se pasaron', () => {
    expect(urgencia('2026-12-02', '2026-12-02')).toBe('hoy')
    expect(urgencia('2026-12-01', '2026-12-02')).toBe('vencido')
    expect(urgencia('2026-12-05', '2026-12-02')).toBeNull()
    expect(urgencia(null, '2026-12-02')).toBeNull()
  })
})

describe('pedidos: vitrina, pago y factura', () => {
  const natural = { slug: 'natural', nombre: 'Natural', categoria: 'Procesos especiales' as const, descripcion: '', notas: '', imagen: '', precios: { 454: 60000, 340: 50000, 125: 0 }, activo: true }
  const linea = { tipo: 'Café tostado' as const, producto: 'natural', nombre: 'Natural', gramos: 340, presentacion: 'Molido' as const, cantidad: 2 }

  it('nombra, cotiza y lee los cafés de la vitrina', () => {
    expect(armarDetalle({ items: [linea], detalle: '' })).toBe('• 2 unidades de café Natural de 340 g, molido')
    expect(tamanosVenta(natural)).toEqual([125, 340, 454])
    expect(precioVitrina([natural], linea)).toBe(50000)
    expect(precioVitrina([natural], { ...linea, producto: null })).toBeNull()
    expect(precioVitrina([natural], { ...linea, gramos: 125 })).toBeNull()
    expect(leerItems([{ ...linea, precio: 50000 }])[0]).toMatchObject({ producto: 'natural', nombre: 'Natural', precio: 50000 })
  })

  it('el link pide el pago; la factura electrónica, además, correo y documento', () => {
    expect(Object.keys(validarCobro(COBRO_VACIO, true)).sort()).toEqual(['pago'])
    expect(validarCobro(COBRO_VACIO, false)).toEqual({})
    expect(Object.keys(validarCobro({ ...cobro, correo: '', factura: 'Electrónica' }, true)).sort()).toEqual(['correo', 'docNum', 'docTipo', 'razonSocial'])
    expect(validarCobro({ ...cobro, factura: 'Electrónica', docTipo: 'NIT', docNum: '900.123.456-7', razonSocial: 'La Loma' }, true)).toEqual({})
  })
})

describe('pedidos: precios por variedad', () => {
  it('precio de la lista según variedad y tamaño', () => {
    const lista = leerPreciosPedido({ tostado: { Castillo: { 454: 30000 } }, almendra: { Bourbon: 18000 }, bolsas: { 454: 1200 } }, ['Bourbon', 'Castillo'])
    expect(precioDeLista(lista, { tipo: 'Café tostado', gramos: 454, presentacion: 'Grano', variedad: 'Castillo', proceso: 'Lavado', cantidad: 1 })).toBe(30000)
    expect(precioDeLista(lista, { tipo: 'Café tostado', gramos: 454, presentacion: 'Grano', variedad: 'Bourbon', proceso: 'Lavado', cantidad: 1 })).toBeNull()
    expect(precioDeLista(lista, { tipo: 'Café en almendra', gramos: null, presentacion: null, variedad: 'Bourbon', proceso: 'Honey', cantidad: 1 })).toBe(18000)
    expect(precioDeLista(lista, { tipo: 'Bolsas para empacar', gramos: 454, presentacion: null, cantidad: 1 })).toBe(1200)
  })

  it('lee las variedades sin vacías ni repetidas', () => {
    expect(leerVariedades([' Bourbon ', 'Castillo', 'Bourbon', '', 3])).toEqual(['Bourbon', 'Castillo'])
    expect(leerVariedades(null)).toEqual(['Bourbon', 'Castillo'])
  })
})

describe('pedidos: envío', () => {
  const linea = { tipo: 'Café tostado' as const, gramos: 340, presentacion: 'Grano' as const, cantidad: 2, precio: 40000 }

  it('suma el envío al total de los productos', () => {
    expect(totalPedido([linea], 15000)).toEqual({ total: 95000, productos: 80000, sinPrecio: 0 })
    expect(totalPedido([linea]).total).toBe(80000)
  })

  it('sin productos con precio sigue por cotizar: el envío solo no cuenta', () => {
    expect(totalPedido([{ ...linea, precio: null }], 15000).total).toBe(0)
  })
})
