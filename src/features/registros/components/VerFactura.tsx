import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../components/ui/Button'
import { buttonClass, type ButtonSize, type ButtonVariant } from '../../../components/ui/buttonClass'
import { Icon } from '../../../components/ui/Icon'
import { cx } from '../../../lib/cx'
import { mensajeError } from '../../../lib/errores'
import { pdfDeSiigo } from '../../configuracion/services/siigoService'

interface Props {
  loteId: string
  /** Número de la factura en Siigo, p. ej. FV-2-50. */
  factura: string
  /** Notas crédito de la factura, separadas por coma. */
  notas?: string | null
  size?: ButtonSize
  variant?: ButtonVariant
  className?: string
}

/** Botón que abre el PDF de la factura de Siigo del lote (y el de sus notas crédito), para verlo, descargarlo o compartirlo. */
export function VerFactura({ size = 'sm', variant = 'outline', className, ...datos }: Props) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setAbierto(true)}>
        <Icon name="nota" size={18} />
        Ver factura
      </Button>
      {abierto && createPortal(<Ventana {...datos} onCerrar={() => setAbierto(false)} />, document.body)}
    </>
  )
}

function Ventana({ loteId, factura, notas, onCerrar }: Pick<Props, 'loteId' | 'factura' | 'notas'> & { onCerrar: () => void }) {
  const id = useId()
  const documentos = [factura, ...(notas ?? '').split(',').map((n) => n.trim()).filter(Boolean)]
  const [elegido, setElegido] = useState(factura)
  const [intento, setIntento] = useState(0)
  const [pdf, setPdf] = useState<{ archivo: File; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [onCerrar])

  useEffect(() => {
    let vigente = true
    let url = ''
    setPdf(null)
    setError(null)
    pdfDeSiigo(loteId, elegido === factura ? undefined : elegido)
      .then((blob) => {
        if (!vigente) return
        const archivo = new File([blob], `${elegido}.pdf`, { type: 'application/pdf' })
        url = URL.createObjectURL(archivo)
        setPdf({ archivo, url })
      })
      .catch((e) => { if (vigente) setError(mensajeError(e)) })
    return () => { vigente = false; if (url) URL.revokeObjectURL(url) }
  }, [loteId, factura, elegido, intento])

  const sePuedeCompartir = !!pdf && !!navigator.canShare?.({ files: [pdf.archivo] })

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[rgba(18,38,32,0.45)] sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}
        className="flex max-h-full w-full max-w-[860px] flex-col gap-4 rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id={`${id}-t`} className="m-0 text-xl font-bold">{elegido === factura ? 'Factura' : 'Nota crédito'} {elegido}</h2>
          <button type="button" autoFocus aria-label="Cerrar" onClick={onCerrar}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-pizarra hover:bg-rocio-claro">
            <Icon name="cerrar" size={20} />
          </button>
        </div>
        {documentos.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {documentos.map((d) => (
              <button key={d} type="button" aria-pressed={d === elegido} onClick={() => setElegido(d)}
                className={cx('min-h-11 rounded-full border px-4 text-[15px] font-semibold',
                  d === elegido ? 'border-esmeralda bg-verde-menta text-verde-botella' : 'border-linea-oscuro bg-white text-pizarra')}>
                {d === factura ? 'Factura' : 'Nota crédito'} {d}
              </button>
            ))}
          </div>
        )}
        {error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-[15px] text-red-800">
            <span className="min-w-0 flex-1 basis-60">{error}</span>
            <Button variant="outline" size="sm" onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>
          </div>
        ) : !pdf ? (
          <p role="status" className="m-0 py-8 text-center text-pizarra-suave">Trayendo el PDF de Siigo…</p>
        ) : (
          <>
            {/* En celular los navegadores no muestran un PDF dentro de la página: se abre con el botón. */}
            <iframe title={`PDF de ${elegido}`} src={pdf.url} className="hidden h-[62vh] w-full rounded-lg border border-linea md:block" />
            <div className="flex flex-wrap gap-2">
              <a href={pdf.url} target="_blank" rel="noopener" className={buttonClass('primary', 'lg', 'flex-1')}>Abrir</a>
              <a href={pdf.url} download={pdf.archivo.name} className={buttonClass('outline', 'lg', 'flex-1')}>
                <Icon name="descargar" size={20} />
                Descargar
              </a>
              {sePuedeCompartir && (
                <Button variant="outline" size="lg" className="flex-1"
                  onClick={() => { navigator.share({ files: [pdf.archivo] }).catch(() => { /* La persona cerró la hoja de compartir. */ }) }}>
                  <Icon name="compartir" size={20} />
                  Compartir
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
