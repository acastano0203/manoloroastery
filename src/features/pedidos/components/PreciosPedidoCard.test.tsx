// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Configuracion } from '../../configuracion/types'
import { leerPreciosPedido } from '../utils'
import { PreciosPedidoCard } from './PreciosPedidoCard'

const svc = vi.hoisted(() => ({ guardarPreciosPedido: vi.fn(async () => {}) }))
vi.mock('../../configuracion/services/configService', () => svc)

afterEach(() => { cleanup(); vi.clearAllMocks() })

const variedades = ['Bourbon', 'Castillo']
// Formato anterior: un precio por tamaño y la almendra como un solo número (queda para todas las variedades).
const config = {
  id: 'c1',
  variedadesPedido: variedades,
  preciosPedido: leerPreciosPedido({ tostado: { 340: 20000 }, almendra: 15000, bolsas: { 340: 1500 } }, variedades),
} as unknown as Configuracion

describe('Pedidos: variedades y precios (Configuración)', () => {
  it('muestra el 454 g, precios por variedad, y guarda una variedad nueva', async () => {
    render(<PreciosPedidoCard config={config} />)
    expect((screen.getByLabelText('Café tostado Castillo de 340 g') as HTMLInputElement).value).toBe('20.000')
    expect((screen.getByLabelText('Café tostado Bourbon de 340 g') as HTMLInputElement).value).toBe('20.000')
    fireEvent.change(screen.getByLabelText('Café tostado Bourbon de 454 g'), { target: { value: '32000' } })
    fireEvent.change(screen.getByLabelText('Nueva variedad'), { target: { value: 'Geisha' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    fireEvent.change(screen.getByLabelText('Café tostado Geisha de 454 g'), { target: { value: '60000' } })
    fireEvent.change(screen.getByLabelText('Almendra Geisha'), { target: { value: '40000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Castillo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar variedades y precios' }))
    await waitFor(() => expect(svc.guardarPreciosPedido).toHaveBeenCalled())
    const [id, lista, guardadas] = svc.guardarPreciosPedido.mock.calls[0] as unknown as [string, ReturnType<typeof leerPreciosPedido>, string[]]
    expect(id).toBe('c1')
    expect(guardadas).toEqual(['Bourbon', 'Geisha'])
    expect(lista.tostado.Bourbon['454']).toBe(32000)
    expect(lista.tostado.Bourbon['340']).toBe(20000)
    expect(lista.tostado.Geisha['454']).toBe(60000)
    expect(lista.tostado.Castillo).toBeUndefined()
    expect(lista.almendra).toEqual({ Bourbon: 15000, Geisha: 40000 })
    expect(lista.bolsas['340']).toBe(1500)
  })

  it('no deja repetir ni quitar la última variedad', () => {
    render(<PreciosPedidoCard config={{ ...config, variedadesPedido: ['Castillo'] } as Configuracion} />)
    fireEvent.change(screen.getByLabelText('Nueva variedad'), { target: { value: 'castillo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByText('castillo ya está en la lista.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Castillo' }))
    expect(screen.getByText('Debe quedar al menos una variedad.')).toBeTruthy()
  })
})
