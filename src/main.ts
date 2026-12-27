import { loadWorld } from './scene.ts'
import { Flight, clamp } from './flight.ts'
import { EngineSound } from './engine.ts'
import { createHud, initInterface, element, iconButton } from './hud.ts'
import type { Site } from './geography.ts'

async function main() {
  initInterface()
  const sky = element('sky') as HTMLCanvasElement
  const world = await loadWorld(sky)
  const flight = new Flight()
  const engine = new EngineSound()
  const keys = new Set<string>()
  const panel = element('panel') as HTMLDialogElement
  const hud = createHud(world, flight, reset)
  const stick = element('stick')
  const touch = { turn: 0, climb: 0, power: 0 }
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
    touch.climb = touch.turn = touch.power = 0
    pointer = null
    stick.firstElementChild!.removeAttribute('style')
    world.look.dragging = false
  }
  function start() {
    document.body.dataset.state = 'flying'
    active = true
    last = performance.now()
  }
  function reset(site?: Site) {
    flight.reset(site, world.ground)
    clearInput()
    view = 0
    world.look.pitch = world.look.yaw = 0
    close()
    start()
    hud.toast(site ? 'Approaching ' + site.name : 'Flight restarted')
  }
  function show(id: string) {
    clearInput()
    element('hud').hidden = false
    fromPause = dialog === 'paused' && id !== 'paused'
    dialog = id
    for (const page of ['guide', 'paused', 'chart']) element(page).hidden = page !== id
    if (id === 'chart') hud.showMap()
    if (id === 'paused') {
      const minutes = Math.floor(flight.elapsed / 60)
      const seconds = String(Math.floor(flight.elapsed % 60)).padStart(2, '0')
      element('stats').textContent =
        minutes + ':' + seconds + ' airborne · ' + (flight.distance / 1000).toFixed(1) + ' km flown'
    }
    panel.setAttribute('aria-label', element(id).querySelector('h1')!.textContent!)
    if (!panel.open) panel.showModal()
    engine.update(flight.throttle, flight.speed, true)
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
    view = (view + 1) % 3
    hud.toast(['Chase camera', 'Wide camera', 'Pilot view'][view])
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
  element('loop').onclick = () => flight.loop()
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
      if (key === 'KeyL') flight.loop()
    }
    switch (key) {
      case 'Space':
      case 'KeyP':
        pause()
        break
      case 'Escape':
        if (active) pause()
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
    engine.update(flight.throttle, flight.speed, true)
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
    touch.climb = -y / amount
    ;(stick.firstElementChild as HTMLElement).style.transform =
      'translate(' + touch.turn * range + 'px,' + -touch.climb * range + 'px)'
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
    touch.climb = touch.turn = 0
    stick.firstElementChild!.removeAttribute('style')
  }
  for (const control of ['faster', 'slower']) {
    const button = element(control)
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      touch.power = control === 'faster' ? 1 : -1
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
    world.look.yaw -= (e.clientX - dragX) * 0.006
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
        const input = {
          turn: clamp(
            down('KeyD') + down('ArrowRight') - down('ArrowLeft') - down('KeyA') + touch.turn,
            -1,
            1,
          ),
          climb: clamp(down('KeyW') - down('KeyS') + touch.climb, -1, 1),
          power: down('ArrowUp') - down('ArrowDown') + touch.power,
        }
        const steps = Math.ceil(dt * 60)
        for (let i = 0; i < steps; i++) flight.step(dt / steps, input, world)
      }
      world.render(flight, dt, time, !active, view)
      if (now - lastHud > 50 || !lastHud) {
        hud.update()
        engine.update(flight.throttle, flight.speed, document.hidden)
        lastHud = now
      }
    }
    requestAnimationFrame(frame)
  }
  window.addEventListener('resize', () => {
    if (dialog) world.render(flight, 0, time, !active, view)
  })
  world.render(flight, 0, 0, true, 0)
  hud.update()
  document.body.dataset.state = 'ready'
  requestAnimationFrame(frame)
}
main().catch((error) => {
  console.error(error)
  element('load-text').textContent =
    'Couldn’t load the flight. Check your connection and WebGL 2 support, then reload.'
})
