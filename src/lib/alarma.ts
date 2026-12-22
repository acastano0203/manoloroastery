/** Alarma con Web Audio (sin archivos). El navegador solo deja sonar después de que el usuario toca la página. */
let ctx: AudioContext | null = null
let salida: AudioNode | null = null

function contexto(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!ctx) {
    ctx = new Ctx()
    // El compresor deja subir el volumen al máximo sin que el parlante distorsione.
    const compresor = ctx.createDynamicsCompressor()
    compresor.threshold.value = -6
    compresor.ratio.value = 12
    compresor.connect(ctx.destination)
    salida = compresor
  }
  return ctx
}

/** Llamar en un toque del usuario (p. ej. al iniciar) para que luego pueda sonar sola. */
export function prepararAlarma() {
  void contexto()?.resume()
}

/**
 * Un golpe de alarma que dura menos de un segundo: dos pitidos fuertes y agudos (tono alto, que se oye
 * sobre el ruido de la tostadora) y una vibración. Se llama cada segundo para que suene seguido.
 */
export function sonarAlarma() {
  navigator.vibrate?.([350, 100, 350])
  const c = contexto()
  if (!c || !salida) return
  void c.resume()
  for (let i = 0; i < 2; i++) {
    const inicio = c.currentTime + i * 0.45
    const vol = c.createGain()
    vol.gain.setValueAtTime(1, inicio)
    vol.gain.setValueAtTime(1, inicio + 0.3)
    vol.gain.exponentialRampToValueAtTime(0.001, inicio + 0.38)
    vol.connect(salida)
    // Dos tonos juntos suenan más fuerte y más «de alarma» que uno solo.
    for (const f of [2700, 3200]) {
      const osc = c.createOscillator()
      osc.type = 'square'
      osc.frequency.value = f
      osc.connect(vol)
      osc.start(inicio)
      osc.stop(inicio + 0.4)
    }
  }
}
