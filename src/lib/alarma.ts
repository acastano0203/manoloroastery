/** Pitido corto con Web Audio (sin archivos). El navegador solo deja sonar después de que el usuario toca la página. */
let ctx: AudioContext | null = null

function contexto(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  ctx ??= new Ctx()
  return ctx
}

/** Llamar en un toque del usuario (p. ej. al iniciar) para que luego pueda sonar sola. */
export function prepararAlarma() {
  void contexto()?.resume()
}

/** Tres pitidos y una vibración, para avisar sin mirar la pantalla. */
export function sonarAlarma() {
  navigator.vibrate?.([200, 100, 200, 100, 200])
  const c = contexto()
  if (!c) return
  void c.resume()
  for (let i = 0; i < 3; i++) {
    const inicio = c.currentTime + i * 0.3
    const osc = c.createOscillator()
    const vol = c.createGain()
    osc.type = 'square'
    osc.frequency.value = 1000
    vol.gain.setValueAtTime(0.25, inicio)
    vol.gain.exponentialRampToValueAtTime(0.001, inicio + 0.2)
    osc.connect(vol).connect(c.destination)
    osc.start(inicio)
    osc.stop(inicio + 0.2)
  }
}
