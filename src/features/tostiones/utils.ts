import { MINUTO_MAXIMO, type Lectura, type Tostion } from './types'

/** 125 → "2:05" */
export function mmss(segundos: number) {
  const s = Math.max(0, Math.round(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "2:05" o "2" (minutos) → 125. Vacío → null, inválido → NaN. */
export function leerMmss(texto: string): number | null {
  const t = texto.trim()
  if (!t) return null
  const m = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(t)
  if (!m) return NaN
  const seg = m[2] === undefined ? 0 : Number(m[2])
  if (seg > 59) return NaN
  return Number(m[1]) * 60 + seg
}

/** Segundos desde que arrancó el cronómetro. */
export const segundosDesde = (iniciadaAt: string, ahora = Date.now()) =>
  Math.max(0, Math.floor((ahora - new Date(iniciadaAt).getTime()) / 1000))

export interface Fase {
  /** Duración de la fase, en segundos. */
  seg: number | null
  /** % del tiempo total de la curva. */
  pct: number | null
}

/**
 * Las tres fases de la tostión, cada una como % del tiempo total (del inicio al fin de la curva):
 * secado (inicio → fin de secado), Maillard (fin de secado → 1er crack) y desarrollo (1er crack → fin de curva).
 * Las tres suman 100 %. Una fase sin sus dos marcas queda vacía.
 */
export function fasesTostion(t: Pick<Tostion, 'secadoSeg' | 'crackSeg' | 'descargaSeg'>) {
  const total = t.descargaSeg
  const fase = (desde: number | null, hasta: number | null): Fase => {
    const seg = desde !== null && hasta !== null ? hasta - desde : null
    return { seg, pct: seg !== null && total ? (seg / total) * 100 : null }
  }
  return {
    total,
    secado: fase(t.secadoSeg === null ? null : 0, t.secadoSeg),
    maillard: fase(t.secadoSeg, t.crackSeg),
    desarrollo: fase(t.crackSeg, t.descargaSeg),
  }
}

/** Segundos antes de cada minuto en que suena la alarma y se enciende el aviso. */
export const SEGUNDOS_AVISO = 10

/** Si el cronómetro va en los últimos segundos antes de marcar un minuto. */
export const enAviso = (transcurrido: number) =>
  transcurrido < MINUTO_MAXIMO * 60 && 60 - (transcurrido % 60) <= SEGUNDOS_AVISO

/**
 * Lecturas con el minuto 0, que es la carga: su temperatura siempre es la de carga. No se guarda en la base;
 * sale de los datos de arranque, así que si se corrige la temperatura de carga la curva también cambia.
 */
function conCarga(t: Pick<Tostion, 'lecturas' | 'aireInicial' | 'llamaInicial' | 'tempCarga' | 'iniciadaAt'>): Lectura[] {
  if (t.tempCarga === null || (!t.iniciadaAt && !t.lecturas.length)) return t.lecturas
  const guardada = t.lecturas.find((l) => l.segundo === 0)
  const carga: Lectura = {
    id: 'carga', segundo: 0, tempTambor: null, aire: t.aireInicial, llama: t.llamaInicial, ...guardada, tempGrano: t.tempCarga,
  }
  return [carga, ...t.lecturas.filter((l) => l.segundo !== 0)]
}

/**
 * Punto de quiebre (inflexión): la lectura con la temperatura más baja después de la carga, cuando el grano deja de
 * enfriar el tambor y la curva empieza a subir. null mientras la temperatura siga bajando, salvo que se haya anotado a mano.
 */
export function puntoQuiebre(lecturas: Lectura[]): (Lectura & { tempGrano: number }) | null {
  const con = lecturas.filter((l): l is Lectura & { tempGrano: number } => l.tempGrano !== null)
  const despues = con.filter((l) => l.segundo > 0)
  if (!despues.length) return null
  const min = despues.reduce((a, b) => (b.tempGrano < a.tempGrano ? b : a))
  const carga = con.find((l) => l.segundo === 0)
  if (carga && min.tempGrano >= carga.tempGrano) return null
  const yaSube = despues.some((l) => l.segundo > min.segundo && l.tempGrano > min.tempGrano)
  return yaSube || esQuiebreAnotado(min) ? min : null
}

/** Las lecturas de cada minuto van en el minuto exacto; las demás son el punto de quiebre anotado a mano. */
export const esQuiebreAnotado = (l: Pick<Lectura, 'segundo'>) => l.segundo % 60 !== 0

/**
 * Lecturas en orden desde la carga (minuto 0), con aire y llama completos: si una lectura no los trae, siguen como en
 * la anterior (o como arrancó la tostión). Así la tabla y la gráfica muestran el valor vigente en cada minuto.
 */
export function lecturasCompletas(t: Pick<Tostion, 'lecturas' | 'aireInicial' | 'llamaInicial' | 'tempCarga' | 'iniciadaAt'>): Lectura[] {
  let aire = t.aireInicial
  let llama = t.llamaInicial
  return [...conCarga(t)].sort((a, b) => a.segundo - b.segundo).map((l) => {
    aire = l.aire ?? aire
    llama = l.llama ?? llama
    return { ...l, aire, llama }
  })
}

/** Hasta qué minuto llega la curva: 12 como mínimo, más si hay datos después. */
export function minutoFinal(t: Pick<Tostion, 'lecturas' | 'descargaSeg'>, minimo = 12) {
  const ultimo = Math.max(0, t.descargaSeg ?? 0, ...t.lecturas.map((l) => l.segundo))
  return Math.max(minimo, Math.ceil(ultimo / 60))
}
