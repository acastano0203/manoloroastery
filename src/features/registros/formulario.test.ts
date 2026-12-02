import { describe, expect, it } from 'vitest'
import { formVacio, parseTasa, validarRegistro } from './formulario'

const recibido = {
  ...formVacio(), clienteId: 'c', cliente: 'Ana', celular: '3001234567', numDoc: '1.020.304.050',
  pago: 'Efectivo' as const, kilos: '12,5',
}

describe('Validación del lote', () => {
  it('al recibir no pide el café a tostar', () => {
    expect(validarRegistro(recibido)).toEqual({})
  })

  it('el nombre del lote es opcional (vacío queda el consecutivo), de hasta 40 letras', () => {
    expect(validarRegistro({ ...recibido, codigo: 'Lote El Mirador' }).codigo).toBeUndefined()
    expect(validarRegistro({ ...recibido, codigo: 'x'.repeat(41) }).codigo).toBe('Máximo 40 letras.')
  })

  it('si el lote ya se tostó, el peso en almendra es obligatorio', () => {
    expect(validarRegistro(recibido, true).gramos).toBe('Escribe el peso en almendra.')
    expect(validarRegistro({ ...recibido, gramos: '0' }, true).gramos).toBe('Solo números mayores que 0. Ej: 16,5')
    expect(validarRegistro({ ...recibido, gramos: '3,5' }, true)).toEqual({})
  })

  it('la humedad es opcional, pero si se escribe debe ser un porcentaje', () => {
    expect(validarRegistro({ ...recibido, humedad: '11,5' })).toEqual({})
    expect(validarRegistro({ ...recibido, humedad: '120' }).humedad).toContain('entre 0 y 100')
    expect(validarRegistro({ ...recibido, humedad: 'abc' }).humedad).toContain('entre 0 y 100')
  })

  it('la densidad es opcional, pero si se escribe debe ser g/L válidos', () => {
    expect(validarRegistro({ ...recibido, densidad: '712,5' })).toEqual({})
    expect(validarRegistro({ ...recibido, densidad: '0' }).densidad).toContain('gramos por litro')
    expect(validarRegistro({ ...recibido, densidad: 'abc' }).densidad).toContain('gramos por litro')
  })


  it('el documento del cliente es obligatorio siempre (la cotización va a su nombre)', () => {
    expect(validarRegistro({ ...recibido, numDoc: '' }).numDoc).toContain('número de documento')
    expect(validarRegistro({ ...recibido, numDoc: '12' }).numDoc).toBe('Número de documento no válido.')
    expect(validarRegistro({ ...recibido, tipoDoc: 'NIT', numDoc: '900.123.456-7' }).numDoc).toBeUndefined()
  })

  it('el correo es opcional, pero si se escribe debe ser válido', () => {
    expect(validarRegistro({ ...recibido, correo: '' }).correo).toBeUndefined()
    expect(validarRegistro({ ...recibido, correo: 'ana@correo.co' })).toEqual({})
    expect(validarRegistro({ ...recibido, correo: 'ana@' }).correo).toBe('Correo no válido.')
  })

  it('en dólares pide la tasa de cambio, escrita como en Colombia', () => {
    expect(validarRegistro({ ...recibido, moneda: 'USD', tasa: '' }).tasa).toContain('tasa de cambio')
    expect(validarRegistro({ ...recibido, moneda: 'USD', tasa: '0' }).tasa).toContain('mayores que 0')
    expect(validarRegistro({ ...recibido, moneda: 'USD', tasa: '4.012,50' })).toEqual({})
    expect(parseTasa('4.012,50')).toBe(4012.5)
    // En pesos la tasa no se revisa.
    expect(validarRegistro({ ...recibido, moneda: 'COP', tasa: 'abc' })).toEqual({})
  })
})
