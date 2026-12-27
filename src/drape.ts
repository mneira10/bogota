import { cellSize } from './geography.ts'

// A strip can cross several hillsides, even between adjacent road samples.
// Cut it on the exact three families of lines used by makeElevation. Heights
// interpolated by the GPU are then on the same plane as the terrain below.
export type StripPoint = { x: number; z: number; across: number; along: number; lift: number; margin: number }

function axis(p: StripPoint, i: number) {
  return i === 0 ? p.x : i === 1 ? p.z : p.x + p.z
}

export function drape(poly: StripPoint[], emit: (points: StripPoint[]) => void, start = 0) {
  for (let i = start; i < 3; i++) {
    let min = Infinity,
      max = -Infinity
    for (const p of poly) {
      const v = axis(p, i)
      min = Math.min(min, v)
      max = Math.max(max, v)
    }
    const line = Math.ceil((min + 0.00001) / cellSize) * cellSize
    if (line >= max - 0.00001) continue
    const low: StripPoint[] = [],
      high: StripPoint[] = []
    let a = poly[poly.length - 1],
      da = axis(a, i) - line
    for (const b of poly) {
      const db = axis(b, i) - line
      if (da * db < 0) {
        const t = da / (da - db)
        const mid = {
          x: a.x + t * (b.x - a.x),
          z: a.z + t * (b.z - a.z),
          across: a.across + t * (b.across - a.across),
          along: a.along + t * (b.along - a.along),
          lift: a.lift + t * (b.lift - a.lift),
          margin: a.margin + t * (b.margin - a.margin),
        }
        low.push(mid)
        high.push(mid)
      }
      if (db <= 0) low.push(b)
      if (db >= 0) high.push(b)
      a = b
      da = db
    }
    drape(low, emit, i + 1)
    drape(high, emit, i)
    return
  }
  emit(poly)
}
