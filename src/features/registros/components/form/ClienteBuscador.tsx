import { useMemo, useState, type KeyboardEvent } from 'react'
import { Icon } from '../../../../components/ui/Icon'
import { TextInput } from '../../../../components/ui/TextInput'
import { cx } from '../../../../lib/cx'
import { cel, norm } from '../../../../lib/format'
import type { ClienteDeSiigo } from '../../../../../supabase/functions/_shared/siigoVenta'
import type { ClienteDeLotes } from '../../cliente'

export interface SiigoClientes {
  clientes: ClienteDeSiigo[] | null
  cargando: boolean
  error: string | null
  reintentar: () => void
}

interface Props {
  /** Clientes que ya trajeron café (datos de su último lote). */
  deLotes: ClienteDeLotes[]
  siigo: SiigoClientes
  error: string | false
  onElegir: (o: OpcionCliente) => void
  onCrear: (texto: string) => void
  onBlur: () => void
}

/** Un resultado: cliente de Siigo, de los lotes, o de los dos (mismo documento). */
export interface OpcionCliente {
  clave: string
  nombre: string
  celular: string
  doc: string
  /** Su último lote, si ya trajo café. */
  lote?: ClienteDeLotes
  siigo?: ClienteDeSiigo
}
type Opcion = OpcionCliente

const MAX = 10

/**
 * Une los clientes de Siigo con los que ya tienen lotes, por número de documento. El nombre y el documento
 * mandan los de Siigo; el celular, el del último lote (Siigo casi nunca lo tiene) y si no, el de Siigo.
 */
export function unirClientes(deLotes: ClienteDeLotes[], siigo: ClienteDeSiigo[]): Opcion[] {
  const porDoc = new Map(deLotes.filter((l) => l.identificacion).map((l) => [l.identificacion, l]))
  const usados = new Set<ClienteDeLotes>()
  const r: Opcion[] = siigo.map((s) => {
    const l = porDoc.get(s.identificacion)
    if (l) usados.add(l)
    return { clave: `s-${s.identificacion}`, nombre: s.nombre, celular: l?.celular || s.celular, doc: `${s.tipoDoc} ${s.numDoc}`, lote: l, siigo: s }
  })
  // Los que solo están en lotes (aún no en Siigo, o sin documento).
  for (const l of deLotes) {
    if (!usados.has(l)) r.push({ clave: `l-${l.identificacion || l.nombre}`, nombre: l.nombre, celular: l.celular, doc: l.numDoc ? `${l.tipoDoc} ${l.numDoc}` : '', lote: l })
  }
  return r
}

/** Combobox: busca clientes de la app y de Siigo por nombre, celular o documento, o crea uno nuevo con lo escrito. */
export function ClienteBuscador({ deLotes, siigo, error, onElegir, onCrear, onBlur }: Props) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const nq = norm(q.trim())
  const qd = q.replace(/\D/g, '')

  const todos = useMemo(() => unirClientes(deLotes, siigo.clientes ?? []), [deLotes, siigo.clientes])

  const coincidencias = useMemo(() => {
    // Sin búsqueda: todos, para recorrerlos con scroll. Primero los que ya trajeron café y luego el resto, cada grupo por nombre.
    if (!nq) return [...todos].sort((a, b) => Number(!a.lote) - Number(!b.lote) || a.nombre.localeCompare(b.nombre, 'es'))
    const palabras = nq.split(/\s+/)
    const puntaje = (o: Opcion) => {
      const n = norm(o.nombre)
      if (n.startsWith(nq)) return 0
      if (palabras.every((p) => n.includes(p))) return 1
      if (qd.length >= 3 && (o.celular.includes(qd) || o.doc.replace(/\D/g, '').includes(qd))) return 2
      return -1
    }
    return todos
      .map((o) => ({ o, p: puntaje(o) }))
      .filter((x) => x.p >= 0)
      // Primero lo que mejor coincide; a igual coincidencia, los que ya trajeron café.
      .sort((a, b) => a.p - b.p || Number(!a.o.lote) - Number(!b.o.lote) || a.o.nombre.localeCompare(b.o.nombre, 'es'))
      .slice(0, MAX)
      .map((x) => x.o)
  }, [todos, nq, qd])

  const conCrear = Boolean(q.trim())
  const total = coincidencias.length + (conCrear ? 1 : 0)

  function elegir(i: number) {
    const o = coincidencias[i]
    if (o) onElegir(o)
    else if (conCrear) onCrear(q.trim())
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAbierto(true)
      if (total) setActivo((a) => (a + (e.key === 'ArrowDown' ? 1 : total - 1)) % total)
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (nq || activo > 0) elegir(activo)
    }
    if (e.key === 'Escape') setAbierto(false)
  }

  const nSiigo = siigo.clientes?.length ?? 0

  return (
    <div className="relative">
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-[17px] flex text-pizarra-suave"><Icon name="buscar" /></span>
        <TextInput
          id="buscar-cliente" type="text" role="combobox" aria-expanded={abierto} aria-controls="lista-clientes"
          aria-autocomplete="list" aria-activedescendant={abierto && total ? `cliente-op-${activo}` : undefined}
          autoComplete="off" placeholder="Nombre, celular o documento"
          value={q} error={error} className="pl-[50px] pr-12"
          onChange={(e) => { setQ(e.target.value); setAbierto(true); setActivo(0) }}
          onFocus={() => setAbierto(true)}
          onBlur={() => { setAbierto(false); onBlur() }}
          onKeyDown={onKeyDown}
        />
        <span className="pointer-events-none absolute right-4 top-[17px] flex text-pizarra-suave"><Icon name="abajo" /></span>
      </div>

      {/* Estado de Siigo, siempre visible bajo el campo: así se sabe si la búsqueda ya incluye Siigo. */}
      <p className="m-0 mt-2 flex min-h-5 flex-wrap items-center gap-1.5 text-[13px] text-pizarra-suave" aria-live="polite">
        {siigo.cargando && <><span className="size-3 animate-spin rounded-full border-2 border-esmeralda border-t-transparent" aria-hidden />Consultando clientes de Siigo…</>}
        {!siigo.cargando && siigo.error && (
          <>
            <span className="text-amber-800">No se pudo consultar Siigo: se busca solo en los lotes.</span>
            <button type="button" onClick={siigo.reintentar} className="font-semibold text-esmeralda-oscuro underline underline-offset-2">Reintentar</button>
          </>
        )}
        {!siigo.cargando && !siigo.error && siigo.clientes && (
          <><Icon name="check" size={14} />Busca en {nSiigo.toLocaleString('es-CO')} clientes de Siigo y en los lotes</>
        )}
      </p>

      {abierto && (
        <div id="lista-clientes" role="listbox" aria-label="Clientes"
          className="absolute inset-x-0 top-[58px] z-30 max-h-[380px] overflow-y-auto rounded-xl border border-verde-salvia bg-white shadow-[0_12px_32px_rgba(18,38,32,0.16)]">
          {coincidencias.map((o, i) => (
            <button key={o.clave} id={`cliente-op-${i}`} type="button" role="option" aria-selected={i === activo}
              onMouseDown={(e) => { e.preventDefault(); elegir(i) }}
              onMouseEnter={() => setActivo(i)}
              className={cx('flex min-h-[60px] w-full items-center justify-between gap-3 border-b border-rocio-claro px-4 py-2 text-left',
                i === activo ? 'bg-verde-menta' : 'bg-white')}>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-base font-semibold">{o.nombre}</span>
                <span className="truncate text-[13px] text-pizarra-suave">
                  {[o.celular && cel(o.celular), o.doc || 'Falta el documento'].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="flex shrink-0 gap-1">
                {o.lote && <Etiqueta tono="app">Lotes</Etiqueta>}
                {o.siigo && <Etiqueta tono="siigo">Siigo</Etiqueta>}
              </span>
            </button>
          ))}
          {nq && coincidencias.length === 0 && (
            <div className="px-4 py-3.5 text-[15px] text-pizarra-suave">
              No hay clientes con «{q}»{siigo.cargando ? ' (aún se consulta Siigo)' : ''}.
            </div>
          )}
          {!nq && coincidencias.length === 0 && (
            <div className="px-4 py-3.5 text-[15px] text-pizarra-suave">
              {siigo.cargando ? 'Consultando clientes de Siigo…' : 'Aún no hay clientes. Escribe el nombre para crear uno.'}
            </div>
          )}
          {conCrear && (
            <button id={`cliente-op-${coincidencias.length}`} type="button" role="option" aria-selected={activo === coincidencias.length}
              onMouseDown={(e) => { e.preventDefault(); onCrear(q.trim()) }}
              onMouseEnter={() => setActivo(coincidencias.length)}
              className={cx('flex min-h-14 w-full items-center gap-2.5 border-t border-linea px-4 text-left text-base font-bold text-esmeralda-oscuro',
                activo === coincidencias.length ? 'bg-verde-menta' : 'bg-rocio')}>
              <Icon name="mas" size={20} />
              Crear cliente nuevo: «{q.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Etiqueta({ tono, children }: { tono: 'app' | 'siigo' | 'nuevo'; children: string }) {
  return (
    <span className={cx('whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-bold',
      tono === 'app' && 'bg-verde-menta text-verde-botella',
      tono === 'siigo' && 'bg-sky-100 text-sky-800',
      tono === 'nuevo' && 'bg-amber-100 text-amber-800')}>
      {children}
    </span>
  )
}
