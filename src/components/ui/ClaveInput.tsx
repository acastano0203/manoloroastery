import { useState, type ComponentProps } from 'react'
import { Icon } from './Icon'
import { TextInput } from './TextInput'

/** Campo de contraseña con el ojito para ver lo que se está escribiendo. */
export function ClaveInput({ className, ...props }: Omit<ComponentProps<typeof TextInput>, 'type'>) {
  const [ver, setVer] = useState(false)
  return (
    <div className="relative">
      <TextInput {...props} type={ver ? 'text' : 'password'} className={`pr-14 ${className ?? ''}`} />
      <button type="button" onClick={() => setVer((v) => !v)} aria-pressed={ver}
        aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'} title={ver ? 'Ocultar contraseña' : 'Ver contraseña'}
        className="absolute inset-y-0 right-0 flex w-14 items-center justify-center text-cafe-suave hover:text-oliva-oscuro">
        <Icon name={ver ? 'ojoTachado' : 'ojo'} />
      </button>
    </div>
  )
}
