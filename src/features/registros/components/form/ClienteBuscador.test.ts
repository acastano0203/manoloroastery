import { describe, expect, it } from 'vitest'
import type { ClienteDeLotes } from '../../cliente'
import { buscarClientes, unirClientes } from './ClienteBuscador'

const ana: ClienteDeLotes = { identificacion: '1020304050', nombre: 'Ana', celular: '3112223344', tipoDoc: 'CC', numDoc: '1.020.304.050', correo: '' }
const jazmin: ClienteDeLotes = { identificacion: '', nombre: 'Jazmin', celular: '3103766402', tipoDoc: 'CC', numDoc: '', correo: '' }
const siigo = [
  { identificacion: '1020304050', nombre: 'ANA PEREZ', tipoDoc: 'CC' as const, numDoc: '1020304050', celular: '3001234567', correo: '' },
  { identificacion: '900123456', nombre: 'CAFE LA LOMA', tipoDoc: 'NIT' as const, numDoc: '900123456-7', celular: '', correo: '' },
]

describe('unirClientes', () => {
  it('cruza por documento: nombre y documento de Siigo, celular del último lote; los que solo están en lotes van aparte', () => {
    const r = unirClientes([ana, jazmin], siigo)
    expect(r).toHaveLength(3)
    expect(r[0]).toMatchObject({ nombre: 'ANA PEREZ', doc: 'CC 1020304050', celular: '3112223344', lote: ana, siigo: siigo[0] })
    expect(r[1]).toMatchObject({ nombre: 'CAFE LA LOMA', doc: 'NIT 900123456-7', siigo: siigo[1] })
    expect(r[1].lote).toBeUndefined()
    expect(r[2]).toMatchObject({ nombre: 'Jazmin', doc: '', celular: '3103766402', lote: jazmin })
    expect(r[2].siigo).toBeUndefined()
  })

  it('sin celular en el lote, usa el de Siigo', () => {
    const r = unirClientes([{ ...ana, celular: '' }], siigo)
    expect(r[0].celular).toBe('3001234567')
  })
})

describe('buscarClientes', () => {
  const todos = unirClientes([ana, jazmin], siigo)
  const nombres = (q: string) => buscarClientes(todos, q).map((o) => o.nombre)

  it('por una letra, parte del nombre y apellido, celular o documento', () => {
    expect(nombres('')).toHaveLength(3)
    expect(nombres('j')).toEqual(['Jazmin'])
    expect(nombres('per an')).toEqual(['ANA PEREZ'])
    expect(nombres('loma café')).toEqual(['CAFE LA LOMA'])
    expect(nombres('1.020.304')).toEqual(['ANA PEREZ'])
    expect(nombres('+57 310 376 6402')).toEqual(['Jazmin'])
    expect(nombres('900123456-7')).toEqual(['CAFE LA LOMA'])
  })

  it('no corta la lista: con una letra salen todos los que la tienen', () => {
    const muchos = Array.from({ length: 40 }, (_, i) => ({ ...siigo[0], identificacion: String(i), nombre: `MARTA ${i}` }))
    expect(buscarClientes(unirClientes([], muchos), 'm')).toHaveLength(40)
  })
})
