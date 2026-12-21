import { FieldError } from '../../../../components/ui/FieldError'
import { cx } from '../../../../lib/cx'

interface Props {
  id: string
  value: string
  onChange: (valor: string) => void
  onBlur?: () => void
  error?: string | false
}

/** Café en almendra que sobró de la trilla y no entró a tostar, en gramos. Va dentro del panel del peso en almendra. */
export function SobranteTrillaInput({ id, value, onChange, onBlur, error }: Props) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-crema pt-2.5">
      <label htmlFor={id} className="font-semibold">Sobrante de trilla <span className="font-normal text-cafe-suave">(opcional)</span></label>
      <div className="relative max-w-[220px]">
        <input id={id} inputMode="numeric" placeholder="0" value={value}
          aria-invalid={error ? true : undefined} aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
          onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
          className={cx('h-14 w-full rounded-xl border-2 bg-white pl-4 pr-10 text-2xl font-bold tabular-nums',
            error ? 'border-peligro' : 'border-arena-oscura focus:border-oliva')} />
        <span className="pointer-events-none absolute right-4 top-3.5 text-lg font-semibold text-cafe-suave">g</span>
      </div>
      <span id={`${id}-ayuda`} className="text-[13px] text-cafe-suave">
        Almendra que salió de la trilla y no entró a tostar. Se entrega en verde y no se cobra; cuenta para la merma.
      </span>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  )
}
