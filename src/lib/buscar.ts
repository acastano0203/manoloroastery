import { norm } from './format'

const PESO = /(\d+(?:\.\d+)?)\s*(kilogramos?|kilos?|kgs?|k|gramos?|grs?|g)\b/g

/** Sin tildes ni mayúsculas, y con punto decimal: "2,5 Kg" → "2.5 kg", "2.500 g" → "2500 g". */
const limpiar = (t: string) =>
  norm(t).replace(/(\d),(?=\d)/g, '$1.').replace(/(\d)\.(\d{3})(?=\s*(?:gramos?|grs?|g)\b)/g, '$1$2').trim()

const enGramos = (n: string, unidad: string) => Math.round(Number(n) * (unidad.startsWith('k') ? 1000 : 1))

/** El texto donde se busca, con cada peso también en gramos y en kilos: así "2,5 kg" encuentra "2500GR". */
function indexar(t: string) {
  const l = limpiar(t)
  const pesos = [...l.matchAll(PESO)].map((m) => enGramos(m[1], m[2])).map((g) => `${g}g ${g / 1000}kg`)
  return ` ${[l, ...pesos].join(' ')}`
}

/**
 * Compara lo escrito con un resultado, como un LIKE '%…%' por cada palabra: en cualquier orden, sin importar
 * tildes ni mayúsculas, y con los pesos en cualquier unidad. Devuelve qué tan bien coincide:
 * 0 el nombre empieza así · 1 cada palabra empieza una del nombre · 2 está dentro del nombre · 3 está en lo demás · -1 no coincide.
 */
export function puntaje(busqueda: string, nombre: string, demas = ''): number {
  const q = limpiar(busqueda)
  if (!q) return 0
  // Un peso debe empezar igual: "50 g" no es "250 g".
  const palabras = q.replace(PESO, (_, n: string, u: string) => ` ${enGramos(n, u)}g `).split(/\s+/).filter(Boolean)
    .map((p) => (/^\d+g$/.test(p) ? ` ${p}` : p))
  const enNombre = indexar(nombre)
  if (enNombre.startsWith(` ${q}`)) return 0
  if (palabras.every((p) => enNombre.includes(` ${p.trim()}`))) return 1
  if (palabras.every((p) => enNombre.includes(p))) return 2
  const todo = enNombre + indexar(demas)
  return palabras.every((p) => todo.includes(p)) ? 3 : -1
}

export const coincide = (busqueda: string, ...textos: Array<string | null | undefined>) =>
  puntaje(busqueda, textos.filter(Boolean).join(' ')) >= 0

/** Los que coinciden, primero los que mejor lo hacen (a igual coincidencia se respeta el orden de la lista). */
export function buscar<T>(lista: readonly T[], busqueda: string, nombre: (x: T) => string, demas?: (x: T) => string): T[] {
  if (!busqueda.trim()) return [...lista]
  return lista
    .map((x) => ({ x, p: puntaje(busqueda, nombre(x), demas?.(x)) }))
    .filter((r) => r.p >= 0)
    .sort((a, b) => a.p - b.p)
    .map((r) => r.x)
}
