import { cel, dec, hoyISO, kg, kgDeG, parseG, parseKg, parseKgAG } from '../../lib/format'
import { correoValido, errorDocumento, type TipoDoc } from './cliente'
import type { BolsaLote, Moneda, Pago, Proceso, Registro, TipoFactura } from './types'

/** Estado del formulario: los números se guardan como texto tal cual se escriben. */
export interface FormRegistro {
  /** Nombre del lote de la finca (opcional): vacío queda el consecutivo. */
  codigo: string
  fecha: string
  /** Solo en los lotes de antes (cliente de la lista de la app, que ya no existe). */
  clienteId: string | null
  /** Ya se eligió o escribió el cliente en este formulario. */
  clienteNuevo: boolean
  cliente: string
  celular: string
  factura: boolean
  tipoDoc: TipoDoc
  numDoc: string
  correo: string
  pago: Pago | null
  /** Qué factura hace la contadora en Siigo. */
  tipoFactura: TipoFactura | null
  moneda: Moneda
  /** Pesos por dólar, tal cual se escribe. Solo en USD. */
  tasa: string
  proceso: Proceso
  kilos: string
  /** Opcional. */
  humedad: string
  /** Opcional, en g/L. */
  densidad: string
  /** Peso en almendra, en kilos (se guarda en gramos). */
  gramos: string
  /** Almendra que sobró de la trilla y no se tostó, en gramos (opcional). */
  gramosSobranteTrilla: string
  n340: number
  n500: number
  n2500: number
  nDrip: number
  /** Bolsas y drips de Siigo. */
  bolsas: BolsaLote[]
  bolsasCliente: boolean
  /** Peso del café tostado, en kilos (se guarda en gramos). */
  gramosTostado: string
  /** Café tostado que sobró al empacar, en gramos (opcional). */
  gramosSobrante: string
  /** Descripción del recibo (opcional). */
  descripcion: string
}

export type CampoForm = 'codigo' | 'cliente' | 'celular' | 'pago' | 'tasa' | 'kilos' | 'humedad' | 'densidad' | 'gramos' | 'gramosSobranteTrilla' | 'gramosTostado' | 'gramosSobrante' | 'numDoc' | 'correo'
export type ErroresForm = Partial<Record<CampoForm, string>>

export const formVacio = (): FormRegistro => ({
  codigo: '', fecha: hoyISO(), clienteId: null, clienteNuevo: false, cliente: '', celular: '', factura: false, tipoDoc: 'CC',
  numDoc: '', correo: '', pago: null, tipoFactura: null, moneda: 'COP', tasa: '', proceso: 'Pergamino', kilos: '', humedad: '', densidad: '', gramos: '', gramosSobranteTrilla: '', n340: 0, n500: 0, n2500: 0, nDrip: 0, bolsas: [],
  bolsasCliente: false, gramosTostado: '', gramosSobrante: '', descripcion: '',
})

export const formDesdeRegistro = (r: Registro): FormRegistro => ({
  codigo: r.codigo, fecha: r.fecha, clienteId: r.clienteId, clienteNuevo: false, cliente: r.cliente, celular: cel(r.celular).replace('+57 ', ''),
  factura: r.factura, tipoDoc: r.tipoDoc, numDoc: r.numDoc, correo: r.correo, pago: r.pago, proceso: r.proceso,
  tipoFactura: r.tipoFactura, moneda: r.moneda, tasa: r.tasaCambio === null ? '' : dec(r.tasaCambio, 2),
  kilos: kg(r.kilos), humedad: r.humedad === null ? '' : kg(r.humedad),
  densidad: r.densidad === null ? '' : kg(r.densidad), gramos: r.gramos === null ? '' : kgDeG(r.gramos),
  gramosSobranteTrilla: r.gramosSobranteTrilla === null ? '' : String(r.gramosSobranteTrilla), n340: r.n340, n500: r.n500, n2500: r.n2500,
  nDrip: r.nDrip, bolsas: r.bolsas ?? [], bolsasCliente: r.bolsasCliente, gramosTostado: r.gramosTostado === null ? '' : kgDeG(r.gramosTostado),
  gramosSobrante: r.gramosSobrante === null ? '' : String(r.gramosSobrante),
  descripcion: r.descripciones.Recibido ?? '',
})

/** Tasa de cambio escrita como en Colombia ("4.012,50") → 4012.5. Vacío → null, inválido → NaN. */
export const parseTasa = parseG

/** Error del café a tostar (escrito en kilos), o undefined si está bien. */
export function validarGramos(texto: string): string | undefined {
  const g = parseKgAG(texto)
  if (g === null) return 'Escribe el peso en almendra.'
  if (isNaN(g) || g <= 0) return 'Solo números mayores que 0. Ej: 16,5'
  return undefined
}

/** Error del sobrante de la trilla (en gramos, opcional), o undefined si está bien. */
export function validarSobranteTrilla(texto: string): string | undefined {
  const s = parseG(texto)
  if (s === null) return undefined
  if (isNaN(s) || s < 0 || !Number.isInteger(s)) return 'Escribe los gramos que sobraron de la trilla, sin decimales. Ej: 350'
  return undefined
}

/** Error del peso del café tostado, o undefined si está bien. No puede pesar más que el café en almendra. */
export function validarTostado(texto: string, gramosAlmendra: number | null, obligatorio: boolean): string | undefined {
  const t = parseKgAG(texto)
  if (t === null) return obligatorio ? 'Pesa el café tostado y escribe los kilos.' : undefined
  if (isNaN(t) || t <= 0) return 'Solo números mayores que 0. Ej: 13,6'
  if (gramosAlmendra && t > gramosAlmendra) return `No puede pesar más que el café en almendra (${kgDeG(gramosAlmendra)} kg).`
  return undefined
}

/** Error del sobrante (en gramos, opcional), o undefined si está bien. No puede ser más que el café tostado. */
export function validarSobrante(texto: string, tostadoTexto: string): string | undefined {
  const s = parseG(texto)
  if (s === null) return undefined
  if (isNaN(s) || s < 0 || !Number.isInteger(s)) return 'Escribe los gramos que sobraron, sin decimales. Ej: 180'
  const t = parseKgAG(tostadoTexto)
  if (t !== null && !isNaN(t) && s > t) return `No puede ser más que el café tostado (${kgDeG(t)} kg).`
  return undefined
}

/**
 * pideGramos: el café a tostar solo se pide si el lote ya se tostó.
 * gramosMolido: lo molido de un lote que va en grano y molido; lo empacado no puede quedar por debajo.
 * pideEmpaque: el peso tostado se revisa si el lote ya se empacó (no es obligatorio: los lotes viejos no lo tienen).
 */
export function validarRegistro(s: FormRegistro, pideGramos = false, pideEmpaque = false, gramosMolido: number | null = null): ErroresForm {
  const e: ErroresForm = {}
  if (s.codigo.trim().length > 40) e.codigo = 'Máximo 40 letras.'
  if (!s.clienteId && !s.clienteNuevo) e.cliente = 'Elige un cliente o crea uno nuevo.'
  else if (!s.cliente.trim()) e.cliente = 'Escribe el nombre del cliente.'
  const celular = s.celular.replace(/\D/g, '')
  if (!celular) e.celular = 'Escribe el celular para enviar la remisión.'
  else if (!/^3\d{9}$/.test(celular)) e.celular = 'Debe tener 10 dígitos y empezar por 3.'
  if (!s.pago) e.pago = 'Elige una forma de pago.'
  if (s.moneda === 'USD') {
    const tasa = parseTasa(s.tasa)
    if (tasa === null) e.tasa = 'Escribe la tasa de cambio (pesos por dólar).'
    else if (isNaN(tasa) || tasa <= 0) e.tasa = 'Solo números mayores que 0. Ej: 4.012,50'
  }
  const k = parseKg(s.kilos)
  if (k === null) e.kilos = 'Escribe los kilos recibidos.'
  else if (isNaN(k) || k <= 0) e.kilos = 'Solo números mayores que 0. Ej: 12,5'
  const h = parseKg(s.humedad)
  if (h !== null && (isNaN(h) || h < 0 || h > 100)) e.humedad = 'Escribe un porcentaje entre 0 y 100. Ej: 11,5'
  const d = parseKg(s.densidad)
  if (d !== null && (isNaN(d) || d <= 0 || d >= 2000)) e.densidad = 'Escribe la densidad en gramos por litro. Ej: 700'
  const errorGramos = pideGramos ? validarGramos(s.gramos) : undefined
  if (errorGramos) e.gramos = errorGramos
  const errorSobranteTrilla = pideGramos ? validarSobranteTrilla(s.gramosSobranteTrilla) : undefined
  if (errorSobranteTrilla) e.gramosSobranteTrilla = errorSobranteTrilla
  const g = parseKgAG(s.gramos)
  const errorTostado = pideEmpaque ? validarTostado(s.gramosTostado, g && g > 0 ? g : null, false) : undefined
  if (errorTostado) e.gramosTostado = errorTostado
  const errorSobrante = pideEmpaque ? validarSobrante(s.gramosSobrante, s.gramosTostado) : undefined
  if (errorSobrante) e.gramosSobrante = errorSobrante
  const t = parseKgAG(s.gramosTostado)
  if (pideEmpaque && gramosMolido && t !== null && !errorTostado && !errorSobrante && t - (parseG(s.gramosSobrante) ?? 0) <= gramosMolido) {
    e.gramosTostado = `Este lote tiene ${kgDeG(gramosMolido)} kg molidos y el resto en grano: lo empacado debe ser más. Para cambiarlo, devuelve el lote a Tostado y empácalo otra vez.`
  }
  // La cotización en Siigo va siempre a nombre del cliente: el documento es obligatorio.
  const errorDoc = errorDocumento(s.numDoc)
  if (errorDoc) e.numDoc = errorDoc
  // El correo es opcional; si se escribe, debe ser válido.
  if (s.correo.trim() && !correoValido(s.correo)) e.correo = 'Correo no válido.'
  return e
}
