import { describe, expect, it } from 'vitest'
import { clientesDeLotes } from './cliente'
import type { Registro } from './types'

const lote = (p: Partial<Registro>) => ({ codigo: 'L-0001', fecha: '2026-10-01', cliente: 'Ana', celular: '3001234567', tipoDoc: 'CC', numDoc: '', correo: '', ...p }) as Registro

describe('clientesDeLotes', () => {
  it('un cliente por documento (o por nombre si no tiene), con los datos de su lote más reciente', () => {
    const r = clientesDeLotes([
      lote({ codigo: 'L-0001', fecha: '2026-10-01', cliente: 'Ana', numDoc: '1.020.304.050', celular: '3000000000' }),
      lote({ codigo: 'L-0009', fecha: '2026-11-20', cliente: 'Ana María', numDoc: '1020304050', celular: '+57 311 222 3344', correo: 'ana@correo.co' }),
      lote({ codigo: 'L-0003', fecha: '2026-10-05', cliente: 'Jazmin', celular: '3103766402' }),
      lote({ codigo: 'L-0004', fecha: '2026-10-02', cliente: 'jazmín ', celular: '3000000001' }),
    ])
    expect(r).toEqual([
      { identificacion: '1020304050', nombre: 'Ana María', celular: '3112223344', tipoDoc: 'CC', numDoc: '1020304050', correo: 'ana@correo.co' },
      { identificacion: '', nombre: 'Jazmin', celular: '3103766402', tipoDoc: 'CC', numDoc: '', correo: '' },
    ])
  })
})
