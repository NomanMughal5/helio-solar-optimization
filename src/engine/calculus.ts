import { compile, derivative, parse, type EvalFunction, type MathNode } from 'mathjs'
import type {
  PanelState,
  PointCalculusResult,
  SunState,
  TerrainAggregateStats,
  TerrainConfig,
  Vec2,
  Vec3,
} from '../types/simulation'

export interface CompiledSurface {
  formula: string
  elevationScale: number
  isValid: boolean
  error?: string
  formulaTex: string
  dfdxTex: string
  dfdyTex: string
  dfdxString: string
  dfdyString: string
  hasSymbolicDerivatives: boolean
  evalZ: (x: number, y: number) => number
  evalFx: (x: number, y: number) => { value: number; numerical: boolean; differentiable: boolean }
  evalFy: (x: number, y: number) => { value: number; numerical: boolean; differentiable: boolean }
}

const ALLOWED_SYMBOLS = new Set([
  'x',
  'y',
  'e',
  'pi',
  'PI',
  'tau',
  'phi',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'log',
  'log10',
  'log2',
  'sqrt',
  'cbrt',
  'abs',
  'pow',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'sign',
  'mod',
])

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

export function computeSunVector(azimuthDeg: number, elevationDeg: number): Vec3 {
  const theta = degToRad(azimuthDeg)
  const phi = degToRad(elevationDeg)
  const cosPhi = Math.cos(phi)
  return {
    x: cosPhi * Math.sin(theta),
    y: cosPhi * Math.cos(theta),
    z: Math.sin(phi),
  }
}

export function compileSurfaceFormula(formula: string, elevationScale = 1): CompiledSurface {
  const trimmed = formula.trim()
  if (!trimmed) {
    return createInvalidSurface(formula, elevationScale, 'Formula cannot be empty. Try e.g. sin(x) * cos(y).')
  }

  let parsed: MathNode
  try {
    parsed = parse(trimmed)
  } catch (err) {
    return createInvalidSurface(
      formula,
      elevationScale,
      err instanceof Error ? `Syntax error: ${err.message}` : 'Invalid mathematical syntax.'
    )
  }

  // Validate unknown symbols so typos like "sni(x)" give immediate clear feedback
  const unknownSymbols: string[] = []
  parsed.traverse((node: MathNode, _path, parent) => {
    if (node.type === 'SymbolNode') {
      const sym = node as MathNode & { name: string }
      // Ignore property access if any, otherwise verify symbol is known
      if (parent?.type !== 'AccessorNode' && !ALLOWED_SYMBOLS.has(sym.name)) {
        unknownSymbols.push(sym.name)
      }
    }
  })

  if (unknownSymbols.length > 0) {
    const unique = Array.from(new Set(unknownSymbols)).join(', ')
    return createInvalidSurface(
      formula,
      elevationScale,
      `Unknown symbol(s): ${unique}. Use variables x and y with standard math functions (sin, cos, exp, sqrt, abs).`
    )
  }

  let compiledF: EvalFunction
  try {
    compiledF = compile(trimmed)
    // Smoke test at sample coordinates to ensure callable expression
    const testVal = Number(compiledF.evaluate({ x: 0.5, y: 0.5 }))
    const testOrigin = Number(compiledF.evaluate({ x: 0, y: 0 }))
    if (typeof testVal !== 'number' || (Number.isNaN(testVal) && Number.isNaN(testOrigin))) {
      // Allow domain-restricted functions like sqrt(1 - x^2 - y^2) that return NaN outside domain,
      // only reject if evaluate throws or returns non-numeric object (like Complex / Matrix).
      const raw = compiledF.evaluate({ x: 0.5, y: 0.5 })
      if (typeof raw !== 'number') {
        return createInvalidSurface(
          formula,
          elevationScale,
          'Expression must evaluate to a real scalar number z = f(x, y).'
        )
      }
    }
  } catch (err) {
    return createInvalidSurface(
      formula,
      elevationScale,
      err instanceof Error ? `Evaluation error: ${err.message}` : 'Cannot compile mathematical expression.'
    )
  }

  const rawEval = (x: number, y: number): number => {
    try {
      const res = compiledF.evaluate({ x, y })
      if (typeof res !== 'number' || !Number.isFinite(res)) return NaN
      return res
    } catch {
      return NaN
    }
  }

  const evalZ = (x: number, y: number): number => {
    const z = rawEval(x, y)
    return Number.isFinite(z) ? z * elevationScale : NaN
  }

  let dfdxCompiled: EvalFunction | null = null
  let dfdyCompiled: EvalFunction | null = null
  let dfdxString = 'Numerical central difference'
  let dfdyString = 'Numerical central difference'
  let dfdxTex = '\\text{Numerical central difference}'
  let dfdyTex = '\\text{Numerical central difference}'
  let hasSymbolicDerivatives = false

  try {
    const dxNode = derivative(parsed, 'x')
    const dyNode = derivative(parsed, 'y')
    dfdxString = dxNode.toString()
    dfdyString = dyNode.toString()
    dfdxTex = dxNode.toTex()
    dfdyTex = dyNode.toTex()
    dfdxCompiled = dxNode.compile()
    dfdyCompiled = dyNode.compile()
    hasSymbolicDerivatives = true
  } catch {
    hasSymbolicDerivatives = false
  }

  const h = 1e-4

  const numericalDiffX = (x: number, y: number): { value: number; differentiable: boolean } => {
    const fPlus = evalZ(x + h, y)
    const fMinus = evalZ(x - h, y)
    const fCenter = evalZ(x, y)
    if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) {
      return { value: NaN, differentiable: false }
    }
    const central = (fPlus - fMinus) / (2 * h)
    if (Number.isFinite(fCenter)) {
      const right = (fPlus - fCenter) / h
      const left = (fCenter - fMinus) / h
      if (Math.abs(right - left) > 0.05) {
        return { value: central, differentiable: false }
      }
    }
    return { value: central, differentiable: true }
  }

  const numericalDiffY = (x: number, y: number): { value: number; differentiable: boolean } => {
    const fPlus = evalZ(x, y + h)
    const fMinus = evalZ(x, y - h)
    const fCenter = evalZ(x, y)
    if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) {
      return { value: NaN, differentiable: false }
    }
    const central = (fPlus - fMinus) / (2 * h)
    if (Number.isFinite(fCenter)) {
      const right = (fPlus - fCenter) / h
      const left = (fCenter - fMinus) / h
      if (Math.abs(right - left) > 0.05) {
        return { value: central, differentiable: false }
      }
    }
    return { value: central, differentiable: true }
  }

  const evalFx = (x: number, y: number) => {
    if (dfdxCompiled) {
      try {
        const res = dfdxCompiled.evaluate({ x, y })
        if (typeof res === 'number' && Number.isFinite(res)) {
          // Check for hidden kink (e.g. abs(x) near 0)
          const numCheck = numericalDiffX(x, y)
          return {
            value: res * elevationScale,
            numerical: false,
            differentiable: numCheck.differentiable,
          }
        }
      } catch {
        // Fallback to numerical difference below
      }
    }
    const num = numericalDiffX(x, y)
    return { value: num.value, numerical: true, differentiable: num.differentiable }
  }

  const evalFy = (x: number, y: number) => {
    if (dfdyCompiled) {
      try {
        const res = dfdyCompiled.evaluate({ x, y })
        if (typeof res === 'number' && Number.isFinite(res)) {
          const numCheck = numericalDiffY(x, y)
          return {
            value: res * elevationScale,
            numerical: false,
            differentiable: numCheck.differentiable,
          }
        }
      } catch {
        // Fallback to numerical difference below
      }
    }
    const num = numericalDiffY(x, y)
    return { value: num.value, numerical: true, differentiable: num.differentiable }
  }

  let formulaTex = trimmed
  try {
    formulaTex = parsed.toTex()
  } catch {
    formulaTex = trimmed
  }

  return {
    formula: trimmed,
    elevationScale,
    isValid: true,
    formulaTex,
    dfdxTex,
    dfdyTex,
    dfdxString,
    dfdyString,
    hasSymbolicDerivatives,
    evalZ,
    evalFx,
    evalFy,
  }
}

function createInvalidSurface(formula: string, elevationScale: number, error: string): CompiledSurface {
  return {
    formula,
    elevationScale,
    isValid: false,
    error,
    formulaTex: '',
    dfdxTex: '',
    dfdyTex: '',
    dfdxString: '',
    dfdyString: '',
    hasSymbolicDerivatives: false,
    evalZ: () => NaN,
    evalFx: () => ({ value: NaN, numerical: true, differentiable: false }),
    evalFy: () => ({ value: NaN, numerical: true, differentiable: false }),
  }
}

export function evaluateSurfacePoint(
  surface: CompiledSurface,
  x: number,
  y: number,
  sun: SunState,
  panelTiltDeg: number,
  panelAzimuthDeg: number
): PointCalculusResult {
  const s = computeSunVector(sun.azimuthDeg, sun.elevationDeg)
  const thetaRad = degToRad(sun.azimuthDeg)
  const unitHorizontalSun: Vec2 = {
    x: Math.sin(thetaRad),
    y: Math.cos(thetaRad),
  }

  const scaledZ = surface.evalZ(x, y)
  const rawZ = surface.elevationScale !== 0 ? scaledZ / surface.elevationScale : 0
  const fxRes = surface.evalFx(x, y)
  const fyRes = surface.evalFy(x, y)

  if (!Number.isFinite(scaledZ) || !Number.isFinite(fxRes.value) || !Number.isFinite(fyRes.value)) {
    return {
      x,
      y,
      z: Number.isFinite(rawZ) ? rawZ : 0,
      scaledZ: Number.isFinite(scaledZ) ? scaledZ : 0,
      fx: 0,
      fy: 0,
      gradientMagnitude: 0,
      gx: 0,
      gy: 0,
      normal: { x: 0, y: 0, z: 1 },
      sunVector: s,
      unitHorizontalSun,
      directionalDerivative: 0,
      terrainDirectionalDerivative: 0,
      dotProduct: s.z,
      solarAlignment: Math.max(0, s.z),
      alignmentPercent: Math.max(0, s.z) * 100,
      angleOfIncidenceDeg: radToDeg(Math.acos(clamp(s.z, -1, 1))),
      physicalTiltDeg: 0,
      physicalAzimuthDeg: 0,
      isValid: false,
      isDifferentiable: false,
      usedNumericalFallback: true,
    }
  }

  const fx = fxRes.value
  const fy = fyRes.value
  const gradientMagnitude = Math.hypot(fx, fy)

  // Clamp τ away from ±90° to prevent tan(τ) singularity
  const safeTiltDeg = clamp(panelTiltDeg, -85, 85)
  const tauRad = degToRad(safeTiltDeg)
  const alphaRad = degToRad(panelAzimuthDeg)

  // Terrain-relative panel gradient:
  // gx = fx - tan(τ) * sin(α)
  // gy = fy - tan(τ) * cos(α)
  const tanTau = Math.tan(tauRad)
  const gx = fx - tanTau * Math.sin(alphaRad)
  const gy = fy - tanTau * Math.cos(alphaRad)

  // Surface normal vector: n = (-gx, -gy, 1) / sqrt(1 + gx^2 + gy^2)
  const normLen = Math.sqrt(1 + gx * gx + gy * gy)
  const normal: Vec3 = {
    x: -gx / normLen,
    y: -gy / normLen,
    z: 1 / normLen,
  }

  // Directional derivative: Du g = gx * sin(θ) + gy * cos(θ)
  const directionalDerivative = gx * unitHorizontalSun.x + gy * unitHorizontalSun.y
  const terrainDirectionalDerivative = fx * unitHorizontalSun.x + fy * unitHorizontalSun.y

  // Dot product & solar alignment
  const dotProduct = normal.x * s.x + normal.y * s.y + normal.z * s.z
  const solarAlignment = Math.max(0, dotProduct)
  const alignmentPercent = solarAlignment * 100

  // Angle of incidence β = acos(clamp(n · s, -1, 1))
  const angleOfIncidenceDeg = radToDeg(Math.acos(clamp(dotProduct, -1, 1)))

  // Resulting physical panel angle relative to horizontal
  const physicalTiltDeg = radToDeg(Math.acos(clamp(normal.z, -1, 1)))
  const horizNorm = Math.hypot(normal.x, normal.y)
  let physicalAzimuthDeg = 0
  if (horizNorm > 1e-5) {
    physicalAzimuthDeg = (radToDeg(Math.atan2(normal.x, normal.y)) + 360) % 360
  }

  return {
    x,
    y,
    z: rawZ,
    scaledZ,
    fx,
    fy,
    gradientMagnitude,
    gx,
    gy,
    normal,
    sunVector: s,
    unitHorizontalSun,
    directionalDerivative,
    terrainDirectionalDerivative,
    dotProduct,
    solarAlignment,
    alignmentPercent,
    angleOfIncidenceDeg,
    physicalTiltDeg,
    physicalAzimuthDeg,
    isValid: true,
    isDifferentiable: fxRes.differentiable && fyRes.differentiable,
    usedNumericalFallback: fxRes.numerical || fyRes.numerical,
  }
}

export function evaluateTerrainStats(
  surface: CompiledSurface,
  config: TerrainConfig,
  sun: SunState,
  panel: PanelState,
  sampleGridCount = 21
): TerrainAggregateStats {
  const count = Math.max(5, sampleGridCount)
  let peakAlignment = -1
  let sumAlignment = 0
  let minElevation = Infinity
  let maxElevation = -Infinity
  let validSamples = 0
  const totalSamples = count * count

  let bestPoint = evaluateSurfacePoint(surface, panel.x, panel.y, sun, panel.tiltDeg, panel.azimuthDeg)

  for (let iy = 0; iy < count; iy++) {
    const ty = iy / (count - 1)
    const y = config.yMin + ty * (config.yMax - config.yMin)
    for (let ix = 0; ix < count; ix++) {
      const tx = ix / (count - 1)
      const x = config.xMin + tx * (config.xMax - config.xMin)
      const pt = evaluateSurfacePoint(surface, x, y, sun, panel.tiltDeg, panel.azimuthDeg)
      if (!pt.isValid) continue

      validSamples++
      sumAlignment += pt.alignmentPercent
      if (pt.scaledZ < minElevation) minElevation = pt.scaledZ
      if (pt.scaledZ > maxElevation) maxElevation = pt.scaledZ

      if (pt.alignmentPercent > peakAlignment) {
        peakAlignment = pt.alignmentPercent
        bestPoint = pt
      }
    }
  }

  if (validSamples === 0) {
    return {
      peakAlignmentPercent: 0,
      averageAlignmentPercent: 0,
      minElevation: 0,
      maxElevation: 0,
      bestPoint,
      validSamples: 0,
      totalSamples,
    }
  }

  return {
    peakAlignmentPercent: peakAlignment,
    averageAlignmentPercent: sumAlignment / validSamples,
    minElevation,
    maxElevation,
    bestPoint,
    validSamples,
    totalSamples,
  }
}

export interface AnalysisSeriesBundle {
  alignmentVsTilt: { tilt: number; alignment: number }[]
  alignmentVsElevation: { elevation: number; alignment: number }[]
  alignmentVsAzimuth: { azimuth: number; alignment: number }[]
  alignmentAcrossTerrain: { x: number; alignment: number; z: number }[]
}

export function generateAnalysisSeries(
  surface: CompiledSurface,
  config: TerrainConfig,
  sun: SunState,
  panel: PanelState
): AnalysisSeriesBundle {
  const alignmentVsTilt: { tilt: number; alignment: number }[] = []
  for (let tilt = -60; tilt <= 60; tilt += 4) {
    const res = evaluateSurfacePoint(surface, panel.x, panel.y, sun, tilt, panel.azimuthDeg)
    alignmentVsTilt.push({ tilt, alignment: Number(res.alignmentPercent.toFixed(2)) })
  }

  const alignmentVsElevation: { elevation: number; alignment: number }[] = []
  for (let elev = 0; elev <= 90; elev += 3) {
    const res = evaluateSurfacePoint(
      surface,
      panel.x,
      panel.y,
      { ...sun, elevationDeg: elev },
      panel.tiltDeg,
      panel.azimuthDeg
    )
    alignmentVsElevation.push({ elevation: elev, alignment: Number(res.alignmentPercent.toFixed(2)) })
  }

  const alignmentVsAzimuth: { azimuth: number; alignment: number }[] = []
  for (let az = 0; az <= 360; az += 10) {
    const res = evaluateSurfacePoint(surface, panel.x, panel.y, sun, panel.tiltDeg, az)
    alignmentVsAzimuth.push({ azimuth: az, alignment: Number(res.alignmentPercent.toFixed(2)) })
  }

  const alignmentAcrossTerrain: { x: number; alignment: number; z: number }[] = []
  const steps = 36
  for (let i = 0; i <= steps; i++) {
    const x = config.xMin + (i / steps) * (config.xMax - config.xMin)
    const res = evaluateSurfacePoint(surface, x, panel.y, sun, panel.tiltDeg, panel.azimuthDeg)
    alignmentAcrossTerrain.push({
      x: Number(x.toFixed(2)),
      alignment: res.isValid ? Number(res.alignmentPercent.toFixed(2)) : 0,
      z: res.isValid ? Number(res.scaledZ.toFixed(3)) : 0,
    })
  }

  return {
    alignmentVsTilt,
    alignmentVsElevation,
    alignmentVsAzimuth,
    alignmentAcrossTerrain,
  }
}
