import { useInstalar } from '../../lib/instalar'
import { Icon } from '../ui/Icon'

/** Solo aparece si el celular o computador puede instalar la app y todavía no la tiene. */
export function InstalarButton() {
  const instalar = useInstalar()
  if (!instalar) return null
  return (
    <button type="button" onClick={instalar}
      className="flex min-h-11 w-full items-center gap-3 rounded-[10px] border border-white/30 px-3.5 text-left text-[15px] font-semibold text-white hover:bg-white/10">
      <Icon name="descargar" size={20} />
      Instalar aplicación
    </button>
  )
}
