import { bakeBlock } from './blocks.ts'
import { makeElevation, type Ground } from './geography.ts'

let ground: Ground
type Message =
  | { heights: ArrayBuffer; survey?: ArrayBuffer; relief: (ArrayBuffer | undefined)[] }
  | { id: number; data: Int16Array }
self.onmessage = ({ data }: MessageEvent<Message>) => {
  if ('heights' in data) {
    ground = makeElevation(data.heights, data.survey, data.relief)
    return
  }
  const baked = bakeBlock(data.data, ground, data.id)
  self.postMessage({ id: data.id, baked }, { transfer: Object.values(baked).map((a) => a.buffer) })
}
