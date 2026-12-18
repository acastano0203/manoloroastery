import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProviders } from './AppProviders'
import { Layout } from './components/layout/Layout'
import { ConPermiso, InicioReportes, InicioSegunRol, RequiereRol } from './features/admin/components/Acceso'
import { PermisosProvider } from './features/admin/hooks/usePermisos'
import { RequireAuth } from './features/auth/components/RequireAuth'
import { AuthProvider } from './features/auth/hooks/useAuth'
import { supabaseConfigurado } from './lib/supabase'
import { AdministracionPage } from './pages/AdministracionPage'
import { CajaMenorPage } from './pages/CajaMenorPage'
import { ConfiguracionPage } from './pages/ConfiguracionPage'
import { DetalleRegistroPage } from './pages/DetalleRegistroPage'
import { LoginPage } from './pages/LoginPage'
import { NuevaClavePage } from './pages/NuevaClavePage'
import { NuevoRegistroPage } from './pages/NuevoRegistroPage'
import { PedidosPage } from './pages/PedidosPage'
import { SolicitudPedidoPage } from './pages/SolicitudPedidoPage'
import { RecuperarPage } from './pages/RecuperarPage'
import { RegistrosPage } from './pages/RegistrosPage'
import { RemisionPage } from './pages/RemisionPage'
import { ReporteCajaPage } from './pages/ReporteCajaPage'
import { ReportesPage } from './pages/ReportesPage'
import { SetupPage } from './pages/SetupPage'

export default function App() {
  if (!supabaseConfigurado) return <SetupPage />

  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/recuperar" element={<RecuperarPage />} />
          <Route path="/nueva-clave" element={<NuevaClavePage />} />
          <Route path="/solicitud-de-pedido" element={<SolicitudPedidoPage />} />
          {/* Links viejos que ya se compartieron. */}
          <Route path="/pedir" element={<Navigate to="/solicitud-de-pedido" replace />} />
          <Route
            element={
              <RequireAuth>
                <PermisosProvider>
                  <RequiereRol>
                    <AppProviders>
                      <Layout />
                    </AppProviders>
                  </RequiereRol>
                </PermisosProvider>
              </RequireAuth>
            }
          >
            <Route index element={<InicioSegunRol><RegistrosPage /></InicioSegunRol>} />
            <Route path="nuevo" element={<ConPermiso p="nuevo_lote"><NuevoRegistroPage /></ConPermiso>} />
            <Route path="registros/:id" element={<ConPermiso lotes><DetalleRegistroPage /></ConPermiso>} />
            <Route path="registros/:id/editar" element={<ConPermiso p="nuevo_lote"><NuevoRegistroPage /></ConPermiso>} />
            <Route path="registros/:id/remision" element={<ConPermiso lotes><RemisionPage /></ConPermiso>} />
            <Route path="pedidos" element={<ConPermiso p="pedidos"><PedidosPage /></ConPermiso>} />
            <Route path="caja-menor" element={<ConPermiso p="caja"><CajaMenorPage /></ConPermiso>} />
            <Route path="reportes" element={<InicioReportes />} />
            <Route path="reportes/tostion" element={<ConPermiso p="reportes"><ReportesPage /></ConPermiso>} />
            <Route path="reportes/caja-menor" element={<ConPermiso p="caja"><ReporteCajaPage /></ConPermiso>} />
            <Route path="configuracion" element={<ConPermiso p="configuracion"><ConfiguracionPage /></ConPermiso>} />
            <Route path="administracion" element={<ConPermiso admin><AdministracionPage /></ConPermiso>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
