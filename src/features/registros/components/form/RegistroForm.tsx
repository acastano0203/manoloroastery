import { Navigate } from 'react-router-dom'
import { Alert } from '../../../../components/ui/Alert'
import { Field } from '../../../../components/ui/Field'
import { Loading } from '../../../../components/ui/Loading'
import { PageHeading } from '../../../../components/ui/PageHeading'
import { TextInput } from '../../../../components/ui/TextInput'
import { useRegistros } from '../../hooks/useRegistros'
import { useRegistroForm } from '../../hooks/useRegistroForm'
import { BolsasEntrega, BolsasRecepcion, BolsasSelector } from './BolsasSelector'
import { CafeCampos, PagoCampos } from './CafeCampos'
import { ClienteCampos } from './ClienteCampos'
import { CotizacionCampos } from './CotizacionCampos'
import { DatosAnteriores } from './DatosAnteriores'
import { DescripcionCampo } from './DescripcionCampo'
import { FacturaCampos } from './FacturaCampos'
import { ResumenCobroBar } from './ResumenCobroBar'
import { ResumenLateral } from './ResumenLateral'
import { Seccion } from './Seccion'

/**
 * Formulario de nuevo registro o edición de uno pendiente.
 * Escritorio: secciones numeradas a la izquierda y el resumen con «Guardar» fijo a la derecha.
 * Celular: una columna y la barra de cobro abajo.
 */
export function RegistroForm({ registroId }: { registroId?: string }) {
  const { cargando } = useRegistros()
  const f = useRegistroForm(registroId)

  if (registroId && cargando) return <Loading />
  if (f.noEncontrado) return <main className="p-6"><Alert kind="error">No se encontró el registro.</Alert></main>
  if (f.bloqueado) return <Navigate to={`/registros/${registroId}`} replace />
  if (!f.listo) return <Loading />

  const etapa = f.existente?.etapa
  let n = 0
  const sig = () => ++n

  return (
    <>
      <main className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col gap-6 px-4 pb-10 pt-6 md:px-6">
        <PageHeading title={f.titulo} back={{ to: '/', label: 'Volver a Registros' }}
          subtitle={f.existente
            ? <>El lote está en <strong className="text-tinta">{etapa}</strong>: aquí cambias los datos de esa etapa y los del cliente.</>
            : 'Busca el cliente, anota el café que llega y guarda. Lo demás se completa en cada etapa.'} />

        <div className="grid items-start gap-6 app-lg:grid-cols-[minmax(0,1fr)_340px] app-xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Seccion id="sec-lote" n={sig()} titulo="Lote" descripcion="Nombre con el que el cliente identifica su café.">
              <div className="grid items-start gap-4 sm:grid-cols-2">
                {/* El nombre del lote se puede cambiar en cualquier etapa. */}
                <Field label="Nombre del lote (opcional)" htmlFor="codigo" error={f.errores.codigo}
                  hint={f.existente ? 'Si lo borras, vuelve al consecutivo.' : 'Vacío queda el consecutivo (L-0013).'}>
                  <TextInput id="codigo" maxLength={40} placeholder="Ej: Lote El Mirador" value={f.form.codigo} error={f.errores.codigo}
                    onChange={(e) => { f.set({ codigo: e.target.value }); f.tocar('codigo') }} onBlur={() => f.tocar('codigo')} />
                </Field>
                {f.editaRecepcion && (
                  <Field label="Fecha de recibo" htmlFor="fecha">
                    <TextInput id="fecha" type="date" value={f.form.fecha} onChange={(e) => f.set({ fecha: e.target.value })} />
                  </Field>
                )}
              </div>
            </Seccion>

            <Seccion id="sec-cliente" n={sig()} titulo="Cliente" descripcion="Se busca en Siigo y en los lotes anteriores. La cotización sale a nombre de este documento.">
              <ClienteCampos f={f} />
              <div className="border-t border-crema pt-5">
                <FacturaCampos f={f} />
              </div>
            </Seccion>

            <Seccion id="sec-cobro" n={sig()} titulo="Pago y cotización">
              <PagoCampos f={f} />
              <CotizacionCampos f={f} />
            </Seccion>

            {f.existente && !f.editaRecepcion && <DatosAnteriores r={f.existente} />}

            {(f.editaRecepcion || f.pideGramos) && (
              <Seccion id="sec-cafe" n={sig()} titulo={f.editaRecepcion ? 'Café recibido' : 'Tostión'}
                descripcion={f.editaRecepcion ? 'Lo que trae el cliente.' : undefined}>
                <CafeCampos f={f} />
              </Seccion>
            )}

            {f.editaRecepcion && (
              <Seccion id="sec-bolsas" n={sig()} titulo="Bolsas y drips" descripcion="Cómo quiere el cliente su café. Al empacar se puede cambiar.">
                <BolsasRecepcion f={f} />
                <DescripcionCampo id="descripcion" etapa="Recibido" value={f.form.descripcion} onChange={(v) => f.set({ descripcion: v })} opcional />
              </Seccion>
            )}
            {f.pideBolsas && (
              <Seccion id="sec-bolsas" n={sig()} titulo="Empaque">
                <BolsasSelector f={f} />
              </Seccion>
            )}
            {etapa === 'Entregado' && (
              <Seccion id="sec-bolsas" n={sig()} titulo="Café tostado, bolsas y drips">
                <BolsasEntrega f={f} />
              </Seccion>
            )}
          </div>

          <aside className="hidden app-lg:sticky app-lg:top-6 app-lg:block app-lg:max-h-[calc(100vh-3rem)] app-lg:overflow-y-auto">
            <ResumenLateral f={f} />
          </aside>
        </div>
      </main>
      <ResumenCobroBar f={f} />
    </>
  )
}
