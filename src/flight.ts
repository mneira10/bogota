import type { Ground, Site } from './geography.ts'
import { directions, finalDistance, halfWidth, runways, runwayHeight, type Runway } from './runway.ts'

export const radians = Math.PI / 180
export const limit = 11000
export const northLimit = 11750
export const start = { x: 2780, z: 400, y: 2980, heading: 159 * radians }
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const approach = (value: number, target: number, rate: number, dt: number) =>
  target + (value - target) * Math.exp(-rate * dt)

export type Inputs = { turn: number; climb: number; power: number }
export type Surface = { ground: Ground; obstacle: Ground }

export type RunwayMode = 'takeoff' | 'landing'
const restPitch = 0.178
// Keep the two front tires in contact as the tail wheel lifts off the strip.
const gearHeight = (pitch: number) => 1.08 * Math.cos(pitch) - 1.16 * Math.sin(pitch) + 0.35
const headingError = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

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
  runwayMode: RunwayMode | null = null
  onGround = false
  private runway = runways[0]
  private departure: Runway | null = null
  private touchdown = 0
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

  startRunway(kind: RunwayMode, ground: Ground) {
    this.reset()
    this.runwayMode = kind
    this.onGround = kind === 'takeoff'
    const point = this.runway.point(this.onGround ? 42 : -840)
    this.x = point.x
    this.z = point.z
    this.heading = this.runway.heading
    this.touchdown = 155
    this.throttle = this.onGround ? 0 : 0.27
    this.speed = this.onGround ? 0 : 36
    this.pitch = this.onGround ? restPitch : -0.08
    this.y = runwayHeight(ground, this.x, this.z) + (this.onGround ? gearHeight(this.pitch) : 81)
    this.assistance = this.runway.name + (this.onGround ? ' · Increase throttle' : ' · Landing assist')
  }

  // Capture only a low, slow aircraft already aligned with the pavement.
  // A fast pass and all cross-runway flights retain normal clearance assist.
  private captureApproach(surface: Surface) {
    // Leave the pilot in control after a departure or a rejected landing.
    if (this.departure) {
      if (
        Math.abs(headingError(this.heading - this.departure.heading)) < 45 * radians &&
        Math.abs(this.departure.across(this.x, this.z)) < 80 &&
        this.departure.along(this.x, this.z) < this.departure.length
      )
        return
      this.departure = null
    }
    if (this.returning || this.loopTime >= 0 || this.throttle > 0.5 || this.pitch > 0.1) return
    const height = this.y - runwayHeight(surface.ground, this.x, this.z)
    if (height > 125) return
    for (const r of directions) {
      if (
        Math.abs(headingError(this.heading - r.heading)) > 20 * radians ||
        Math.abs(r.across(this.x, this.z)) > 44
      )
        continue
      const d = r.along(this.x, this.z)
      if (d < -finalDistance || d > r.length - 350 - height * 6) continue
      this.runway = r
      this.runwayMode = 'landing'
      this.touchdown = Math.max(140, Math.min(r.length - 350, d + height * 9))
      break
    }
  }

  private followRunway(dt: number, input: Inputs, ground: Ground) {
    const r = this.runway
    const along = r.along(this.x, this.z)
    const across = r.across(this.x, this.z)
    const deck = runwayHeight(ground, this.x, this.z)
    const height = this.y - deck

    // Steering trims the target line. The guide brings it back to center on release.
    const aim = (input.turn * 11 - across) * 0.012
    const yaw = clamp(aim, -0.3, 0.3) - headingError(this.heading - r.heading)
    this.heading += yaw * (1 - Math.exp(-3 * dt))
    this.bank = approach(this.bank, this.onGround || height < 8 ? 0 : clamp(yaw, -0.23, 0.23), 4, dt)

    if (this.onGround) {
      // Positive throttle after a landing permits a rolling touch-and-go.
      if (this.throttle > 0.06) this.runwayMode = 'takeoff'
      const braking = this.runwayMode === 'landing' ? 3.2 : 0.4
      const acceleration = this.throttle * 6 - (input.power < 0 ? 8 : braking) - this.speed ** 2 * 0.001
      this.speed = Math.max(0, this.speed + acceleration * dt)
      const rotate =
        this.throttle > 0.25 &&
        this.speed >= 26 &&
        (input.climb > 0.12 || this.speed > 43 || along > r.length - 240)
      const pitch = rotate ? 0.19 : restPitch * clamp(1 - this.speed / 22, 0, 1)
      this.pitch = approach(this.pitch, pitch, 4, dt)
      if (rotate && this.pitch > 0.11) {
        this.onGround = false
        this.runwayMode = 'takeoff'
      }
      if (this.runwayMode === 'landing') {
        this.assistance = this.speed > 0 ? 'Touchdown · Brake to stop' : 'Landed · Throttle to depart'
      } else {
        this.assistance =
          r.name +
          (this.throttle < 0.6
            ? ' · Increase throttle'
            : this.speed < 26
              ? ' · Accelerating'
              : ' · Lift the nose')
      }
    }

    // Raising the nose or adding full power commands a go-around on final.
    if (!this.onGround && this.runwayMode === 'landing' && (input.climb > 0.25 || this.throttle > 0.75)) {
      this.runwayMode = 'takeoff'
    }

    let vertical = 0
    if (!this.onGround) {
      if (this.runwayMode === 'landing') {
        const target = (this.touchdown - along) * 0.08
        const slope = clamp(
          -0.08 + (target - height) * 0.024 + Math.min(0, input.climb) * 0.025,
          -0.19,
          -0.024,
        )
        const flare = clamp((7 - height) / 5, 0, 1)
        this.pitch = approach(this.pitch, slope * (1 - flare) + 0.06 * flare, 3, dt)
        this.speed = approach(this.speed, 26 + this.throttle * 28, 1, dt)
        vertical = this.speed * (slope * (1 - flare) - 0.031 * flare)
        this.assistance = r.name + (height < 7 ? ' · Flare' : ' · Landing assist')
      } else {
        this.pitch = approach(this.pitch, 0.22 + Math.max(0, input.climb) * 0.16, 2.5, dt)
        this.speed = approach(this.speed, Math.max(31, 24 + 40 * this.throttle), 0.8, dt)
        vertical = Math.sin(this.pitch) * this.speed
        this.assistance = r.name + ' · Climbing'
      }
    }

    const travel = dt * Math.sqrt(Math.max(0, this.speed ** 2 - vertical ** 2))
    this.x += Math.sin(this.heading) * travel
    this.z -= Math.cos(this.heading) * travel
    this.distance += this.speed * dt
    this.y += vertical * dt
    const nextDeck = runwayHeight(ground, this.x, this.z)
    const wheels = nextDeck + gearHeight(this.pitch)
    const overStrip = r.along(this.x, this.z) >= 0 && r.along(this.x, this.z) <= r.length
    this.y = Math.max(this.y, overStrip ? wheels : nextDeck + 4)
    if (!this.onGround && this.runwayMode === 'landing' && overStrip && this.y <= wheels) {
      this.onGround = true
      this.bank = 0
      this.throttle = 0
      this.assistance = 'Touchdown · Brake to stop'
    }
    if (this.onGround) {
      // At the far end start a fresh roll in the opposite direction.
      if (along > r.length - 35) {
        this.runway = directions.find((other) => other.name === r.reverseName)!
        this.heading = this.runway.heading
        this.speed = this.throttle = 0
      }
      const lateral = clamp(r.across(this.x, this.z), -halfWidth + 5, halfWidth - 5)
      const pos = r.point(r.along(this.x, this.z), lateral)
      this.x = pos.x
      this.z = pos.z
      this.y = runwayHeight(ground, this.x, this.z) + gearHeight(this.pitch)
    } else if (this.runwayMode === 'takeoff' && this.y - nextDeck > 48) {
      this.departure = r
      this.runwayMode = null
      this.assistance = ''
    }
  }

  loop() {
    if (this.loopTime >= 0 || this.returning || this.runwayMode) return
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
    if (!this.runwayMode) this.captureApproach(surface)
    if (this.runwayMode) {
      this.followRunway(dt, input, surface.ground)
      return
    }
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
