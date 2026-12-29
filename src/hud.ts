import { createMinimap, locateStreet, type Location } from './minimap.ts'
import { Vector3 } from 'three'
import {
  createElement,
  Keyboard,
  VolumeX,
  Volume2,
  Camera,
  Maximize,
  Minimize,
  Pause,
  Play,
  Gauge,
  Mountain,
  Map,
  X,
  RotateCcw,
  RotateCw,
  Plus,
  Minus,
  MapPin,
  CircleCheck,
  Plane,
  Helicopter,
  PlaneTakeoff,
  PlaneLanding,
  CarFront,
  Footprints,
  ChevronDown,
  Sun,
  Sunrise,
  Sunset,
  Moon,
} from 'lucide'
import { chartLayout, type Filter, type Marker } from './chart.ts'
import { mapRadius, shoreline, destinations, type Destination, regions } from './geography.ts'
import { radians, type Aircraft, type Flight } from './flight.ts'
import type { StreetMode, Explorer } from './explore.ts'
import type { World } from './scene.ts'

export const element = (id: string) => document.getElementById(id)!
const icons = {
  plane: Plane,
  helicopter: Helicopter,
  takeoff: PlaneTakeoff,
  landing: PlaneLanding,
  car: CarFront,
  walk: Footprints,
  down: ChevronDown,
  sun: Sun,
  sunrise: Sunrise,
  sunset: Sunset,
  moon: Moon,
  pin: MapPin,
  keyboard: Keyboard,
  muted: VolumeX,
  sound: Volume2,
  camera: Camera,
  expand: Maximize,
  shrink: Minimize,
  pause: Pause,
  play: Play,
  speed: Gauge,
  altitude: Mountain,
  map: Map,
  close: X,
  reset: RotateCcw,
  loop: RotateCw,
  plus: Plus,
  minus: Minus,
}
export function iconButton(id: string, icon: keyof typeof icons, label: string) {
  const button = element(id)
  button.title = label
  button.setAttribute('aria-label', label)
  button.replaceChildren(createElement(icons[icon]))
}

const planeBindings = [
  ['Climb / descend', 'S', 'W'],
  ['Turn left / right', 'A', 'D'],
  ['Throttle up / down', '↑', '↓'],
  ['Fly a loop', 'L'],
]
const helicopterBindings = [
  ['Forward / reverse', 'W', 'S'],
  ['Turn left / right', 'A', 'D'],
  ['Climb / descend', '↑', '↓'],
]
const common = [
  ['Fly / drive / walk', '1', '2', '3'],
  ['Time of day', 'T'],
  ['City map', 'M'],
  ['Sound', 'U'],
  ['Restart downtown', 'R'],
  ['Hide instruments', 'I'],
  ['Pause / resume', 'Space'],
]
export function initInterface() {
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    el.replaceWith(createElement(icons[el.dataset.icon as keyof typeof icons]))
  })
  setMode('plane')
}
export function setMode(mode: Aircraft | StreetMode) {
  document.body.dataset.mode = mode === 'plane' ? 'fly' : mode
  const helicopter = mode === 'helicopter',
    flying = mode === 'plane' || helicopter,
    driving = mode === 'drive'
  const touch = matchMedia('(pointer:coarse)').matches
  for (const id of ['fly', 'drive', 'walk'])
    element(id).setAttribute('aria-pressed', String((flying ? 'fly' : mode) === id))
  element('fly').firstElementChild!.replaceWith(createElement(helicopter ? Helicopter : Plane))
  const name = { plane: 'Free flight', helicopter: 'Helicopter', drive: 'Taxi', walk: 'On foot' }
  element('mode-name').textContent = name[mode]
  element('speed-label').textContent = mode === 'plane' ? 'Airspeed' : 'Speed'
  element('rotor-status').hidden = !helicopter
  element('loop').hidden = helicopter
  const title = { plane: 'Flight', helicopter: 'Helicopter', drive: 'Driving', walk: 'Walking' }
  element('guide-title').textContent = title[mode] + ' controls'
  const guide = element('touch-guide')
  const note = element('guide-note')
  let movement: string[][]
  if (helicopter) {
    movement = helicopterBindings
    guide.textContent =
      'Push the stick up to fly forward or pull down to reverse. Move left or right to turn. Hold + to climb or − to descend.'
    note.textContent =
      'Release the controls to hover. Drag to look around. The camera holds your view until you fly away.'
    element('faster').setAttribute('aria-label', 'Climb')
    element('slower').setAttribute('aria-label', 'Descend')
  } else if (flying) {
    movement = planeBindings
    guide.textContent =
      'Pull the stick down to climb, push up to descend. Move left or right to turn. Use + and − for throttle. Tap the loop button for a vertical loop.'
    note.textContent =
      'Drag to look around. Select Fly to hover in a helicopter or practice at El Dorado. Clearance assist helps you avoid terrain and buildings.'
    iconButton('loop', 'loop', 'Loop')
    element('faster').setAttribute('aria-label', 'More throttle')
    element('slower').setAttribute('aria-label', 'Less throttle')
  } else {
    movement = [
      [driving ? 'Accelerate / brake or reverse' : 'Forward / back', 'W', 'S'],
      ['Turn left / right', 'A', 'D'],
      [driving ? 'Park and walk' : 'Return to taxi', 'E'],
      ...(!driving ? [['Run', 'Shift']] : []),
    ]
    guide.textContent =
      'Use the stick to turn and move. Hold + to move forward or − to back up. Tap the ' +
      (driving ? 'footprints to park and get out.' : 'car to return to your taxi.')
    note.textContent = driving
      ? 'Drag to look around. Switch to Walk to park and explore, then choose Drive to return to your taxi.'
      : 'Drag to look around. Choose a landmark on the map to explore it on foot. Switch to Drive to return to your taxi.'
    iconButton('loop', driving ? 'walk' : 'car', driving ? 'Park and walk' : 'Return to taxi')
    element('faster').setAttribute('aria-label', 'Forward')
    element('slower').setAttribute('aria-label', 'Brake or reverse')
  }
  element('stick').setAttribute(
    'aria-label',
    mode === 'plane' ? 'Turn, pull down to climb or push up to descend' : 'Turn and move',
  )
  if (!touch)
    document.querySelector('.bindings')!.innerHTML = [
      ...movement,
      ...(mode === 'walk' ? [] : [['Switch camera', 'C']]),
      ...common,
    ]
      .map(
        ([name, ...keys]) =>
          '<div><span>' + name + '</span>' + keys.map((k) => '<kbd>' + k + '</kbd>').join('') + '</div>',
      )
      .join('')
}

const lake = destinations.find((s) => s.id === 'simon')!
const water = new Path2D()
for (const [x, z] of shoreline) water.lineTo(lake.x + x, lake.z + z)
water.closePath()
const map = new Image()
map.src = '/world/map.webp'
const mapCanvas = element('radar') as HTMLCanvasElement
const chart = element('chart-map') as HTMLCanvasElement
const compassPoints = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const plane = new Path2D(
  'M0 -21 Q4 -20 4 -13 L4 -6 L18 3 L18 8 L4 4 L3 14 L8 18 L8 21 L0 19 L-8 21 L-8 18 L-3 14 L-4 4 L-18 8 L-18 3 L-4 -6 L-4 -13 Q-4 -20 0 -21',
)

let filter: Filter = 'All'
let markers: Marker[] = []
let highlighted: Destination | undefined
const pointer = new Path2D('M0 -17 L13 14 L0 8 L-13 14 Z')
type LocalMap = { draw: ReturnType<typeof createMinimap>; diameter: number; location: Location }
function drawMap(f: Flight | Explorer, visited: Set<string>, large: boolean, local?: LocalMap) {
  const player = 'mode' in f ? f : undefined
  const canvas = large ? chart : mapCanvas
  const ctx = canvas.getContext('2d')!
  const size = canvas.width
  const layout = large ? chartLayout(f, filter, size) : undefined
  const radius = layout?.radius ?? (player ? (player.mode === 'drive' ? 300 : 130) : local ? 1000 : 2750)
  const cx = layout?.cx ?? f.x
  const cz = layout?.cz ?? f.z
  const factor = size / (2 * radius)
  const sx = (x: number) => (x - cx) * factor + size / 2
  const sy = (z: number) => (z - cz) * factor + size / 2
  ctx.fillStyle = '#345a50'
  ctx.fillRect(0, 0, size, size)
  if (map.naturalWidth) {
    ctx.drawImage(map, sx(-mapRadius), sy(-mapRadius), mapRadius * 2 * factor, mapRadius * 2 * factor)
  }
  ctx.save()
  ctx.translate(sx(0), sy(0))
  ctx.scale(factor, factor)
  ctx.fillStyle = '#32859a'
  ctx.fill(water)
  ctx.restore()
  if (local) {
    local.draw(
      ctx,
      f,
      radius,
      local.diameter,
      local.location,
      player?.parked ? [...destinations, player.parked] : destinations,
    )
    if (player?.parked) {
      ctx.fillStyle = '#ffca35'
      ctx.strokeStyle = '#162d34'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(sx(player.parked.x), sy(player.parked.z), 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  if (!large) {
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.rotate(f.heading)
    ctx.fillStyle = '#ffda5945'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, size / 2, -2.06, -1.08)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = '#fcffff40'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size * 0.32, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (layout) {
    markers = layout.markers
    for (const { x, y, anchorX, anchorY } of markers) {
      if (x === anchorX && y === anchorY) continue
      ctx.strokeStyle = '#ffffffdc'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(anchorX, anchorY)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(anchorX, anchorY, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const pins =
    layout?.markers ?? destinations.map((site) => ({ site, x: sx(site.x), y: sy(site.z), number: 0 }))
  for (const { site, x, y, number } of pins) {
    const focused = large && highlighted === site
    ctx.beginPath()
    ctx.arc(x, y, large ? 27 : 7, 0, Math.PI * 2)
    ctx.fillStyle = visited.has(site.id) ? '#91ebac' : '#ffca35'
    ctx.fill()
    ctx.strokeStyle = focused ? '#ffffff' : '#162d34'
    ctx.lineWidth = focused ? 7 : 3
    ctx.stroke()
    if (large) {
      ctx.font = 'bold 30px sans-serif'
      ctx.fillStyle = '#132937'
      ctx.textAlign = 'center'
      ctx.fillText(String(number), x, y + 10)
    }
  }
  ctx.save()
  ctx.translate(sx(f.x), sy(f.z))
  ctx.rotate(f.heading)
  ctx.scale(1.35, 1.35)
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#102637'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  const marker = 'aircraft' in f && f.aircraft === 'plane' ? plane : pointer
  ctx.stroke(marker)
  ctx.fill(marker)
  ctx.restore()
}

export function createHud(
  world: World,
  actor: () => Flight | Explorer,
  startAt: (site: Destination) => void,
) {
  const minimap = element('minimap')
  const caption = element('street')
  const street = element('street-name')
  const local: LocalMap = { draw: createMinimap(world.streets), diameter: 110, location: { name: '' } }
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width) local.diameter = entry.contentRect.width
  }).observe(mapCanvas)
  let sampled: { x: number; z: number; elapsed: number } | undefined
  function drawRadar() {
    const f = actor()
    if (document.body.dataset.state !== 'flying') {
      drawMap(f, visited, false)
      return
    }
    if ('mode' in f) {
      local.location = f.location
      sampled = undefined
    } else if (!sampled || f.elapsed < sampled.elapsed || Math.hypot(f.x - sampled.x, f.z - sampled.z) > 18) {
      // Limit label changes at flying speed. A reset or map jump resolves immediately.
      const previous =
        sampled && f.elapsed >= sampled.elapsed && Math.hypot(f.x - sampled.x, f.z - sampled.z) < 60
          ? local.location.name
          : ''
      local.location = f.runwayMode
        ? { name: 'Aeropuerto El Dorado' }
        : locateStreet(world.streets, f, 'fly', previous)
      sampled = { x: f.x, z: f.z, elapsed: f.elapsed }
    }
    const { name, near } = local.location
    const title = (near ? 'Near ' : '') + name
    if (street.textContent !== title) {
      caption.hidden = false
      street.textContent = title
      minimap.setAttribute('aria-label', 'Open city map · ' + title)
      minimap.title = title + ' · City map (M)'
    }
    drawMap(f, visited, false, local)
  }
  let visited = new Set<string>()
  try {
    const saved = JSON.parse(localStorage.getItem('bogota:visited') || '[]')
    visited = new Set(destinations.filter((s) => saved.includes(s.id)).map((s) => s.id))
  } catch {
    /* Storage may be disabled. */
  }
  const ticks = Array.from({ length: 27 }, () => {
    const tick = document.createElement('span')
    element('tape').append(tick)
    return tick
  })
  const labels = destinations.map((site, i) => {
    const node = document.createElement('div')
    node.className = 'poi'
    node.innerHTML = '<div class="pin">' + site.name + '<span></span></div>'
    const pin = node.firstElementChild!
    pin.prepend(createElement(visited.has(site.id) ? CircleCheck : MapPin))
    element('labels').append(node)
    const btn = document.createElement('button')
    btn.innerHTML = '<span>' + (i + 1) + '</span>' + site.name
    btn.classList.toggle('seen', visited.has(site.id))
    btn.dataset.site = site.id
    btn.onclick = () => startAt(site)
    btn.onmouseenter = btn.onfocus = () => highlight(site)
    btn.onmouseleave = btn.onblur = () => highlight(undefined)
    element('destinations').append(btn)
    const position = new Vector3(site.x, world.ground(site.x, site.z) + site.height * site.scale, site.z)
    return { node, site, position, btn, pin, distance: node.querySelector('span')! }
  })
  function highlight(site?: Destination) {
    if (highlighted === site) return
    highlighted = site
    for (const label of labels) label.btn.classList.toggle('highlight', label.site === site)
    drawMap(actor(), visited, true)
  }
  const filters = (['All', ...regions] as const).map((region) => {
    const button = document.createElement('button')
    button.textContent = region
    button.onclick = () => {
      filter = region
      showMap()
    }
    element('regions').append(button)
    return { region, button }
  })
  const markerAt = (e: MouseEvent) => {
    const bounds = chart.getBoundingClientRect()
    const x = ((e.clientX - bounds.left) * chart.width) / bounds.width
    const y = ((e.clientY - bounds.top) * chart.height) / bounds.height
    return markers.find((m) => Math.hypot(m.x - x, m.y - y) < 31)
  }
  chart.onmousemove = (e) => {
    const marker = markerAt(e)
    chart.style.cursor = marker ? 'pointer' : 'default'
    chart.title = marker?.site.name ?? ''
    highlight(marker?.site)
    if (marker) {
      const button = labels.find((l) => l.site === marker.site)!.btn
      const list = element('destinations')
      if (
        button.offsetTop < list.scrollTop ||
        button.offsetTop + button.offsetHeight > list.scrollTop + list.clientHeight
      )
        list.scrollTop = button.offsetTop - list.clientHeight / 2 + button.offsetHeight / 2
    }
  }
  chart.onmouseleave = () => highlight(undefined)
  chart.onclick = (e) => {
    const marker = markerAt(e)
    if (marker) startAt(marker.site)
  }
  const v = new Vector3()
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
  let notice = '',
    until = 0
  function toast(message: string) {
    notice = message
    until = performance.now() + 2400
  }
  function update() {
    const flight = actor()
    const explorer = 'mode' in flight ? flight : undefined
    const { x, y, z, heading, throttle, speed } = flight
    const degrees = (((heading / radians) % 360) + 360) % 360
    const headingText = String(Math.round(degrees) % 360).padStart(3, '0') + '°'
    element('heading').textContent = headingText
    const left = Math.floor(degrees / 5) * 5 - 65
    for (let i = 0; i < ticks.length; i++) {
      const tick = ticks[i],
        value = left + i * 5
      const normalized = (value + 360) % 360
      const isCardinal = normalized % 45 === 0
      tick.className = isCardinal ? 'major cardinal' : normalized % 15 === 0 ? 'major' : ''
      tick.textContent = isCardinal
        ? compassPoints[normalized / 45]
        : normalized % 15 === 0
          ? String(normalized)
          : ''
      tick.style.left = 50 + (value - degrees) * 0.9 + '%'
    }
    element('altitude').textContent = number.format(y)
    element('speed').textContent = String(Math.round(Math.abs(speed) * 3.6))
    if ('aircraft' in flight && flight.aircraft === 'helicopter') {
      const rate = Math.round(flight.climbRate)
      const motion = speed > 0 ? 'Forward' : speed < 0 ? 'Reverse' : 'Hovering'
      element('motion').textContent = rate > 0 ? 'Climbing' : rate < 0 ? 'Descending' : motion
      element('vertical-speed').textContent = (rate > 0 ? '+' : '') + rate + ' m/s'
    } else {
      const power = Math.round(throttle * 100) + '%'
      element('throttle').textContent = power
      element('fill').style.width = power
    }
    const placed: { x: number; y: number; space: number }[] = []
    // The selected destination has priority over distant pins in the same line of sight.
    const target = labels.find((l) => l.site === flight.destination)
    const visibleOrder = target ? [target, ...labels.filter((l) => l !== target)] : labels
    for (const label of visibleOrder) {
      const { site, position, node, pin } = label
      const d = Math.hypot(site.x - x, site.z - z)
      if (
        (explorer || flight.distance > 50) &&
        d < (explorer ? 210 : 380) &&
        Math.abs(position.y - y) < 650 &&
        !visited.has(site.id)
      ) {
        visited.add(site.id)
        toast('Discovered ' + site.name + ' · ' + visited.size + '/' + destinations.length)
        pin.firstChild!.replaceWith(createElement(CircleCheck))
        label.btn.classList.add('seen')
        try {
          localStorage.setItem('bogota:visited', JSON.stringify([...visited]))
        } catch {
          /* Session only. */
        }
      }
      v.copy(position).project(world.camera)
      const px = ((1 + v.x) * innerWidth) / 2,
        py = ((1 - v.y) * innerHeight) / 2
      const compact = innerWidth < 875 || innerHeight < 560
      const space = (compact ? 48 : 56) + site.name.length * (compact ? 2.9 : 3.5)
      const top = innerWidth < 640 ? 237 : innerHeight < 520 ? 110 : 153
      const hide =
        v.z > 1 ||
        v.z < -1 ||
        (explorer && d < 10) ||
        d > (explorer ? 800 : 5400) ||
        py < top ||
        py > innerHeight * 0.61 ||
        px < space ||
        px > innerWidth - space ||
        placed.length >= (innerWidth < 640 ? 1 : 2) ||
        placed.some((p) => Math.abs(p.x - px) < space + p.space && Math.abs(p.y - py) < 95)
      node.hidden = hide
      if (hide) continue
      placed.push({ x: px, y: py, space })
      node.style.transform =
        'translate(' + Math.round(px) + 'px,' + Math.round(py) + 'px) translate(-50%,-100%)'
      label.distance.textContent = d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'
    }
    element('notice').textContent = performance.now() < until ? notice : flight.assistance
    drawRadar()
  }
  function showMap() {
    highlighted = undefined
    for (const { region, button } of filters) button.setAttribute('aria-pressed', String(filter === region))
    for (const { site, btn } of labels) {
      btn.hidden = filter !== 'All' && filter !== site.region
      btn.classList.remove('highlight')
    }
    element('destinations').scrollTop = 0
    drawMap(actor(), visited, true)
    element('found').textContent = visited.size + ' of ' + destinations.length + ' discovered.'
  }
  map.onload = () => {
    drawRadar()
    showMap()
  }
  return { update, toast, showMap }
}
