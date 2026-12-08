export type VisualizationMode =
  | 'wireframe'
  | 'contour'
  | 'solid'
  | 'heatmap'
  | 'combined'

export type AnalysisMode = 'single' | 'full-day'

export type OptimizationMode = 'tilt' | 'azimuth' | 'location' | 'all'

export type CameraPreset = 'perspective' | 'top' | 'side' | 'reset'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Vec2 {
  x: number
  y: number
}

export interface SurfacePreset {
  id: string
  name: string
  formula: string
  description: string
  calculusConcept: string
  defaultDomain: {
    xMin: number
    xMax: number
    yMin: number
    yMax: number
  }
  defaultElevationScale: number
  isCustom?: boolean
}

export interface SunState {
  azimuthDeg: number // θ in [0, 360]
  elevationDeg: number // φ in [0, 90]
  autoPlay: boolean
  speed: number // degrees per second multiplier
  showTrajectory: boolean
  showVector: boolean
}

export interface PanelState {
  x: number
  y: number
  tiltDeg: number // τ: terrain-relative additional tilt parameter in degrees
  azimuthDeg: number // α: panel facing direction in degrees
  visible: boolean
  showNormalVector: boolean
  showSunVector: boolean
  showIncidenceAngle: boolean
}

export interface TerrainConfig {
  presetId: string
  name: string
  formula: string
  xMin: number
  xMax: number
  yMin: number
  yMax: number
  resolution: number // grid segments per axis
  elevationScale: number
  gridDensity: number
  contourInterval: number
  surfaceOpacity: number
  showWireframe: boolean
  visualizationMode: VisualizationMode
}

export interface ScientificOverlays {
  gradientArrows: boolean
  normalVectors: boolean
  sunDirectionVector: boolean
  directionalDerivativeVector: boolean
  tangentPlane: boolean
  contourLines: boolean
  optimalMarker: boolean
  coordinateGrid: boolean
  efficiencyHeatmap: boolean
  elevationMarkers: boolean
}

export interface PointCalculusResult {
  x: number
  y: number
  z: number // raw f(x, y)
  scaledZ: number // elevationScale * f(x, y)
  fx: number
  fy: number
  gradientMagnitude: number
  gx: number
  gy: number
  normal: Vec3
  sunVector: Vec3
  unitHorizontalSun: Vec2
  directionalDerivative: number // Du g = gx*sin(θ) + gy*cos(θ)
  terrainDirectionalDerivative: number // Du f = fx*sin(θ) + fy*cos(θ)
  dotProduct: number // n · s
  solarAlignment: number // max(0, n · s) in [0, 1]
  alignmentPercent: number // solarAlignment * 100
  angleOfIncidenceDeg: number // β = acos(clamp(n · s, -1, 1))
  physicalTiltDeg: number // angle of panel normal from vertical Z axis
  physicalAzimuthDeg: number // horizontal facing of panel normal
  isValid: boolean
  isDifferentiable: boolean
  usedNumericalFallback: boolean
}

export interface TerrainAggregateStats {
  peakAlignmentPercent: number
  averageAlignmentPercent: number
  minElevation: number
  maxElevation: number
  bestPoint: PointCalculusResult
  validSamples: number
  totalSamples: number
}

export interface OptimizationResult {
  mode: OptimizationMode
  before: {
    x: number
    y: number
    tiltDeg: number
    azimuthDeg: number
    alignmentPercent: number
    angleOfIncidenceDeg: number
  }
  after: {
    x: number
    y: number
    tiltDeg: number
    azimuthDeg: number
    alignmentPercent: number
    angleOfIncidenceDeg: number
  }
  improvementPoints: number
  evaluatedSamples: number
  timestamp: number
}

export interface SavedWorkspaceConfig {
  id: string
  name: string
  savedAt: string
  terrain: TerrainConfig
  sun: SunState
  panel: PanelState
  overlays: ScientificOverlays
}
