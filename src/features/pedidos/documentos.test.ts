import { describe, expect, it } from 'vitest'
import { pdfCuentaCobro, pdfRemisionPedido, puedeCobrar, type PedidoDoc } from '../../../supabase/functions/_shared/pedidoDocs'

const item = { tipo: 'Café tostado', producto: 'gesha', nombre: 'Gesha', gramos: 340, presentacion: 'Grano', cantidad: 2, precio: 40000 }
const doc: PedidoDoc = {
  codigo: 'P-0012', cliente: 'Ana (tienda)', celular: '+57 300 123 4567', entrega: 'Cra 10', detalle: '', notas: 'frágil', items: [item, { ...item, cantidad: 1 }],
  pago: 'Bold', docTipo: 'NIT', docNum: '900123456-7', razonSocial: 'La Loma SAS', fecha: '2026-12-18T02:00:00Z',
}
const texto = (b: Uint8Array) => new TextDecoder('windows-1252').decode(b)

describe('documentos del pedido', () => {
  it('la cuenta de cobro lleva precios, total y a quién se le cobra', () => {
    const t = texto(pdfCuentaCobro(doc))
    expect(t.startsWith('%PDF')).toBe(true)
    for (const s of ['CUENTA DE COBRO', 'P-0012', 'La Loma SAS', 'NIT 900123456-7', '$ 80.000', '$ 120.000', 'Forma de pago: Bold']) expect(t).toContain(s)
    // Son las 9 p. m. del 17 en Colombia.
    expect(t).toContain('17 dic 2026')
    for (const s of ['GRUPO EMPRESARIAL ESPERANZA SAS', 'NIT 901.814.648-4', 'FINCA DON MANOLO VEREDA EL ESTANQUILLO',
      'Tel: \\(57\\) 3187880930', 'Dosquebradas - Colombia', 'contabilidadesperanzasas@gmail.com', '/DCTDecode']) expect(t).toContain(s)
  })

  it('la remisión lleva cantidades y firma, sin precios; con muchos productos usa varias páginas', () => {
    const t = texto(pdfRemisionPedido({ ...doc, items: Array.from({ length: 30 }, () => item) }))
    expect(t).toContain('2 unidades')
    expect(t).toContain('Recibí conforme')
    expect(t).not.toContain('$ ')
    expect(t).toMatch(/\/Count [2-9]/)
  })

  it('sin todos los precios no hay cuenta de cobro', () => {
    expect(puedeCobrar(doc.items)).toBe(true)
    expect(puedeCobrar([{ ...item, precio: null }])).toBe(false)
    expect(puedeCobrar([])).toBe(false)
  })
})
