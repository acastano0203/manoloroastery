import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { mensajeError } from '../../../lib/errores'
import { kg, parseG, parseKg, parseKgAG } from '../../../lib/format'
import { useConfig } from '../../configuracion/hooks/useConfig'
import { yaEsta } from '../etapas'
import { formDesdeRegistro, formVacio, parseTasa, validarRegistro, type CampoForm, type FormRegistro } from '../formulario'
import { actualizarRegistro, crearRegistro } from '../services/registrosService'
import type { RegistroDatos } from '../types'
import { calcularCobro, enDolares, esEditable, ivaDelCobro } from '../utils'
import { useRegistros } from './useRegistros'

/** Estado, validación y guardado del formulario de registro (nuevo o edición). */
export function useRegistroForm(registroId?: string) {
  const { registros, recargar, setAviso } = useRegistros()
  const { config } = useConfig()
  const navigate = useNavigate()
  const existente = registroId ? registros.find((r) => r.id === registroId) : undefined

  const [form, setForm] = useState<FormRegistro>(() => (existente ? formDesdeRegistro(existente) : formVacio()))
  const [listo, setListo] = useState(!registroId || Boolean(existente))
  const [tocados, setTocados] = useState<Partial<Record<CampoForm, boolean>>>({})
  const [intentado, setIntentado] = useState(false)
  const [formMsg, setFormMsg] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  // Al editar, los registros pueden llegar después del primer render.
  useEffect(() => {
    if (!listo && existente) {
      setForm(formDesdeRegistro(existente))
      setListo(true)
    }
  }, [existente, listo])

  // Al editar solo se cambian los datos de la etapa en la que está el lote (más los del cliente y el pago).
  // Los de etapas anteriores se ven sin editar: para corregirlos se devuelve el lote a esa etapa.
  const etapa = existente?.etapa ?? 'Recibido'
  const editaRecepcion = etapa === 'Recibido'
  const pideGramos = etapa === 'Tostado'
  const pideBolsas = etapa === 'Empacado'
  // El cobro existe desde que el lote se tostó: se estima con la almendra y, al empacar, sale del peso tostado.
  const conCobro = Boolean(existente && yaEsta(existente, 'Tostado'))

  const todos = useMemo(() => validarRegistro(form, pideGramos, pideBolsas, existente?.gramosMolido), [form, pideGramos, pideBolsas, existente?.gramosMolido])
  const mostrar = (k: CampoForm): string | false => (intentado || tocados[k] ? todos[k] ?? false : false)
  const errores = {
    codigo: mostrar('codigo'), cliente: mostrar('cliente'), celular: mostrar('celular'), pago: intentado ? todos.pago ?? false : false, tasa: mostrar('tasa'),
    kilos: mostrar('kilos'), humedad: mostrar('humedad'), densidad: mostrar('densidad'), gramos: mostrar('gramos'), gramosSobranteTrilla: mostrar('gramosSobranteTrilla'), gramosTostado: mostrar('gramosTostado'), gramosSobrante: mostrar('gramosSobrante'), numDoc: mostrar('numDoc'), correo: mostrar('correo'),
  }

  const set = (patch: Partial<FormRegistro>) => {
    setForm((f) => ({ ...f, ...patch }))
    setFormMsg(null)
  }
  const tocar = (k: CampoForm) => setTocados((t) => ({ ...t, [k]: true }))

  const g = parseKgAG(form.gramos)
  const k = parseKg(form.kilos)
  const t = parseKgAG(form.gramosTostado)
  const tostadoForm = t !== null && !isNaN(t) && t > 0 ? t : null
  const cobro = config
    ? calcularCobro({ ...form, gramos: g && g > 0 ? g : 0, gramosTostado: pideBolsas ? tostadoForm : existente?.gramosTostado ?? null }, config.precios)
    : null
  // Al guardar, el lote queda con las tarifas de IVA de la configuración: con esas se muestra el desglose.
  const iva = config && cobro ? ivaDelCobro(form, cobro, config.precios, config.siigo.tarifas) : null
  const tasa = parseTasa(form.tasa)
  const totalUsd = cobro ? enDolares(cobro.total, { moneda: form.moneda, tasaCambio: tasa && tasa > 0 ? tasa : null }) : null
  // Lo que salió de la trilla: lo que se tuesta más el sobrante.
  const almendraTotal = g && g > 0 ? g + (parseG(form.gramosSobranteTrilla) || 0) : 0
  const avisoCantidad = almendraTotal && k && k > 0 && almendraTotal > k * 1000
    ? `Es más de lo recibido (${kg(k)} kg). Revisa las cantidades.`
    : null

  async function guardar() {
    const n = Object.keys(todos).length
    if (n) {
      setIntentado(true)
      setFormMsg(`Revisa ${n} ${n === 1 ? 'campo marcado' : 'campos marcados'}`)
      return
    }
    if (!config) return
    setGuardando(true)
    try {
      // El cliente queda solo en el lote (ya no hay lista de clientes en la app). Los lotes de antes conservan su cliente_id.
      const datos: RegistroDatos = {
        codigo: form.codigo, clienteId: form.clienteId, fecha: editaRecepcion ? form.fecha : existente!.fecha,
        cliente: form.cliente.trim(), celular: form.celular.replace(/\D/g, ''),
        // «factura» ya no se pregunta: se conserva la del lote. El documento y el correo van siempre.
        factura: form.factura, tipoDoc: form.tipoDoc, numDoc: form.numDoc.trim(), correo: form.correo.trim(),
        pago: form.pago!, tipoFactura: form.tipoFactura, moneda: form.moneda,
        tasaCambio: form.moneda === 'USD' ? parseTasa(form.tasa) : null, ...(editaRecepcion
          ? { proceso: form.proceso, kilos: k!, humedad: parseKg(form.humedad), densidad: parseKg(form.densidad) }
          : { proceso: existente!.proceso, kilos: existente!.kilos, humedad: existente!.humedad, densidad: existente!.densidad }), gramos: pideGramos ? g! : existente?.gramos ?? null,
        gramosSobranteTrilla: pideGramos ? parseG(form.gramosSobranteTrilla) || null : existente?.gramosSobranteTrilla ?? null, n340: form.n340, n500: form.n500, n2500: form.n2500, nDrip: form.nDrip, bolsas: form.bolsas,
        bolsasCliente: form.bolsasCliente, gramosTostado: pideBolsas ? parseKgAG(form.gramosTostado) : existente?.gramosTostado ?? null,
        gramosSobrante: pideBolsas ? parseG(form.gramosSobrante) : existente?.gramosSobrante ?? null,
      }
      // La descripción del recibo se cambia mientras el lote está en Recibido; las de otras etapas se conservan.
      const descripciones = editaRecepcion ? { ...existente?.descripciones, Recibido: form.descripcion } : undefined
      const r = registroId
        ? await actualizarRegistro(registroId, datos, config.precios, config.siigo.tarifas, descripciones)
        : await crearRegistro(datos, config.precios, config.siigo.tarifas, descripciones)
      await recargar()
      setAviso({ kind: 'ok', text: registroId ? `Cambios guardados en ${r.cliente}.` : `Lote ${r.codigo} guardado: ${r.cliente}. Está en ${r.etapa}.` })
      navigate(registroId ? `/registros/${r.id}` : '/')
    } catch (e) {
      setFormMsg(mensajeError(e))
    } finally {
      setGuardando(false)
    }
  }

  return {
    /** Campos que aún tienen error (se muestren o no), para la lista de pendientes. */
    faltan: Object.keys(todos) as CampoForm[],
    form, set, tocar, errores, cobro, iva, totalUsd, avisoCantidad, formMsg, guardando, guardar, editaRecepcion, pideGramos, pideBolsas, conCobro, existente,
    llegada: existente?.llegada ?? null,
    precios: config?.precios ?? null,
    listo,
    noEncontrado: Boolean(registroId) && !existente,
    bloqueado: existente ? !esEditable(existente) : false,
    titulo: existente ? `Editar lote ${existente.codigo}` : 'Nuevo lote',
    guardarTxt: registroId ? 'Guardar cambios' : 'Guardar lote',
  }
}

export type RegistroFormApi = ReturnType<typeof useRegistroForm>
