import type { ReactNode } from 'react'

/** Tarjeta centrada con el logo: login, recuperar y contraseña nueva. */
export function AuthMarco({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-[420px] flex-col items-center gap-6 rounded-[14px] border border-linea bg-white p-6 sm:p-8">
        <img src="/logo.png" alt="Don Manolo" width={112} height={112} className="h-28 w-28 rounded-full border-[3px] border-verde-olivo" />
        <div className="text-center">
          <h1 className="m-0 text-2xl font-bold">{titulo}</h1>
          <p className="m-0 mt-1 text-[15px] text-pizarra-suave">{texto}</p>
        </div>
        {children}
      </div>
    </main>
  )
}
