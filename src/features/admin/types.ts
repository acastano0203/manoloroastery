import type { Database } from '../../types/database'

export type Permiso = Database['public']['Enums']['permiso']

/** Lo que puede hacer cada rol. El rol Administrador puede todo. */
export const PERMISOS: ReadonlyArray<{ p: Permiso; nombre: string; detalle: string }> = [
  { p: 'tablero', nombre: 'Tablero', detalle: 'Lotes en proceso, pasar de etapa y enviar a contabilidad' },
  { p: 'nuevo_lote', nombre: 'Nuevo lote', detalle: 'Crear, editar y eliminar lotes' },
  { p: 'curvas', nombre: 'Curvas de tostión', detalle: 'Registrar la curva manual y subir el PDF' },
  { p: 'historial', nombre: 'Historial', detalle: 'Lotes enviados, su factura en Siigo y remisiones' },
  { p: 'pedidos', nombre: 'Pedidos', detalle: 'Ver los pedidos de los clientes y marcarlos como despachados' },
  { p: 'caja', nombre: 'Caja menor', detalle: 'Ingresos en efectivo y Nequi, gastos y su reporte: ver, anotar, editar y eliminar' },
  { p: 'reportes', nombre: 'Reportes', detalle: 'Centro de tostión: kilos en proceso, atrasos y gráficas del período' },
  { p: 'configuracion', nombre: 'Configuración', detalle: 'Precio de la tostión y conexión con Siigo' },
  { p: 'administracion', nombre: 'Administración', detalle: 'Usuarios y roles' },
]

/**
 * Los ítems del menú, en el orden en que aparecen. Marcar uno le da al rol todos sus permisos;
 * Registros además deja escoger qué puede hacer adentro.
 */
export const MENUS: ReadonlyArray<{ menu: string; detalle: string; permisos: readonly Permiso[] }> = [
  { menu: 'Registros', detalle: 'Lotes: tablero, crear lotes, curvas de tostión e historial', permisos: ['tablero', 'nuevo_lote', 'curvas', 'historial'] },
  { menu: 'Pedidos', detalle: 'Pedidos que montan los clientes desde el link, para despacharlos', permisos: ['pedidos'] },
  { menu: 'Caja menor', detalle: 'Ingresos en efectivo y Nequi, los gastos y su reporte', permisos: ['caja'] },
  { menu: 'Reportes', detalle: 'Centro de tostión: kilos en proceso, atrasos y gráficas del período', permisos: ['reportes'] },
  { menu: 'Configuración', detalle: 'Precio de la tostión y conexión con Siigo', permisos: ['configuracion'] },
  { menu: 'Administración', detalle: 'Crear usuarios, asignarles rol y armar roles', permisos: ['administracion'] },
]

export interface Rol {
  id: string
  nombre: string
  administrador: boolean
  permisos: Permiso[]
}

export interface Perfil {
  id: string
  correo: string | null
  nombre: string | null
  rolId: string | null
}
