import type { ReactNode } from 'react'
import { ConfigProvider } from './features/configuracion/hooks/useConfig'
import { RegistrosProvider } from './features/registros/hooks/useRegistros'

/** Datos compartidos por todas las páginas (solo con sesión iniciada). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <RegistrosProvider>{children}</RegistrosProvider>
    </ConfigProvider>
  )
}
