import {
  createElement,
  Check,
  ChevronDown,
  Info,
  LocateFixed,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide'
import { controls, slope, View } from './view.ts'
import { illustration } from './render.ts'

const icons = { Check, ChevronDown, Info, LocateFixed, Minus, Plus, RotateCcw, RotateCw, X }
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

async function start() {
  const usaquen = location.pathname.replace(/\/$/, '') === '/isometry/usaquen'
  const path = usaquen ? '/isometry/usaquen' : '/isometry'
  const selected = document.querySelector<HTMLAnchorElement>(`#places a[href="${path}"]`)!
  selected.setAttribute('aria-current', 'page')
  const name = selected.textContent!.trim()
  const icon = selected.querySelector('img')!.src
  document.title = name + ' · Isometric Bogotá'
  document.getElementById('place')!.textContent = name
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = icon
  document.querySelector<HTMLImageElement>('#badge')!.src = icon
  document.querySelector<HTMLImageElement>('#illustration')!.src = icon
  document.getElementById('description')!.textContent = usaquen
    ? 'Explore 500 metres of Usaquén on market day. Look for the clock on Santa Bárbara’s bell tower, the basketball court and the craft stalls along Carrera 6A.'
    : 'Explore a 500-metre square around Parque de la 93. Look for Portobelo’s glass dome, Salvio’s balconies and the blue awnings on Calle 93A.'
  const { default: data } = await (usaquen ? import('virtual:usaquen') : import('virtual:parque93'))
  const map = illustration(canvas, overview, data)
  const view = new View(data.id)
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

start().catch((error) => {
  status.textContent = 'Couldn’t draw the map. Check that WebGL 2 is enabled and reload.'
  console.error(error)
})
