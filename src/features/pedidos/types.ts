export type EstadoPedido = 'Pendiente' | 'Despachado'

/** Lo que se le ofrece al cliente en el link. Vacío: pedidos de antes. */
export type PagoPedido = '' | 'Efectivo' | 'Nequi' | 'Bancolombia' | 'Bold' | 'Crédito'
export type TipoFactura = 'Normal' | 'Electrónica'

/** Cómo paga y qué factura necesita. Con factura electrónica, el documento y el nombre son obligatorios. */
export interface DatosCobro {
  correo: string
  pago: PagoPedido
  factura: TipoFactura
  docTipo: '' | 'CC' | 'NIT'
  docNum: string
  razonSocial: string
}

export type CategoriaCatalogo = 'Tradicional' | 'Procesos especiales' | 'Varietales' | 'Tostiones'

/** Un café de la vitrina. */
export interface ProductoCatalogo {
  slug: string
  nombre: string
  categoria: CategoriaCatalogo
  descripcion: string
  notas: string
  imagen: string
  /** Por tamaño en gramos: { "340": 40000, "125": 0 }. 0: por cotizar. Si no está, no se vende. */
  precios: Record<string, number>
  activo: boolean
}

export interface Pedido extends DatosCobro {
  id: string
  codigo: string
  cliente: string
  celular: string
  detalle: string
  /** "2026-12-05" o null si no dijo. */
  paraCuando: string | null
  /** Productos elegidos con los botones, con el precio de ese momento. Vacío en los pedidos de antes. */
  items: ItemConPrecio[]
  /** Lo que escribió el cliente aparte de los productos. */
  notas: string
  /** Sitio de entrega (opcional, "" si no dijo: el centro de tostión ya conoce la dirección). */
  entrega: string
  /** Valor del envío en pesos. Llega en $15.000; el equipo lo pone en 0 si no se cobra. */
  envio: number
  estado: EstadoPedido
  despachadoAt: string | null
  /** Cuándo se le mandó la remisión al correo (null: no se ha mandado). */
  remisionEnviadaAt: string | null
  creadoAt: string
}

/** Se vende café (tostado o en almendra) y, aparte, bolsas vacías para empacar. */
export type TipoProducto = 'Café tostado' | 'Café en almendra' | 'Bolsas para empacar'
export type Presentacion = 'Grano' | 'Molido'
/** Las variedades se configuran en Configuración (por ahora Bourbon y Castillo). */
export type Variedad = string
export type Proceso = 'Lavado' | 'Natural' | 'Honey'

/** Lo que el cliente agrega a su pedido con los botones. */
export interface ItemPedido {
  tipo: TipoProducto
  /** Tamaño (café tostado y bolsas para empacar). */
  gramos: number | null
  /** Solo café tostado. */
  presentacion: Presentacion | null
  /** Café tostado y en almendra (no en los pedidos de antes ni en las bolsas). */
  variedad?: Variedad | null
  proceso?: Proceso | null
  /** Café de la vitrina: su slug y su nombre en el catálogo. */
  producto?: string | null
  nombre?: string | null
  /** Unidades (tostado), bolsas (para empacar) o kilos (almendra). */
  cantidad: number
}

/** Línea guardada: precio por unidad, bolsa o kg de la lista de Configuración (null si no tenía precio). */
export interface ItemConPrecio extends ItemPedido {
  precio: number | null
}

/** Lista de precios de los pedidos (Configuración), en pesos con IVA. Los tamaños van en gramos ("340"). */
export interface PreciosPedido {
  /** Por variedad y tamaño: tostado["Castillo"]["454"]. */
  tostado: Record<Variedad, Record<string, number>>
  /** Por kg, por variedad. */
  almendra: Record<Variedad, number>
  /** Por tamaño (las bolsas no tienen variedad). */
  bolsas: Record<string, number>
}

/** Lo que escribe el cliente en el link público. */
export interface NuevoPedido extends DatosCobro {
  cliente: string
  celular: string
  /** Los productos elegidos con los botones. */
  items: ItemPedido[]
  /** Notas que escribe el cliente (o todo el pedido, si no usó los botones). */
  detalle: string
  paraCuando: string
  /** Sitio de entrega (opcional). */
  entrega: string
}

/** Lo que el equipo puede corregir de un pedido. */
export interface EdicionPedido extends DatosCobro {
  cliente: string
  celular: string
  /** "" = sin fecha. */
  paraCuando: string
  items: ItemConPrecio[]
  notas: string
  entrega: string
  /** 0: no se cobra envío. */
  envio: number
}

export interface AvisosWhatsapp {
  activo: boolean
  celular: string
  apikey: string
  ultimoEnvio: string | null
}
