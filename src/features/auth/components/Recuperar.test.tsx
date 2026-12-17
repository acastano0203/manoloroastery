// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
  resetPasswordForEmail: vi.fn(async () => ({ error: null as unknown })),
  updateUser: vi.fn(async () => ({ error: null as unknown })),
}))
vi.mock('../../../lib/supabase', () => ({ supabase: { auth } }))

/** Carga la app como si se abriera con ese hash (se lee una sola vez, al importar). */
async function abrir(ruta: string, hash = '', conSesion = false) {
  vi.resetModules()
  window.location.hash = hash
  auth.getSession.mockResolvedValue({ data: { session: conSesion ? { user: { email: 'a@x.co' } } : null } })
  const { AuthProvider } = await import('../hooks/useAuth')
  const { RequireAuth } = await import('./RequireAuth')
  const { RecuperarPage } = await import('../../../pages/RecuperarPage')
  const { NuevaClavePage } = await import('../../../pages/NuevaClavePage')
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<RequireAuth><p>Inicio</p></RequireAuth>} />
          <Route path="/recuperar" element={<RecuperarPage />} />
          <Route path="/nueva-clave" element={<NuevaClavePage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

const escribir = (campo: string, value: string) => fireEvent.change(screen.getByLabelText(campo), { target: { value } })

beforeEach(() => vi.clearAllMocks())
afterEach(() => { cleanup(); window.location.hash = '' })

describe('Recuperar contraseña', () => {
  it('pide el enlace hacia /nueva-clave', async () => {
    await abrir('/recuperar')
    escribir('Correo', 'a@x.co')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    await screen.findByText(/le llegará un enlace/)
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@x.co', { redirectTo: `${window.location.origin}/nueva-clave` })
  })

  it('avisa si se enviaron demasiados correos', async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { status: 429, message: 'rate limit' } })
    await abrir('/recuperar')
    escribir('Correo', 'a@x.co')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    await screen.findByText(/demasiados correos/)
  })

  it('aunque el enlace abra el inicio, pide la contraseña nueva y luego deja entrar', async () => {
    await abrir('/', '#access_token=x&type=recovery', true)
    await screen.findByRole('heading', { name: 'Contraseña nueva' })
    escribir('Contraseña nueva', 'secreta-123')
    escribir('Repite la contraseña', 'otra-cosa-1')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    await screen.findByText('Las contraseñas no coinciden.')
    expect(auth.updateUser).not.toHaveBeenCalled()
    escribir('Repite la contraseña', 'secreta-123')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    await waitFor(() => expect(screen.getByText('Inicio')).toBeTruthy())
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'secreta-123' })
  })

  it('con un enlace vencido ofrece pedir otro', async () => {
    await abrir('/nueva-clave', '#error=access_denied&error_code=otp_expired')
    expect(await screen.findByRole('link', { name: 'Pedir otro enlace' })).toBeTruthy()
  })
})
