import { useSyncExternalStore } from 'react'

/** Evento de Chrome y Edge que permite abrir la instalación desde un botón propio. */
interface EventoInstalar extends Event {
  prompt: () => Promise<unknown>
}

let evento: EventoInstalar | null = null
const oyentes = new Set<() => void>()

function guardar(e: EventoInstalar | null) {
  evento = e
  oyentes.forEach((f) => f())
}

/** Se llama antes de dibujar la app: el navegador avisa una sola vez y muy temprano. */
export function prepararInstalacion() {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Sin el aviso automático: también les saldría a los clientes en la solicitud de pedido.
    e.preventDefault()
    guardar(e as EventoInstalar)
  })
  window.addEventListener('appinstalled', () => guardar(null))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* La app funciona igual sin él. */ }) })
  }
}

/** Función para instalar la app, o null si ya está instalada o el navegador no lo permite. */
export function useInstalar() {
  const actual = useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => evento)
  if (!actual) return null
  return () => {
    // El navegador solo deja usar el evento una vez.
    guardar(null)
    void actual.prompt()
  }
}
