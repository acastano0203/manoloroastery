import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../components/ui/Button'
import type { ButtonSize } from '../../../components/ui/buttonClass'
import { Icon } from '../../../components/ui/Icon'
import { usePermisos } from '../../admin/hooks/usePermisos'
import { useRegistros } from '../hooks/useRegistros'
import type { Registro } from '../types'

interface Props {
  r: Registro
  /** Solo el ícono (en la lista). */
  compacto?: boolean
  size?: ButtonSize
  className?: string
  /** Antes de borrar (p. ej. salir del detalle). */
  alEliminar?: () => void
}

/** Borra de la app un lote ya enviado a Siigo (pruebas). Solo administradores, y siempre pide confirmar. */
export function EliminarEnviado({ r, compacto, size = 'sm', className, alEliminar }: Props) {
  const { eliminarEnviado } = useRegistros()
  const { puede } = usePermisos()
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [borrando, setBorrando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [abierto])

  if (r.estado !== 'Enviado' || !puede('administracion')) return null
  const enSiigo = [r.siigoFactura && `la cotización ${r.siigoFactura}`, r.siigoVenta && `la factura ${r.siigoVenta}`].filter(Boolean).join(' ni ')

  async function eliminar() {
    setBorrando(true)
    alEliminar?.()
    await eliminarEnviado(r)
    setBorrando(false)
    setAbierto(false)
  }

  return (
    <>
      <Button variant="dangerOutline" size={size} className={className} aria-label={compacto ? `Eliminar ${r.codigo}` : undefined}
        title={compacto ? 'Eliminar' : undefined} onClick={() => setAbierto(true)}>
        <Icon name="eliminar" size={compacto ? 18 : 20} />
        {!compacto && 'Eliminar lote'}
      </Button>
      {abierto && createPortal(
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-[rgba(18,38,32,0.45)] sm:items-center sm:p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setAbierto(false) }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}
            className="flex w-full max-w-[440px] flex-col gap-4 rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <h2 id={`${id}-t`} className="m-0 text-xl font-bold">¿Eliminar {r.codigo} de {r.cliente}?</h2>
            <div id={`${id}-d`} className="flex flex-col gap-2 text-[15px] text-pizarra">
              <p className="m-0">Se borra de la app con su remisión, abonos y curvas de tostión. <strong>No se puede deshacer.</strong></p>
              {enSiigo && <p className="m-0 rounded-lg bg-amber-100 px-3 py-2 text-amber-900">En Siigo no se borra {enSiigo}: hazlo allá.</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="lg" autoFocus onClick={() => setAbierto(false)}>No</Button>
              <Button variant="danger" size="lg" disabled={borrando} onClick={() => void eliminar()}>{borrando ? 'Eliminando…' : 'Sí, eliminar'}</Button>
            </div>
          </div>
        </div>, document.body)}
    </>
  )
}
