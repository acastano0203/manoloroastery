import { describe, expect, it } from 'vitest'
import { buscar, coincide } from './buscar'

const nombres = (q: string, lista: string[]) => buscar(lista, q, (x) => x)

describe('buscar', () => {
  it('con una letra trae todo lo que la contiene, primero lo que empieza por ella', () => {
    expect(nombres('p', ['CAFE LOPEZ', 'ANA PEREZ', 'PEDRO RUIZ', 'LUIS'])).toEqual(['PEDRO RUIZ', 'ANA PEREZ', 'CAFE LOPEZ'])
  })

  it('nombre y apellido a medias, en cualquier orden y sin tildes', () => {
    for (const q of ['mar per', 'pérez maría', 'ERE', 'gomez per']) expect(coincide(q, 'MARIA PEREZ GÓMEZ')).toBe(true)
    expect(coincide('maria ruiz', 'MARIA PEREZ GÓMEZ')).toBe(false)
  })

  it('presentación en cualquier forma de escribirla', () => {
    for (const q of ['340', '340g', '340 g', '340 gramos', 'valv 340gr', '34']) expect(coincide(q, 'BOLSA 340GR CON VALVULA')).toBe(true)
    for (const q of ['2,5', '2.5 kg', '2,5 k', '2500', '2500 g', '2.500 g', 'bolsa 2,5 kilos']) expect(coincide(q, 'BOLSA 2500GR CON VALVULA')).toBe(true)
    expect(coincide('2500', 'Gesha 2,5 kg')).toBe(true)
    expect(coincide('50 g', 'BOLSA 250 G')).toBe(false)
    expect(coincide('340 grano', 'Café 340 g, grano')).toBe(true)
  })
})
