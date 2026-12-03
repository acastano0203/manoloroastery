export type EstadoPedido = 'Pendiente' | 'Despachado'

export interface Pedido {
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
  /** Sitio de entrega (opcional, "" si no dijo). */
  entrega: string
  estado: EstadoPedido
  despachadoAt: string | null
  creadoAt: string
}

/** Se vende café (tostado o en almendra) y, aparte, bolsas vacías para empacar. */
export type TipoProducto = 'Café tostado' | 'Café en almendra' | 'Bolsas para empacar'
export type Presentacion = 'Grano' | 'Molido'

/** Lo que el cliente agrega a su pedido con los botones. */
export interface ItemPedido {
  tipo: TipoProducto
  /** Tamaño (café tostado y bolsas para empacar). */
  gramos: number | null
  /** Solo café tostado. */
  presentacion: Presentacion | null
  /** Unidades (tostado), bolsas (para empacar) o kilos (almendra). */
  cantidad: number
}

/** Línea guardada: precio por unidad, bolsa o kg de la lista de Configuración (null si no tenía precio). */
export interface ItemConPrecio extends ItemPedido {
  precio: number | null
}

/** Lista de precios de los pedidos (Configuración), en pesos con IVA. Las llaves son los gramos ("340"). */
export interface PreciosPedido {
  tostado: Record<string, number>
  /** Por kg. */
  almendra: number
  bolsas: Record<string, number>
}

/** Lo que escribe el cliente en el link público. */
export interface NuevoPedido {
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
export interface EdicionPedido {
  cliente: string
  celular: string
  /** "" = sin fecha. */
  paraCuando: string
  items: ItemConPrecio[]
  notas: string
  entrega: string
}

export interface AvisosWhatsapp {
  activo: boolean
  celular: string
  apikey: string
  ultimoEnvio: string | null
}
