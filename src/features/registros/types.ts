import type { AlertKind } from '../../components/ui/Alert'
import type { Database } from '../../types/database'
import type { DatosFactura } from './cliente'
import type { Precios, TarifasIva } from '../configuracion/types'
import type { BolsaLote, EstadoVenta, Moneda, TipoBolsa, TipoFactura } from '../../../supabase/functions/_shared/siigoVenta'

/** Bolsa o drip de Siigo elegido en el lote, con el precio que tenía en Siigo. */
export type { BolsaLote, Moneda, TipoBolsa, TipoFactura }
export { TIPOS_FACTURA } from '../../../supabase/functions/_shared/siigoVenta'

type Enums = Database['public']['Enums']
export type Estado = Enums['estado_envio']
export type Pago = Enums['forma_pago']
export type Proceso = Enums['proceso_cafe']
export type Etapa = Enums['etapa_lote']
export type Llegada = Enums['llegada_cafe']
export type Presentacion = Enums['presentacion']
export type Molienda = Enums['molienda']

export const PAGOS: readonly Pago[] = ['Efectivo', 'Nequi', 'Bancolombia', 'Bold', 'Crédito']
export const MONEDAS: readonly Moneda[] = ['COP', 'USD']
export const TIPOS_BOLSA: ReadonlyArray<{ tipo: TipoBolsa; nombre: string }> = [
  { tipo: 'empaque', nombre: 'Bolsa (empaque)' },
  { tipo: 'cafe_tostado', nombre: 'Bolsa de café tostado' },
]
export const MOLIENDAS: readonly Molienda[] = ['Fino', 'Medio', 'Grueso']
export const PROCESOS: readonly Proceso[] = ['Pergamino', 'Natural', 'Honey', 'Cofermentado', 'En almendra (en verde)']

/** Bolsas y drips del lote. n340…nDrip son de los lotes de antes; los nuevos usan «bolsas» (productos de Siigo). */
export interface CantidadBolsas {
  /** Productos de Siigo. Vacío en los lotes de antes. */
  bolsas?: BolsaLote[]
  n340: number
  n500: number
  n2500: number
  /** Drips (sobres de café filtrado), por unidad. */
  nDrip: number
}

/** Lo que se anota al empacar. */
export interface Empaque extends CantidadBolsas {
  /** Sin bolsa: el cliente trae las suyas (no se cobran bolsas). */
  bolsasCliente: boolean
  /** Peso del café tostado, para la pérdida en el tueste. Vacío hasta empacar. */
  gramosTostado: number | null
  /** Café tostado que no cupo en las bolsas y se entrega suelto, en gramos. Ya se cobra en la tostión. */
  gramosSobrante: number | null
}

export interface RegistroDatos extends Empaque, DatosFactura {
  /** Nombre del lote que trae el cliente desde la finca. Vacío: la base asigna el consecutivo (L-0013). */
  codigo: string
  /** Cliente de la lista de la app, que ya no existe: solo lo tienen los lotes de antes. */
  clienteId: string | null
  /** YYYY-MM-DD */
  fecha: string
  cliente: string
  celular: string
  /** Forma de pago de los registros viejos; los abonos nuevos van en la tabla pagos. */
  pago: Pago | null
  proceso: Proceso
  kilos: number
  /** Humedad del café al recibirlo, en %. Opcional. */
  humedad: number | null
  /** Densidad del grano al recibirlo, en g/L. Opcional. */
  densidad: number | null
  /** Café a tostar. Se anota al tostar: vacío mientras el lote está en Recibido o Trillado. */
  gramos: number | null
  /**
   * Café en almendra que sobró de la trilla y no entró a tostar, en gramos. Se anota al tostar y se entrega en verde.
   * No se cobra (no se tostó), pero cuenta para la merma: también salió de la trilla.
   */
  gramosSobranteTrilla: number | null
  /** FV-1 o FV-2. Ya no se pide (Siigo no lo toma de la cotización); se conserva si un lote lo tiene. */
  tipoFactura: TipoFactura | null
  moneda: Moneda
  /** Pesos por dólar. Solo en USD. */
  tasaCambio: number | null
}

export interface Registro extends RegistroDatos {
  id: string
  /** Estado de envío a contabilidad (Siigo), aparte de la etapa del lote. */
  estado: Estado
  /** Cotización en Siigo (p. ej. C-1-123), null si todavía no se ha enviado. La contadora la pasa a factura allá. */
  siigoFactura: string | null
  /** Factura de venta en Siigo (p. ej. FV-1-3151) hecha a partir de la cotización. null: aún no se encuentra. */
  siigoVenta: string | null
  /** Vigente, Parcial (una nota crédito le quitó una parte) o Anulada (quedó en 0). Vacío: sin consultar. */
  siigoVentaEstado?: EstadoVenta | null
  siigoVentaSaldo?: number | null
  /** Notas crédito de la factura, p. ej. "NC-1-25". */
  siigoNotas?: string | null
  /** Por qué falló el último envío a Siigo. */
  siigoError: string | null
  etapa: Etapa
  /** Pergamino pasa por trilla; Verde se la salta. Vacío en registros viejos. */
  llegada: Llegada | null
  /** Precios con los que se cobró este registro. */
  precios: Precios
  /** Tarifas de IVA vigentes al guardar. null en los lotes de antes (se usan las de la configuración). */
  tarifasIva: TarifasIva | null
  /** Cuándo se entregó (null si todavía no). */
  entregadoAt: string | null
  /** Última vez que se reabrió desde el historial (ya se había enviado a contabilidad). */
  reabiertoAt: string | null
  /** Café que el cliente dejó guardado en la tostadora al entregar. null = no requiere almacenamiento. */
  almacenamiento: Almacenamiento | null
  /** Descripción que se anota en cada etapa (cómo salió la trilla, observaciones de la tostión…). */
  descripciones: Descripciones
  /** Fecha y hora (ISO) en que llegó a cada etapa. Las de etapas que se deshicieron no están. */
  fechasEtapas: Partial<Record<Etapa, string>>
  /** En grano o molido: se pregunta al empacar. Vacío en lotes empacados antes. */
  presentacion: Presentacion | null
  /** Solo si es molido. */
  molienda: Molienda | null
  /** Gramos molidos cuando va parte en grano y parte molido. Vacío: todo va como dice «presentacion». */
  gramosMolido?: number | null
}

export type Descripciones = Partial<Record<Etapa, string>>

/** Almacenamiento al entregar: 1 a 10 días, cuánto se guarda, cómo va marcado y la foto de evidencia. */
export interface Almacenamiento {
  dias: number
  /** Cantidad en gramos (para compararla con el peso tostado). */
  gramos: number
  /** Unidad en la que se anotó y se muestra. */
  unidad: Unidad
  marcado: string
  /** Ruta de la foto en la carpeta "lotes". */
  foto: string
}

/** Unidades para anotar una cantidad. La libra es de 500 g, como en el cobro. */
export type Unidad = 'g' | 'kg' | 'lb'
export const UNIDADES: ReadonlyArray<{ u: Unidad; nombre: string; gramos: number }> = [
  { u: 'g', nombre: 'Gramos', gramos: 1 },
  { u: 'kg', nombre: 'Kilos', gramos: 1000 },
  { u: 'lb', nombre: 'Libras', gramos: 500 },
]

/** Días máximos de almacenamiento. */
export const ALMACEN_DIAS_MAX = 10

export interface Aviso {
  kind: AlertKind
  text: string
  /** Si viene, el aviso muestra el botón "Ver remisión". */
  registroId?: string
  /** Si viene, el aviso muestra el botón "Deshacer" que regresa el lote a esa etapa. */
  deshacer?: { id: string; etapa: Etapa }
}

/** Resultado de calcular el cobro de un registro. */
export interface Cobro {
  /** Con qué peso salió la tostión: el tostado (desde que se empaca) o la almendra (estimado antes de empacar). */
  base: 'tostado' | 'almendra'
  libras: number
  tostion: number
  bolsas: number
  total: number
  nb: number
  librasTxt: string
  tostionTxt: string
  bolsasTxt: string
  totalTxt: string
  fLibras: string
  fTostion: string
  fBolsas: string
  fTotal: string
}
