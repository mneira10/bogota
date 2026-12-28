// Extract the neighborhood from the simulator's source files at build time.
// No runtime fetches, global road index, or second copy of the city on disk.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { readTiles } from '../src/blocks.ts'
import { makeElevation } from '../src/geography.ts'
import { half, radius, survey } from '../src/isometry/district.ts'

const read = (name) => readFileSync('public/world/' + name + '.bin')
const bytes = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)

function localStreets() {
  // Preserve the original binary layout and endpoint connectivity. Include
  // neighboring intersections just outside the crop for the curb joins.
  const raw = read('streets')
  const length = raw.readUInt32LE()
  const names = JSON.parse(raw.toString('utf8', 4, 4 + length))
  const index = new Map()
  const records = []
  for (let i = 4 + length; i < raw.length; i += 12) {
    const x = raw.readInt16LE(i) / 2,
      z = raw.readInt16LE(i + 2) / 2
    const u = raw.readInt16LE(i + 4) / 2,
      v = raw.readInt16LE(i + 6) / 2
    if (radius((x + u) / 2, (z + v) / 2) > half + 20 + Math.hypot(x - u, z - v) / 2) continue
    const name = names[raw.readUInt16LE(i + 8)]
    if (!index.has(name)) index.set(name, index.size)
    const record = raw.subarray(i, i + 12)
    record.writeUInt16LE(index.get(name), 8)
    records.push(record)
  }
  const labels = Buffer.from(JSON.stringify([...index.keys()]))
  const header = Buffer.alloc(4 + labels.length + (labels.length % 2), 32)
  header.writeUInt32LE(header.length - 4)
  labels.copy(header, 4)
  return Array.from(Buffer.concat([header, ...records]))
}

export function neighborhood() {
  const tiles = []
  const high = readTiles(bytes(read('skyline')))
  const low = readTiles(bytes(gunzipSync(read('blocks/2_-3'))))
  // The rotated square fits in two 768 m tiles, (7, -8) and (7, -7).
  for (const id of [692, 693]) {
    tiles.push({ id, values: Array.from(low.get(id)) })
    tiles.push({ id: id + 10000, values: Array.from(high.get(id)) })
  }
  const ground = makeElevation(bytes(read('elevation')), bytes(read('north/ground93')))
  const { x, z, stride, step } = survey
  const heights = Array.from({ length: stride ** 2 }, (_, i) =>
    Math.round((ground(x + (i % stride) * step, z + Math.floor(i / stride) * step) - 2500) * 100),
  )
  const trees = []
  const xy = new Int16Array(bytes(read('trees')))
  for (let i = 0; i < xy.length; i += 2) {
    if (radius(xy[i], xy[i + 1]) < half - 4) trees.push([xy[i], xy[i + 1]])
  }
  return { tiles, streets: localStreets(), heights, trees }
}
