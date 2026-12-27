import type { Ground, Site } from './geography.ts'

export const radians = Math.PI / 180
export const limit = 11000
export const northLimit = 11750
export const start = { x: 2780, z: 400, y: 2980, heading: 159 * radians }
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const approach = (value: number, target: number, rate: number, dt: number) =>
  target + (value - target) * Math.exp(-rate * dt)

export type Inputs = { turn: number; climb: number; power: number }
export type Surface = { ground: Ground; obstacle: Ground }

export class Flight {
  x = start.x
  z = start.z
  y = start.y
  heading = start.heading
  pitch = 0
  bank = 0
  throttle = 0.65
  speed = 50
  distance = 0
  elapsed = 0
  loopAngle = 0
  destination?: Site
  approachDistance = 0
  private loopTime = -1
  private loopRadius = 0
  private loopBase = 0
  private returning = false
  assistance = ''

  reset(site?: Site, ground?: Ground) {
    Object.assign(this, new Flight())
    if (site && ground) {
      this.destination = site
      this.heading = site.heading * radians
      this.approachDistance = site.approachDistance ?? 1400
      this.x = site.x - Math.sin(this.heading) * this.approachDistance
      this.z = site.z + Math.cos(this.heading) * this.approachDistance
      this.y = Math.max(ground(this.x, this.z) + 360, ground(site.x, site.z) + site.height + 120)
    }
  }

  loop() {
    if (this.loopTime >= 0 || this.returning) return
    this.loopTime = 0
    this.loopBase = this.y
    this.loopRadius = (this.speed * 6) / (2 * Math.PI)
  }

  step(dt: number, input: Inputs, surface: Surface) {
    this.elapsed += dt
    const zLimit = this.z < 0 ? northLimit : limit
    const outward =
      (Math.abs(this.x) > limit && this.x * Math.sin(this.heading) > 0) ||
      (Math.abs(this.z) > zLimit && this.z * -Math.cos(this.heading) > 0)
    if (outward) this.returning = true
    if (Math.abs(this.x) < limit - 100 && Math.abs(this.z) < zLimit - 100) this.returning = false
    this.assistance = this.returning ? 'Returning to the city' : ''
    this.throttle = clamp(this.throttle + input.power * dt * 0.36, 0, 1)
    const home = Math.atan2(-this.x, this.z) - this.heading
    const error = Math.atan2(Math.sin(home), Math.cos(home))
    const turn = this.returning ? clamp(error * 2, -1, 1) : input.turn
    const looping = this.loopTime >= 0
    this.bank = approach(this.bank, looping ? 0 : turn * 1.03, 3.5, dt)
    this.pitch = approach(this.pitch, looping ? 0 : input.climb * 0.54, 3.3, dt)
    this.speed = approach(this.speed, 24 + this.throttle * 40 - this.pitch * 13, 0.85, dt)
    if (!looping) this.heading += ((10 * Math.tan(this.bank)) / this.speed) * dt
    const dx = Math.sin(this.heading),
      dz = -Math.cos(this.heading)
    let travel = this.speed * dt * Math.cos(this.pitch)
    if (looping) {
      const last = this.loopAngle
      this.loopTime += dt
      this.loopAngle = Math.min(1, this.loopTime / 6) * Math.PI * 2
      travel = (Math.sin(this.loopAngle) - Math.sin(last)) * this.loopRadius
      this.y = this.loopBase + (1 - Math.cos(this.loopAngle)) * this.loopRadius
      if (this.loopTime >= 6 - 1e-8) {
        this.loopTime = -1
        this.loopAngle = 0
      }
    } else {
      this.y += Math.sin(this.pitch) * this.speed * dt
    }
    this.x += dx * travel
    this.z += dz * travel
    this.distance += this.speed * dt
    // Look ahead so a gentle pull-up starts before reaching a steep ridge or tower.
    let floor = -Infinity
    for (let d = 0; d <= 180; d += 12) {
      const x = this.x + dx * d,
        z = this.z + dz * d
      floor = Math.max(floor, surface.ground(x, z) + 42 - d * 0.48, surface.obstacle(x, z) + 22 - d * 0.64)
    }
    if (this.y < floor) {
      if (!this.returning) this.assistance = 'Clearance assist'
      this.y = Math.max(this.y, floor - 12, approach(this.y, floor, 3, dt))
      this.pitch = Math.max(this.pitch, Math.min(0.45, (floor - this.y) / 22))
      if (looping)
        this.loopBase += this.y - (this.loopBase + (1 - Math.cos(this.loopAngle)) * this.loopRadius)
    }
    this.y = Math.min(this.y, 5100)
    if (this.y >= 5100) this.pitch = Math.min(0, this.pitch)
  }
}
