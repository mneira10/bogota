import * as THREE from 'three'
import { type Ground, mapRadius, cellSize, gridSize } from './geography.ts'

export function makeTerrain(ground: Ground, texture: THREE.Texture) {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const half = ((gridSize - 1) / 2) * cellSize
  const material = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, flatShading: true })
  // The elevation grid extends beyond the painted city. Fade to vegetation
  // before the last texel so roads never streak across the distant hills.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 edge = abs(vMapUv - 0.5);
      float outside = smoothstep(0.492, 0.5, max(edge.x,edge.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.218,0.347,0.107), outside);
    `,
    )
  }
  const group = new THREE.Group()
  const green = new THREE.Color()
  // Keep each patch independently cullable outside the camera frustum.
  for (let x = -half; x < half; x += 2048) {
    for (let z = -half; z < half; z += 2048) {
      const g = new THREE.PlaneGeometry(2048, 2048, 32, 32)
      const pos = g.attributes.position
      const colors = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) {
        const u = x + (i % 33) * cellSize
        const v = z + Math.floor(i / 33) * cellSize
        const y = ground(u, v)
        pos.setXYZ(i, u, y, v)
        g.attributes.uv.setXY(i, u / (2 * mapRadius) + 0.5, 0.5 - v / (2 * mapRadius))
        const t = THREE.MathUtils.smoothstep(y, 2600, 2830)
        const shade =
          Math.sin(u * 0.005 + Math.sin(v * 0.003)) * Math.cos(v * 0.008) * 0.14 +
          Math.sin(u * 0.015 - v * 0.012) * 0.06 +
          Math.sin(u * 25 + v * 12) * 0.05
        green.setRGB(1 - t * (0.88 + shade * 0.62), 1 - t * (0.61 + shade), 1 - t * (0.58 + shade))
        colors.set([green.r, green.g, green.b], i * 3)
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      g.computeBoundingSphere()
      group.add(new THREE.Mesh(g, material))
    }
  }
  return group
}
