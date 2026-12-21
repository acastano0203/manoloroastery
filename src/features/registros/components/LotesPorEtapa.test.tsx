// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Registro } from '../types'
import { EtapaPanel } from './detalle/EtapaPanel'
import { LotesPorEtapa } from './LotesPorEtapa'

const ctx = { registros: [] as Registro[], avanzar: vi.fn(async () => {}), regresar: vi.fn(async () => {}), enviar: vi.fn(async () => {}), eliminar: vi.fn(async () => {}) }
vi.mock('../hooks/useRegistros', () => ({ useRegistros: () => ctx }))
// Permisos del rol en cada prueba (por defecto, todos).
const permisos = { todos: true, lista: [] as string[] }
vi.mock('../../admin/hooks/usePermisos', () => ({ usePermisos: () => ({ puede: (p: string) => permisos.todos || permisos.lista.includes(p) }) }))
// Bolsas y drips de Siigo (la lista desplegable del empaque).
const BOLSAS_SIIGO = [
  { codigo: 'ME05', nombre: 'BOLSA 340GR CON VALVULA', precio: 1500, disponible: 120 },
  { codigo: 'ME16', nombre: 'BOLSA DRIPBAG', precio: 2500, disponible: 8 },
  { codigo: 'PT01', nombre: 'CAFE TOSTADO CASA 500G', precio: 30000, disponible: 10 },
]
vi.mock('../../configuracion/hooks/useBolsasSiigo', () => ({
  useBolsasSiigo: () => ({ productos: BOLSAS_SIIGO, error: null, cargando: false, actualizar: vi.fn() }),
}))
const elegir = (ventana: HTMLElement, codigo: string, lista = 'Agregar bolsa o drip de Siigo') => {
  const campo = within(ventana).getByLabelText(lista)
  fireEvent.change(campo, { target: { value: codigo } })
  fireEvent.click(within(within(ventana).getByRole('listbox')).getByRole('option'))
}

let n = 0
const lote = (p: Partial<Registro>): Registro => ({
  id: `id-${++n}`, codigo: `L-${String(n).padStart(4, '0')}`, clienteId: 'c', fecha: '2026-10-06', cliente: `Cliente ${n}`,
  celular: '3001234567', factura: false, tipoDoc: 'CC', numDoc: '', correo: '', pago: null, proceso: 'Pergamino',
  kilos: 10, humedad: null, densidad: null, gramos: 5000, n340: 0, n500: 0, n2500: 0, nDrip: 0, bolsasCliente: false, gramosTostado: null, estado: 'Pendiente', etapa: 'Recibido', llegada: 'Pergamino',
  precios: { lb: 3000, p340: 1500, p500: 1800, p2500: 4000, pDrip: 2500 }, entregadoAt: null, reabiertoAt: null, siigoFactura: null, siigoVenta: null, siigoError: null, tarifasIva: null, tipoFactura: null, moneda: 'COP', tasaCambio: null, almacenamiento: null, descripciones: {}, fechasEtapas: {}, presentacion: null, molienda: null, gramosSobrante: null, gramosSobranteTrilla: null, ...p,
})

const dibujar = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)
const columna = (titulo: RegExp) => screen.getByRole('heading', { name: titulo }).closest('li') as HTMLElement

afterEach(() => { cleanup(); vi.clearAllMocks(); permisos.todos = true; permisos.lista = [] })

describe('Tablero de lotes por etapa', () => {
  it('pone cada lote en la columna de su etapa y deja el historial aparte', () => {
    ctx.registros = [
      lote({ cliente: 'Ana', etapa: 'Recibido' }),
      lote({ cliente: 'Beto', etapa: 'Recibido', llegada: 'Verde' }),
      lote({ cliente: 'Caro', etapa: 'Tostado' }),
      lote({ cliente: 'Dani', etapa: 'Entregado', estado: 'Pendiente' }),
      lote({ cliente: 'Eva', etapa: 'Entregado', estado: 'Enviado' }),
    ]
    dibujar(<LotesPorEtapa />)
    expect(within(columna(/^Recibido/)).getAllByText(/Ana|Beto/)).toHaveLength(2)
    expect(within(columna(/^Trillado/)).getByText('Ninguno')).toBeTruthy()
    expect(within(columna(/^Tostado/)).getByText('Caro')).toBeTruthy()
    expect(within(columna(/^Entregado/)).getByText('Dani')).toBeTruthy()
    expect(screen.queryByText('Eva')).toBeNull()
  })

  it('el botón dice el siguiente paso; el café verde va directo a tostar', () => {
    ctx.registros = [lote({ cliente: 'Ana', gramos: null }), lote({ cliente: 'Beto', llegada: 'Verde', gramos: null })]
    dibujar(<LotesPorEtapa />)
    const [beto, ana] = within(columna(/^Recibido/)).getAllByRole('button', { name: /Tostar|Trillar/ })
    // La lista muestra primero los más antiguos (el arreglo viene del más nuevo al más viejo).
    expect(beto.textContent).toBe('Tostar')
    expect(ana.textContent).toBe('Trillar')
  })

  it('ordena cada etapa por llegada: el primero que llegó está en turno', () => {
    // Caro se creó antes, pero llegó a Tostado después que Beto.
    // La lista viene del más nuevo al más viejo: Beto es más nuevo que Caro.
    ctx.registros = [
      lote({ cliente: 'Beto', etapa: 'Tostado', fechasEtapas: { Tostado: '2026-10-27T09:00:00Z' } }),
      lote({ cliente: 'Caro', etapa: 'Tostado', fechasEtapas: { Tostado: '2026-10-27T11:30:00Z' } }),
    ]
    dibujar(<LotesPorEtapa />)
    const tostado = within(columna(/^Tostado/))
    const [primero, segundo] = tostado.getAllByRole('link', { name: /Beto|Caro/ })
    expect(primero.textContent).toMatch(/^Beto.*En turno/)
    expect(segundo.textContent).toMatch(/^Caro.*Turno 2/)
    expect(tostado.getAllByText(/^Llegó /)).toHaveLength(2)
  })

  it('un lote recibido no muestra peso en almendra', () => {
    ctx.registros = [lote({ cliente: 'Ana', gramos: null })]
    dibujar(<LotesPorEtapa />)
    expect(screen.queryByText(/en almendra/)).toBeNull()
  })

  it('pasos sin datos que anotar avanzan directo', () => {
    const r = lote({ etapa: 'Recibido', gramos: null })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Trillar' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, undefined)
  })

  it('al entregar pregunta si requiere almacenamiento; si no, avanza sin él', () => {
    const r = lote({ etapa: 'Empacado', gramosTostado: 4200 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Entregar' }))
    const ventana = screen.getByRole('dialog', { name: 'Entregar' })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(within(ventana).getByText('Indica si el café queda almacenado.')).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'No' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({ almacenamiento: null, bolsas: [] }))
  })

  it('al entregar se puede agregar café tostado (5 %) y bolsas (19 %) de Siigo', () => {
    const r = lote({ etapa: 'Empacado', gramosTostado: 4200 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Entregar' }))
    const ventana = screen.getByRole('dialog', { name: 'Entregar' })
    elegir(ventana, 'casa 500 g', 'Agregar café tostado de Siigo')
    elegir(ventana, 'ME05')
    fireEvent.click(within(ventana).getByRole('button', { name: 'No' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({
      almacenamiento: null,
      bolsas: [
        { codigo: 'PT01', nombre: 'CAFE TOSTADO CASA 500G', cantidad: 1, precio: 30000, tipo: 'cafe_tostado' },
        { codigo: 'ME05', nombre: 'BOLSA 340GR CON VALVULA', cantidad: 1, precio: 1500, tipo: 'empaque' },
      ],
    }))
  })

  it('con almacenamiento pide días (máx. 10), cantidad, marcado y foto', () => {
    const r = lote({ etapa: 'Empacado', gramosTostado: 4200 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Entregar' }))
    const ventana = screen.getByRole('dialog', { name: 'Entregar' })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Sí' }))
    fireEvent.change(within(ventana).getByLabelText('Cantidad a almacenar'), { target: { value: '5' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(within(ventana).getByText(/No puede ser más de lo tostado/)).toBeTruthy()
    expect(within(ventana).getByText('Describe cómo va marcado el café.')).toBeTruthy()
    expect(within(ventana).getByText('Toma o elige una foto como evidencia.')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()

    const mas = within(ventana).getByRole('button', { name: 'Un día más' })
    for (let i = 0; i < 12; i++) fireEvent.click(mas)
    expect(within(ventana).getByText('10 días')).toBeTruthy()
    expect((mas as HTMLButtonElement).disabled).toBe(true)

    const foto = new File(['x'], 'bolsas.jpg', { type: 'image/jpeg' })
    fireEvent.change(within(ventana).getByLabelText('Cantidad a almacenar'), { target: { value: '3' } })
    fireEvent.change(within(ventana).getByLabelText('Cómo va marcado'), { target: { value: 'Bolsa kraft, nombre y fecha' } })
    fireEvent.change(within(ventana).getByLabelText('Foto de evidencia'), { target: { files: [foto] } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({ almacenamiento: { dias: 10, gramos: 3000, unidad: 'kg', marcado: 'Bolsa kraft, nombre y fecha', foto } }))
  })

  it('la cantidad almacenada se anota en kilos', () => {
    const r = lote({ etapa: 'Empacado', gramosTostado: 4200 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Entregar' }))
    const ventana = screen.getByRole('dialog', { name: 'Entregar' })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Sí' }))
    const cantidad = within(ventana).getByLabelText('Cantidad a almacenar') as HTMLInputElement
    expect(cantidad.value).toBe('4,2') // arranca con el peso tostado
    expect(within(ventana).queryByRole('button', { name: 'Gramos' })).toBeNull()
    fireEvent.change(cantidad, { target: { value: '4,5' } })
    fireEvent.change(within(ventana).getByLabelText('Cómo va marcado'), { target: { value: 'Bolsa roja' } })
    fireEvent.change(within(ventana).getByLabelText('Foto de evidencia'), { target: { files: [new File(['x'], 'f.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(within(ventana).getByText('No puede ser más de lo tostado (4,2 kg).')).toBeTruthy()
    fireEvent.change(cantidad, { target: { value: '3,75' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Entregado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({ almacenamiento: expect.objectContaining({ gramos: 3750, unidad: 'kg' }) }))
  })

  it('al tostar pide el café a tostar antes de avanzar', () => {
    const r = lote({ etapa: 'Trillado', gramos: null, kilos: 10 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Tostar' }))
    const ventana = screen.getByRole('dialog', { name: 'Tostar' })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Tostado' }))
    expect(within(ventana).getByText('Escribe el peso en almendra.')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()

    fireEvent.change(within(ventana).getByLabelText('Peso en almendra (café verde)'), { target: { value: '3,5' } })
    expect(within(ventana).getByText('7,00 lb')).toBeTruthy()
    // 10 kg recibidos → 3,5 kg en almendra
    expect(within(ventana).getByText('65,0 %')).toBeTruthy()
    // Merma alta: avisa, pero deja seguir
    expect(within(ventana).getByText(/supera el 20 %/)).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Tostado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, { gramos: 3500, gramosSobranteTrilla: null })
  })

  it('al tostar se anota el sobrante de la trilla: cuenta para la merma, no para el cobro', () => {
    const r = lote({ etapa: 'Trillado', gramos: null, kilos: 10 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Tostar' }))
    const ventana = screen.getByRole('dialog', { name: 'Tostar' })
    fireEvent.change(within(ventana).getByLabelText('Peso en almendra (café verde)'), { target: { value: '7,5' } })
    fireEvent.change(within(ventana).getByLabelText(/Sobrante de trilla/), { target: { value: '500' } })
    // Se cobra lo que se tuesta (7,5 kg = 15 lb); la merma sale de 7,5 kg + 500 g de 10 kg.
    expect(within(ventana).getByText('15,00 lb')).toBeTruthy()
    expect(within(ventana).getByText('20,0 %')).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Tostado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, { gramos: 7500, gramosSobranteTrilla: 500 })
  })

  it('el sobrante de la trilla no se pide si el café llegó en verde', () => {
    const r = lote({ etapa: 'Recibido', gramos: null, kilos: 10, llegada: 'Verde' })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Tostar' }))
    const ventana = screen.getByRole('dialog', { name: 'Tostar' })
    expect(within(ventana).queryByLabelText(/Sobrante de trilla/)).toBeNull()
  })

  it('al pasar de etapa se puede anotar la descripción, sin perder las de antes', () => {
    const r = lote({ etapa: 'Trillado', gramos: null, kilos: 10, descripciones: { Trillado: 'Salió parejo' } })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Tostar' }))
    const ventana = screen.getByRole('dialog', { name: 'Tostar' })
    fireEvent.change(within(ventana).getByLabelText('Peso en almendra (café verde)'), { target: { value: '8' } })
    fireEvent.change(within(ventana).getByLabelText(/Descripción de la tostión/), { target: { value: 'Tueste medio' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Tostado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r,
      { gramos: 8000, gramosSobranteTrilla: null, descripciones: { Trillado: 'Salió parejo', Tostado: 'Tueste medio' } })
  })

  it('al empacar pide el peso tostado, bolsas y drips antes de avanzar', () => {
    const r = lote({ etapa: 'Tostado', gramos: 5000 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const ventana = screen.getByRole('dialog', { name: 'Empacar' })
    expect(within(ventana).getByText('Sin bolsas')).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Cambiar' }))
    elegir(ventana, 'ME05')
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar bolsa 340gr con valvula' }))
    elegir(ventana, 'ME16')
    // Se ve cuántas hay en Siigo (8 drips: por agotarse).
    expect(within(ventana).getByText(/Quedan 8 en Siigo/)).toBeTruthy()

    // Sin el peso tostado no avanza
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(within(ventana).getByText('Pesa el café tostado y escribe los kilos.')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()

    fireEvent.change(within(ventana).getByLabelText('Peso del café tostado'), { target: { value: '4,2' } })
    expect(within(ventana).getByText('16,0 %')).toBeTruthy()
    // Tampoco sin preguntar si va en grano o molido; molido pide la molienda
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(within(ventana).getByText('Agrega cuántos kilos van molidos y cuántos en grano.')).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Molido' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,2 kg) molido' }))
    expect(within(ventana).getByText('Elige la molienda.')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Medio' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,2 kg) molido' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r,
      { n340: 0, n500: 0, n2500: 0, nDrip: 0, bolsasCliente: false, gramosTostado: 4200, gramosSobrante: null, presentacion: 'Molido', molienda: 'Medio',
        bolsas: [
          { codigo: 'ME05', nombre: 'BOLSA 340GR CON VALVULA', cantidad: 2, precio: 1500, tipo: 'empaque' },
          { codigo: 'ME16', nombre: 'BOLSA DRIPBAG', cantidad: 1, precio: 2500, tipo: 'empaque' },
        ] })
  })

  it('al empacar se agregan los kilos molidos y luego los que van en grano, hasta completar el total', () => {
    const r = lote({ etapa: 'Tostado', gramos: 14000 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const v = within(screen.getByRole('dialog', { name: 'Empacar' }))
    const escribir = (n: string | RegExp, value: string) => fireEvent.change(v.getByLabelText(n), { target: { value } })
    const tocar = (name: string) => fireEvent.click(v.getByRole('button', { name }))
    const agregado = () => within(v.getByRole('list', { name: 'Agregado' })).getAllByRole('listitem').map((x) => `${x.querySelector('span')!.textContent} ${x.querySelector('input')!.value}`)
    escribir('Peso del café tostado', '12,2')
    escribir(/Sobrante/, '200')
    tocar('Molido')
    escribir('Kilos molidos', '8')
    tocar('Agregar')
    expect(v.getByText('Elige la molienda.')).toBeTruthy()
    tocar('Medio')
    // Escrito pero sin agregar: no se pierde en silencio.
    tocar('Pasar a Empacado')
    expect(v.getByText(/Toca «Agregar»/)).toBeTruthy()
    tocar('Agregar')
    expect(agregado()).toEqual(['Molido · Medio 8'])
    expect(v.getByText('8 de 12 kg · faltan 4 kg')).toBeTruthy()
    tocar('Pasar a Empacado')
    expect(v.getByText(/Falta agregar 4 kg/)).toBeTruthy()
    // Queda listo para el otro, y no deja pasarse del total.
    escribir('Kilos en grano', '5')
    tocar('Agregar')
    expect(v.getByText('Solo faltan 4 kg por agregar.')).toBeTruthy()
    escribir('Kilos en grano', '4')
    tocar('Agregar')
    expect(agregado()).toEqual(['Molido · Medio 8', 'En grano 4'])
    expect(v.getByText('12 de 12 kg: está completo')).toBeTruthy()
    // Los kilos agregados se corrigen en la misma línea.
    escribir('Editar kilos molidos', '9')
    expect(v.getByText('13 de 12 kg · sobran 1 kg')).toBeTruthy()
    tocar('Pasar a Empacado')
    expect(v.getByText(/Agregaste 13 kg y lo empacado son 12 kg/)).toBeTruthy()
    escribir('Editar kilos en grano', '')
    fireEvent.blur(v.getByLabelText('Editar kilos en grano'))
    expect(agregado()[1]).toBe('En grano 4')
    escribir('Editar kilos en grano', '3')
    expect(v.getByText('12 de 12 kg: está completo')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()
    tocar('Pasar a Empacado')
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({
      gramosTostado: 12200, gramosSobrante: 200, presentacion: 'Molido', molienda: 'Medio', gramosMolido: 9000,
    }))
  })

  it('un lote que se empaca otra vez trae lo agregado y se puede cambiar', () => {
    const r = lote({ etapa: 'Tostado', gramos: 12000, gramosTostado: 10000, presentacion: 'Molido', molienda: 'Medio', gramosMolido: 4000 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const v = within(screen.getByRole('dialog', { name: 'Empacar' }))
    expect(v.getByText('10 de 10 kg: está completo')).toBeTruthy()
    fireEvent.click(v.getByRole('button', { name: 'Quitar molido' }))
    fireEvent.click(v.getByRole('button', { name: 'En grano' }))
    fireEvent.click(v.getByRole('button', { name: 'Agregar los 4 kg que faltan en grano' }))
    fireEvent.click(v.getByRole('button', { name: 'Pasar a Empacado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({ presentacion: 'Grano', molienda: null, gramosMolido: null }))
  })

  it('sin bolsa: quita las bolsas y se pueden agregar drips de Siigo', () => {
    const r = lote({ etapa: 'Tostado', gramos: 5000, n340: 3 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const ventana = screen.getByRole('dialog', { name: 'Empacar' })
    expect(within(ventana).getByText('3 × 340 g')).toBeTruthy()
    expect(within(ventana).queryByRole('checkbox', { name: /Sin bolsa/ })).toBeNull()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Cambiar' }))
    fireEvent.click(within(ventana).getByRole('checkbox', { name: /Sin bolsa/ }))
    expect(within(ventana).queryByRole('button', { name: 'Agregar bolsa 340 g' })).toBeNull()
    elegir(ventana, 'ME16')
    fireEvent.change(within(ventana).getByLabelText('Peso del café tostado'), { target: { value: '4,2' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'En grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,2 kg) en grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r,
      { n340: 0, n500: 0, n2500: 0, nDrip: 0, bolsasCliente: true, gramosTostado: 4200, gramosSobrante: null, presentacion: 'Grano', molienda: null,
        bolsas: [{ codigo: 'ME16', nombre: 'BOLSA DRIPBAG', cantidad: 1, precio: 2500, tipo: 'empaque' }] })
  })

  it('al empacar trae las bolsas anotadas al recibir y las conserva si no se cambian', () => {
    const r = lote({ etapa: 'Tostado', gramos: 5000, n500: 2, nDrip: 4 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const ventana = screen.getByRole('dialog', { name: 'Empacar' })
    expect(within(ventana).getByText('2 × 500 g · 4 × drip')).toBeTruthy()
    fireEvent.change(within(ventana).getByLabelText('Peso del café tostado'), { target: { value: '4,2' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'En grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,2 kg) en grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r,
      { n340: 0, n500: 2, n2500: 0, nDrip: 4, bolsas: [], bolsasCliente: false, gramosTostado: 4200, gramosSobrante: null, presentacion: 'Grano', molienda: null })
  })

  it('el café tostado no puede pesar más que la almendra', () => {
    ctx.registros = [lote({ etapa: 'Tostado', gramos: 5000 })]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const ventana = screen.getByRole('dialog', { name: 'Empacar' })
    fireEvent.change(within(ventana).getByLabelText('Peso del café tostado'), { target: { value: '6' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(within(ventana).getByText(/No puede pesar más que el café en almendra/)).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()
  })

  it('al empacar anota el sobrante en gramos, sin pasar del café tostado', () => {
    const r = lote({ etapa: 'Tostado', gramos: 5000, n340: 12 })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    const ventana = screen.getByRole('dialog', { name: 'Empacar' })
    fireEvent.change(within(ventana).getByLabelText('Peso del café tostado'), { target: { value: '4,2' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'En grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,2 kg) en grano' }))
    const sobrante = within(ventana).getByLabelText(/Sobrante sin empacar/)
    fireEvent.change(sobrante, { target: { value: '5000' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(within(ventana).getByText('No puede ser más que el café tostado (4,2 kg).')).toBeTruthy()
    expect(ctx.avanzar).not.toHaveBeenCalled()

    fireEvent.change(sobrante, { target: { value: '120' } })
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    // Lo agregado ya no cuadra con lo empacado: se quita y se agrega otra vez.
    expect(within(ventana).getByText(/Agregaste 4,2 kg y lo empacado son 4,08 kg/)).toBeTruthy()
    fireEvent.click(within(ventana).getByRole('button', { name: 'Quitar en grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Agregar todo (4,08 kg) en grano' }))
    fireEvent.click(within(ventana).getByRole('button', { name: 'Pasar a Empacado' }))
    expect(ctx.avanzar).toHaveBeenCalledWith(r, expect.objectContaining({ n340: 12, gramosTostado: 4200, gramosSobrante: 120 }))
  })

  it('cancelar cierra la ventana sin avanzar', () => {
    ctx.registros = [lote({ etapa: 'Tostado' })]
    dibujar(<LotesPorEtapa />)
    fireEvent.click(screen.getByRole('button', { name: 'Empacar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(ctx.avanzar).not.toHaveBeenCalled()
  })

  it('un rol sin "Tablero" ve los lotes pero no los mueve', () => {
    permisos.todos = false
    permisos.lista = ['historial']
    ctx.registros = [lote({ etapa: 'Recibido', gramos: null }), lote({ etapa: 'Entregado', estado: 'Pendiente' })]
    dibujar(<LotesPorEtapa />)
    expect(screen.queryByRole('button', { name: 'Trillar' })).toBeNull()
    expect((screen.getByRole('button', { name: /Enviar/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('se puede eliminar un lote en cualquier etapa, confirmando', () => {
    ctx.registros = [lote({ codigo: 'A-1', etapa: 'Tostado' }), lote({ codigo: 'A-2', etapa: 'Entregado', estado: 'Error' })]
    dibujar(<LotesPorEtapa />)
    expect(screen.getByRole('button', { name: 'Eliminar A-1' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar A-2' }))
    expect(ctx.eliminar).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, eliminar' }))
    expect(ctx.eliminar).toHaveBeenCalledWith(ctx.registros[1])
  })

  it('sin permiso de crear lotes no aparece Eliminar', () => {
    permisos.todos = false; permisos.lista = ['tablero']
    ctx.registros = [lote({ etapa: 'Tostado' })]
    dibujar(<LotesPorEtapa />)
    expect(screen.queryByRole('button', { name: /^Eliminar/ })).toBeNull()
  })

  it('un entregado sin enviar muestra Enviar, no el siguiente paso', () => {
    const r = lote({ etapa: 'Entregado', estado: 'Error' })
    ctx.registros = [r]
    dibujar(<LotesPorEtapa />)
    expect(screen.queryByRole('button', { name: 'Entregar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Reenviar/ }))
    expect(ctx.enviar).toHaveBeenCalledWith(r.id)
  })
})

describe('Panel de etapa en el detalle', () => {
  it('muestra las 5 etapas y permite volver a la anterior', () => {
    const r = lote({ etapa: 'Tostado' })
    dibujar(<EtapaPanel r={r} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Tostado')
    fireEvent.click(screen.getByRole('button', { name: /Volver a Trillado/ }))
    expect(ctx.regresar).toHaveBeenCalledWith(r)
  })

  it('café verde: 4 etapas, sin trilla', () => {
    dibujar(<EtapaPanel r={lote({ llegada: 'Verde' })} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText(/no pasa por trilla/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Siguiente paso · Tostar/ })).toBeTruthy()
  })

  it('entregado: sin "Siguiente paso"', () => {
    dibujar(<EtapaPanel r={lote({ etapa: 'Entregado' })} />)
    expect(screen.queryByRole('button', { name: /Siguiente paso/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Volver a Empacado/ })).toBeTruthy()
  })
})
