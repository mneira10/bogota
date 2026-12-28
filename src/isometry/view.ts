import { half, layouts, type DistrictId } from './district.ts'

const clamp = (x: number, bound: number) => Math.max(-bound, Math.min(bound, x))
export const slope = 1 / Math.sqrt(3)

// Work in the park's street axes. The three axes have equal projected
// length at a diagonal bearing and an elevation of asin(1 / sqrt(3)).
export class View {
  u = 0
  v = 0
  angle: number
  readonly id: DistrictId

  constructor(id: DistrictId) {
    this.id = id
    this.angle = this.initial
  }

  get initial() {
    return this.id === 'usaquen' ? Math.PI / 4 : Math.PI * 1.25
  }
  zoom = 1
  width = 1
  height = 1
  scale = 1
  min = 1
  max = 1

  get bearing() {
    return layouts[this.id].park.rotation + this.angle
  }
  get pixels() {
    return this.scale * this.zoom
  }

  resize(w: number, h: number) {
    this.width = w
    this.height = h
    this.scale =
      this.id === 'usaquen'
        ? Math.min(w / (w < h ? 110 : 166), h / 118)
        : Math.min(w / (w < h ? 177 : 246), h / 178)
    this.min = Math.min(w / 780, h / 520) / this.scale
    this.max = Math.max(w / 44, h / 76) / this.scale
    this.move(0, 0)
  }

  reset() {
    this.u = this.v = 0
    this.angle = this.initial
    this.zoom = 1
  }

  // Screen-space offset of a fixed point in the park's street axes.
  offset(u: number, v: number) {
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle)
    return {
      x: ((u - this.u) * c - (v - this.v) * s) * this.pixels,
      y: ((u - this.u) * s + (v - this.v) * c) * slope * this.pixels,
    }
  }

  // Keep the ground point under the previous gesture midpoint pinned to
  // the new one, including simultaneous two-finger translation and zoom.
  move(dx: number, dy: number, factor = 1, x = 0, y = 0) {
    const before = this.pixels
    this.zoom = Math.min(this.max, Math.max(this.min, this.zoom * factor))
    const horizontal = x / before - (x + dx) / this.pixels
    const depth = (y / before - (y + dy) / this.pixels) / slope
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle)
    const bound = Math.min(half - 8, half * (1 - this.min / this.zoom) * 1.5)
    this.u = clamp(this.u + c * horizontal + s * depth, bound)
    this.v = clamp(this.v - s * horizontal + c * depth, bound)
  }
}

export function controls(canvas: HTMLElement, view: View, draw: () => void) {
  const points = new Map<number, PointerEvent>()
  const center = () => {
    const [a, b = a] = points.values()
    return {
      x: (a.clientX + b.clientX - view.width) / 2,
      y: (a.clientY + b.clientY - view.height) / 2,
      span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    }
  }
  canvas.onpointerdown = (event) => {
    if (event.button !== 0 || points.size >= 2) return
    canvas.setPointerCapture(event.pointerId)
    points.set(event.pointerId, event)
  }
  canvas.onpointermove = (event) => {
    if (!points.has(event.pointerId)) return
    const a = center()
    points.set(event.pointerId, event)
    const b = center()
    view.move(b.x - a.x, b.y - a.y, b.span / a.span, a.x, a.y)
    draw()
  }
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (event) => {
        points.delete(event.pointerId)
      }
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode ? 18 : event.ctrlKey ? 4 : 1)
      view.move(
        0,
        0,
        Math.exp(-clamp(delta, 200) / 430),
        event.clientX - view.width / 2,
        event.clientY - view.height / 2,
      )
      draw()
    },
    { passive: false },
  )
  const actions: Record<string, () => void> = {
    in: () => view.move(0, 0, 1.5),
    out: () => view.move(0, 0, 1 / 1.5),
    left: () => {
      view.angle -= Math.PI / 2
    },
    right: () => {
      view.angle += Math.PI / 2
    },
    reset: () => view.reset(),
  }
  for (const [id, action] of Object.entries(actions)) {
    document.getElementById(id)!.onclick = () => {
      action()
      draw()
    }
  }
  const keys: Record<string, () => void> = {
    ArrowUp: () => view.move(0, 60),
    ArrowDown: () => view.move(0, -60),
    ArrowLeft: () => view.move(60, 0),
    ArrowRight: () => view.move(-60, 0),
    q: actions.left,
    e: actions.right,
    Home: actions.reset,
    r: actions.reset,
    '+': actions.in,
    '=': actions.in,
    '-': actions.out,
  }
  window.addEventListener('keydown', (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      document.querySelector('dialog[open], #places:popover-open')
    )
      return
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    keys[event.key]()
    draw()
  })
}
