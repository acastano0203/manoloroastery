import { describe, expect, it } from 'vitest'
import type { ClienteDeLotes } from '../../cliente'
import { unirClientes } from './ClienteBuscador'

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
