import { createElement, Sun, Moon, Sunset, Sunrise } from 'lucide'
import { element } from './hud.ts'

export function createClock() {
  const button = element('clock'),
    panel = element('daylight')
  const slider = element('hour') as HTMLInputElement
  const cycle = element('cycle') as HTMLInputElement
  const presets = document.querySelectorAll<HTMLButtonElement>('[data-hour]')
  let hour = 10.5,
    last = -1
  function sync() {
    const minutes = Math.floor(hour * 60)
    if (minutes === last) return
    last = minutes
    slider.value = String(minutes)
    const time =
      String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
    element('time').textContent = time
    slider.setAttribute('aria-valuetext', time)
    const icon = hour < 5.5 || hour > 18.6 ? Moon : hour < 7 ? Sunrise : hour > 17 ? Sunset : Sun
    button.firstElementChild!.replaceWith(createElement(icon))
    presets.forEach((b) =>
      b.setAttribute('aria-pressed', String(minutes === Math.round(Number(b.dataset.hour) * 60))),
    )
  }
  function toggle(open = panel.hidden) {
    panel.hidden = !open
    button.setAttribute('aria-expanded', String(open))
    if (!open && document.activeElement instanceof HTMLElement && panel.contains(document.activeElement))
      document.activeElement.blur()
  }
  function setTime(value: number) {
    hour = value
    cycle.checked = false
    sync()
  }
  button.onclick = () => toggle()
  element('time-close').onclick = () => toggle(false)
  slider.oninput = () => setTime(Number(slider.value) / 60)
  presets.forEach((b) => (b.onclick = () => setTime(Number(b.dataset.hour))))
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Node && !panel.contains(e.target) && !button.contains(e.target)) toggle(false)
  })
  sync()
  return {
    toggle,
    get open() {
      return !panel.hidden
    },
    tick(dt: number) {
      if (cycle.checked) hour = (hour + dt / 30) % 24
      sync()
      return hour
    },
  }
}
