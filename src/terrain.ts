import { aerialShader } from './district.ts'
import { streetShade, streetLight } from './shadows.ts'
import * as THREE from 'three'
import { type Ground, mapRadius, cellSize, gridSize, detailGrids } from './geography.ts'
import { landscapeNoise } from './sky.ts'

// The baked roofs are only useful from altitude. At street level the same
// map classifies water, planted ground and paving for close-up materials.
const groundColor = `
  #include <map_fragment>
  vec2 edge = abs(vMapUv - 0.5);
  float outside = smoothstep(0.492, 0.5, max(edge.x,edge.y));
  vec3 land = mix(diffuseColor.rgb, vec3(0.218,0.347,0.107), outside);
  vec2 pos = (vMapUv-.5) * ${(2 * mapRadius).toFixed(1)};
  float distanceToEye = length(vViewPosition);
  float green = smoothstep(.025,.11,land.g - max(land.r,land.b));
  float water = smoothstep(.05,.14,min(land.b,land.g)-land.r);
  vec4 field = texture2D(terrainNoise,pos*.0018)-.5;
  vec4 trees = texture2D(terrainNoise,pos*.019+field.r*.035)-.5;
  float shade = field.r*.35 + field.g*.23 + field.b*.54 + trees.g*.5 + trees.b*.45;
  vec3 canopy = land * (1.+shade) + vec3(.027,.024,.005) * (trees.r+field.g);
  land = mix(land,canopy,green);

  float closeUp = 1.-smoothstep(90.,355.,distanceToEye);
  if (closeUp > .0) {
    vec4 grain = texture2D(terrainNoise,pos*.52)-.5;
    vec2 tile = pos * vec2(.86,1.72);
    vec2 fw = fwidth(tile);
    vec2 seams = abs(fract(tile+.5)-.5);
    vec2 line = 1.-smoothstep(vec2(.0),fw+.013,seams);
    float tileTint = textureLod(terrainNoise,(floor(tile)+.5)/256.,0.).a-.5;
    float joints = (max(line.x,line.y)*.34-tileTint*.105)*(1.-smoothstep(.04,.28,max(fw.x,fw.y)));
    vec3 paving = vec3(.36,.336,.29)*(1.-joints + grain.b*.28 + trees.r*.13 + grain.r*.17);
    vec3 lawn = vec3(.146,.282,.083)*(1.+shade+grain.r*.4+grain.b*.54);
    land = mix(land, mix(paving,lawn,green),closeUp*(1.-water));
  }
  land = districtPhoto(land, terrainPoint.xz, .82*smoothstep(38.,185.,distanceToEye));
  diffuseColor.rgb = max(land,vec3(.0))*(1.-streetShadow(terrainPoint,vec3(0.,1.,0.))*vec3(.52,.48,.38));
`

export function makeTerrain(
  ground: Ground,
  texture: THREE.Texture,
  district: Record<string, THREE.IUniform>,
) {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const half = ((gridSize - 1) / 2) * cellSize
  const material = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, streetLight, district)
    shader.vertexShader =
      'varying vec3 terrainPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainPoint=position;',
      )
    shader.uniforms.terrainNoise = { value: landscapeNoise() }
    shader.fragmentShader =
      aerialShader +
      streetShade +
      'varying vec3 terrainPoint;\nuniform sampler2D terrainNoise;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', groundColor)
  }
  const group = new THREE.Group()
  const normal = new THREE.Vector3()
  function addPatch(g: THREE.PlaneGeometry, x: number, z: number, spacing: number) {
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const stride = g.parameters.widthSegments + 1
    for (let i = 0; i < pos.count; i++) {
      const u = x + (i % stride) * spacing
      const v = z + Math.floor(i / stride) * spacing
      const y = ground(u, v)
      pos.setXYZ(i, u, y, v)
      g.attributes.uv.setXY(i, u / (2 * mapRadius) + 0.5, 0.5 - v / (2 * mapRadius))
      // Match the coarse shading at the edge of the survey.
      const stepSize =
        i % stride === 0 || i % stride === stride - 1 || i < stride || i >= pos.count - stride
          ? cellSize
          : spacing
      const w = ground(u - stepSize, v),
        e = ground(u + stepSize, v)
      const n = ground(u, v - stepSize),
        s = ground(u, v + stepSize)
      normal.set(w - e, 2 * stepSize, n - s).normalize()
      g.attributes.normal.setXYZ(i, normal.x, normal.y, normal.z)
      const t = THREE.MathUtils.smoothstep(y, 2600, 2830)
      const hollow = THREE.MathUtils.clamp((w + e + n + s - 4 * y) / 90, -0.18, 0.34)
      const shade = hollow + 0.092 * Math.sin(u * 0.004 + Math.sin(v * 0.003)) * Math.cos(v * 0.008)
      colors[3 * i] = 1 - t * (0.81 + shade * 0.36)
      colors[3 * i + 1] = 1 - t * (0.55 + shade * 0.72)
      colors[3 * i + 2] = 1 - t * (0.48 + shade * 0.6)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeBoundingSphere()
    group.add(new THREE.Mesh(g, material))
  }
  for (const { west, north, size, step } of detailGrids) {
    addPatch(new THREE.PlaneGeometry(size, size, size / step, size / step), west, north, step)
  }
  const patch = new THREE.PlaneGeometry(2048, 2048, 32, 32)
  for (let x = -half; x < half; x += 2048) {
    for (let z = -half; z < half; z += 2048) {
      const g = patch.clone()
      // A survey can straddle several 2 km chunks.
      const grids = detailGrids.filter(
        ({ west, north, size }) => x < west + size && west < x + 2048 && z < north + size && north < z + 2048,
      )
      if (grids.length) {
        // Remove the coarse faces under the survey, including their depth
        // writes. A second overlapping terrain would hide the lower streets.
        const index = g.index!.array
        const coarse: number[] = []
        for (let i = 0; i < index.length; i += 6) {
          const cell = i / 6
          const u = x + (cell % 32) * cellSize,
            v = z + Math.floor(cell / 32) * cellSize
          if (
            !grids.some(
              ({ west, north, size }) => u >= west && u < west + size && v >= north && v < north + size,
            )
          )
            coarse.push(...index.subarray(i, i + 6))
        }
        g.setIndex(coarse)
      }
      addPatch(g, x, z, cellSize)
    }
  }
  return group
}
