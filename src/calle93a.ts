// Original artwork for the three upper panels. They occupy the spare space
// below the 23 shop names in the shared 512 × 2048 sign texture.
export const panels = {
  arches: [1472, 304],
  plaque: [1472, 104],
  garden: [1776, 144],
  fish: [1920, 128],
} as const
export type Panel = keyof typeof panels

export function paintCalle93A(ctx: CanvasRenderingContext2D) {
  let seed = 93
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function paint(name: Panel, draw: () => void) {
    ctx.save()
    const [y, h] = panels[name]
    ctx.translate(0, y)
    ctx.beginPath()
    ctx.rect(0, 0, 512, h)
    ctx.clip()
    draw()
    ctx.restore()
  }
  paint('arches', () => {
    ctx.fillStyle = '#d6aa88'
    ctx.fillRect(0, 0, 512, 304)
    for (let j = 0; j < 44; j++) {
      for (let i = -1; i < 25; i++) {
        ctx.fillStyle = ['#ad5034', '#b45840', '#9f4630', '#ba6349'][Math.floor(noise() * 4)]
        ctx.fillRect(21 * i + (j % 2) * 10.5, j * 7, 20, 6)
      }
    }
    for (const center of [110, 256, 402]) {
      ctx.fillStyle = '#241c1a'
      ctx.beginPath()
      ctx.arc(center, 172, 49, Math.PI, 2 * Math.PI)
      ctx.lineTo(center + 49, 304)
      ctx.lineTo(center - 49, 304)
      ctx.fill()
      const glass = ctx.createLinearGradient(0, 122, 0, 287)
      glass.addColorStop(0, '#17161a')
      glass.addColorStop(0.55, '#445059')
      glass.addColorStop(1, '#191c1f')
      ctx.fillStyle = glass
      ctx.beginPath()
      ctx.arc(center, 173, 40, Math.PI, 2 * Math.PI)
      ctx.lineTo(center + 40, 283)
      ctx.lineTo(center - 40, 283)
      ctx.fill()
      ctx.fillStyle = '#89634b'
      for (let i = -1; i <= 1; i++) ctx.fillRect(center + i * 21 - 2, 139, 4, 144)
      for (const y of [170, 229, 280]) ctx.fillRect(center - 41, y, 82, 5)
    }
    ctx.fillStyle = '#2b2524'
    ctx.fillRect(0, 0, 512, 103)
    ctx.fillStyle = '#171719'
    ctx.fillRect(0, 99, 512, 9)
    ctx.shadowColor = '#08090b'
    ctx.shadowOffsetX = 3
    ctx.shadowOffsetY = 4
    ctx.font = '900 53px sans-serif'
    ctx.fillStyle = '#ff7136'
    ctx.fillText('LEÑOS', 147, 64, 148)
    ctx.fillRect(200, 73, 112, 20)
    ctx.fillStyle = '#fffaf2'
    ctx.fillText('& CARBÓN', 339, 64, 217)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#502112'
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText('1 9 9 8', 256, 89)
  })
  paint('garden', () => {
    ctx.fillStyle = '#91ad77'
    ctx.fillRect(0, 0, 512, 144)
    for (let i = 0; i < 55; i++) {
      ctx.save()
      ctx.translate(noise() * 512, noise() * 180)
      ctx.rotate((noise() - 0.5) * 2.9)
      ctx.fillStyle = ['#37674c', '#598562', '#bbca75', '#a1bc7b', '#6b975b'][i % 5]
      ctx.fillRect(-0.8, -64, 1.6, 64)
      for (let j = 0; j < 14; j++) {
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.ellipse(10 * side, -j * 4 - 7, 17 - j * 0.45, 1.85, -side * 0.6, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }
  })
  paint('fish', () => {
    ctx.fillStyle = '#104785'
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = ctx.fillStyle = '#ffefcd'
    ctx.lineWidth = 4
    ctx.strokeRect(5, 5, 502, 118)
    ctx.font = 'bold 54px serif'
    ctx.shadowColor = '#091b3e'
    ctx.shadowOffsetY = 3
    ctx.fillText('PESQUERA', 304, 59, 364)
    ctx.fillText('JARAMILLO', 304, 109, 364)
    ctx.beginPath()
    ctx.moveTo(23, 77)
    ctx.quadraticCurveTo(44, 17, 90, 61)
    ctx.lineTo(109, 36)
    ctx.lineTo(109, 91)
    ctx.lineTo(90, 72)
    ctx.quadraticCurveTo(61, 107, 23, 77)
    ctx.moveTo(48, 47)
    ctx.quadraticCurveTo(64, 69, 48, 87)
    ctx.stroke()
    ctx.fillRect(36, 63, 6, 6)
  })
}

// Local coordinates run east along the cadastral edge, up from the shop
// threshold and out towards the park. The first floor remains the surveyed
// footprint. The recessed upper walls follow the January 2026 photo sequence.
type Part = (
  u: number,
  y: number,
  out: number,
  w: number,
  h: number,
  d: number,
  color: number,
  roll?: number,
) => void
type Face = (name: Panel, u: number, y: number, out: number, w: number, h: number) => void
type Slope = (
  out: number,
  y: number,
  width: number,
  run: number,
  rise: number,
  thickness: number,
  color: number,
  u?: number,
) => void

export function restaurants(
  fish: boolean,
  width: number,
  roof: number,
  part: Part,
  face: Face,
  slope: Slope,
) {
  const steel = 0x242529,
    white = 0xe1e2df,
    blue = 0x1558a5,
    navy = 0x10396a
  const half = width / 2
  // Overhead transom, display glass and a single pair of framed doors.
  const door = fish ? 5.9 : -3.25
  part(0, 3.18, 0.05, width, 0.18, 0.24, steel)
  part(0, 0.22, 0.06, width, 0.44, 0.13, fish ? 0x603f32 : steel)
  for (let i = 0; i <= 12; i++) {
    const u = (i / 12 - 0.5) * (width - 0.15)
    if (Math.abs(u - door) > 1.2) part(u, 1.65, 0.09, 0.065, 3.32, 0.15, steel)
  }
  part(door, 0.16, 0.16, 2.12, 0.5, 0.15, 0x45342d)
  part(door, 2.74, 0.14, 2.2, 0.17, 0.24, 0x674432)
  for (const k of [-1, 1]) {
    part(door + k * 1.01, 1.36, 0.14, 0.16, 2.72, 0.23, 0x674432)
    part(door + k * 0.037, 1.36, 0.14, 0.059, 2.72, 0.18, 0x493531)
    part(door + k * 0.18, 1.27, 0.23, 0.048, 0.93, 0.085, 0xc9ac76)
  }
  if (fish) {
    // White panel joints, the curved navy cap and two separate awnings.
    const back = -3.9
    part(0, (roof + 10.55) / 2, back - 4, width, 10.55 - roof, 8, white)
    part(0, 8.93, back + 0.025, width, 3.36, 0.065, steel)
    for (let i = 0; i < 6; i++) {
      const x = ((i - 2.5) * width) / 6
      for (const y of [8.1, 9.76]) part(x, y, back + 0.083, width / 6 - 0.048, 1.615, 0.093, white)
    }
    part(0, 8.87, back + 0.19, 6.38, 1.81, 0.21, navy)
    face('fish', 0, 8.87, back + 0.31, 6.31, 1.76)
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI) / 18,
        b = a + Math.PI / 18
      const x = back + 0.12 + 1.33 * Math.sin(a)
      const depth = 1.33 * (Math.sin(b) - Math.sin(a))
      const fill = 1.33 * Math.cos(b)
      if (fill > 0.01) part(0, 11.91 - fill / 2, x + depth / 2, width - 0.03, fill, depth + 0.01, navy)
      slope(
        x,
        11.91 - 1.33 * Math.cos(a),
        width,
        1.33 * (Math.sin(b) - Math.sin(a)),
        1.33 * (Math.cos(a) - Math.cos(b)),
        0.14,
        navy,
      )
    }
    slope(back, 11.9, width, 1.47, 0, 0.13, navy)
    for (const [start, y, run, drop] of [
      [back, 7.29, 4.27, 1.88],
      [-1.34, 5.01, 3.83, 1.64],
    ]) {
      slope(start, y, width, run, -drop, 0.105, blue)
      for (let j = -11; j <= 11; j++)
        slope(start, y + 0.058, 0.024, run, -drop, 0.018, 0x3876b6, (j * width) / 23)
      part(0, y - drop - 0.1, start + run, width, 0.26, 0.09, navy)
      part(0, y - drop - 0.22, start + run, width, 0.036, 0.11, white)
      for (let i = 0; i <= 8; i++)
        part((i / 8 - 0.5) * (width - 0.18), y - drop - 0.12, start + run / 2, 0.056, 0.066, run, steel)
    }
    part(0, 4.61, -1.91, width, 1.26, 3.92, 0x344556)
    for (let i = 0; i <= 6; i++) part((i / 6 - 0.5) * (width - 0.16), 4.6, 0.08, 0.084, 1.5, 0.14, steel)
    return
  }

  const center = -half / 2,
    back = -4.1
  part(center, (roof + 9.46) / 2, back - 3.7, half, 9.46 - roof, 7.4, 0xa5573b)
  face('arches', center, (roof + 9.46) / 2, back + 0.035, half, 9.46 - roof)
  part(center, 9.46, back - 3.63, half + 0.05, 0.13, 7.7, steel)
  part(center, 7.61, back + 0.07, half, 0.09, 0.2, steel)
  for (const j of [-1, 0, 1]) {
    const x = center + (j * half * 146) / 512
    for (const k of [-1, 1]) part(x + 0.925 * k, 5.18, back + 0.08, 0.18, 2.39, 0.22, 0x91422e)
    for (let i = 0; i < 15; i++) {
      const a = ((i + 0.5) * Math.PI) / 15
      part(
        x + Math.cos(a) * 0.92,
        6.36 + Math.sin(a) * 0.92,
        back + 0.08,
        0.19,
        0.19,
        0.21,
        i % 2 ? 0xa54e32 : 0xbe6246,
        a + Math.PI / 2,
      )
    }
  }
  part(-center, (roof + 8.55) / 2, back - 3.7, half, 8.55 - roof, 7.4, 0x738652)
  face('garden', -center, (roof + 8.55) / 2, back + 0.035, half, 8.55 - roof)
  part(-center, 8.55, back - 3.63, half, 0.12, 7.7, 0x41483f)
  part(-center, 5.51, back + 0.1, 2.82, 1.58, 0.17, white)
  part(-center, 5.51, back + 0.2, 2.64, 1.39, 0.11, 0x263338)
  part(-center, 5.51, back + 0.26, 0.085, 1.42, 0.08, white)
  // Pergola with pendant lights and a small hanging sign above the entrance.
  part(0, 3.82, 1.05, width, 0.23, 2.31, steel)
  part(0, 3.81, 2.19, width, 0.4, 0.095, steel)
  for (let i = 0; i < 15; i++) {
    const u = ((i - 7) * width) / 15
    part(u, 3.66, 1.03, 0.09, 0.11, 2.14, 0x70503c)
    part(u, 3.49, 1.88, 0.028, 0.3, 0.028, steel)
    part(u, 3.31, 1.88, 0.11, 0.145, 0.11, 0xffcc76)
  }
  part(door, 3.4, 2.04, 1.56, 0.56, 0.14, steel)
  face('plaque', door, 3.4, 2.13, 1.54, 0.51)
}
