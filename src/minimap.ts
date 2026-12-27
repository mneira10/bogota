import { along, deckHeight, distanceTo, project, type Street, type Streets } from './streets.ts'
import { footprintOf, sites } from './geography.ts'
import type { Mode } from './explore.ts'

type Point = { x: number; z: number }
type Pose = Point & { heading: number; deck?: number }
export type Location = { name: string; road?: Street; near?: boolean }
const places = sites.map(footprintOf)

// The nearest centreline can be a bus lane or the road crossing under
// the front axle. Prefer the road we are following through a junction.
export function locateStreet(network: Streets, p: Pose, mode: Mode, previous = ''): Location {
  const flying = mode === 'fly'
  const radius = flying ? 90 : 38
  const anglePenalty = mode === 'drive' ? 7 : flying ? 3 : 1
  const continuity = flying ? 14 : mode === 'drive' ? 2.5 : 1.5
  const dx = Math.sin(p.heading),
    dz = -Math.cos(p.heading)
  let best = Infinity,
    gap = Infinity,
    road: Street | undefined
  for (const s of network.nearby(p.x, p.z, radius)) {
    if (!s.name || s.bus) continue
    if (!flying && Math.abs(deckHeight(s, project(s, p.x, p.z)) - (p.deck ?? 0)) > 1) continue
    const distance = distanceTo(s, p.x, p.z)
    const offset = distance - s.half
    const alignment = Math.abs(s.dx * dx + s.dz * dz)
    const score = offset + (1 - alignment) * anglePenalty - (s.name === previous ? continuity : 0)
    if (score < best) {
      best = score
      gap = offset
      road = s
    }
  }
  if (!road || gap > 5) {
    const place = places.find(({ distance }) => distance(p.x, p.z) <= 0)
    if (place) return { name: place.site.name }
  }
  if (!road) return { name: 'Bogotá' }
  return { name: road.name, road, near: !flying && gap > 5 }
}

// Abbreviate nearby roads but distinguish numbered calles from carreras. Keep the full name in the caption.
export function shortStreet(name: string) {
  return name
    .replace(/^Avenida Calle /, 'Av. Cl. ')
    .replace(/^Avenida Carrera /, 'Av. Cra. ')
    .replace(/^Avenida /, 'Av. ')
    .replace(/^Calle /, 'Cl. ')
    .replace(/^Carrera /, 'Cra. ')
    .replace(/^Diagonal /, 'Dg. ')
    .replace(/^Transversal /, 'Tv. ')
    .replace(/^Autopista /, 'Aut. ')
}

type Label = { x: number; y: number; text: string; angle: number }
type Obstacle = { x: number; y: number; r: number }
export function streetLabels(
  roads: Street[],
  current: string,
  center: Point,
  radius: number,
  size: number,
  pins: Obstacle[],
  measure: (text: string) => number,
) {
  const r = size / 2,
    scale = r / radius
  const blocked = [...pins]
  // At flight scale even an avenue may be split into short segments between junctions.
  const minLength = (radius > 500 ? 2 : 6) / scale
  const candidates = []
  for (const road of roads) {
    if (road.bus || !road.name || road.name === current || road.length < minLength) continue
    // Reserve the centre for the player and favour longer, wider stretches.
    const d = project(road, center.x, center.z)
    const t = Math.max(road.length * 0.25, Math.min(d, road.length * 0.75))
    const p = along(road, t)
    const x = (p.x - center.x) * scale,
      y = (p.z - center.z) * scale
    const distance = Math.hypot(x, y)
    if (distance < r * 0.29 || distance > r * 0.83) continue
    const score = road.half * 5 + Math.min(42, road.length * scale) - Math.abs(distance - r * 0.59)
    candidates.push({ road, x, y, score })
  }
  const labels: Label[] = []
  const names = new Set<string>()
  for (const { road, x, y } of candidates.sort((a, b) => b.score - a.score)) {
    const text = shortStreet(road.name)
    if (names.has(text)) continue
    const width = measure(text)
    const half = width * 0.5 + 2
    const { dx, dz } = road
    // Check both ends of the lettering against the circular crop and
    // the whole line against the player, pins, north marker and map button.
    if (Math.max(Math.hypot(x + dx * half, y + dz * half), Math.hypot(x - dx * half, y - dz * half)) > r - 6)
      continue
    if (
      blocked.some((b) => {
        const u = b.x - x,
          v = b.y - y,
          t = Math.max(-half, Math.min(half, u * dx + v * dz))
        return Math.hypot(u - t * dx, v - t * dz) < b.r + 7
      })
    )
      continue
    const angle = Math.atan2(dz, dx)
    labels.push({ x: x + r, y: y + r, text, angle: dx < 0 ? angle - Math.sign(angle) * Math.PI : angle })
    names.add(text)
    blocked.push({ x, y, r: half + 3 })
    if (labels.length === (size < 140 ? 2 : 3)) break
  }
  return labels
}

export function createMinimap(network: Streets) {
  let local = new Path2D(),
    major = new Path2D(),
    bus = new Path2D()
  const named = new Map<string, Path2D>()
  const roads: Street[] = []
  let cachedX = Infinity,
    cachedZ = Infinity,
    cachedRadius = 0
  const widths = new Map<string, number>()
  let lastFont = ''
  return function draw(
    ctx: CanvasRenderingContext2D,
    center: Point,
    radius: number,
    diameter: number,
    location: Location,
    marks: Point[],
  ) {
    const size = ctx.canvas.width
    const factor = size / (2 * radius),
      ratio = size / diameter
    const aerial = radius > 500
    // Cache the surrounding street segments with a margin for motion.
    if (radius !== cachedRadius || Math.hypot(center.x - cachedX, center.z - cachedZ) > radius * 0.2) {
      // Keep the paths in world coordinates so they can pan across frames.
      local = new Path2D()
      major = new Path2D()
      bus = new Path2D()
      named.clear()
      roads.length = 0
      for (const s of network.nearby(center.x, center.z, radius * 1.23)) {
        const end = along(s, s.length)
        const arterial = s.half >= 4 || s.name.startsWith('Avenida ')
        if (s.bus || arterial || !aerial) {
          const path = s.bus ? bus : arterial ? major : local
          path.moveTo(s.x, s.z)
          path.lineTo(end.x, end.z)
          if (!s.bus && s.name) roads.push(s)
        }
        // Even a small side street can be the one under the aircraft.
        if (s.bus || !s.name) continue
        let path = named.get(s.name)
        if (!path) named.set(s.name, (path = new Path2D()))
        path.moveTo(s.x, s.z)
        path.lineTo(end.x, end.z)
      }
      cachedX = center.x
      cachedZ = center.z
      cachedRadius = radius
    }
    ctx.save()
    ctx.fillStyle = aerial ? '#102d3d66' : '#102d3da8'
    ctx.fillRect(0, 0, size, size)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const current = location.road?.name ?? ''
    const active = named.get(current)
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.scale(factor, factor)
    ctx.translate(-center.x, -center.z)
    function stroke(path: Path2D | undefined, color: string, width: number) {
      if (!path) return
      ctx.strokeStyle = color
      ctx.lineWidth = (width * ratio) / factor
      ctx.stroke(path)
    }
    stroke(local, '#8ba5a6', Math.max(1.25, (diameter * 2) / radius))
    stroke(major, '#d4ded9', Math.max(1.1, (diameter * 3.6) / radius))
    stroke(bus, '#e1937c', aerial ? 0.85 : 1.65)
    stroke(active, '#243839', Math.max(4.5, (diameter * 3.6) / radius + 2))
    stroke(active, '#ffcb3c', Math.max(2.6, (diameter * 3.6) / radius))
    ctx.restore()
    const r = diameter / 2
    const blocked = [
      { x: 0, y: 0, r: Math.max(8, r * 0.18) },
      { x: 0, y: -r + 11, r: 8 },
      { x: r - 16, y: r - 16, r: 19 },
      ...marks.map((p) => ({ x: ((p.x - center.x) * r) / radius, y: ((p.z - center.z) * r) / radius, r: 4 })),
    ]
    ctx.scale(ratio, ratio)
    ctx.font = '750 ' + (diameter < 125 ? 10 : 11) + 'px "DM Sans Variable",sans-serif'
    if (lastFont !== ctx.font) {
      widths.clear()
      lastFont = ctx.font
    }
    const measure = (text: string) => {
      if (!widths.has(text)) widths.set(text, ctx.measureText(text).width)
      return widths.get(text)!
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4faf9'
    ctx.strokeStyle = '#102c38'
    ctx.lineWidth = 3.5
    for (const label of streetLabels(roads, current, center, radius, diameter, blocked, measure)) {
      ctx.save()
      ctx.translate(label.x, label.y)
      ctx.rotate(label.angle)
      ctx.strokeText(label.text, 0, 0)
      ctx.fillText(label.text, 0, 0)
      ctx.restore()
    }
    ctx.restore()
  }
}
