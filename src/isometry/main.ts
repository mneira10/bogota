import { createElement, Info, LocateFixed, Minus, Plus, RotateCcw, RotateCw, X } from 'lucide'
import data from 'virtual:parque93'
import { controls, slope, View } from './view.ts'
import { illustration } from './render.ts'

const icons = { Info, LocateFixed, Minus, Plus, RotateCcw, RotateCw, X }
for (const i of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  i.replaceWith(createElement(icons[i.dataset.icon as keyof typeof icons]))
}
const container = document.querySelector('main')!
const canvas = document.querySelector<HTMLCanvasElement>('#detail')!
const overview = document.querySelector<HTMLCanvasElement>('#overview')!
const status = document.getElementById('status')!
const north = document.getElementById('north')!
const dialog = document.querySelector('dialog')!
document.getElementById('about')!.onclick = () => dialog.showModal()

function start() {
  const map = illustration(canvas, overview, data)
  const view = new View()
  let pending = false
  function draw() {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      map.render(view)
      north.style.setProperty(
        '--angle',
        Math.atan2(Math.sin(view.bearing), slope * Math.cos(view.bearing)) + 'rad',
      )
      document.querySelector<HTMLButtonElement>('#out')!.disabled = view.zoom <= view.min
      document.querySelector<HTMLButtonElement>('#in')!.disabled = view.zoom >= view.max
      status.hidden = true
    })
  }
  function resize() {
    if (view.width === container.clientWidth && view.height === container.clientHeight) return
    view.resize(container.clientWidth, container.clientHeight)
    draw()
  }
  controls(container, view, draw)
  canvas.addEventListener('webglcontextlost', () => {
    status.textContent = 'Restoring the map…'
    status.hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    map.cast()
    draw()
  })
  new ResizeObserver(resize).observe(container)
  resize()
}

try {
  start()
} catch (error) {
  status.textContent = 'Couldn’t draw the map. Check that WebGL 2 is enabled and reload.'
  console.error(error)
}
