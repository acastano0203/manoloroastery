import { cx } from '../../lib/cx'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'dangerOutline' | 'link' | 'claro' | 'marfil' | 'aviso'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl' | 'xxl'

const variantes: Record<ButtonVariant, string> = {
  primary: 'bg-oliva text-white hover:bg-oliva-oscuro font-semibold',
  secondary: 'bg-white text-oliva-oscuro border border-oliva hover:bg-oliva/10 font-bold',
  outline: 'bg-white text-tinta border border-arena-oscura hover:border-oliva hover:bg-oliva/10 font-semibold',
  danger: 'bg-peligro text-white hover:bg-red-800 font-semibold',
  dangerOutline: 'bg-white text-peligro border border-red-200 hover:bg-red-50',
  link: 'bg-transparent text-oliva-oscuro font-semibold hover:text-oliva hover:underline',
  /** Sobre los colores del carrusel. */
  marfil: 'bg-marfil text-granate hover:bg-white font-bold',
  /** Sobre fondo oscuro (el cronómetro). */
  claro: 'bg-white text-oliva-profundo hover:bg-oliva-claro font-bold disabled:bg-white/60 disabled:text-oliva-profundo/70',
  aviso: 'bg-amber-400 text-tinta hover:bg-amber-300 font-bold',
}

const tamanos: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3.5 text-[15px] rounded-lg',
  md: 'min-h-12 px-4 rounded-[10px]',
  lg: 'min-h-[52px] px-5 rounded-[10px]',
  xl: 'min-h-14 px-5 text-[17px] rounded-[10px]',
  xxl: 'min-h-[60px] px-5 text-lg rounded-xl',
}

/** Clases de botón, también para <a> o <Link> que deben verse como botón. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string) {
  return cx(
    'inline-flex items-center justify-center gap-2 text-center no-underline transition-colors',
    variantes[variant],
    variant === 'link' ? 'min-h-11 px-0 text-[15px]' : tamanos[size],
    extra,
  )
}
