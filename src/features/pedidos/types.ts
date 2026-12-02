export type EstadoPedido = 'Pendiente' | 'Despachado'

export interface Pedido {
  id: string
  codigo: string
  cliente: string
  celular: string
  detalle: string
  /** "2026-12-05" o null si no dijo. */
  paraCuando: string | null
  estado: EstadoPedido
  despachadoAt: string | null
  creadoAt: string
}

/** Lo que escribe el cliente en el link público. */
export interface NuevoPedido {
  cliente: string
  celular: string
  detalle: string
  paraCuando: string
}

export interface AvisosWhatsapp {
  activo: boolean
  celular: string
  apikey: string
  ultimoEnvio: string | null
}
