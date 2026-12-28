import { destinations, mapRadius, type Region, type Destination } from './geography.ts'

export type Filter = Region | 'All'
type Position = { x: number; z: number }
export type Marker = {
  x: number
  y: number
  anchorX: number
  anchorY: number
  site: Destination
  number: number
}

export function chartLayout(aircraft: Position, filter: Filter, size: number) {
  const visible = destinations.filter((site) => filter === 'All' || site.region === filter)
  // The overview always includes the aircraft. Regional maps frame just their destinations.
  const extent: Position[] = filter === 'All' ? [...visible, aircraft] : visible
  const xs = extent.map((p) => p.x),
    zs = extent.map((p) => p.z)
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs)
  const radius = Math.min(mapRadius, Math.max(maxX - minX, maxZ - minZ) * 0.59)
  const centered = (mid: number) => Math.max(radius - mapRadius, Math.min(mapRadius - radius, mid))
  const cx = centered((minX + maxX) / 2),
    cz = centered((minZ + maxZ) / 2)
  const scale = size / (2 * radius)
  const px = (x: number) => (x - cx) * scale + size / 2
  const py = (z: number) => (z - cz) * scale + size / 2
  const markers: Marker[] = []
  const spacing = 63
  for (const site of visible) {
    const anchorX = px(site.x),
      anchorY = py(site.z)
    // Try the true position first, then the nearest free point around it.
    // The map draws a leader to the anchor for close pairs like the two arenas.
    let best = Infinity,
      x = anchorX,
      y = anchorY
    for (let ring = 0; ring <= 12 && !Number.isFinite(best); ring++) {
      const steps = Math.max(1, ring * 12)
      for (let i = 0; i < steps; i++) {
        const angle = (i * Math.PI * 2) / steps
        const u = anchorX + Math.cos(angle) * ring * spacing * 0.55
        const v = anchorY + Math.sin(angle) * ring * spacing * 0.55
        if (u < 34 || u > size - 34 || v < 34 || v > size - 34) continue
        if (Math.hypot(u - px(aircraft.x), v - py(aircraft.z)) < spacing) continue
        if (markers.some((m) => Math.hypot(m.x - u, m.y - v) < spacing)) continue
        // Avoid displacing the next marker if another direction is free.
        const score = visible.filter(
          (s) => s !== site && Math.hypot(u - px(s.x), v - py(s.z)) < spacing,
        ).length
        if (score < best) {
          best = score
          x = u
          y = v
        }
      }
    }
    markers.push({ x, y, anchorX, anchorY, site, number: destinations.indexOf(site) + 1 })
  }
  return { markers, cx, cz, radius }
}
