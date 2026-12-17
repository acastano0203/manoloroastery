import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../../../../components/ui/Icon'
import { TextInput } from '../../../../components/ui/TextInput'
import { buscar } from '../../../../lib/buscar'
import { cx } from '../../../../lib/cx'
import { money } from '../../../../lib/format'
import type { ProductoBolsa } from '../../../../../supabase/functions/_shared/siigoVenta'
import { nivel, quedanTxt } from '../../../configuracion/inventario'

interface Props {
  id: string
  titulo: string
  productos: ProductoBolsa[]
  cargando: boolean
  onElegir: (codigo: string) => void
}

/** Combobox de productos de Siigo: se buscan por nombre, presentación (340 g, 2,5 kg) o código. */
export function ProductoBuscador({ id, titulo, productos, cargando, onElegir }: Props) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const lista = useRef<HTMLDivElement>(null)
  const encontrados = useMemo(() => buscar(productos, q, (p) => p.nombre, (p) => p.codigo), [productos, q])

  // Con las flechas, el resaltado siempre queda a la vista.
  useEffect(() => {
    if (abierto) lista.current?.children[activo]?.scrollIntoView?.({ block: 'nearest' })
  }, [abierto, activo])

  function elegir(p: ProductoBolsa | undefined) {
    if (!p) return
    onElegir(p.codigo)
    setQ('')
    setActivo(0)
    setAbierto(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const n = encontrados.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!abierto) setAbierto(true)
      else if (n) setActivo((a) => (a + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (abierto) elegir(encontrados[activo])
    }
    if (e.key === 'Escape' && abierto) {
      // Cierra la lista, no la ventana donde está.
      e.stopPropagation()
      setAbierto(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold">{titulo}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-[17px] flex text-pizarra-suave"><Icon name="buscar" /></span>
        <TextInput
          id={id} type="text" role="combobox" aria-expanded={abierto} aria-controls={`${id}-lista`} aria-autocomplete="list"
          aria-activedescendant={abierto && encontrados.length ? `${id}-${activo}` : undefined}
          autoComplete="off" disabled={!productos.length} className="pl-[50px]"
          placeholder={productos.length ? 'Nombre, presentación o código' : cargando ? 'Cargando de Siigo…' : 'No hay productos'}
          value={q}
          onChange={(e) => { setQ(e.target.value); setActivo(0); setAbierto(true) }}
          onFocus={() => setAbierto(true)}
          onClick={() => setAbierto(true)}
          onBlur={() => setAbierto(false)}
          onKeyDown={onKeyDown}
        />
      </div>
      {abierto && (
        <div ref={lista} id={`${id}-lista`} role="listbox" aria-label={titulo}
          className="max-h-[300px] overflow-y-auto rounded-xl border border-verde-salvia bg-white">
          {encontrados.map((p, i) => {
            const n = nivel(p.disponible)
            return (
              <button key={p.codigo} id={`${id}-${i}`} type="button" role="option" aria-selected={i === activo} tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(p)}
                onMouseEnter={() => setActivo(i)}
                className={cx('flex min-h-[56px] w-full flex-col justify-center border-b border-rocio-claro px-4 py-2 text-left last:border-b-0',
                  i === activo ? 'bg-verde-menta' : 'bg-white')}>
                <span className="break-words text-base font-semibold">{p.nombre}</span>
                <span className="text-[13px] text-pizarra-suave">
                  {p.codigo} · {money(p.precio)} ·{' '}
                  <span className={cx(n === 'bajo' && 'text-amber-800', n === 'agotado' && 'text-peligro')}>{quedanTxt(p.disponible)}</span>
                </span>
              </button>
            )
          })}
          {!encontrados.length && <p className="m-0 px-4 py-3.5 text-[15px] text-pizarra-suave">No hay productos con «{q.trim()}».</p>}
        </div>
      )}
    </div>
  )
}
