import { useState } from 'react'
import { useAuth } from '../../auth/hooks/useAuth'
import type { AdminApi } from '../hooks/useAdmin'
import { usePermisos } from '../hooks/usePermisos'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { asignarRol, cambiarNombre, eliminarUsuario } from '../services/adminService'
import type { Perfil } from '../types'
import { CrearUsuario } from './CrearUsuario'

/** Usuarios y su rol: crear usuarios, asignar y cambiar el rol. */
export function UsuariosAdmin({ api }: { api: AdminApi }) {
  const { sesion } = useAuth()
  const sinRol = api.perfiles.filter((p) => !p.rolId).length
  return (
    <div className="flex flex-col gap-4">
      <CrearUsuario api={api} />
      <p className="m-0 text-[15px] text-pizarra-suave">
        Los usuarios creados directamente en Supabase también aparecen aquí, sin rol hasta que les asignes uno.
      </p>
      {sinRol > 0 && (
        <p className="m-0 rounded-[10px] bg-amber-100 px-4 py-3 text-[15px] font-semibold text-amber-800">
          {sinRol === 1 ? '1 usuario está esperando' : `${sinRol} usuarios están esperando`} un rol.
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {api.perfiles.map((p) => <FilaUsuario key={p.id} p={p} yo={p.id === sesion?.user.id} api={api} />)}
      </ul>
    </div>
  )
}

function FilaUsuario({ p, yo, api }: { p: Perfil; yo: boolean; api: AdminApi }) {
  const [nombre, setNombre] = useState(p.nombre ?? '')
  const [confirmar, setConfirmar] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const etiqueta = p.correo ?? p.id
  // Solo el Administrador pone o quita el rol Administrador (la base también lo impide).
  const { esAdmin } = usePermisos()
  const esDeAdmin = Boolean(api.roles.find((r) => r.id === p.rolId)?.administrador)
  // Nadie se elimina a sí mismo; a un Administrador solo lo elimina otro Administrador (la base también lo revisa).
  const puedeEliminar = !yo && (!esDeAdmin || esAdmin)

  async function eliminar() {
    setBorrando(true)
    const ok = await api.ejecutar(() => eliminarUsuario(p.id), `Se eliminó el usuario ${etiqueta}.`)
    if (!ok) { setBorrando(false); setConfirmar(false) }
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-linea bg-white p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-semibold [overflow-wrap:anywhere]">{etiqueta}{yo && <span className="font-normal text-pizarra-suave"> (tú)</span>}</span>
          <input aria-label={`Nombre de ${etiqueta}`} value={nombre} maxLength={80} placeholder="Nombre (opcional)"
            onChange={(e) => setNombre(e.target.value)}
            onBlur={() => { if (nombre.trim() !== (p.nombre ?? '')) void api.ejecutar(() => cambiarNombre(p.id, nombre)) }}
            className="h-10 max-w-[280px] rounded-lg border border-linea-oscuro bg-white px-3 text-[15px] focus:border-esmeralda" />
        </div>
        <label className="flex flex-col gap-1 sm:w-56">
          <span className="text-sm text-pizarra-suave">Rol</span>
          <select value={p.rolId ?? ''} aria-label={`Rol de ${etiqueta}`} disabled={esDeAdmin && !esAdmin}
            onChange={(e) => {
              const rol = api.roles.find((r) => r.id === e.target.value)
              void api.ejecutar(() => asignarRol(p.id, e.target.value || null), `${etiqueta} ahora es ${rol?.nombre ?? 'sin rol'}.`)
            }}
            className={p.rolId
              ? 'h-12 rounded-[10px] border border-verde-salvia bg-white px-3 text-[16px] font-semibold'
              : 'h-12 rounded-[10px] border-2 border-amber-400 bg-amber-50 px-3 text-[16px] font-semibold'}>
            <option value="">Sin rol (no ve nada)</option>
            {api.roles.map((r) => <option key={r.id} value={r.id} disabled={r.administrador && !esAdmin}>{r.nombre}</option>)}
          </select>
        </label>
        {puedeEliminar && !confirmar && (
          <Button variant="dangerOutline" size="sm" onClick={() => setConfirmar(true)} aria-label={`Eliminar ${etiqueta}`} className="sm:self-end">
            <Icon name="eliminar" size={18} />
            Eliminar
          </Button>
        )}
      </div>
      {confirmar && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg bg-red-50 px-3.5 py-3 text-[15px] text-red-900 sm:flex-row sm:items-center">
          <span className="flex-1">
            ¿Eliminar a <strong className="[overflow-wrap:anywhere]">{etiqueta}</strong>? Ya no podrá entrar a la app. Lo que registró (lotes, pedidos…) se queda.
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmar(false)} disabled={borrando}>Cancelar</Button>
            <Button variant="danger" size="sm" onClick={() => void eliminar()} disabled={borrando}>
              {borrando ? 'Eliminando…' : 'Sí, eliminar'}
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}
