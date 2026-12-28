import { locateStreet, type Location } from './minimap.ts'
import { approach, clamp, limit, northLimit, type Inputs } from './flight.ts'
import type { Ground, Destination } from './geography.ts'
import { along, deckHeight, distanceTo, project, type Streets, type Street } from './streets.ts'

export type StreetMode = 'drive' | 'walk'
export type Mode = 'fly' | StreetMode
type Pose = { x: number; z: number; heading: number; deck?: number }
type City = {
  streets: Streets
  safeSpeed?: (x: number, z: number, heading: number, deck: number) => number
  surveyedSurface?: (x: number, z: number) => number | undefined
  surface: Ground
  ground: Ground
  blocked: (x: number, z: number, radius: number) => boolean
}
const inBounds = (x: number, z: number) => Math.abs(x) < limit && z < limit && z > -northLimit
const carFits = (city: City, x: number, z: number, heading: number) => {
  const dx = Math.sin(heading) * 1.12,
    dz = -Math.cos(heading) * 1.12
  return (
    inBounds(x, z) &&
    !city.blocked(x, z, 0.9) &&
    !city.blocked(x + dx, z + dz, 0.91) &&
    !city.blocked(x - dx, z - dz, 0.91)
  )
}

export class Explorer {
  x = 0
  y = 0
  deck = 0
  z = 0
  heading = 0
  speed = 0
  throttle = 0
  steering = 0
  braking = false
  elapsed = 0
  distance = 0
  mode: StreetMode = 'drive'
  location: Location = { name: 'Bogotá' }
  get streetName() {
    return this.location.name
  }
  parked?: Pose
  destination?: Destination
  assistance = ''
  private sinceImpact = 1
  private nextSign = 0
  private onRoad = true
  private lane?: Street

  start(
    city: City,
    mode: StreetMode,
    location?: { x: number; z: number },
    destination?: Destination,
    view?: 'calle93a',
  ) {
    const { x, z } = location ?? { x: 2394, z: 760 }
    const { streets } = city
    let point: Pose | undefined
    for (const range of [100, 420, 1800, 5000]) {
      let best = Infinity
      for (const road of streets.nearby(x, z, range)) {
        if (road.bus) continue
        const score = distanceTo(road, x, z) + Math.max(0, 4.5 - road.half) * 5 + (road.length < 15 ? 8 : 0)
        if (score >= best) continue
        const d = clamp(project(road, x, z), road.length * 0.15, road.length * 0.85)
        const p = along(road, d, road.oneWay && road.half < 3.5 ? 0 : road.half * 0.47)
        const heading = Math.atan2(road.dx, -road.dz)
        if (!carFits(city, p.x, p.z, heading)) continue
        point = { ...p, heading, deck: deckHeight(road, d) }
        best = score
      }
      if (point) break
    }
    if (!point) return false
    Object.assign(this, new Explorer(), point)
    this.destination = destination
    if (mode === 'walk') {
      this.switchMode(city)
      if (destination) this.deck = 0
      if (destination?.id === 'usaquen') {
        // Face the church across Carrera 6 from the plaza's central path.
        this.x = x - 7 * Math.cos(destination.rotation) + 1.8 * Math.sin(destination.rotation)
        this.z = z + 7 * Math.sin(destination.rotation) + 1.8 * Math.cos(destination.rotation)
        this.heading = -destination.rotation
      } else if (destination?.id === 'calle146') {
        // West sidewalk of Séptima, facing the corner and the median.
        this.x = x - 1
        this.z = z - 32
        this.heading = Math.PI - 0.2
      } else if (destination?.id === 'parque93') {
        // The shared restaurant view looks between the avenue trees. The
        // normal park start still faces down the promenade by the terrace.
        const [u, v, heading] =
          view === 'calle93a' ? [17.3, 38.1, Math.PI - 0.86] : [-56, 9.8, Math.PI / 2 - 0.135]
        this.x = x + u * Math.cos(destination.rotation) + v * Math.sin(destination.rotation)
        this.z = z - u * Math.sin(destination.rotation) + v * Math.cos(destination.rotation)
        this.heading = heading - destination.rotation
      } else if (destination) {
        // Choose an open position on the landmark grounds, facing the model.
        search: for (const r of [24, 45, 70, 110, 170, 230])
          for (let i = 0; i < 12; i++) {
            const angle = (i * Math.PI) / 6 + destination.rotation
            const px = x + Math.sin(angle) * r,
              pz = z + Math.cos(angle) * r
            if (!inBounds(px, pz) || city.blocked(px, pz, 0.65)) continue
            // Keep the initial sightline clear of nearby statues and walls.
            if (
              [2, 4, 6, 8].some((d) => city.blocked(px - Math.sin(angle) * d, pz - Math.cos(angle) * d, 0.68))
            )
              continue
            this.x = px
            this.z = pz
            this.heading = Math.atan2(x - px, pz - z)
            break search
          }
      }
    }
    this.locate(city)
    return true
  }

  switchMode(city: City) {
    if (this.mode === 'drive') {
      this.parked = { x: this.x, z: this.z, heading: this.heading, ...(this.deck ? { deck: this.deck } : {}) }
      // Try both doors before the space behind the car.
      const road = city.streets.nearest(this.x, this.z, 10, this.deck)
      const shoulder = (road?.half ?? 3.5) + 0.85
      for (const side of [shoulder, -shoulder, 2.4, -2.4, 0]) {
        const dx = side ? Math.cos(this.heading) * side : -Math.sin(this.heading) * 3.6
        const dz = side ? Math.sin(this.heading) * side : Math.cos(this.heading) * 3.6
        if (!inBounds(this.x + dx, this.z + dz) || city.blocked(this.x + dx, this.z + dz, 0.4)) continue
        if (Math.abs(city.streets.deckAt(this.x + dx, this.z + dz, this.deck, 0.33) - this.deck) > 0.58)
          continue
        this.x += dx
        this.z += dz
        this.heading -= Math.sign(side) * 0.66
        break
      }
      this.mode = 'walk'
      this.deck = city.streets.deckAt(this.x, this.z, this.deck)
    } else if (this.parked) {
      this.deck = this.parked.deck ?? 0
      Object.assign(this, this.parked)
      this.parked = undefined
      this.mode = 'drive'
    }
    this.steering = this.throttle = this.speed = 0
    this.sinceImpact = 1
    this.braking = false
    this.assistance = ''
    this.locate(city)
  }

  private locate(city: City) {
    const s = city.streets.nearest(this.x, this.z, 38, this.deck)
    this.location = locateStreet(city.streets, this, this.mode, this.streetName)
    const survey = this.deck ? undefined : city.surveyedSurface?.(this.x, this.z)
    this.onRoad = survey === undefined ? city.streets.clearance(this.x, this.z) < 1.1 : survey === 0
    this.lane = this.onRoad ? s : undefined
    this.nextSign = this.elapsed + 0.18
    this.y = (this.mode === 'walk' ? city.surface : city.ground)(this.x, this.z) + this.deck + 0.145
  }

  step(dt: number, input: Inputs, city: City, run = false) {
    this.elapsed += dt
    this.sinceImpact += dt
    const move = clamp(input.climb + input.power, -1, 1)
    const driving = this.mode === 'drive'
    const previousHeading = this.heading
    this.steering = approach(this.steering, input.turn, driving ? 7 : 15, dt)
    if (driving) {
      this.braking = move < 0 && this.speed > 0
      this.throttle = approach(this.throttle, Math.abs(move), 6, dt)
      const accel = move * this.speed < 0 ? 10.5 : move < 0 ? 3.55 : 5.5
      this.speed += move * accel * dt
      const drag =
        0.005 * this.speed ** 2 + (this.onRoad ? 0.5 : 1.35 + Math.abs(this.speed) * 0.38) + (move ? 0 : 1.5)
      this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - drag * dt)
      this.speed = clamp(this.speed, -7, 32)
      if (this.speed > 0 && city.safeSpeed) {
        const pace = city.safeSpeed(this.x, this.z, this.heading, this.deck)
        if (pace < this.speed) {
          if (pace < this.speed - 0.05) this.braking = true
          this.speed = pace
        }
      }
      const turnRate = (this.speed * 0.176) / (1 + Math.abs(this.speed) * 0.105)
      this.heading += dt * turnRate * this.steering
      // Help keyboard drivers settle parallel to a lane after releasing a turn.
      if (this.lane && this.speed > 2 && Math.abs(this.steering) < 0.06) {
        const angle = Math.atan2(this.lane.dx, -this.lane.dz) - this.heading
        const error = Math.atan(Math.tan(angle))
        if (Math.abs(error) < 0.145) this.heading += error * (1 - Math.exp(-dt * 3))
      }
    } else {
      this.heading += dt * this.steering * 1.85
      this.speed = approach(this.speed, move * (run ? 5.1 : 2.35), 12, dt)
      if (Math.abs(this.speed) < 0.015) this.speed = 0
    }
    const dx = Math.sin(this.heading) * this.speed * dt,
      dz = -Math.cos(this.heading) * this.speed * dt
    const x = this.x + dx,
      z = this.z + dz
    const canWalk = (x: number, z: number) => {
      if (!inBounds(x, z) || city.blocked(x, z, 0.33)) return false
      if (!this.parked) return true
      const dx = x - this.parked.x,
        dz = z - this.parked.z
      const c = Math.cos(this.parked.heading),
        s = Math.sin(this.parked.heading)
      return Math.abs(dx * c + dz * s) > 1.21 || Math.abs(dx * s - dz * c) > 2.32
    }
    const beforeX = this.x,
      beforeZ = this.z
    if (driving ? carFits(city, x, z, this.heading) : canWalk(x, z)) {
      this.x = x
      this.z = z
    } else if (!driving && dx && canWalk(x, this.z)) this.x = x
    else if (!driving && dz && canWalk(this.x, z)) this.z = z
    else {
      if (driving) this.heading = previousHeading
      this.speed = 0
      if (move) this.sinceImpact = 0
    }
    if (this.x !== beforeX || this.z !== beforeZ) {
      const next = city.streets.deckAt(this.x, this.z, this.deck, driving ? 0.95 : 0.27)
      if (Math.abs(this.deck - next) > 0.58) {
        // A high deck has a barrier at its edge. Stay on it until the ramp.
        this.x = beforeX
        this.z = beforeZ
        this.speed = 0
        this.sinceImpact = 0
      } else this.deck = next
    }
    this.distance += Math.hypot(this.x - beforeX, this.z - beforeZ)
    if (this.elapsed >= this.nextSign) this.locate(city)
    this.y = (driving ? city.ground : city.surface)(this.x, this.z) + this.deck + 0.145
    this.assistance = this.sinceImpact < 0.65 ? (driving ? 'Blocked · Reverse to turn' : 'Path blocked') : ''
  }
}
