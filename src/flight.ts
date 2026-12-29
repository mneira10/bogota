import type { Ground, Destination } from './geography.ts'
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

export type Aircraft = 'plane' | 'helicopter'
export type RunwayMode = 'takeoff' | 'landing'
const ceiling = 5100
const liftSpeed = 16
const restPitch = 0.178
// Keep the two front tires in contact as the tail wheel lifts off the strip.
const gearHeight = (pitch: number) => 1.08 * Math.cos(pitch) - 1.16 * Math.sin(pitch) + 0.35
const headingError = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

// The rotor can reach an adjacent roof cell even when the cabin is clear.
function hoverFloor(surface: Surface, x: number, z: number) {
  return Math.max(
    surface.ground(x, z) + 32,
    Math.max(
      surface.obstacle(x, z),
      surface.obstacle(x - 6, z - 6),
      surface.obstacle(x + 6, z - 6),
      surface.obstacle(x - 6, z + 6),
      surface.obstacle(x + 6, z + 6),
    ) + 14,
  )
}

export class Flight {
  aircraft: Aircraft
  x = start.x
  z = start.z
  y = start.y
  heading = start.heading
  pitch = 0
  bank = 0
  throttle: number
  speed: number
  climbRate = 0
  distance = 0
  elapsed = 0
  loopAngle = 0
  destination?: Destination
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
  private pitchRate = 0
  private forward = 1
  private guidance = 0
  assistance = ''

  constructor(aircraft: Aircraft = 'plane') {
    this.aircraft = aircraft
    this.speed = aircraft === 'plane' ? 50 : 0
    this.throttle = aircraft === 'plane' ? 0.65 : 0.55
  }

  reset(site?: Destination, ground?: Ground) {
    Object.assign(this, new Flight(this.aircraft))
    if (site && ground) {
      this.destination = site
      this.heading = site.heading * radians
      const hover = this.aircraft === 'helicopter'
      this.approachDistance = hover ? 280 : (site.approachDistance ?? 1400)
      this.x = site.x - Math.sin(this.heading) * this.approachDistance
      this.z = site.z + Math.cos(this.heading) * this.approachDistance
      this.y = Math.max(
        ground(this.x, this.z) + (hover ? 140 : (site.approachHeight ?? 360)),
        ground(site.x, site.z) + (hover ? site.height * site.scale + 70 : site.height + 120),
      )
    }
  }

  // Change aircraft in place, or lift off above the current street location.
  switchAircraft(aircraft: Aircraft, surface: Surface, street?: Pick<Flight, 'x' | 'y' | 'z' | 'heading'>) {
    const { x, y, z, heading } = street ?? this
    const { elapsed, distance, destination, approachDistance } = this
    Object.assign(this, new Flight(aircraft), { x, z, heading })
    if (!street) Object.assign(this, { elapsed, distance, destination, approachDistance })
    this.y =
      aircraft === 'helicopter'
        ? Math.max(y + (street ? 140 : 0), hoverFloor(surface, x, z))
        : Math.max(y + (street ? 360 : 0), surface.ground(x, z) + 60, surface.obstacle(x, z) + 100)
  }

  startRunway(kind: RunwayMode, ground: Ground) {
    Object.assign(this, new Flight())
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

  // Follow an uphill envelope before reaching the obstacle. Its angle is
  // shallower than the available climb, leaving room to round off both ends.
  // The controller commands pitch only. No roof sample can change altitude.
  private clearance(surface: Surface, turnRate: number, dt: number) {
    const dx = Math.sin(this.heading),
      dz = -Math.cos(this.heading)
    const lead = 1.68 * this.speed
    const response = 0.95 * this.speed
    let demand = -Infinity
    let pace = 1
    let stoppingDistance = Infinity
    const check = (d: number, x: number, z: number) => {
      const roof = surface.obstacle(x, z)
      const floor = Math.max(surface.ground(x, z) + 42, roof + 26)
      const rise = floor - this.y
      demand = Math.max(demand, rise - 0.35 * Math.max(0, d - lead))
      // A sharp turn can reveal a wall too close to clear at normal speed.
      // Trade forward progress for time to climb, then ease back up to speed.
      if (roof > this.y - 7) stoppingDistance = Math.min(stoppingDistance, d)
      if (rise > 12) {
        const recovery = this.speed * Math.max(0, 0.48 - this.pitch)
        pace = Math.min(pace, (0.49 * Math.max(0, d - 12)) / (rise - 12 + recovery))
      }
    }
    for (let d = 0; d <= 1320; d += d < 144 ? 6 : 12) {
      const x = this.x + d * dx,
        z = this.z + d * dz
      check(d, x, z)
      if (d <= 144) {
        check(d, x + dz * 6, z - dx * 6)
        check(d, x - dz * 6, z + dx * 6)
      }
      if (d > 0 && d <= 240 && Math.abs(turnRate) > 0.012) {
        const a = (turnRate * d) / this.speed
        if (Math.abs(a) < 1.85) {
          const r = this.speed / turnRate
          check(
            d,
            this.x + r * (Math.cos(this.heading) - Math.cos(this.heading + a)),
            this.z + r * (Math.sin(this.heading) - Math.sin(this.heading + a)),
          )
        }
      }
    }
    this.forward = approach(this.forward, pace, pace < this.forward ? 3.6 : 1.55, dt)
    // Reserve the last sample interval for the nose on a point-blank turn.
    this.forward = Math.min(this.forward, clamp((stoppingDistance - 6) / (this.speed * 0.36), 0, 1))
    return clamp(Math.atan2(demand, response), -0.65, 0.57)
  }

  private clearLoop(surface: Surface) {
    // A fixed-radius loop also sweeps behind the pilot. Check the lower
    // semicircle before committing, so the loop never needs a height reset.
    for (let i = -20; i <= 20; i++) {
      const angle = (i * Math.PI) / 40
      const d = this.loopRadius * Math.sin(angle)
      const y = this.y + this.loopRadius * (1 - Math.cos(angle))
      for (const side of [-6, 0, 6]) {
        const x = this.x + d * Math.sin(this.heading) + side * Math.cos(this.heading)
        const z = this.z - d * Math.cos(this.heading) + side * Math.sin(this.heading)
        if (y < Math.max(surface.obstacle(x, z) + 9, surface.ground(x, z) + 12)) return false
      }
    }
    return true
  }

  loop() {
    if (this.aircraft === 'helicopter' || this.loopTime >= 0 || this.returning || this.runwayMode) return
    this.loopTime = 0
    this.loopBase = this.y
    this.loopRadius = (this.speed * 6) / (2 * Math.PI)
  }

  private flyHelicopter(dt: number, input: Inputs, surface: Surface) {
    // The stick commands signed speed. Brake promptly on release, then
    // lock to zero so a long hover accumulates no drift.
    const target = input.power * (input.power < 0 ? 16 : 42)
    this.speed = approach(this.speed, target, target ? 1.6 : 10, dt)
    if (!target && Math.abs(this.speed) < 0.05) this.speed = 0
    this.heading += input.turn * (1.1 - Math.abs(this.speed) * 0.016) * dt
    const dx = Math.sin(this.heading),
      dz = -Math.cos(this.heading)
    const direction = Math.sign(this.speed)
    let floor = hoverFloor(surface, this.x, this.z)
    let pace = Math.abs(this.speed)
    // Look along the direction of travel, including reverse. Slow down
    // before a steep rise so the helicopter can climb clear of it in place.
    if (direction) {
      for (let d = 6; d <= 360; d += 6) {
        const h = hoverFloor(surface, this.x + direction * dx * d, this.z + direction * dz * d)
        if (h > this.y) pace = Math.min(pace, (liftSpeed * (d - 6)) / (h - this.y))
        if (target) floor = Math.max(floor, h - (d - 6) * 0.32)
      }
    }
    const requested = this.y + input.climb * liftSpeed * dt
    const y = Math.min(ceiling, this.y + liftSpeed * dt, Math.max(requested, floor))
    this.assistance = y > requested ? 'Clearance assist' : ''
    this.climbRate = dt ? (y - this.y) / dt : 0
    this.speed = direction * pace
    const x = clamp(this.x + dx * this.speed * dt, -limit, limit)
    const z = clamp(this.z + dz * this.speed * dt, -northLimit, limit)
    const travel = Math.hypot(x - this.x, z - this.z)
    if (travel + 1e-8 < pace * dt) {
      this.speed = (direction * travel) / dt
      this.assistance = 'City boundary'
    }
    this.distance += Math.hypot(travel, y - this.y)
    this.x = x
    this.y = y
    this.z = z
    this.pitch = approach(this.pitch, -this.speed * 0.005, 4, dt)
    this.bank = approach(this.bank, input.turn * this.speed * 0.008, 4, dt)
    this.throttle = 0.55 + this.climbRate * 0.015 + Math.abs(this.speed) * 0.004
  }

  step(dt: number, input: Inputs, surface: Surface) {
    this.elapsed += dt
    if (this.aircraft === 'helicopter') return this.flyHelicopter(dt, input, surface)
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
      this.pitchRate = this.guidance = 0
      this.forward = 1
      this.followRunway(dt, input, surface.ground)
      return
    }
    const home = Math.atan2(-this.x, this.z) - this.heading
    const error = Math.atan2(Math.sin(home), Math.cos(home))
    const turn = this.returning ? clamp(error * 2, -1, 1) : input.turn
    if (this.loopTime === 0 && !this.clearLoop(surface)) {
      this.loopTime = -1
      this.guidance = 1
    }
    const looping = this.loopTime >= 0
    this.bank = approach(this.bank, looping ? 0 : turn * 1.03, 3.5, dt)
    const turnRate = looping ? 0 : (10 * Math.tan(this.bank)) / this.speed
    this.heading += turnRate * dt
    const pilot = looping ? 0 : input.climb * 0.54
    const required = looping ? -0.65 : this.clearance(surface, turnRate, dt)
    const target = Math.max(pilot, required)
    // Limit both onset and release. In particular, holding dive through the
    // crest shouldn't jerk the camera down as the last roof cell drops out.
    this.guidance = required > pilot + 0.007 ? 1.05 : Math.max(0, this.guidance - dt)
    if (this.guidance > 0 && !this.returning) this.assistance = 'Clearance assist'
    const rate = this.guidance > 0 ? 0.58 : 1.8
    const command = clamp((target - this.pitch) * 4.3, -rate, rate)
    this.pitchRate = approach(this.pitchRate, command, 11, dt)
    this.pitch += this.pitchRate * dt
    this.speed = approach(this.speed, 24 + this.throttle * 40 - this.pitch * 13, 0.85, dt)
    const dx = Math.sin(this.heading),
      dz = -Math.cos(this.heading)
    let travel = this.speed * dt * Math.cos(this.pitch) * this.forward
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
    this.distance += looping ? this.speed * dt : Math.hypot(travel, this.speed * dt * Math.sin(this.pitch))
    this.y = Math.min(this.y, ceiling)
    if (this.y >= ceiling) this.pitch = Math.min(0, this.pitch)
  }
}
