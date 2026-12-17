import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  titulo: string
  onCerrar: () => void
  children: ReactNode
  /** Para confirmar algo que no se puede deshacer. */
  alerta?: boolean
}

/** Ventana sobre la página: abajo en celular, al centro en computador. Se cierra con Escape o tocando afuera. */
export function Ventana({ titulo, onCerrar, children, alerta }: Props) {
  const id = useId()
  const cerrar = useRef(onCerrar)
  useEffect(() => { cerrar.current = onCerrar })
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[rgba(42,31,26,0.45)] sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div role={alerta ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={id}
        className="flex max-h-full w-full max-w-[480px] flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h2 id={id} className="m-0 text-xl font-bold">{titulo}</h2>
        {children}
      </div>
    </div>, document.body)
}
