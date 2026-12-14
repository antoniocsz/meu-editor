/** Batidas de uma música, para alinhar cortes, legendas e destaques ao ritmo. */
export interface BeatAnalysis {
  assetId: string
  /** Andamento estimado, em batidas por minuto. */
  bpm: number
  /** Tempo de cada batida, em segundos desde o início do arquivo. */
  beats: number[]
  durationSeconds: number
}
