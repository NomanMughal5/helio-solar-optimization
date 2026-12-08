import type {
  OptimizationMode,
  OptimizationResult,
  PanelState,
  SunState,
  TerrainConfig,
} from '../types/simulation'
import { clamp, computeSunVector, type CompiledSurface, evaluateSurfacePoint } from './calculus'

const TILT_MIN = -60
const TILT_MAX = 60

/**
 * Numerical optimization engine evaluating multivariable terrain gradients and
 * searching valid panel orientations (τ, α) and locations (x, y) to maximize
 * geometric solar alignment E = max(0, n · s).
 *
 * Results are numerical approximations based on sampled grid evaluation and
 * local coordinate refinement.
 */
export function runOptimization(
  surface: CompiledSurface,
  config: TerrainConfig,
  sun: SunState,
  panel: PanelState,
  mode: OptimizationMode = 'all'
): OptimizationResult {
  const beforeEval = evaluateSurfacePoint(
    surface,
    panel.x,
    panel.y,
    sun,
    panel.tiltDeg,
    panel.azimuthDeg
  )

  let bestX = panel.x
  let bestY = panel.y
  let bestTilt = panel.tiltDeg
  let bestAzimuth = panel.azimuthDeg
  let bestEval = beforeEval
  let evaluatedSamples = 0

  // Helper to evaluate candidate configuration
  const tryCandidate = (x: number, y: number, tilt: number, azimuth: number) => {
    evaluatedSamples++
    const normAz = ((azimuth % 360) + 360) % 360
    const clampedTilt = clamp(tilt, TILT_MIN, TILT_MAX)
    const res = evaluateSurfacePoint(surface, x, y, sun, clampedTilt, normAz)
    if (res.isValid && res.alignmentPercent > bestEval.alignmentPercent) {
      bestEval = res
      bestX = x
      bestY = y
      bestTilt = clampedTilt
      bestAzimuth = normAz
    }
  }

  // Analytical target for flat surface / local orientation alignment:
  // Ideal normal equals sun vector s = (sx, sy, sz) => gx = -sx/sz, gy = -sy/sz.
  // Since gx = fx - tan(τ)sin(α), gy = fy - tan(τ)cos(α),
  // solving for (τ, α) at a fixed (x, y) gives an immediate smart seed!
  const analyticalSeedOrientation = (x: number, y: number) => {
    const pt = evaluateSurfacePoint(surface, x, y, sun, 0, 0)
    if (!pt.isValid) return { tilt: panel.tiltDeg, azimuth: panel.azimuthDeg }
    const sz = Math.max(0.08, pt.sunVector.z)
    const targetGx = -pt.sunVector.x / sz
    const targetGy = -pt.sunVector.y / sz
    const dx = pt.fx - targetGx
    const dy = pt.fy - targetGy
    const mag = Math.hypot(dx, dy)
    const idealTilt = clamp((Math.atan(mag) * 180) / Math.PI, TILT_MIN, TILT_MAX)
    const idealAz = mag > 1e-5 ? ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 : sun.azimuthDeg
    return { tilt: idealTilt, azimuth: idealAz }
  }

  if (mode === 'tilt') {
    for (let tilt = TILT_MIN; tilt <= TILT_MAX; tilt += 2) {
      tryCandidate(panel.x, panel.y, tilt, panel.azimuthDeg)
    }
    // Fine refinement
    const center = bestTilt
    for (let dt = -3; dt <= 3; dt += 0.25) {
      tryCandidate(panel.x, panel.y, center + dt, panel.azimuthDeg)
    }
  } else if (mode === 'azimuth') {
    for (let az = 0; az < 360; az += 5) {
      tryCandidate(panel.x, panel.y, panel.tiltDeg, az)
    }
    const center = bestAzimuth
    for (let da = -6; da <= 6; da += 0.5) {
      tryCandidate(panel.x, panel.y, panel.tiltDeg, center + da)
    }
  } else if (mode === 'location') {
    const grid = 21
    for (let iy = 0; iy < grid; iy++) {
      const y = config.yMin + (iy / (grid - 1)) * (config.yMax - config.yMin)
      for (let ix = 0; ix < grid; ix++) {
        const x = config.xMin + (ix / (grid - 1)) * (config.xMax - config.xMin)
        tryCandidate(x, y, panel.tiltDeg, panel.azimuthDeg)
      }
    }
    // Local spatial refinement
    const stepX = (config.xMax - config.xMin) / 40
    const stepY = (config.yMax - config.yMin) / 40
    const cx = bestX
    const cy = bestY
    for (let dy = -2; dy <= 2; dy += 0.5) {
      for (let dx = -2; dx <= 2; dx += 0.5) {
        const nx = clamp(cx + dx * stepX, config.xMin, config.xMax)
        const ny = clamp(cy + dy * stepY, config.yMin, config.yMax)
        tryCandidate(nx, ny, panel.tiltDeg, panel.azimuthDeg)
      }
    }
  } else {
    // Mode: 'all' — optimize (x, y, τ, α)
    // Prefer points with minimal panel tilt requirement when alignment ties near 100%
    const grid = 17
    let bestScore = -Infinity

    const evaluateComposite = (x: number, y: number, tilt: number, azimuth: number) => {
      evaluatedSamples++
      const normAz = ((azimuth % 360) + 360) % 360
      const clampedTilt = clamp(tilt, TILT_MIN, TILT_MAX)
      const res = evaluateSurfacePoint(surface, x, y, sun, clampedTilt, normAz)
      if (!res.isValid) return
      // Tie-breaker gently favors naturally aligned terrain slopes (smaller required extra tilt τ)
      const score = res.alignmentPercent - Math.abs(clampedTilt) * 0.002
      if (score > bestScore) {
        bestScore = score
        bestEval = res
        bestX = x
        bestY = y
        bestTilt = clampedTilt
        bestAzimuth = normAz
      }
    }

    for (let iy = 0; iy < grid; iy++) {
      const y = config.yMin + (iy / (grid - 1)) * (config.yMax - config.yMin)
      for (let ix = 0; ix < grid; ix++) {
        const x = config.xMin + (ix / (grid - 1)) * (config.xMax - config.xMin)
        const seed = analyticalSeedOrientation(x, y)
        evaluateComposite(x, y, seed.tilt, seed.azimuth)
        // Also test coarse neighborhood around seed
        for (let dt = -10; dt <= 10; dt += 10) {
          for (let da = -15; da <= 15; da += 15) {
            evaluateComposite(x, y, seed.tilt + dt, seed.azimuth + da)
          }
        }
      }
    }

    // Local 4D coordinate refinement around best location & orientation
    const stepX = (config.xMax - config.xMin) / 45
    const stepY = (config.yMax - config.yMin) / 45
    const cx = bestX
    const cy = bestY
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = clamp(cx + dx * stepX, config.xMin, config.xMax)
        const ny = clamp(cy + dy * stepY, config.yMin, config.yMax)
        const seed = analyticalSeedOrientation(nx, ny)
        evaluateComposite(nx, ny, seed.tilt, seed.azimuth)
      }
    }

    const ct = bestTilt
    const ca = bestAzimuth
    for (let dt = -4; dt <= 4; dt += 0.5) {
      for (let da = -6; da <= 6; da += 1) {
        evaluateComposite(bestX, bestY, ct + dt, ca + da)
      }
    }
  }

  return {
    mode,
    before: {
      x: panel.x,
      y: panel.y,
      tiltDeg: panel.tiltDeg,
      azimuthDeg: panel.azimuthDeg,
      alignmentPercent: beforeEval.alignmentPercent,
      angleOfIncidenceDeg: beforeEval.angleOfIncidenceDeg,
    },
    after: {
      x: Number(bestX.toFixed(3)),
      y: Number(bestY.toFixed(3)),
      tiltDeg: Number(bestTilt.toFixed(2)),
      azimuthDeg: Number(bestAzimuth.toFixed(2)),
      alignmentPercent: bestEval.alignmentPercent,
      angleOfIncidenceDeg: bestEval.angleOfIncidenceDeg,
    },
    improvementPoints: bestEval.alignmentPercent - beforeEval.alignmentPercent,
    evaluatedSamples,
    timestamp: Date.now(),
  }
}

export interface PlantingSpotCandidate {
  x: number
  y: number
  z: number
  naturalAlignmentPercent: number // alignment of bare terrain slope at (x,y)
  bestTiltDeg: number
  bestAzimuthDeg: number
  optimizedAlignmentPercent: number
  slopeDeg: number
  reason: string
}

/**
 * Formats an azimuth angle in degrees [0, 360) into a 16-point compass label, e.g. "SSE (157.5°)".
 */
export function formatCompassDirection(deg: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE',
    'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW',
    'W', 'WNW', 'NW', 'NNW',
  ]
  const norm = ((deg % 360) + 360) % 360
  const idx = Math.round(norm / 22.5) % 16
  return `${dirs[idx]} (${norm.toFixed(1)}°)`
}

/**
 * Evaluates the entire terrain to determine the best physical locations (x, y)
 * for planting a solar panel given the sun position (θ, φ) and terrain slope ∇f.
 * Ranks spots that naturally face the sun (high natural alignment & minimal extra mount tilt)
 * and computes the ideal panel tilt & facing at each spot.
 */
export function findBestPlantingSpots(
  surface: CompiledSurface,
  config: TerrainConfig,
  sun: SunState,
  topK = 3
): PlantingSpotCandidate[] {
  const grid = 21
  const candidates: PlantingSpotCandidate[] = []

  for (let iy = 0; iy < grid; iy++) {
    const y = config.yMin + (iy / (grid - 1)) * (config.yMax - config.yMin)
    for (let ix = 0; ix < grid; ix++) {
      const x = config.xMin + (ix / (grid - 1)) * (config.xMax - config.xMin)
      const bare = evaluateSurfacePoint(surface, x, y, sun, 0, 0)
      if (!bare.isValid) continue

      // Ideal orientation at (x, y) to face the sun directly
      const sz = Math.max(0.08, bare.sunVector.z)
      const targetGx = -bare.sunVector.x / sz
      const targetGy = -bare.sunVector.y / sz
      const dx = bare.fx - targetGx
      const dy = bare.fy - targetGy
      const mag = Math.hypot(dx, dy)
      const bestTiltDeg = clamp((Math.atan(mag) * 180) / Math.PI, TILT_MIN, TILT_MAX)
      const bestAzimuthDeg =
        mag > 1e-5 ? ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 : sun.azimuthDeg

      const opt = evaluateSurfacePoint(surface, x, y, sun, bestTiltDeg, bestAzimuthDeg)
      const slopeDeg = (Math.atan(bare.gradientMagnitude) * 180) / Math.PI

      // Score combines optimized alignment, natural sun-facing terrain slope, and gentle elevation bonus
      const score =
        opt.alignmentPercent +
        bare.alignmentPercent * 0.15 -
        Math.abs(bestTiltDeg) * 0.08

      candidates.push({
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(bare.scaledZ.toFixed(2)),
        naturalAlignmentPercent: Number(bare.alignmentPercent.toFixed(1)),
        bestTiltDeg: Number(bestTiltDeg.toFixed(1)),
        bestAzimuthDeg: Number(bestAzimuthDeg.toFixed(1)),
        optimizedAlignmentPercent: Number(opt.alignmentPercent.toFixed(1)),
        slopeDeg: Number(slopeDeg.toFixed(1)),
        reason:
          bare.alignmentPercent > 80
            ? 'Sun-facing slope requires minimal mounting tilt'
            : opt.alignmentPercent > 97
            ? 'Achieves near-perpendicular solar alignment'
            : 'Best available elevation & slope angle',
        // @ts-expect-error internal sort key stripped below
        _score: score,
      })
    }
  }

  candidates.sort((a, b) => {
    const sa = (a as PlantingSpotCandidate & { _score: number })._score
    const sb = (b as PlantingSpotCandidate & { _score: number })._score
    return sb - sa
  })

  // Filter spatially distinct top-K spots (at least 1.6 units apart)
  const picked: PlantingSpotCandidate[] = []
  for (const c of candidates) {
    const tooClose = picked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1.6)
    if (!tooClose) {
      const clean = { ...c }
      delete (clean as Partial<PlantingSpotCandidate & { _score: number }>)._score
      picked.push(clean)
      if (picked.length >= topK) break
    }
  }

  return picked
}

export interface DailySunSample {
  hourLabel: string
  azimuthDeg: number
  elevationDeg: number
  alignmentPercent: number
}

export interface FullDayAnalysisResult {
  bestSpot: PlantingSpotCandidate
  topSpots: PlantingSpotCandidate[]
  dailyAverageAlignmentPercent: number
  peakNoonAlignmentPercent: number
  currentSpotDailyAveragePercent: number
  hourlyCurve: DailySunSample[]
  sunPath: { azimuthDeg: number; elevationDeg: number; hourLabel: string }[]
  evaluatedSamples: number
}

/**
 * Generates a simplified 15-step simulated daily solar rotation path from morning (06:30)
 * through solar noon (12:30) to evening (18:30) for full-day calculus analysis.
 */
export function generateDailySunPath(steps = 15): {
  azimuthDeg: number
  elevationDeg: number
  hourLabel: string
}[] {
  const path: { azimuthDeg: number; elevationDeg: number; hourLabel: string }[] = []
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1) // 0..1 across day
    const azimuthDeg = 75 + t * 210 // 75° (ENE) -> 180° (S) -> 285° (WNW)
    const elevationDeg = 10 + 58 * Math.sin(Math.PI * t) // 10° -> 68° -> 10°
    const totalHours = 6.5 + t * 12
    const hh = Math.floor(totalHours)
    const mm = Math.round((totalHours - hh) * 60)
    const hourLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
    path.push({
      azimuthDeg: Number(azimuthDeg.toFixed(1)),
      elevationDeg: Number(elevationDeg.toFixed(1)),
      hourLabel,
    })
  }
  return path
}

/**
 * Full-Day Sun Rotation Analysis:
 * Integrates geometric solar alignment across the entire daily solar trajectory
 * to find the single best terrain spot (x*, y*) and fixed panel orientation (τ*, α*)
 * maximizing cumulative daily solar exposure.
 */
export function runFullDayAnalysis(
  surface: CompiledSurface,
  config: TerrainConfig,
  currentPanel: PanelState,
  topK = 3
): FullDayAnalysisResult {
  const sunPath = generateDailySunPath(15)
  const sunVectors = sunPath.map((s) => computeSunVector(s.azimuthDeg, s.elevationDeg))
  const grid = 15
  let evaluatedSamples = 0

  // Fast pure-trigonometric evaluation using precomputed terrain derivatives (fx, fy)
  const evalDailyAvgFast = (fx: number, fy: number, tiltDeg: number, azDeg: number): number => {
    const safeTilt = clamp(tiltDeg, -85, 85)
    const tauRad = (safeTilt * Math.PI) / 180
    const alphaRad = (azDeg * Math.PI) / 180
    const tanTau = Math.tan(tauRad)
    const gx = fx - tanTau * Math.sin(alphaRad)
    const gy = fy - tanTau * Math.cos(alphaRad)
    const normLen = Math.sqrt(1 + gx * gx + gy * gy)
    const nx = -gx / normLen
    const ny = -gy / normLen
    const nz = 1 / normLen

    let sum = 0
    for (let k = 0; k < sunVectors.length; k++) {
      evaluatedSamples++
      const s = sunVectors[k]
      const dot = nx * s.x + ny * s.y + nz * s.z
      if (dot > 0) sum += dot * 100
    }
    return sum / sunVectors.length
  }

  const candidates: (PlantingSpotCandidate & { _score: number })[] = []
  const noonSun = sunPath[Math.floor(sunPath.length / 2)]

  for (let iy = 0; iy < grid; iy++) {
    const y = config.yMin + (iy / (grid - 1)) * (config.yMax - config.yMin)
    for (let ix = 0; ix < grid; ix++) {
      const x = config.xMin + (ix / (grid - 1)) * (config.xMax - config.xMin)
      const bareNoon = evaluateSurfacePoint(
        surface,
        x,
        y,
        {
          azimuthDeg: noonSun.azimuthDeg,
          elevationDeg: noonSun.elevationDeg,
          autoPlay: false,
          speed: 14,
          showTrajectory: true,
          showVector: true,
        },
        0,
        0
      )
      if (!bareNoon.isValid) continue

      let localBestAvg = -1
      let localBestTilt = 25
      let localBestAz = 180

      for (let tilt = -45; tilt <= 55; tilt += 10) {
        for (let az = 120; az <= 240; az += 20) {
          const avg = evalDailyAvgFast(bareNoon.fx, bareNoon.fy, tilt, az)
          if (avg > localBestAvg) {
            localBestAvg = avg
            localBestTilt = tilt
            localBestAz = az
          }
        }
      }

      for (let dt = -6; dt <= 6; dt += 3) {
        for (let da = -12; da <= 12; da += 6) {
          const tCand = clamp(localBestTilt + dt, TILT_MIN, TILT_MAX)
          const aCand = (localBestAz + da + 360) % 360
          const avg = evalDailyAvgFast(bareNoon.fx, bareNoon.fy, tCand, aCand)
          if (avg > localBestAvg) {
            localBestAvg = avg
            localBestTilt = tCand
            localBestAz = aCand
          }
        }
      }

      const slopeDeg = (Math.atan(bareNoon.gradientMagnitude) * 180) / Math.PI
      const score = localBestAvg - Math.abs(localBestTilt) * 0.04

      candidates.push({
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(bareNoon.scaledZ.toFixed(2)),
        naturalAlignmentPercent: Number(bareNoon.alignmentPercent.toFixed(1)),
        bestTiltDeg: Number(localBestTilt.toFixed(1)),
        bestAzimuthDeg: Number(localBestAz.toFixed(1)),
        optimizedAlignmentPercent: Number(localBestAvg.toFixed(1)),
        slopeDeg: Number(slopeDeg.toFixed(1)),
        reason:
          Math.abs(localBestTilt) < 18
            ? 'Naturally sun-balanced slope for full-day capture'
            : 'Maximizes cumulative sunrise-to-sunset alignment',
        _score: score,
      })
    }
  }

  candidates.sort((a, b) => b._score - a._score)

  const topSpots: PlantingSpotCandidate[] = []
  for (const c of candidates) {
    const tooClose = topSpots.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1.6)
    if (!tooClose) {
      const { _score: _, ...clean } = c
      topSpots.push(clean)
      if (topSpots.length >= topK) break
    }
  }

  const bestSpot: PlantingSpotCandidate = topSpots[0] ?? {
    x: currentPanel.x,
    y: currentPanel.y,
    z: 0,
    naturalAlignmentPercent: 0,
    bestTiltDeg: currentPanel.tiltDeg,
    bestAzimuthDeg: currentPanel.azimuthDeg,
    optimizedAlignmentPercent: 0,
    slopeDeg: 0,
    reason: 'Default terrain point',
  }

  const hourlyCurve: DailySunSample[] = sunPath.map((sPos) => {
    const pt = evaluateSurfacePoint(
      surface,
      bestSpot.x,
      bestSpot.y,
      {
        azimuthDeg: sPos.azimuthDeg,
        elevationDeg: sPos.elevationDeg,
        autoPlay: false,
        speed: 14,
        showTrajectory: true,
        showVector: true,
      },
      bestSpot.bestTiltDeg,
      bestSpot.bestAzimuthDeg
    )
    return {
      hourLabel: sPos.hourLabel,
      azimuthDeg: sPos.azimuthDeg,
      elevationDeg: sPos.elevationDeg,
      alignmentPercent: Number(pt.alignmentPercent.toFixed(1)),
    }
  })

  const peakNoonAlignmentPercent = Math.max(...hourlyCurve.map((h) => h.alignmentPercent))
  const currentBare = evaluateSurfacePoint(
    surface,
    currentPanel.x,
    currentPanel.y,
    {
      azimuthDeg: noonSun.azimuthDeg,
      elevationDeg: noonSun.elevationDeg,
      autoPlay: false,
      speed: 14,
      showTrajectory: true,
      showVector: true,
    },
    0,
    0
  )
  const currentSpotDailyAveragePercent = currentBare.isValid
    ? evalDailyAvgFast(currentBare.fx, currentBare.fy, currentPanel.tiltDeg, currentPanel.azimuthDeg)
    : 0

  return {
    bestSpot,
    topSpots,
    dailyAverageAlignmentPercent: bestSpot.optimizedAlignmentPercent,
    peakNoonAlignmentPercent: Number(peakNoonAlignmentPercent.toFixed(1)),
    currentSpotDailyAveragePercent: Number(currentSpotDailyAveragePercent.toFixed(1)),
    hourlyCurve,
    sunPath,
    evaluatedSamples,
  }
}
