import { describe, expect, it } from 'vitest'
import {
  ajustesDeConfig, armarCliente, armarClienteNuevo, armarCotizacion, clienteDeSiigoNuevo, clientesDeSiigo, erroresClienteNuevo, desglosarIva, digitoVerificacion, hoyColombia, identificacion,
  ivasDeTarifa, leerTarifas, librasDelLote, llaveIdempotencia, numeroTxt, partirNombre, productosParaBolsas, situacionFactura,
  type AjustesSiigo, type ClienteNuevo, type ImpuestosSiigo, type LoteVenta,
} from '../../../supabase/functions/_shared/siigoVenta'

const ajustes: AjustesSiigo & { documentoId: number; vendedorId: number; impuestos: ImpuestosSiigo } = {
  ...ajustesDeConfig(null),
  documentoId: 9042, vendedorId: 233, impuestos: { 19: 13156, 5: 13157 },
  direccion: 'Calle 1 # 2-3', departamento: '05', ciudad: '05001',
}

const lote = (p: Partial<LoteVenta> = {}): LoteVenta => ({
  id: '0b6f1c2e-1111-4222-8333-944445555666', codigo: 'L-0013', proceso: 'Pergamino', factura: true, num_doc: '900.123.456-7',
  cliente: 'Ana María Pérez Gómez', celular: '3001234567', correo: 'ana@correo.co', tipo_doc: 'CC',
  pago: 'Efectivo', etapa: 'Entregado', gramos: 16000, gramos_tostado: 13000, precio_lb: 3000,
  bolsas: [
    { codigo: 'ME05', nombre: 'BOLSA 340GR CON VALVULA 4 P', cantidad: 2, precio: 1500 },
    { codigo: 'ME16', nombre: 'BOLSA DRIPBAG', cantidad: 5, precio: 2500 },
  ],
  n340: 0, n500: 0, n2500: 0, n_drip: 0, bolsas_cliente: false, reabierto_at: null,
  tipo_factura: null, moneda: 'COP', tasa_cambio: null, tarifas_iva: null, ...p,
})

describe('armarCotizacion', () => {
  it('torrefacción por libras y cada bolsa, con su IVA; el precio va sin IVA y Siigo lo suma', () => {
    const v = armarCotizacion(lote(), ajustes, '2026-11-11')
    expect(v.cotizacion.items).toEqual([
      {
        code: 'STORRE', quantity: 26, price: 2521.008403, taxes: [{ id: 13156 }],
        description: 'Torrefacción lote L-0013 · Pergamino · 26 lb · Pago: Efectivo',
      },
      { code: 'ME05', description: 'BOLSA 340GR CON VALVULA 4 P', quantity: 2, price: 1260.504202, taxes: [{ id: 13156 }] },
      { code: 'ME16', description: 'BOLSA DRIPBAG', quantity: 5, price: 2100.840336, taxes: [{ id: 13156 }] },
    ])
    // El total es el de la app (los precios traen el IVA incluido).
    expect(v.total).toBe(26 * 3000 + 3000 + 12500)
    expect(v.totalUsd).toBeNull()
    // Con el IVA que suma Siigo, cada línea vuelve al precio de la app (±1 peso por redondeo).
    for (const [i, precio] of [[0, 3000], [1, 1500], [2, 2500]] as const) {
      expect(Math.abs(v.cotizacion.items[i].price * 1.19 - precio)).toBeLessThan(0.01)
    }
    expect(v.cotizacion.document).toEqual({ id: 9042 })
    expect(v.cotizacion.seller).toBe(233)
    expect(v.cotizacion.customer).toEqual({ identification: '900123456', branch_office: 0 })
    expect(v.cotizacion.date).toBe('2026-11-11')
    // Solo los campos que acepta POST /v1/quotations. En pesos no va la moneda.
    expect(Object.keys(v.cotizacion).sort()).toEqual(['customer', 'date', 'document', 'items', 'seller'])
  })

  it('las tres tarifas: torrefacción y bolsa al 19 %, bolsa de café tostado al 5 %', () => {
    const v = armarCotizacion(lote({
      bolsas: [
        { codigo: 'ME05', nombre: 'BOLSA 340GR', cantidad: 2, precio: 1500, tipo: 'empaque' },
        { codigo: 'CT340', nombre: 'CAFÉ TOSTADO 340 G', cantidad: 3, precio: 21000, tipo: 'cafe_tostado' },
      ],
    }), ajustes)
    expect(v.cotizacion.items.map((i) => [i.code, i.taxes[0].id, i.price])).toEqual([
      ['STORRE', 13156, 2521.008403], ['ME05', 13156, 1260.504202], ['CT340', 13157, 20000],
    ])
    expect(v.tarifas).toEqual({ torrefaccion: 19, empaque: 19, cafe_tostado: 5 })
  })

  it('el tipo de factura ya no se pide; si un lote lo alcanzó a guardar, va en la descripción', () => {
    expect(armarCotizacion(lote({ tipo_factura: 'FV-1' }), ajustes).cotizacion.items[0].description)
      .toContain('Facturar FV-1 (Factura de venta no electrónica)')
  })

  it('en dólares: moneda USD con la tasa, precios en USD y el aviso para la contadora', () => {
    const v = armarCotizacion(lote({ moneda: 'USD', tasa_cambio: 4000, pago: 'Bancolombia' }), ajustes)
    expect(v.cotizacion.currency).toEqual({ code: 'USD', exchange_rate: 4000 })
    // 3000 COP ÷ 4000 = 0,75 USD con IVA → 0,630252 sin IVA.
    expect(v.cotizacion.items[0].price).toBe(0.630252)
    expect(v.total).toBe(93500)
    expect(v.totalUsd).toBe(23.38)
    expect(v.cotizacion.items[0].description).toMatch(/^FACTURAR EN USD · Tasa 4\.000,00 · Total USD 23,38 · Torrefacción lote L-0013/)
    expect(v.cotizacion.items[0].description).toContain('Pago: Bancolombia')
  })

  it('usa las tarifas guardadas en el lote; si no tiene (lotes de antes), las de la configuración', () => {
    const conLote = armarCotizacion(lote({ tarifas_iva: { torrefaccion: 5, empaque: 19, cafe_tostado: 5 }, bolsas: [] }), ajustes)
    expect(conLote.cotizacion.items[0].taxes).toEqual([{ id: 13157 }])
    const conConfig = armarCotizacion(lote({ tarifas_iva: null, bolsas: [] }), { ...ajustes, tarifas: { torrefaccion: 19, empaque: 19, cafe_tostado: 5 } })
    expect(conConfig.cotizacion.items[0].taxes).toEqual([{ id: 13156 }])
  })

  it('sin bolsas: solo la torrefacción', () => {
    expect(armarCotizacion(lote({ bolsas: [] }), ajustes).cotizacion.items.map((i) => i.code)).toEqual(['STORRE'])
    expect(armarCotizacion(lote({ bolsas: null }), ajustes).cotizacion.items.map((i) => i.code)).toEqual(['STORRE'])
  })

  it('al reemplazar otra cotización lo dice en la descripción', () => {
    expect(armarCotizacion(lote(), ajustes, '2026-11-11', 'C-1-7').cotizacion.items[0].description).toMatch(/Reemplaza C-1-7$/)
  })

  it('libras a 2 decimales (lo máximo que acepta Siigo)', () => {
    const v = armarCotizacion(lote({ gramos_tostado: 1234, bolsas: [] }), ajustes)
    expect(v.cotizacion.items[0].quantity).toBe(2.47)
    expect(v.total).toBe(7410)
  })

  it('siempre a nombre del cliente con su documento, nunca como consumidor final', () => {
    expect(armarCotizacion(lote({ factura: false, num_doc: '1.020.304.050' }), ajustes).cotizacion.customer.identification).toBe('1020304050')
    expect(() => armarCotizacion(lote({ factura: false, num_doc: '' }), ajustes)).toThrow(/documento del cliente/)
  })

  it('no arma la cotización si falta algo (para no mandarle a Siigo algo que va a rechazar)', () => {
    expect(() => armarCotizacion(lote(), { ...ajustes, tostion: '' })).toThrow(/torrefacción/)
    expect(() => armarCotizacion(lote({ etapa: 'Empacado' }), ajustes)).toThrow(/entregados/)
    expect(() => armarCotizacion(lote({ pago: null }), ajustes)).toThrow(/forma de pago/)
    expect(() => armarCotizacion(lote({ num_doc: '' }), ajustes)).toThrow(/número de documento/)
    expect(() => armarCotizacion(lote({ gramos: null, gramos_tostado: null }), ajustes)).toThrow(/libras/)
    expect(() => armarCotizacion(lote({ moneda: 'USD', tasa_cambio: null }), ajustes)).toThrow(/tasa de cambio/)
    // Solo hacen falta los impuestos de las tarifas que usa el lote (aquí todo es del 19 %).
    expect(() => armarCotizacion(lote(), { ...ajustes, impuestos: { 19: 13156 } })).not.toThrow()
    expect(() => armarCotizacion(lote(), { ...ajustes, impuestos: {} })).toThrow(/IVA 19 %/)
  })

  it('lotes de antes con bolsas por tamaño: pide elegirlas de Siigo', () => {
    expect(() => armarCotizacion(lote({ n340: 2 }), ajustes)).toThrow(/elígelas otra vez de la lista de Siigo/)
    // «Sin bolsa»: las bolsas de antes no cuentan, los drips sí.
    expect(() => armarCotizacion(lote({ n340: 2, bolsas_cliente: true }), ajustes)).not.toThrow()
    expect(() => armarCotizacion(lote({ n_drip: 1, bolsas_cliente: true }), ajustes)).toThrow(/Siigo/)
  })
})

describe('IVA', () => {
  it('saca el IVA de los valores con IVA incluido y lo agrupa por tarifa', () => {
    expect(desglosarIva([
      { valor: 78000, tarifa: 19 }, { valor: 3000, tarifa: 19 }, { valor: 12500, tarifa: 19 }, { valor: 21000, tarifa: 5 }, { valor: 0, tarifa: 5 },
    ])).toEqual({
      tarifas: [
        { tarifa: 19, base: 78571.43, iva: 14928.57, total: 93500 },
        { tarifa: 5, base: 20000, iva: 1000, total: 21000 },
      ],
      subtotal: 98571.43, iva: 15928.57, total: 114500,
    })
    expect(desglosarIva([])).toEqual({ tarifas: [], subtotal: 0, iva: 0, total: 0 })
  })

  it('tarifas: solo 19 o 5; lo que falte o no sirva queda con la de por defecto', () => {
    expect(leerTarifas(null)).toEqual({ torrefaccion: 19, empaque: 19, cafe_tostado: 5 })
    expect(leerTarifas({ torrefaccion: 5, empaque: 8 })).toEqual({ torrefaccion: 5, empaque: 19, cafe_tostado: 5 })
  })

  it('IVA de Siigo por tarifa: solo los activos', () => {
    const lista = [
      { id: 1, name: 'IVA 19%', type: 'IVA', percentage: 19 },
      { id: 2, name: 'IVA 5%', type: 'IVA', percentage: 5 },
      { id: 3, name: 'IVA 19% viejo', type: 'IVA', percentage: 19, active: false },
      { id: 4, name: 'Retefuente 19', type: 'Retefuente', percentage: 19 },
    ]
    expect(ivasDeTarifa(lista, 19).map((t) => t.id)).toEqual([1])
    expect(ivasDeTarifa(lista, 5).map((t) => t.id)).toEqual([2])
  })

  it('números como en Colombia para la descripción', () => {
    expect(numeroTxt(4012.5)).toBe('4.012,50')
    expect(numeroTxt(23.375)).toBe('23,38')
  })
})

describe('productos de Siigo para las bolsas', () => {
  it('solo los activos con inventario, con el precio de la lista 1 y lo disponible, por nombre', () => {
    expect(productosParaBolsas([
      { code: 'STORRE', name: 'TORREFACCIÓN' },
      { code: 'ME16', name: 'BOLSA DRIPBAG', stock_control: true, available_quantity: 40, prices: [{ currency_code: 'COP', price_list: [{ position: 1, value: 2500 }] }] },
      { code: 'ME05', name: 'BOLSA 340GR', stock_control: true, available_quantity: 3, prices: [{ price_list: [{ position: 2, value: 9 }, { position: 1, value: 1500 }] }] },
      { code: 'X', name: 'INACTIVO', stock_control: true, active: false },
      { code: 'ME01', name: 'BOLSA 500GR', stock_control: true },
    ])).toEqual([
      { codigo: 'ME05', nombre: 'BOLSA 340GR', precio: 1500, disponible: 3 },
      { codigo: 'ME01', nombre: 'BOLSA 500GR', precio: 0, disponible: 0 },
      { codigo: 'ME16', nombre: 'BOLSA DRIPBAG', precio: 2500, disponible: 40 },
    ])
  })
})

describe('situacionFactura', () => {
  const f = { id: 'f1', name: 'FV-2-20', total: 119000 }
  const nota = (total: number, otro = {}) => ({ id: 'n', name: 'NC-1-5', total, invoice: { id: 'f1' }, ...otro })
  it('sin notas crédito queda vigente, y las de otra factura no cuentan', () => {
    expect(situacionFactura(f, [nota(119000, { invoice: { id: 'otra' } })])).toEqual({ estado: 'Vigente', saldo: 119000, notas: [] })
  })
  it('una nota por todo el valor (o varias que lo suman) la deja anulada, en 0', () => {
    expect(situacionFactura(f, [nota(119000)])).toEqual({ estado: 'Anulada', saldo: 0, notas: ['NC-1-5'] })
    expect(situacionFactura(f, [nota(100000), nota(18999.8, { name: 'NC-1-6' })])).toEqual({ estado: 'Anulada', saldo: 0, notas: ['NC-1-5', 'NC-1-6'] })
  })
  it('reconoce la nota por el número de la factura si no trae su id', () => {
    expect(situacionFactura(f, [nota(119000, { invoice: { name: 'FV-2-20' } })]).estado).toBe('Anulada')
  })
  it('una nota por una parte dice cuánto queda', () => {
    expect(situacionFactura(f, [nota(19000)])).toEqual({ estado: 'Parcial', saldo: 100000, notas: ['NC-1-5'] })
  })
  it('anulada en Siigo sin nota crédito; una nota que rechazó la DIAN no cuenta', () => {
    expect(situacionFactura({ ...f, annulled: true }, []).estado).toBe('Anulada')
    expect(situacionFactura(f, [nota(119000, { stamp: { status: 'Rejected' } })]).estado).toBe('Vigente')
  })
})

describe('utilidades', () => {
  it('libras como en el cobro: tostado o, si falta, en almendra', () => {
    expect(librasDelLote({ gramos: 16000, gramos_tostado: null })).toBe(32)
    expect(librasDelLote({ gramos: 16000, gramos_tostado: 12999 })).toBe(26)
  })
  it('identificación sin puntos ni dígito de verificación', () => {
    expect(identificacion('900.123.456-7')).toBe('900123456')
    expect(identificacion(' 1 020 304 ')).toBe('1020304')
  })
  it('llave de idempotencia: máximo 30, la misma para el mismo lote y otra al reabrir', () => {
    const k = llaveIdempotencia(lote())
    expect(k).toMatch(/^[a-zA-Z0-9]{1,30}$/)
    expect(llaveIdempotencia(lote())).toBe(k)
    expect(llaveIdempotencia(lote({ reabierto_at: '2026-11-11T15:00:00Z' }))).not.toBe(k)
  })
  it('fecha de hoy en Colombia', () => {
    expect(hoyColombia(new Date('2026-11-12T03:00:00Z'))).toBe('2026-11-11')
  })
  it('lee los ajustes de la configuración: torrefacción STORRE por defecto', () => {
    const vacio = ajustesDeConfig(null)
    expect(vacio.tostion).toBe('STORRE')
    expect(vacio.documentoId).toBeNull()
    expect(vacio.consumidorFinal).toBe('222222222222')
    expect(vacio.crearClientes).toBe(true)
    const a = ajustesDeConfig({ siigo_cotizacion_id: 9042, siigo_vendedor_id: 233, siigo_producto_tostion: ' STORRE2 ' })
    expect(a.documentoId).toBe(9042)
    expect(a.vendedorId).toBe(233)
    expect(a.tostion).toBe('STORRE2')
  })
})

describe('cliente nuevo en Siigo', () => {
  it('persona con CC: nombres y apellidos, celular y correo, dirección de la configuración', () => {
    const c = armarCliente(lote({ num_doc: '1.020.304' }), ajustes)
    expect(c).toMatchObject({
      type: 'Customer', person_type: 'Person', id_type: '13', identification: '1020304',
      name: ['Ana María', 'Pérez Gómez'], fiscal_responsibilities: [{ code: 'R-99-PN' }],
      address: { address: 'Calle 1 # 2-3', city: { country_code: 'Co', state_code: '05', city_code: '05001' } },
      phones: [{ number: '3001234567' }],
      contacts: [{ first_name: 'Ana María', last_name: 'Pérez Gómez', email: 'ana@correo.co' }],
    })
    expect(c.check_digit).toBeUndefined()
  })

  it('empresa con NIT: razón social y dígito de verificación', () => {
    const c = armarCliente(lote({ tipo_doc: 'NIT', cliente: 'Café La Montaña SAS', num_doc: '900.123.456-7' }), ajustes)
    expect(c).toMatchObject({ person_type: 'Company', id_type: '31', identification: '900123456', name: ['Café La Montaña SAS'] })
    expect(c.check_digit).toBe(digitoVerificacion('900123456'))
  })

  it('dígito de verificación de la DIAN', () => {
    expect(digitoVerificacion('900123456')).toBe('8')
    expect(digitoVerificacion('800197268')).toBe('4')
  })

  it('nombre: dos y dos con 4 palabras, si no la primera y el resto', () => {
    expect(partirNombre('Ana María Pérez Gómez')).toEqual(['Ana María', 'Pérez Gómez'])
    expect(partirNombre('Juan Pérez Gómez')).toEqual(['Juan', 'Pérez Gómez'])
    expect(partirNombre('Juan')).toBeNull()
  })

  it('no lo arma si falta la ciudad o el apellido', () => {
    expect(() => armarCliente(lote(), { ...ajustes, ciudad: '' })).toThrow(/ciudad/)
    expect(() => armarCliente(lote({ cliente: 'Juan' }), ajustes)).toThrow(/nombre y apellido/)
  })
})

describe('clientesDeSiigo', () => {
  it('arma nombre, documento, celular y correo; descarta inactivos y repetidos', () => {
    const r = clientesDeSiigo([
      { id_type: { code: '13' }, identification: '1020304050', name: ['Ana María', 'Pérez'], phones: [{ indicative: '57', number: '573001234567' }],
        contacts: [{ email: ' ana@correo.co ' }] },
      { id_type: { code: '31' }, identification: '900123456', check_digit: '7', name: ['Café La Loma S.A.S.'], phones: [{ number: '6044440000' }] },
      { id_type: { code: '13' }, identification: '1020304050', name: ['Repetida'] },
      { id_type: { code: '13' }, identification: '111', name: ['Inactivo'], active: false },
      { id_type: { code: '13' }, identification: '', name: ['Sin documento'] },
    ])
    expect(r).toEqual([
      { identificacion: '1020304050', nombre: 'Ana María Pérez', tipoDoc: 'CC', numDoc: '1020304050', celular: '3001234567', correo: 'ana@correo.co' },
      { identificacion: '900123456', nombre: 'Café La Loma S.A.S.', tipoDoc: 'NIT', numDoc: '900123456-7', celular: '', correo: '' },
    ])
  })

  it('solo deja los terceros tipo cliente: descarta proveedores y «otros»', () => {
    const r = clientesDeSiigo([
      { type: 'Customer', id_type: { code: '13' }, identification: '1', name: ['Cliente'] },
      { type: 'Supplier', id_type: { code: '31' }, identification: '2', name: ['Proveedor'] },
      { type: 'Other', id_type: { code: '13' }, identification: '3', name: ['Otro'] },
    ])
    expect(r.map((c) => c.nombre)).toEqual(['Cliente'])
  })

  it('si Siigo no trae el tipo de documento, la empresa es NIT y la persona CC', () => {
    const r = clientesDeSiigo([
      { person_type: 'Company', id_type: {}, identification: '900123456', check_digit: '7', name: ['Café S.A.S.'] },
      { person_type: 'Person', identification: '1020304050', name: ['Ana'] },
    ])
    expect(r.map((c) => [c.tipoDoc, c.numDoc])).toEqual([['CC', '1020304050'], ['NIT', '900123456-7']])
  })
})

describe('cliente nuevo para Siigo (POST /v1/customers)', () => {
  const persona: ClienteNuevo = {
    tipoDoc: 'CC', numDoc: '1.094.123.456', nombres: 'Ana María', apellidos: 'Gómez Ruiz', razonSocial: '',
    direccion: 'Cra 18 # 79A - 42', departamento: '63', ciudad: '63001', celular: '300 123 4567', correo: 'ana@correo.co',
    responsableIva: false, responsabilidad: 'R-99-PN',
  }

  it('arma la persona con nombres y apellidos aparte, dirección, ciudad, celular y contacto', () => {
    expect(erroresClienteNuevo(persona)).toEqual({})
    const c = armarClienteNuevo(persona)
    expect(c).toMatchObject({
      type: 'Customer', person_type: 'Person', id_type: '13', identification: '1094123456', name: ['Ana María', 'Gómez Ruiz'],
      vat_responsible: false, fiscal_responsibilities: [{ code: 'R-99-PN' }],
      address: { address: 'Cra 18 # 79A - 42', city: { country_code: 'Co', state_code: '63', city_code: '63001' } },
      phones: [{ indicative: '57', number: '3001234567' }],
      contacts: [{ first_name: 'Ana María', last_name: 'Gómez Ruiz', email: 'ana@correo.co' }],
    })
    expect(c.check_digit).toBeUndefined()
  })

  it('la empresa va con razón social, NIT y el dígito de verificación calculado; sin correo no lleva contacto', () => {
    const e = { ...persona, tipoDoc: 'NIT' as const, numDoc: '900123456', razonSocial: 'Café Las Brisas S.A.S.', correo: '', responsableIva: true, responsabilidad: 'O-47' as const }
    const c = armarClienteNuevo(e)
    expect(c).toMatchObject({ person_type: 'Company', id_type: '31', identification: '900123456', check_digit: '8', name: ['Café Las Brisas S.A.S.'],
      vat_responsible: true, fiscal_responsibilities: [{ code: 'O-47' }], contacts: [] })
    expect(clienteDeSiigoNuevo(e)).toEqual({ identificacion: '900123456', nombre: 'Café Las Brisas S.A.S.', tipoDoc: 'NIT', numDoc: '900123456-8', celular: '3001234567', correo: '' })
  })

  it('pide lo que Siigo exige y revisa el formato', () => {
    const vacio = { ...persona, numDoc: '', nombres: '', apellidos: '', direccion: '', departamento: '', ciudad: '', celular: '' }
    expect(Object.keys(erroresClienteNuevo(vacio)).sort()).toEqual(['apellidos', 'celular', 'ciudad', 'departamento', 'direccion', 'nombres', 'numDoc'])
    expect(erroresClienteNuevo({ ...persona, ciudad: '05001' }).ciudad).toBe('Elige la ciudad.')
    expect(erroresClienteNuevo({ ...persona, nombres: 'Ana *' }).nombres).toMatch(/caracteres especiales/)
    expect(erroresClienteNuevo({ ...persona, correo: 'ana@' }).correo).toBe('Correo no válido.')
    expect(erroresClienteNuevo({ ...persona, tipoDoc: 'NIT', numDoc: '900123456-3', razonSocial: 'X' }).numDoc).toMatch(/para 900123456 es 8/)
    expect(() => armarClienteNuevo(vacio)).toThrow()
  })
})
