/** Batida mais próxima de `time` dentre as que passam no filtro; `null` sem candidatas. */
export function nearestBeat(beats: number[], time: number, accept: (beat: number) => boolean = () => true) {
  let best: number | null = null
  for (const beat of beats) {
    if (!accept(beat)) continue
    if (best === null || Math.abs(beat - time) < Math.abs(best - time)) best = beat
  }
  return best
}

/** Batida seguinte (direction 1) ou anterior (-1) a `time`, com folga para não ficar parado na atual. */
export function stepBeat(beats: number[], time: number, direction: 1 | -1) {
  if (direction > 0) return beats.find((beat) => beat > time + 0.05) ?? null
  for (let index = beats.length - 1; index >= 0; index--) {
    if (beats[index]! < time - 0.05) return beats[index]!
  }
  return null
}
