// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Registro } from '../../types'
import { ajustesDeConfig } from '../../../../../supabase/functions/_shared/siigoVenta'
import { RegistroForm } from './RegistroForm'
import { clienteNuevoDesde } from './ClienteNuevoForm'

const precios = { lb: 3000, p340: 1500, p500: 1800, p2500: 4000, pDrip: 2500 }
const ctx = { registros: [] as Registro[], cargando: false, recargar: vi.fn(), setAviso: vi.fn() }
vi.mock('../../hooks/useRegistros', () => ({ useRegistros: () => ctx }))
const agregarCliente = vi.fn()
vi.mock('../../../configuracion/hooks/useClientesSiigo', () => ({
  useClientesSiigo: () => ({ clientes: [], error: null, cargando: false, reintentar: vi.fn(), agregarCliente }),
}))
// La ciudad del negocio (Configuración › Siigo) sale elegida por defecto.
const config = { id: '1', precios, siigo: { ...ajustesDeConfig(null), departamento: '63', ciudad: '63001' } }
vi.mock('../../../configuracion/hooks/useConfig', () => ({ useConfig: () => ({ config }), useConfigOpcional: () => ({ config }) }))
vi.mock('../../../configuracion/hooks/useBolsasSiigo', () => ({
  useBolsasSiigo: () => ({ productos: [], error: null, cargando: false, actualizar: vi.fn() }),
}))
const crearClienteSiigo = vi.fn()
vi.mock('../../../configuracion/services/siigoService', async (original) => ({
  ...(await original<object>()),
  crearClienteSiigo: (...a: unknown[]) => crearClienteSiigo(...a),
}))

const escribir = (label: string | RegExp, valor: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: valor } })

function abrirFormulario() {
  render(<MemoryRouter><RegistroForm /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Crear cliente nuevo en Siigo' }))
  escribir('Número de cédula', '1094123456')
  escribir('Nombres', 'Ana María')
  escribir('Apellidos', 'Gómez')
  escribir(/^Celular/, '3001234567')
  escribir('Dirección', 'Cra 18 # 79A - 42')
}

beforeEach(() => { crearClienteSiigo.mockReset(); agregarCliente.mockReset() })
afterEach(cleanup)

describe('Crear cliente en Siigo desde el lote', () => {
  it('pide lo que exige Siigo, lo crea allá y queda elegido en el lote', async () => {
    render(<MemoryRouter><RegistroForm /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente nuevo en Siigo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente en Siigo' }))
    expect(screen.getByText('Escribe el número de cédula.')).toBeTruthy()
    expect(screen.getByText('Escribe la dirección. Ej: Cra 18 # 79A - 42')).toBeTruthy()
    expect(crearClienteSiigo).not.toHaveBeenCalled()
    cleanup()

    crearClienteSiigo.mockResolvedValue({
      yaExistia: false,
      cliente: { identificacion: '1094123456', nombre: 'Ana María Gómez', tipoDoc: 'CC', numDoc: '1094123456', celular: '3001234567', correo: '' },
    })
    abrirFormulario()
    // Quindío › Armenia, de la configuración.
    expect((screen.getByLabelText('Departamento') as HTMLSelectElement).value).toBe('63')
    expect((screen.getByLabelText('Ciudad o municipio') as HTMLSelectElement).value).toBe('63001')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente en Siigo' }))

    await waitFor(() => expect(screen.getByText('Creado en Siigo.')).toBeTruthy())
    expect(crearClienteSiigo).toHaveBeenCalledWith(expect.objectContaining({
      tipoDoc: 'CC', numDoc: '1094123456', nombres: 'Ana María', apellidos: 'Gómez', direccion: 'Cra 18 # 79A - 42',
      departamento: '63', ciudad: '63001', celular: '3001234567', responsabilidad: 'R-99-PN', responsableIva: false,
    }))
    expect(agregarCliente).toHaveBeenCalled()
    expect((screen.getByLabelText('Nombre del cliente') as HTMLInputElement).value).toBe('Ana María Gómez')
    expect((document.getElementById('numdoc') as HTMLInputElement).value).toBe('1094123456')
  })

  it('si Siigo falla, avisa y deja seguir con el cliente solo en el lote', async () => {
    crearClienteSiigo.mockRejectedValue(new Error('Siigo no respondió a tiempo.'))
    abrirFormulario()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente en Siigo' }))
    await waitFor(() => expect(screen.getByText(/Siigo no respondió a tiempo/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Seguir sin crearlo en Siigo' }))
    expect((screen.getByLabelText('Nombre del cliente') as HTMLInputElement).value).toBe('Ana María Gómez')
    expect(screen.getByText(/se crea allá al enviar la cotización/)).toBeTruthy()
  })
})

describe('clienteNuevoDesde', () => {
  it('reparte lo escrito en el buscador: celular, documento o nombre', () => {
    expect(clienteNuevoDesde('300 123 4567')).toMatchObject({ celular: '3001234567', numDoc: '', nombres: '' })
    expect(clienteNuevoDesde('1.094.123.456')).toMatchObject({ celular: '', numDoc: '1094123456' })
    expect(clienteNuevoDesde('Ana María Gómez Ruiz')).toMatchObject({ nombres: 'Ana María', apellidos: 'Gómez Ruiz' })
    expect(clienteNuevoDesde('Ana', '05', '63001')).toMatchObject({ nombres: 'Ana', departamento: '05', ciudad: '' })
  })
})
