import { Explorer, type StreetMode } from './explore.ts'
import { createClock } from './daylight.ts'
import { loadWorld } from './scene.ts'
import { Flight, clamp, type Aircraft, type RunwayMode } from './flight.ts'
import { EngineSound } from './engine.ts'
import { createHud, initInterface, setMode, element, iconButton } from './hud.ts'
import { destinations, type Destination } from './geography.ts'

async function main() {
  initInterface()
  const sky = element('sky') as HTMLCanvasElement
  const world = await loadWorld(sky)
  const params = new URLSearchParams(location.search)
  const target = destinations.find((s) => s.id === params.get('site'))
  const mode = params.get('mode') ?? 'fly'
  const flight = new Flight(target && mode === 'helicopter' ? 'helicopter' : 'plane')
  const engine = new EngineSound()
  const keys = new Set<string>()
  const panel = element('panel') as HTMLDialogElement
  let player: Explorer | undefined
  const actor = () => player ?? flight
  const clock = createClock()
  const hud = createHud(world, actor, reset)
  const stick = element('stick')
  const touch = { turn: 0, y: 0, power: 0 }
  let active = false,
    view = 0,
    time = 0,
    last = performance.now(),
    lastHud = 0
  let dialog = '',
    fromPause = false
  let pointer: number | null = null

  function clearInput() {
    keys.clear()
    touch.y = touch.turn = touch.power = 0
    pointer = null
    stick.firstElementChild!.removeAttribute('style')
    world.look.dragging = false
  }
  function sound(muted: boolean) {
    const p = actor()
    engine.update(p.throttle, Math.abs(p.speed), muted, player?.mode ?? flight.aircraft)
  }
  function start() {
    element('hud').hidden = false
    document.body.dataset.state = 'flying'
    active = true
    last = performance.now()
  }
  function enter(message = '') {
    clearInput()
    view = 0
    // Start a hover looking past the tail, with the landmark beside the cabin.
    world.look.yaw =
      !player && flight.aircraft === 'helicopter' ? -Math.min(0.42, world.camera.aspect * 0.32) : 0
    world.look.pitch = player?.mode === 'walk' && player.destination?.id === 'usaquen' ? 0.22 : 0
    clock.toggle(false)
    close()
    setMode(player?.mode ?? flight.aircraft)
    start()
    hud.toast(message)
  }
  function reset(site?: Destination) {
    if (player) {
      if (!player.start(world, player.mode, site, site)) {
        hud.toast('No clear road nearby')
        close()
        return
      }
    } else flight.reset(site, world.ground)
    enter(site ? '' : player ? 'Back downtown' : 'Flight restarted')
  }
  function street(mode: StreetMode) {
    if (player?.mode === mode) return
    const previous = player?.mode
    if (player) player.switchMode(world)
    else {
      const p = new Explorer()
      if (!p.start(world, mode, active ? flight : undefined)) {
        hud.toast('No clear road nearby')
        return
      }
      player = p
    }
    const mobile = matchMedia('(pointer:coarse)').matches
    enter(
      previous === 'drive'
        ? 'Parked · Explore on foot'
        : previous === 'walk'
          ? 'Back in your taxi'
          : mode === 'drive'
            ? mobile
              ? 'Drive with the stick'
              : 'W / S to drive · A / D to steer'
            : 'Drag to look around',
    )
  }
  function launch(kind: Aircraft | RunwayMode) {
    if (kind === 'takeoff' || kind === 'landing') flight.startRunway(kind, world.ground)
    else if (player || flight.aircraft !== kind) flight.switchAircraft(kind, world, player)
    else if (flight.runwayMode) flight.reset()
    player = undefined
    const touch = matchMedia('(pointer:coarse)').matches
    if (kind === 'helicopter')
      enter(touch ? 'Stick to fly · + / − for altitude' : 'W / S to fly · A / D to turn · ↑ / ↓ for altitude')
    else if (kind === 'takeoff')
      enter(touch ? 'Hold + to accelerate · Pull back to climb' : 'Hold ↑ to accelerate · S to climb')
    else enter()
  }
  function park() {
    if (player) street(player.mode === 'drive' ? 'walk' : 'drive')
    else flight.loop()
  }
  function show(id: string) {
    clock.toggle(false)
    const p = actor()
    element('free-description').textContent =
      player || flight.aircraft === 'helicopter'
        ? 'Fly a plane from your current location'
        : active && !flight.runwayMode
          ? 'Continue your current flight'
          : 'Explore the city from the air'
    clearInput()
    element('hud').hidden = false
    fromPause = dialog === 'paused' && id !== 'paused'
    dialog = id
    for (const page of ['guide', 'paused', 'chart', 'flights']) element(page).hidden = page !== id
    if (id === 'chart') hud.showMap()
    if (id === 'paused') {
      const minutes = Math.floor(p.elapsed / 60)
      const seconds = String(Math.floor(p.elapsed % 60)).padStart(2, '0')
      element('stats').textContent =
        minutes +
        ':' +
        seconds +
        ' · ' +
        (p.distance / 1000).toFixed(2) +
        ' km ' +
        (player ? 'explored' : 'flown')
    }
    panel.setAttribute('aria-label', element(id).querySelector('h1')!.textContent!)
    if (!panel.open) panel.showModal()
    sound(true)
  }
  function close() {
    dialog = ''
    panel.close()
    last = performance.now()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function dismiss() {
    if (fromPause) show('paused')
    else close()
  }
  function pause() {
    if (dialog) dismiss()
    else if (active) show('paused')
    else start()
  }
  function camera() {
    if (player?.mode === 'walk') return
    if (!player && flight.aircraft === 'helicopter') world.look.yaw = world.look.pitch = 0
    view = (view + 1) % 3
    hud.toast(['Chase camera', 'Wide camera', player ? 'Driver view' : 'Pilot view'][view])
  }
  function audio() {
    try {
      engine.toggle()
      iconButton(
        'audio',
        engine.enabled ? 'sound' : 'muted',
        engine.enabled ? 'Mute sound (U)' : 'Enable sound (U)',
      )
    } catch {
      hud.toast('Audio unavailable in this browser')
    }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      hud.toast('Fullscreen unavailable in this browser')
    }
  }
  if (!document.fullscreenEnabled) element('fullscreen').hidden = true
  document.addEventListener('fullscreenchange', () => {
    iconButton(
      'fullscreen',
      document.fullscreenElement ? 'shrink' : 'expand',
      document.fullscreenElement ? 'Exit fullscreen (F)' : 'Fullscreen (F)',
    )
  })
  element('help').onclick = element('pause-help').onclick = () => show('guide')
  element('minimap').onclick = element('pause-map').onclick = () => show('chart')
  element('pause').onclick = pause
  element('start').onclick = start
  element('restart').onclick = () => reset()
  element('camera').onclick = camera
  element('fullscreen').onclick = fullscreen
  element('audio').onclick = audio
  element('loop').onclick = park
  element('fly').onclick =
    element('airport').onclick =
    element('pause-flights').onclick =
      () => show('flights')
  element('free-flight').onclick = () => launch('plane')
  element('helicopter').onclick = () => launch('helicopter')
  element('takeoff').onclick = () => launch('takeoff')
  element('landing').onclick = () => launch('landing')
  element('drive').onclick = () => street('drive')
  element('walk').onclick = () => street('walk')
  panel.querySelectorAll<HTMLButtonElement>('.dismiss,.close').forEach((btn) => (btn.onclick = dismiss))
  panel.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss()
  })
  panel.addEventListener('click', (e) => {
    const b = panel.getBoundingClientRect()
    if (
      e.target === panel &&
      (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    )
      dismiss()
  })
  document.addEventListener('click', (e) => {
    if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  })
  const movement = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyL']
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const key = e.code
    if (clock.open && key === 'Escape') {
      clock.toggle(false)
      return
    }
    if (e.target instanceof HTMLInputElement && (key.startsWith('Arrow') || key === 'Space')) return
    if (
      key === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      !panel.open
    )
      return
    if (key === 'Space' || movement.includes(key)) e.preventDefault()
    if (e.repeat) return
    if (dialog) {
      if (key === 'Space' || (key === 'KeyM' && dialog === 'chart') || (key === 'KeyH' && dialog === 'guide'))
        dismiss()
      return
    }
    if (movement.includes(key)) {
      if (!active) start()
      keys.add(key)
      if (key === 'KeyL' && !player) flight.loop()
    } else if (key.startsWith('Shift')) {
      keys.add(key)
    }
    switch (key) {
      case 'Space':
      case 'KeyP':
        pause()
        break
      case 'Escape':
        if (active) pause()
        break
      case 'Digit1':
        show('flights')
        break
      case 'Digit2':
        street('drive')
        break
      case 'Digit3':
        street('walk')
        break
      case 'KeyE':
        if (player) park()
        break
      case 'KeyT':
        element('hud').hidden = false
        clock.toggle()
        break
      case 'KeyH':
        show('guide')
        break
      case 'KeyM':
        show('chart')
        break
      case 'KeyC':
        camera()
        break
      case 'KeyU':
        audio()
        break
      case 'KeyF':
        void fullscreen()
        break
      case 'KeyR':
        reset()
        break
      case 'KeyI':
        if (active) element('hud').hidden = !element('hud').hidden
        break
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  function loseFocus() {
    clearInput()
    if (active && !dialog) show('paused')
    sound(true)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loseFocus()
  })
  window.addEventListener('blur', loseFocus)

  function moveStick(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    const rect = stick.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2,
      y = e.clientY - rect.top - rect.height / 2
    const range = rect.width * 0.32,
      amount = Math.max(Math.hypot(x, y), range)
    touch.turn = x / amount
    touch.y = y / amount
    // Allow a thumb to turn on the spot without a small fore/aft drift.
    if (!player && flight.aircraft === 'helicopter') {
      if (Math.abs(touch.y) < 0.12) touch.y = 0
      if (Math.abs(touch.turn) < 0.12) touch.turn = 0
    }
    ;(stick.firstElementChild as HTMLElement).style.transform =
      'translate(' + touch.turn * range + 'px,' + touch.y * range + 'px)'
  }
  stick.onpointerdown = (e) => {
    pointer = e.pointerId
    stick.setPointerCapture(e.pointerId)
    moveStick(e)
  }
  stick.onpointermove = moveStick
  stick.onlostpointercapture = (e) => {
    if (pointer !== e.pointerId) return
    pointer = null
    touch.y = touch.turn = 0
    stick.firstElementChild!.removeAttribute('style')
  }
  for (const control of ['faster', 'slower']) {
    const button = element(control)
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      touch.power = control === 'faster' ? 1 : -1
      if (!player && flight.aircraft === 'plane')
        flight.throttle = clamp(flight.throttle + touch.power * 0.04, 0, 1)
    }
    button.onlostpointercapture = () => {
      touch.power = 0
    }
  }
  let dragX = 0,
    dragY = 0
  sky.onpointerdown = (e) => {
    sky.setPointerCapture(e.pointerId)
    dragX = e.clientX
    dragY = e.clientY
    world.look.dragging = true
  }
  sky.onpointermove = (e) => {
    if (!sky.hasPointerCapture(e.pointerId)) return
    if (player?.mode === 'walk') player.heading -= (e.clientX - dragX) * 0.006
    else world.look.yaw -= (e.clientX - dragX) * 0.006
    world.look.pitch = clamp(world.look.pitch + (e.clientY - dragY) * 0.004, -1, 1.15)
    dragX = e.clientX
    dragY = e.clientY
  }
  sky.onlostpointercapture = () => {
    world.look.dragging = false
  }
  const down = (key: string) => Number(keys.has(key))
  function frame(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.15)
    last = now
    if (!dialog) {
      time += dt
      if (active) {
        // The helicopter uses the stick for travel and + / − for altitude.
        const helicopter = !player && flight.aircraft === 'helicopter'
        const stickY = clamp(down('KeyS') - down('KeyW') + touch.y, -1, 1)
        const power = clamp(down('ArrowUp') - down('ArrowDown') + touch.power, -1, 1)
        const input = {
          turn: clamp(
            down('KeyD') + down('ArrowRight') - down('ArrowLeft') - down('KeyA') + touch.turn,
            -1,
            1,
          ),
          climb: helicopter ? power : player ? -stickY : stickY,
          power: helicopter ? -stickY : power,
        }
        const steps = Math.ceil(dt * 60)
        for (let i = 0; i < steps; i++) {
          if (player) player.step(dt / steps, input, world, keys.has('ShiftLeft') || keys.has('ShiftRight'))
          else flight.step(dt / steps, input, world)
        }
      }
      world.render(flight, dt, time, !active, view, clock.tick(active ? dt : 0), player)
      if (now - lastHud > 50 || !lastHud) {
        hud.update()
        sound(document.hidden)
        lastHud = now
      }
    }
    requestAnimationFrame(frame)
  }
  window.addEventListener('resize', () => {
    if (dialog) world.render(flight, 0, time, !active, view, clock.tick(0), player)
  })
  // A shared landmark link opens in the requested mode without first
  // streaming the downtown tiles. Unknown destinations keep the title screen.
  if (target && (mode === 'walk' || mode === 'drive')) {
    const explorer = new Explorer()
    const streetView = mode === 'walk' && target.id === 'parque93' && params.get('view') === 'calle93a'
    if (explorer.start(world, mode, target, target, streetView ? 'calle93a' : undefined)) {
      player = explorer
      enter()
      if (streetView) world.look.pitch = 0.12
    }
  } else if (target && (mode === 'fly' || mode === 'helicopter')) reset(target)
  world.render(flight, 0, 0, !active, 0, clock.tick(0), player)
  hud.update()
  if (!active) document.body.dataset.state = 'ready'
  requestAnimationFrame(frame)
}
main().catch((error) => {
  console.error(error)
  element('load-text').textContent =
    'Couldn’t load the flight. Check your connection and WebGL 2 support, then reload.'
})
