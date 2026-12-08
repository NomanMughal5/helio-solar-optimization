/**
 * Marching-squares contour segment generator for z = f(x, y).
 * Returns flat Float32Array of XYZ coordinates in Three.js space:
 * (mathX, mathZ + yOffset, -mathY).
 */
export function buildContourSegments(
  gridX: number[],
  gridY: number[],
  gridZ: Float32Array,
  nx: number,
  ny: number,
  interval: number,
  minZ: number,
  maxZ: number,
  yOffset = 0.018
): Float32Array {
  if (interval <= 0.02 || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
    return new Float32Array(0)
  }

  const safeInterval = Math.max(0.08, interval)
  const startLevel = Math.ceil(minZ / safeInterval) * safeInterval
  const endLevel = Math.floor(maxZ / safeInterval) * safeInterval
  // Cap total contour levels to avoid excessive segments on huge spikes
  const maxLevels = 48
  const step =
    (endLevel - startLevel) / safeInterval > maxLevels
      ? (endLevel - startLevel) / maxLevels
      : safeInterval

  const positions: number[] = []

  const interp = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    level: number
  ): [number, number] => {
    const dz = z2 - z1
    const t = Math.abs(dz) < 1e-8 ? 0.5 : (level - z1) / dz
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)]
  }

  for (let level = startLevel; level <= endLevel + 1e-6; level += step) {
    for (let j = 0; j < ny - 1; j++) {
      const y0 = gridY[j]
      const y1 = gridY[j + 1]
      for (let i = 0; i < nx - 1; i++) {
        const x0 = gridX[i]
        const x1 = gridX[i + 1]

        const z00 = gridZ[j * nx + i]
        const z10 = gridZ[j * nx + (i + 1)]
        const z11 = gridZ[(j + 1) * nx + (i + 1)]
        const z01 = gridZ[(j + 1) * nx + i]

        if (
          !Number.isFinite(z00) ||
          !Number.isFinite(z10) ||
          !Number.isFinite(z11) ||
          !Number.isFinite(z01)
        ) {
          continue
        }

        const c0 = z00 >= level ? 1 : 0
        const c1 = z10 >= level ? 2 : 0
        const c2 = z11 >= level ? 4 : 0
        const c3 = z01 >= level ? 8 : 0
        const mask = c0 | c1 | c2 | c3

        if (mask === 0 || mask === 15) continue

        // Edge midpoints:
        // 0: bottom (00-10), 1: right (10-11), 2: top (11-01), 3: left (01-00)
        const edges: [number, number][] = []
        if ((c0 !== 0) !== (c1 !== 0)) edges.push(interp(x0, y0, z00, x1, y0, z10, level))
        if ((c1 !== 0) !== (c2 !== 0)) edges.push(interp(x1, y0, z10, x1, y1, z11, level))
        if ((c2 !== 0) !== (c3 !== 0)) edges.push(interp(x1, y1, z11, x0, y1, z01, level))
        if ((c3 !== 0) !== (c0 !== 0)) edges.push(interp(x0, y1, z01, x0, y0, z00, level))

        if (edges.length === 2) {
          positions.push(
            edges[0][0],
            level + yOffset,
            -edges[0][1],
            edges[1][0],
            level + yOffset,
            -edges[1][1]
          )
        } else if (edges.length === 4) {
          positions.push(
            edges[0][0],
            level + yOffset,
            -edges[0][1],
            edges[1][0],
            level + yOffset,
            -edges[1][1],
            edges[2][0],
            level + yOffset,
            -edges[2][1],
            edges[3][0],
            level + yOffset,
            -edges[3][1]
          )
        }
      }
    }
  }

  return new Float32Array(positions)
}
