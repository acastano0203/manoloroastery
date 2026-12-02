import { describe, expect, it } from 'vitest'
import { celularLimpio, haceCuanto, urgencia, validarPedido } from './utils'

describe('pedidos: utilidades', () => {
  it('valida nombre, celular, detalle y fecha', () => {
    expect(validarPedido({ cliente: 'A', celular: '123', detalle: 'x', paraCuando: '2026-12-01' }, '2026-12-02')).toEqual({
      cliente: 'Escribe tu nombre.',
      celular: 'Escribe un celular de 10 dígitos que empiece por 3.',
      detalle: 'Cuéntanos qué necesitas.',
      paraCuando: 'La fecha debe ser de hoy en adelante.',
    })
    expect(validarPedido({ cliente: 'Ana', celular: '300 123 4567', detalle: '2 lb molido', paraCuando: '' }, '2026-12-02')).toEqual({})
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
