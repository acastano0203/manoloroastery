// Arma la cotización de Siigo a partir de un lote. Sin dependencias: lo usa la Edge Function "siigo"
// y lo prueban los tests de la app (src/features/configuracion/siigoVenta.test.ts).
// Es una cotización, no una factura: la contadora la revisa en Siigo y la pasa a factura con «Facturar».
// La cotización de Siigo no tiene observaciones ni medio de pago: la forma de pago y el aviso de dólares van escritos
// en la descripción de la torrefacción.
// Los precios de la app llevan el IVA incluido. La cotización de Siigo no tiene un campo de «precio con IVA»:
// se le envía el precio sin IVA (hasta 6 decimales) con el impuesto de cada línea, y Siigo suma el IVA.

export type FormaPago = 'Efectivo' | 'Nequi' | 'Bancolombia' | 'Bold' | 'Crédito'
/** FV-1: factura de venta no electrónica. FV-2: factura electrónica de venta. */
export type TipoFactura = 'FV-1' | 'FV-2'
export type Moneda = 'COP' | 'USD'
/** Bolsa (empaque): IVA 19 %. Bolsa de café tostado: IVA 5 %. */
export type TipoBolsa = 'empaque' | 'cafe_tostado'

export const TIPOS_FACTURA: Record<TipoFactura, string> = {
  'FV-1': 'Factura de venta no electrónica',
  'FV-2': 'Factura electrónica de venta',
}

/** Bolsa o drip del lote: un producto de Siigo con la cantidad y el precio (IVA incluido) con que se eligió. */
export interface BolsaLote {
  codigo: string
  nombre: string
  cantidad: number
  precio: number
  /** Sin tipo (lotes de antes): empaque. */
  tipo?: TipoBolsa
}

/** Tarifas de IVA en %, por tipo de línea. */
export interface TarifasIva {
  torrefaccion: number
  empaque: number
  cafe_tostado: number
}

export const TARIFAS_IVA: TarifasIva = { torrefaccion: 19, empaque: 19, cafe_tostado: 5 }
/** Las tarifas que acepta la base (configuracion.iva_*). */
export const TARIFAS_VALIDAS = [19, 5] as const

const tarifaValida = (v: unknown): v is number => TARIFAS_VALIDAS.includes(v as 19 | 5)

/** Tarifas guardadas (de la configuración o del lote), con las de `base` donde falten. */
export function leerTarifas(t: Partial<Record<keyof TarifasIva, unknown>> | null | undefined, base: TarifasIva = TARIFAS_IVA): TarifasIva {
  return {
    torrefaccion: tarifaValida(t?.torrefaccion) ? t.torrefaccion : base.torrefaccion,
    empaque: tarifaValida(t?.empaque) ? t.empaque : base.empaque,
    cafe_tostado: tarifaValida(t?.cafe_tostado) ? t.cafe_tostado : base.cafe_tostado,
  }
}

export const tarifaBolsa = (b: Pick<BolsaLote, 'tipo'>, t: TarifasIva) => (b.tipo === 'cafe_tostado' ? t.cafe_tostado : t.empaque)

export interface IvaPorTarifa {
  tarifa: number
  /** Valor sin IVA. */
  base: number
  iva: number
  /** Valor con IVA (lo que se cobra). */
  total: number
}

export interface DesgloseIva {
  /** Una fila por tarifa, de mayor a menor. */
  tarifas: IvaPorTarifa[]
  subtotal: number
  iva: number
  total: number
}

/** Saca el IVA de valores que ya lo traen incluido (base = valor ÷ (1 + tarifa)) y lo agrupa por tarifa. */
export function desglosarIva(lineas: Array<{ valor: number; tarifa: number }>): DesgloseIva {
  const grupos = new Map<number, number>()
  for (const l of lineas) {
    if (!(l.valor > 0)) continue
    grupos.set(l.tarifa, (grupos.get(l.tarifa) ?? 0) + l.valor)
  }
  const tarifas = [...grupos.entries()].sort((a, b) => b[0] - a[0]).map(([tarifa, valor]) => {
    const total = redondear2(valor)
    const base = redondear2(valor / (1 + tarifa / 100))
    return { tarifa, base, iva: redondear2(total - base), total }
  })
  const suma = (k: 'base' | 'iva' | 'total') => redondear2(tarifas.reduce((s, t) => s + t[k], 0))
  return { tarifas, subtotal: suma('base'), iva: suma('iva'), total: suma('total') }
}

/** Ajustes de Siigo (Configuración › Siigo, en public.configuracion). */
export interface AjustesSiigo {
  /** Comprobante de cotización. null: el único activo en Siigo. */
  documentoId: number | null
  /** Vendedor. null: el único activo en Siigo. */
  vendedorId: number | null
  /** Código del servicio de torrefacción en Siigo (por libra). */
  tostion: string
  /** Ya no se usa: la cotización va siempre a nombre del cliente. Se deja porque sigue en public.configuracion. */
  consumidorFinal: string
  /** Si el cliente no existe en Siigo, se crea con esta dirección y ciudad (la app no las pide). */
  crearClientes: boolean
  direccion: string
  /** Códigos DANE: departamento (2 dígitos) y ciudad (5 dígitos). */
  departamento: string
  ciudad: string
  /** IVA de cada tipo de línea (los precios lo traen incluido). */
  tarifas: TarifasIva
  /** Impuesto de Siigo para el IVA del 19 % y del 5 %. null: el único activo de esa tarifa en Siigo. */
  iva19Id: number | null
  iva5Id: number | null
}

/** Columnas de public.configuracion que usa Siigo. */
export interface FilaAjustesSiigo {
  siigo_producto_tostion: string
  siigo_cotizacion_id: number | null
  siigo_vendedor_id: number | null
  siigo_consumidor_final: string
  siigo_crear_clientes: boolean
  siigo_direccion: string
  siigo_departamento: string
  siigo_ciudad: string
  iva_torrefaccion: number
  iva_empaque: number
  iva_cafe_tostado: number
  siigo_iva19_id: number | null
  siigo_iva5_id: number | null
}

const CONSUMIDOR_FINAL = '222222222222'

/** Lee los ajustes de la fila de configuración. */
export function ajustesDeConfig(f: Partial<FilaAjustesSiigo> | null | undefined): AjustesSiigo {
  const txt = (v: string | null | undefined) => (v ?? '').trim()
  const num = (v: number | null | undefined) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null)
  return {
    documentoId: num(f?.siigo_cotizacion_id),
    vendedorId: num(f?.siigo_vendedor_id),
    tostion: txt(f?.siigo_producto_tostion) || 'STORRE',
    consumidorFinal: txt(f?.siigo_consumidor_final) || CONSUMIDOR_FINAL,
    crearClientes: f?.siigo_crear_clientes ?? true,
    direccion: txt(f?.siigo_direccion),
    departamento: txt(f?.siigo_departamento),
    ciudad: txt(f?.siigo_ciudad),
    tarifas: leerTarifas({ torrefaccion: f?.iva_torrefaccion, empaque: f?.iva_empaque, cafe_tostado: f?.iva_cafe_tostado }),
    iva19Id: num(f?.siigo_iva19_id),
    iva5Id: num(f?.siigo_iva5_id),
  }
}

/** Lo que se necesita del lote (columnas de public.lotes). */
export interface LoteVenta {
  id: string
  codigo: string
  proceso: string
  /** Datos del cliente copiados en el lote. */
  cliente: string
  celular: string
  correo: string
  tipo_doc: 'CC' | 'NIT'
  factura: boolean
  num_doc: string
  pago: FormaPago | null
  etapa: string
  gramos: number | null
  gramos_tostado: number | null
  precio_lb: number
  /** Bolsas y drips de Siigo. */
  bolsas: BolsaLote[] | null
  /** Bolsas de los lotes de antes (sin producto de Siigo). */
  n340: number
  n500: number
  n2500: number
  n_drip: number
  bolsas_cliente: boolean
  reabierto_at: string | null
  /** Ya no se pide en la app (Siigo no lo toma de la cotización). Si un lote lo tiene, va en la descripción. */
  tipo_factura?: TipoFactura | null
  /** COP por defecto. */
  moneda?: Moneda | null
  /** Pesos por dólar (solo en USD). */
  tasa_cambio?: number | null
  /** Tarifas de IVA vigentes al guardar el lote. Vacío en los de antes: se usan las de la configuración. */
  tarifas_iva?: Partial<TarifasIva> | null
}

/** Siigo acepta máximo 2 decimales en la cantidad. */
export const redondear2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
/** Siigo acepta hasta 6 decimales en el precio. */
export const redondear6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6

/** Libras de tostión, como en el cobro de la app: gramos tostados (o en almendra si falta) ÷ 500, a 2 decimales. */
export function librasDelLote(l: Pick<LoteVenta, 'gramos' | 'gramos_tostado'>): number {
  const g = l.gramos_tostado && l.gramos_tostado > 0 ? l.gramos_tostado : l.gramos && l.gramos > 0 ? l.gramos : 0
  return redondear2(g / 500)
}

/** Fecha de hoy en Colombia (yyyy-MM-dd). */
export function hoyColombia(ahora = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10)
}

/** Llave de idempotencia (máx. 30 alfanuméricos): la misma para el mismo lote, otra si se reabrió. */
export function llaveIdempotencia(l: Pick<LoteVenta, 'id' | 'reabierto_at'>): string {
  const base = l.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)
  const version = l.reabierto_at ? new Date(l.reabierto_at).getTime().toString(36) : '0'
  return (base + 'v' + version).slice(0, 30)
}

export interface ItemSiigo {
  code: string
  description: string
  quantity: number
  /** Precio unitario sin IVA, en la moneda de la cotización. */
  price: number
  taxes: Array<{ id: number }>
}

/** Cuerpo de POST /v1/quotations. */
export interface CotizacionSiigo {
  document: { id: number }
  date: string
  customer: { identification: string; branch_office: number }
  /** Solo en dólares: el código de la moneda (configurada en Siigo) y los pesos por dólar. */
  currency?: { code: 'USD'; exchange_rate: number }
  seller: number
  items: ItemSiigo[]
}

export interface Venta {
  cotizacion: CotizacionSiigo
  /** Total con IVA, en pesos. */
  total: number
  /** Total con IVA en dólares (solo en USD). */
  totalUsd: number | null
  /** Tarifas con que se cotizó (las del lote, o las de la configuración si el lote no tenía). */
  tarifas: TarifasIva
}

/** Impuesto de Siigo de cada tarifa de IVA: { 19: 13156, 5: 13157 }. */
export type ImpuestosSiigo = Partial<Record<number, number>>

/** Identificación del cliente en Siigo: sin puntos, espacios ni dígito de verificación (900123456-7 → 900123456). */
export const identificacion = (doc: string) => doc.replace(/[\s.]/g, '').split('-')[0].replace(/\D/g, '')

/** "4.012,50" para la descripción (sin depender del idioma del servidor). */
export function numeroTxt(n: number, decimales = 2): string {
  const [ent, dec] = n.toFixed(decimales).split('.')
  return ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? ',' + dec : '')
}

/**
 * Arma la cotización: el servicio de torrefacción por libras y cada bolsa o drip de Siigo del lote, cada uno con
 * su IVA. Lanza un Error con un texto para el equipo si falta algo: así no se le manda a Siigo algo que va a rechazar
 * (muchos errores bloquean el usuario API). Comprobante, vendedor e impuestos ya vienen resueltos.
 * @param reemplaza nombre de una cotización anterior del mismo lote, si esta la reemplaza.
 */
export function armarCotizacion(
  l: LoteVenta, a: AjustesSiigo & { documentoId: number; vendedorId: number; impuestos: ImpuestosSiigo },
  fecha = hoyColombia(), reemplaza?: string | null,
): Venta {
  if (!a.tostion) throw new Error('Falta el código del servicio de torrefacción en Siigo (Configuración › Siigo).')
  if (l.etapa !== 'Entregado') throw new Error('Solo se envían a Siigo los lotes entregados.')
  if (!l.pago) throw new Error('El lote no tiene forma de pago. Edítalo y elige una.')
  const usd = l.moneda === 'USD'
  const tasa = Number(l.tasa_cambio)
  if (usd && !(tasa > 0)) throw new Error('El lote está en dólares pero no tiene tasa de cambio. Edítalo y escríbela.')
  // Los lotes de antes anotaban las bolsas por tamaño, sin producto de Siigo.
  const viejas = (l.bolsas_cliente ? 0 : l.n340 + l.n500 + l.n2500) + l.n_drip
  if (viejas > 0) throw new Error('Las bolsas de este lote son de antes de la conexión con Siigo. Edítalo y elígelas otra vez de la lista de Siigo.')

  // Siempre a nombre del cliente, con su documento: así la cotización y la factura salen con su nombre, no como consumidor final.
  const cliente = identificacion(l.num_doc)
  if (!cliente) throw new Error('Falta el número de documento del cliente. Edita el lote y escríbelo.')

  const libras = librasDelLote(l)
  if (libras <= 0) throw new Error('El lote no tiene peso tostado: no hay libras para cotizar.')

  const tarifas = leerTarifas(l.tarifas_iva, a.tarifas)
  // Líneas con el precio de la app (IVA incluido, en pesos).
  const lineas: Array<{ code: string; description: string; quantity: number; precio: number; tarifa: number }> = [
    { code: a.tostion, description: '', quantity: libras, precio: l.precio_lb, tarifa: tarifas.torrefaccion },
  ]
  for (const b of l.bolsas ?? []) {
    if (!b.codigo || !(b.cantidad > 0)) continue
    lineas.push({ code: b.codigo, description: b.nombre, quantity: b.cantidad, precio: b.precio, tarifa: tarifaBolsa(b, tarifas) })
  }
  const total = redondear2(lineas.reduce((s, i) => s + i.quantity * i.precio, 0))
  const totalUsd = usd ? redondear2(total / tasa) : null

  // La cotización no tiene observaciones ni medio de pago: van en la descripción de la torrefacción para la contadora.
  lineas[0].description = [
    usd ? `FACTURAR EN USD · Tasa ${numeroTxt(tasa)} · Total USD ${numeroTxt(totalUsd!)}` : '',
    `Torrefacción lote ${l.codigo}`, l.proceso, `${libras} lb`,
    // Los lotes que alcanzaron a guardar el tipo de factura lo llevan; ya no se pide.
    l.tipo_factura ? `Facturar ${l.tipo_factura} (${TIPOS_FACTURA[l.tipo_factura]})` : '', `Pago: ${l.pago}`,
    reemplaza ? `Reemplaza ${reemplaza}` : '',
  ].filter(Boolean).join(' · ')

  const items: ItemSiigo[] = lineas.map((i) => {
    const impuesto = a.impuestos[i.tarifa]
    if (!impuesto) throw new Error(`Falta el impuesto de IVA ${i.tarifa} % de Siigo (Configuración › Siigo).`)
    // Siigo suma el IVA: se le envía el precio sin IVA, en la moneda de la cotización.
    const enMoneda = usd ? i.precio / tasa : i.precio
    return {
      code: i.code, description: i.description, quantity: i.quantity,
      price: redondear6(enMoneda / (1 + i.tarifa / 100)), taxes: [{ id: impuesto }],
    }
  })

  return {
    total,
    totalUsd,
    tarifas,
    cotizacion: {
      document: { id: a.documentoId },
      date: fecha,
      customer: { identification: cliente, branch_office: 0 },
      ...(usd ? { currency: { code: 'USD' as const, exchange_rate: tasa } } : {}),
      seller: a.vendedorId,
      items,
    },
  }
}

// ---------- impuestos de Siigo ----------

/** Impuesto tal como llega de GET /v1/taxes (solo lo que se usa). */
export interface ImpuestoSiigoApi {
  id: number
  name?: string
  type?: string
  percentage?: number
  active?: boolean
}

/** IVA activos de Siigo con esa tarifa. */
export const ivasDeTarifa = (lista: ImpuestoSiigoApi[], tarifa: number) =>
  lista.filter((t) => t.active !== false && Number(t.percentage) === tarifa && /iva/i.test(`${t.type ?? ''} ${t.name ?? ''}`))

// ---------- productos de Siigo para elegir bolsas ----------

/** Producto de Siigo tal como llega de GET /v1/products (solo lo que se usa). */
export interface ProductoSiigoApi {
  code: string
  name: string
  active?: boolean
  stock_control?: boolean
  available_quantity?: number
  prices?: Array<{ currency_code?: string; price_list?: Array<{ position?: number; value?: number }> }>
}

/** Producto para la lista de bolsas: código, nombre, primer precio de venta y cuántas hay en Siigo. */
export interface ProductoBolsa {
  codigo: string
  nombre: string
  precio: number
  disponible: number
}

/** Productos con inventario y activos, con su precio de venta (lista 1). */
export function productosParaBolsas(lista: ProductoSiigoApi[]): ProductoBolsa[] {
  return lista
    .filter((p) => p.active !== false && p.stock_control)
    .map((p) => {
      const listas = p.prices?.find((x) => !x.currency_code || x.currency_code === 'COP')?.price_list ?? []
      const precio = (listas.find((x) => x.position === 1) ?? listas[0])?.value ?? 0
      return { codigo: p.code, nombre: p.name, precio: Number(precio) || 0, disponible: Number(p.available_quantity ?? 0) }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

// ---------- cliente nuevo en Siigo ----------

/** Dígito de verificación del NIT (algoritmo de la DIAN). */
export function digitoVerificacion(nit: string): string {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]
  const d = nit.replace(/\D/g, '').split('').reverse()
  const suma = d.reduce((s, c, i) => s + Number(c) * pesos[i], 0)
  const r = suma % 11
  return String(r > 1 ? 11 - r : r)
}

/** Cuerpo de POST /v1/customers. */
export interface ClienteSiigo {
  type: 'Customer'
  person_type: 'Person' | 'Company'
  id_type: '13' | '31'
  identification: string
  check_digit?: string
  name: string[]
  vat_responsible: boolean
  fiscal_responsibilities: Array<{ code: string }>
  address: { address: string; city: { country_code: string; state_code: string; city_code: string } }
  phones: Array<{ indicative?: string; number: string }>
  contacts: Array<{ first_name: string; last_name: string; email: string; phone?: { indicative?: string; number: string } }>
  comments: string
}

/** Persona: [nombres, apellidos]. Con 4 palabras o más, dos y dos; si no, la primera y el resto. */
export function partirNombre(nombre: string): [string, string] | null {
  const p = nombre.trim().split(/\s+/).filter(Boolean)
  if (p.length < 2) return null
  const n = p.length >= 4 ? 2 : 1
  return [p.slice(0, n).join(' '), p.slice(n).join(' ')]
}

/**
 * Arma el cliente para crearlo en Siigo cuando no existe (la cotización va siempre a nombre del cliente).
 * Siigo exige dirección y ciudad; la app no las pide, así que van las de Configuración › Siigo.
 * Lanza un Error con un texto para el equipo si falta algo.
 */
export function armarCliente(l: Pick<LoteVenta, 'codigo' | 'cliente' | 'celular' | 'correo' | 'tipo_doc' | 'num_doc'>, a: AjustesSiigo): ClienteSiigo {
  if (!a.direccion || !/^\d{2}$/.test(a.departamento) || !/^\d{5}$/.test(a.ciudad)) {
    throw new Error('Para crear clientes en Siigo falta la dirección, el departamento o la ciudad (Configuración › Siigo).')
  }
  const id = identificacion(l.num_doc)
  const empresa = l.tipo_doc === 'NIT'
  let name: string[]
  if (empresa) {
    name = [l.cliente.trim().slice(0, 100)]
  } else {
    const partes = partirNombre(l.cliente)
    if (!partes) throw new Error(`Para crear el cliente en Siigo hace falta nombre y apellido («${l.cliente}»). Corrige el nombre del cliente y reenvía.`)
    name = partes.map((s) => s.slice(0, 100))
  }
  const contacto = partirNombre(l.cliente) ?? [l.cliente.trim(), '']
  return {
    type: 'Customer',
    person_type: empresa ? 'Company' : 'Person',
    id_type: empresa ? '31' : '13',
    identification: id,
    ...(empresa ? { check_digit: digitoVerificacion(id) } : {}),
    name,
    vat_responsible: false,
    fiscal_responsibilities: [{ code: 'R-99-PN' }],
    address: { address: a.direccion, city: { country_code: 'Co', state_code: a.departamento, city_code: a.ciudad } },
    phones: l.celular ? [{ number: l.celular }] : [],
    contacts: l.correo ? [{ first_name: contacto[0].slice(0, 50), last_name: contacto[1].slice(0, 50), email: l.correo.trim() }] : [],
    comments: `Creado desde el registro de tostión (lote ${l.codigo}). Revisar dirección y responsabilidades fiscales.`,
  }
}

// ---------- cliente nuevo (formulario del lote → POST /v1/customers) ----------

/** Responsabilidades fiscales que acepta Siigo. R-99-PN es la de casi todas las personas naturales. */
export const RESPONSABILIDADES_FISCALES = [
  { code: 'R-99-PN', nombre: 'No aplica (otros)' },
  { code: 'O-13', nombre: 'Gran contribuyente' },
  { code: 'O-15', nombre: 'Autorretenedor' },
  { code: 'O-23', nombre: 'Agente de retención de IVA' },
  { code: 'O-47', nombre: 'Régimen simple de tributación' },
] as const
export type ResponsabilidadFiscal = (typeof RESPONSABILIDADES_FISCALES)[number]['code']

/**
 * Lo que se pide para crear un cliente en Siigo desde el lote. Siigo exige: tipo de persona y de documento,
 * identificación, nombre (persona: nombres y apellidos; empresa: razón social), dirección y ciudad.
 * El celular se pide porque a él va la remisión; el correo es opcional (lo usa la factura electrónica).
 */
export interface ClienteNuevo {
  tipoDoc: 'CC' | 'NIT'
  /** NIT con o sin dígito de verificación (900123456-7). */
  numDoc: string
  /** Persona natural. */
  nombres: string
  apellidos: string
  /** Empresa. */
  razonSocial: string
  direccion: string
  /** Código del departamento (2 dígitos) y de la ciudad (5 dígitos) de la lista de Siigo. */
  departamento: string
  ciudad: string
  /** 10 dígitos, empieza por 3. */
  celular: string
  correo: string
  responsableIva: boolean
  responsabilidad: ResponsabilidadFiscal
}

export type ErroresClienteNuevo = Partial<Record<keyof ClienteNuevo, string>>

/** Siigo no acepta caracteres especiales en el nombre: letras (con tildes), números, espacios, punto, coma, guion y &. */
const NOMBRE_VALIDO = /^[\p{L}\p{N} .,&-]+$/u

/** Errores del cliente nuevo, por campo. Vacío: se puede crear en Siigo. */
export function erroresClienteNuevo(d: ClienteNuevo): ErroresClienteNuevo {
  const e: ErroresClienteNuevo = {}
  const empresa = d.tipoDoc === 'NIT'
  const doc = d.numDoc.replace(/[\s.]/g, '')
  if (!doc) e.numDoc = empresa ? 'Escribe el NIT.' : 'Escribe el número de cédula.'
  else if (!(empresa ? /^\d{5,12}(-\d)?$/ : /^\d{5,12}$/).test(doc)) e.numDoc = empresa ? 'NIT no válido. Ej: 900123456-7' : 'Solo números, sin puntos. Ej: 1094123456'
  else if (empresa && doc.includes('-') && doc.split('-')[1] !== digitoVerificacion(doc.split('-')[0])) {
    e.numDoc = `El dígito de verificación no coincide: para ${doc.split('-')[0]} es ${digitoVerificacion(doc.split('-')[0])}.`
  }
  const nombre = (campo: 'nombres' | 'apellidos' | 'razonSocial', vacio: string) => {
    const v = d[campo].trim()
    if (!v) e[campo] = vacio
    else if (v.length > 100) e[campo] = 'Máximo 100 letras.'
    else if (!NOMBRE_VALIDO.test(v)) e[campo] = 'Sin caracteres especiales (solo letras, números, punto, coma, guion y &).'
  }
  if (empresa) nombre('razonSocial', 'Escribe la razón social de la empresa.')
  else {
    nombre('nombres', 'Escribe los nombres.')
    nombre('apellidos', 'Escribe los apellidos.')
  }
  const dir = d.direccion.trim()
  if (!dir) e.direccion = 'Escribe la dirección. Ej: Cra 18 # 79A - 42'
  else if (dir.length > 256) e.direccion = 'Máximo 256 letras.'
  if (!/^\d{2}$/.test(d.departamento)) e.departamento = 'Elige el departamento.'
  if (!/^\d{5}$/.test(d.ciudad) || d.ciudad.slice(0, 2) !== d.departamento) e.ciudad = 'Elige la ciudad.'
  const cel = d.celular.replace(/\D/g, '')
  if (!cel) e.celular = 'Escribe el celular: a él se envía la remisión.'
  else if (!/^3\d{9}$/.test(cel)) e.celular = 'Debe tener 10 dígitos y empezar por 3.'
  const correo = d.correo.trim()
  if (correo && (correo.length > 100 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo))) e.correo = 'Correo no válido.'
  return e
}

/** Nombre como queda en el lote y en la búsqueda. */
export const nombreClienteNuevo = (d: ClienteNuevo) =>
  (d.tipoDoc === 'NIT' ? d.razonSocial : `${d.nombres} ${d.apellidos}`).replace(/\s+/g, ' ').trim()

/** Cuerpo de POST /v1/customers con lo del formulario. Lanza un Error con el primer problema si algo falta. */
export function armarClienteNuevo(d: ClienteNuevo): ClienteSiigo {
  const errores = Object.values(erroresClienteNuevo(d))
  if (errores.length) throw new Error(errores[0])
  const empresa = d.tipoDoc === 'NIT'
  const id = identificacion(d.numDoc)
  const celular = d.celular.replace(/\D/g, '')
  const telefono = { indicative: '57', number: celular }
  const correo = d.correo.trim()
  const [contactoNombre, contactoApellido] = empresa ? [d.razonSocial.trim(), ''] : [d.nombres.trim(), d.apellidos.trim()]
  return {
    type: 'Customer',
    person_type: empresa ? 'Company' : 'Person',
    id_type: empresa ? '31' : '13',
    identification: id,
    ...(empresa ? { check_digit: digitoVerificacion(id) } : {}),
    name: empresa ? [d.razonSocial.trim()] : [d.nombres.trim(), d.apellidos.trim()],
    vat_responsible: d.responsableIva,
    fiscal_responsibilities: [{ code: d.responsabilidad }],
    address: { address: d.direccion.trim(), city: { country_code: 'Co', state_code: d.departamento, city_code: d.ciudad } },
    phones: [telefono],
    contacts: correo ? [{ first_name: contactoNombre.slice(0, 50), last_name: contactoApellido.slice(0, 50), email: correo, phone: telefono }] : [],
    comments: 'Creado desde el registro de tostión al recibir un lote.',
  }
}

/** El cliente recién creado, como lo muestra el buscador del lote. */
export function clienteDeSiigoNuevo(d: ClienteNuevo): ClienteDeSiigo {
  const id = identificacion(d.numDoc)
  return {
    identificacion: id,
    nombre: nombreClienteNuevo(d),
    tipoDoc: d.tipoDoc,
    numDoc: d.tipoDoc === 'NIT' ? `${id}-${digitoVerificacion(id)}` : id,
    celular: d.celular.replace(/\D/g, ''),
    correo: d.correo.trim(),
  }
}

// ---------- clientes de Siigo (para buscarlos al registrar un lote) ----------

/** Lo que usamos de GET /v1/customers. */
export interface ClienteSiigoApi {
  id?: string
  /** /v1/customers trae todos los terceros: 'Customer' (cliente), 'Supplier' (proveedor) u 'Other'. */
  type?: string
  person_type?: string
  id_type?: { code?: string } | string
  identification?: string
  check_digit?: string | number
  name?: string[] | string
  commercial_name?: string
  active?: boolean
  phones?: Array<{ indicative?: string; number?: string }>
  contacts?: Array<{ email?: string; phone?: { number?: string } | null }>
}

/** Cliente de Siigo listo para elegir en el formulario del lote. */
export interface ClienteDeSiigo {
  /** Solo dígitos, sin dígito de verificación: con esto se cruza con los clientes de la app. */
  identificacion: string
  nombre: string
  tipoDoc: 'CC' | 'NIT'
  /** Como se escribe en el formulario: con el dígito de verificación si es NIT. */
  numDoc: string
  /** 10 dígitos (sin +57) o vacío. */
  celular: string
  correo: string
}

/** Celular colombiano de 10 dígitos (empieza por 3), quitando el 57 de adelante; si no hay, vacío. */
function celularCo(numeros: Array<string | undefined>): string {
  for (const n of numeros) {
    const d = (n ?? '').replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '')
    if (/^3\d{9}$/.test(d)) return d
  }
  return ''
}

/** Clientes activos de Siigo (solo terceros tipo cliente: sin proveedores ni «otros»), con nombre e identificación, ordenados por nombre. */
export function clientesDeSiigo(lista: ClienteSiigoApi[]): ClienteDeSiigo[] {
  const vistos = new Set<string>()
  const r: ClienteDeSiigo[] = []
  for (const c of lista) {
    if (c.active === false) continue
    // Sin tipo se toma como cliente (así venía antes de filtrar).
    if (c.type && c.type !== 'Customer') continue
    const id = identificacion(c.identification ?? '')
    const nombre = (Array.isArray(c.name) ? c.name.join(' ') : c.name ?? '').replace(/\s+/g, ' ').trim() || (c.commercial_name ?? '').trim()
    if (!id || !nombre || vistos.has(id)) continue
    vistos.add(id)
    const codigo = typeof c.id_type === 'string' ? c.id_type : c.id_type?.code
    // Muchos terceros en Siigo no tienen el tipo de documento: si es empresa, es NIT.
    const nit = codigo === '31' || (!codigo && c.person_type === 'Company')
    const dv = c.check_digit === undefined || c.check_digit === null || c.check_digit === '' ? '' : String(c.check_digit)
    r.push({
      identificacion: id,
      nombre,
      tipoDoc: nit ? 'NIT' : 'CC',
      numDoc: nit && dv ? `${id}-${dv}` : id,
      celular: celularCo([...(c.phones ?? []).map((p) => p.number), ...(c.contacts ?? []).map((k) => k.phone?.number)]),
      correo: (c.contacts ?? []).find((k) => k.email?.trim())?.email?.trim() ?? '',
    })
  }
  return r.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

// ---------- estado de la factura ----------

/** Factura y nota crédito de Siigo, con lo que se usa. */
export interface FacturaSiigoApi { id: string; name?: string; total?: number; annulled?: boolean; metadata?: { created?: string } }
export interface NotaCreditoSiigoApi { id: string; name?: string; total?: number; invoice?: { id?: string; name?: string }; stamp?: { status?: string } }

/** Vigente: sin cambios. Parcial: una nota crédito le quitó una parte. Anulada: quedó en 0. */
export type EstadoVenta = 'Vigente' | 'Parcial' | 'Anulada'
export interface SituacionVenta { estado: EstadoVenta; saldo: number; notas: string[] }

/** Notas crédito de una factura, por su id o su número. Una que rechazó la DIAN no tiene efecto. */
export function notasDeFactura(f: Pick<FacturaSiigoApi, 'id' | 'name'>, todas: readonly NotaCreditoSiigoApi[]): NotaCreditoSiigoApi[] {
  return todas.filter((n) => n.stamp?.status !== 'Rejected'
    && (n.invoice?.id === f.id || (!!f.name && n.invoice?.name === f.name)))
}

/** Cómo quedó una factura: anulada en Siigo, o con notas crédito que la dejan en 0 o le quitan una parte. */
export function situacionFactura(f: FacturaSiigoApi, todas: readonly NotaCreditoSiigoApi[]): SituacionVenta {
  const notas = notasDeFactura(f, todas)
  const nombres = notas.map((n) => n.name ?? '').filter(Boolean)
  const total = Number(f.total) || 0
  const saldo = Math.round((total - notas.reduce((s, n) => s + (Number(n.total) || 0), 0)) * 100) / 100
  // Menos de 0,5 es redondeo del IVA.
  if (f.annulled || (notas.length > 0 && total > 0 && saldo < 0.5)) return { estado: 'Anulada', saldo: 0, notas: nombres }
  return { estado: notas.length ? 'Parcial' : 'Vigente', saldo, notas: nombres }
}
