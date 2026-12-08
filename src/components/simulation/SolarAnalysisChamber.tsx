import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Compass,
  Crosshair,
  Eye,
  Hand,
  Layers,
  MapPin,
  Mountain,
  Move,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  TrendingUp,
  Triangle,
  ArrowUpRight,
  Zap,
  Camera,
} from 'lucide-react'
import { TerrainCanvas, type TerrainCanvasHandle } from '../three/TerrainCanvas'
import { KatexMath } from '../shared/KatexMath'
import {
  compileSurfaceFormula,
  evaluateSurfacePoint,
  evaluateTerrainStats,
} from '../../engine/calculus'
import {
  findBestPlantingSpots,
  formatCompassDirection,
  generateDailySunPath,
  runFullDayAnalysis,
  type FullDayAnalysisResult,
  type PlantingSpotCandidate,
} from '../../engine/optimizer'
import {
  DEFAULT_HOMEPAGE_TERRAIN,
  DEFAULT_OVERLAYS,
  DEFAULT_PANEL_STATE,
  DEFAULT_SUN_STATE,
  HOMEPAGE_SURFACE_PRESETS,
} from '../../engine/presets'
import type {
  AnalysisMode,
  CameraPreset,
  PanelState,
  SunState,
  SurfacePreset,
  TerrainConfig,
} from '../../types/simulation'

type ResultDisplayState = 'manual' | 'single-optimized' | 'full-day-optimized'

const CUSTOM_FORMULA_EXAMPLES: { label: string; formula: string }[] = [
  { label: 'sin(x) * cos(y)', formula: 'sin(x) * cos(y)' },
  { label: 'x^2 + y^2', formula: '0.1 * (x^2 + y^2)' },
  { label: 'x^2 - y^2', formula: '0.1 * (x^2 - y^2)' },
  { label: 'exp(-(x^2 + y^2))', formula: '3 * exp(-(x^2 + y^2) / 10)' },
  { label: 'sin(sqrt(x^2 + y^2))', formula: 'sin(sqrt(x^2 + y^2))' },
]

const CARDINAL_FACES: { label: string; deg: number }[] = [
  { label: 'North (0°)', deg: 0 },
  { label: 'North-East (45°)', deg: 45 },
  { label: 'East (90°)', deg: 90 },
  { label: 'South-East (135°)', deg: 135 },
  { label: 'South (180°)', deg: 180 },
  { label: 'South-West (225°)', deg: 225 },
  { label: 'West (270°)', deg: 270 },
  { label: 'North-West (315°)', deg: 315 },
]

const CUSTOM_PRESETS_KEY = 'helio_custom_presets_v1'

interface SolarAnalysisChamberProps {
  onStateChange?: (payload: {
    terrain: TerrainConfig
    analysisMode: AnalysisMode
    fullDayResult: FullDayAnalysisResult | null
  }) => void
}

export const SolarAnalysisChamber: React.FC<SolarAnalysisChamberProps> = ({
  onStateChange,
}) => {
  const [terrain, setTerrain] = useState<TerrainConfig>(DEFAULT_HOMEPAGE_TERRAIN)
  const [sun, setSun] = useState<SunState>(DEFAULT_SUN_STATE)
  const [panel, setPanel] = useState<PanelState>(DEFAULT_PANEL_STATE)
  const [interactionMode, setInteractionMode] = useState<'orbit' | 'move-panel'>('move-panel')

  // Default state is strictly manual live evaluation — NO automatic Full-Day Best Spot shown
  const [resultState, setResultState] = useState<ResultDisplayState>('manual')
  const [triggeredSingleSpot, setTriggeredSingleSpot] = useState<PlantingSpotCandidate | null>(null)
  const [triggeredFullDayResult, setTriggeredFullDayResult] = useState<FullDayAnalysisResult | null>(
    null
  )

  const [showCustomBuilder, setShowCustomBuilder] = useState(false)
  const [formulaDraft, setFormulaDraft] = useState('sin(x) * cos(y)')
  const [presetName, setPresetName] = useState('')
  const [overlays, setOverlays] = useState(DEFAULT_OVERLAYS)
  const [cameraTrigger, setCameraTrigger] = useState<{
    preset: CameraPreset
    seq: number
  } | null>(null)

  const [isSweepingDay, setIsSweepingDay] = useState(false)
  const [sweepProgressLabel, setSweepProgressLabel] = useState('')

  const [customPresets, setCustomPresets] = useState<SurfacePreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PRESETS_KEY)
      return raw ? (JSON.parse(raw) as SurfacePreset[]) : []
    } catch {
      return []
    }
  })

  const canvasRef = useRef<TerrainCanvasHandle>(null)
  const sweepTimerRef = useRef<number | null>(null)

  const compiledDraft = useMemo(
    () => compileSurfaceFormula(formulaDraft, terrain.elevationScale),
    [formulaDraft, terrain.elevationScale]
  )

  const compiledSurface = useMemo(
    () => compileSurfaceFormula(terrain.formula, terrain.elevationScale),
    [terrain.formula, terrain.elevationScale]
  )

  const evaluation = useMemo(
    () =>
      evaluateSurfacePoint(
        compiledSurface,
        panel.x,
        panel.y,
        sun,
        panel.tiltDeg,
        panel.azimuthDeg
      ),
    [compiledSurface, panel.x, panel.y, sun, panel.tiltDeg, panel.azimuthDeg]
  )

  const stats = useMemo(
    () => evaluateTerrainStats(compiledSurface, terrain, sun, panel, 19),
    [compiledSurface, terrain, sun, panel]
  )

  const dailyPath = useMemo(() => generateDailySunPath(15), [])

  const analysisMode: AnalysisMode =
    resultState === 'full-day-optimized' ? 'full-day' : 'single'

  useEffect(() => {
    onStateChange?.({
      terrain,
      analysisMode,
      fullDayResult: triggeredFullDayResult,
    })
  }, [terrain, analysisMode, triggeredFullDayResult, onStateChange])

  useEffect(() => {
    return () => {
      if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current)
    }
  }, [])

  // Only show an optimal beacon when the user explicitly clicked an optimization button
  const highlightSpot = useMemo(() => {
    if (resultState === 'full-day-optimized' && triggeredFullDayResult) {
      const s = triggeredFullDayResult.bestSpot
      return {
        x: s.x,
        y: s.y,
        z: s.z,
        alignment: s.optimizedAlignmentPercent,
        label: 'Full-Day Best Spot',
      }
    }
    if (resultState === 'single-optimized' && triggeredSingleSpot) {
      return {
        x: triggeredSingleSpot.x,
        y: triggeredSingleSpot.y,
        z: triggeredSingleSpot.z,
        alignment: triggeredSingleSpot.optimizedAlignmentPercent,
        label: 'Best Spot',
      }
    }
    return null
  }, [resultState, triggeredFullDayResult, triggeredSingleSpot])

  const clearOptimizationOverlay = () => {
    setResultState('manual')
    setTriggeredSingleSpot(null)
    setTriggeredFullDayResult(null)
    setOverlays((prev) => ({ ...prev, optimalMarker: false }))
  }

  const handleSelectSurface = (value: string) => {
    if (value === 'custom-builder') {
      setShowCustomBuilder(true)
      return
    }
    const foundStandard = HOMEPAGE_SURFACE_PRESETS.find((p) => p.id === value)
    const foundCustom = customPresets.find((p) => p.id === value)
    const preset = foundStandard ?? foundCustom
    if (!preset) return

    setShowCustomBuilder(Boolean(foundCustom))
    setFormulaDraft(preset.formula)
    clearOptimizationOverlay()
    setTerrain((prev) => ({
      ...prev,
      presetId: preset.id,
      name: preset.name,
      formula: preset.formula,
      xMin: preset.defaultDomain.xMin,
      xMax: preset.defaultDomain.xMax,
      yMin: preset.defaultDomain.yMin,
      yMax: preset.defaultDomain.yMax,
      elevationScale: preset.defaultElevationScale,
    }))
  }

  const handleGenerateCustomTerrain = () => {
    if (!compiledDraft.isValid) return
    clearOptimizationOverlay()
    setTerrain((prev) => ({
      ...prev,
      presetId: 'custom-formula',
      name: 'Custom Formula',
      formula: formulaDraft.trim(),
    }))
  }

  const handleResetFormula = () => {
    const def = HOMEPAGE_SURFACE_PRESETS[0]
    setFormulaDraft('sin(x) * cos(y)')
    clearOptimizationOverlay()
    setTerrain((prev) => ({
      ...prev,
      presetId: def.id,
      name: def.name,
      formula: def.formula,
      elevationScale: 1,
      gridDensity: 10,
    }))
  }

  const handleSaveCustomPreset = () => {
    if (!compiledDraft.isValid) return
    const name = presetName.trim() || `Custom ${customPresets.length + 1}`
    const nextPreset: SurfacePreset = {
      id: `custom-${Date.now()}`,
      name,
      formula: formulaDraft.trim(),
      description: 'User-defined mathematical terrain formula',
      calculusConcept: 'Custom Surface z = f(x, y)',
      defaultDomain: {
        xMin: terrain.xMin,
        xMax: terrain.xMax,
        yMin: terrain.yMin,
        yMax: terrain.yMax,
      },
      defaultElevationScale: terrain.elevationScale,
      isCustom: true,
    }
    const next = [...customPresets, nextPreset]
    setCustomPresets(next)
    setPresetName('')
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage quota
    }
    setTerrain((prev) => ({
      ...prev,
      presetId: nextPreset.id,
      name: nextPreset.name,
      formula: nextPreset.formula,
    }))
  }

  const handleDeleteCustomPreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id)
    setCustomPresets(next)
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  // Explicit user action: Optimize for Current Sun Position
  const handleOptimizeCurrentSun = () => {
    if (sweepTimerRef.current) {
      window.clearInterval(sweepTimerRef.current)
      sweepTimerRef.current = null
    }
    setIsSweepingDay(false)

    const spots = findBestPlantingSpots(compiledSurface, terrain, sun, 1)
    const best = spots[0]
    if (!best) return

    setTriggeredSingleSpot(best)
    setTriggeredFullDayResult(null)
    setResultState('single-optimized')
    setOverlays((prev) => ({ ...prev, optimalMarker: true }))
    setPanel((prev) => ({
      ...prev,
      x: best.x,
      y: best.y,
      tiltDeg: best.bestTiltDeg,
      azimuthDeg: best.bestAzimuthDeg,
    }))
  }

  // Explicit user action: Run Full-Day Sun Rotation Analysis
  const handleRunFullDay = () => {
    if (sweepTimerRef.current) {
      window.clearInterval(sweepTimerRef.current)
      sweepTimerRef.current = null
    }

    const res = runFullDayAnalysis(compiledSurface, terrain, panel, 3)
    setTriggeredFullDayResult(res)
    setTriggeredSingleSpot(null)
    setResultState('full-day-optimized')
    setOverlays((prev) => ({ ...prev, optimalMarker: true }))

    setIsSweepingDay(true)
    let idx = 0
    sweepTimerRef.current = window.setInterval(() => {
      const pt = dailyPath[idx]
      if (pt) {
        setSun((prev) => ({
          ...prev,
          azimuthDeg: pt.azimuthDeg,
          elevationDeg: pt.elevationDeg,
        }))
        setSweepProgressLabel(`Analyzing ${pt.hourLabel}`)
      }
      idx++
      if (idx >= dailyPath.length) {
        if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current)
        sweepTimerRef.current = null
        setIsSweepingDay(false)
        setSweepProgressLabel('')
        const noon = dailyPath[Math.floor(dailyPath.length / 2)]
        setSun((prev) => ({
          ...prev,
          azimuthDeg: noon.azimuthDeg,
          elevationDeg: noon.elevationDeg,
        }))
        setPanel((prev) => ({
          ...prev,
          x: res.bestSpot.x,
          y: res.bestSpot.y,
          tiltDeg: res.bestSpot.bestTiltDeg,
          azimuthDeg: res.bestSpot.bestAzimuthDeg,
        }))
      }
    }, 90)
  }

  const handleMovePanelByMouse = (x: number, y: number) => {
    // Moving the panel manually switches display back to live current-position efficiency
    if (resultState !== 'manual') {
      clearOptimizationOverlay()
    }
    setPanel((p) => ({ ...p, x, y }))
  }

  const handleReset = () => {
    if (sweepTimerRef.current) {
      window.clearInterval(sweepTimerRef.current)
      sweepTimerRef.current = null
    }
    setIsSweepingDay(false)
    setSweepProgressLabel('')
    clearOptimizationOverlay()
    setShowCustomBuilder(false)
    setTerrain(DEFAULT_HOMEPAGE_TERRAIN)
    setSun(DEFAULT_SUN_STATE)
    setPanel(DEFAULT_PANEL_STATE)
    setOverlays(DEFAULT_OVERLAYS)
    setCameraTrigger({ preset: 'reset', seq: Date.now() })
  }

  const matchingCardinal = CARDINAL_FACES.find(
    (c) => Math.abs(((panel.azimuthDeg % 360) + 360) % 360 - c.deg) < 0.6
  )

  const displayedEfficiency =
    resultState === 'full-day-optimized' && triggeredFullDayResult
      ? triggeredFullDayResult.dailyAverageAlignmentPercent
      : evaluation.alignmentPercent

  return (
    <div className="max-w-[1460px] w-full mx-auto px-4 sm:px-8 flex flex-col gap-6">
      {/* Section Heading */}
      <div className="text-center max-w-3xl mx-auto">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8C6226] mb-2">
          Scientific Visualization Chamber
        </p>
        <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#1E1C19] leading-[1.1]">
          Interactive Solar Terrain Analysis
        </h2>
        <p className="mt-2.5 text-sm sm:text-base text-[#2B2722]/85 font-medium max-w-2xl mx-auto">
          Move the solar panel across the terrain with your mouse for real-time efficiency, or run
          single-sun and full-day optimization on demand.
        </p>
      </div>

      {/* Main 3-Column Chamber */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
        {/* LEFT PANEL: Simulation Controls + Custom Terrain Builder */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="helio-glass-warm rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 text-[#F5F1E8] h-full">
            <div className="flex items-center justify-between border-b border-[#F5F1E8]/15 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#F2BE68]" />
                <h3 className="text-sm font-semibold tracking-tight">Simulation Controls</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomBuilder((v) => !v)}
                className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  showCustomBuilder
                    ? 'bg-[#8CD8F5]/20 border-[#8CD8F5]/50 text-[#8CD8F5]'
                    : 'bg-[#F5F1E8]/8 border-[#F5F1E8]/18 text-[#E8DFCF] hover:border-[#F2BE68]/40'
                }`}
              >
                {showCustomBuilder ? 'Close Formula' : 'Custom z=f(x,y)'}
              </button>
            </div>

            {/* Surface Selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#E8DFCF]/85">Surface</label>
              <div className="relative">
                <Mountain className="w-3.5 h-3.5 text-[#D3C3AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Surface"
                  value={
                    terrain.presetId === 'custom-formula' ? 'custom-builder' : terrain.presetId
                  }
                  onChange={(e) => handleSelectSurface(e.target.value)}
                  className="w-full rounded-xl bg-[#1A1713]/80 border border-[#F5F1E8]/20 pl-9 pr-3 py-2 text-xs font-medium text-[#F5F1E8] focus:outline-none focus:border-[#F2BE68] cursor-pointer"
                >
                  {HOMEPAGE_SURFACE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#1C1915]">
                      {p.name}
                    </option>
                  ))}
                  {customPresets.map((cp) => (
                    <option key={cp.id} value={cp.id} className="bg-[#1C1915]">
                      ★ {cp.name}
                    </option>
                  ))}
                  <option value="custom-builder" className="bg-[#1C1915] text-[#8CD8F5]">
                    Custom Formula z = f(x, y)...
                  </option>
                </select>
              </div>
            </div>

            {/* Inline Custom Terrain / Formula Builder */}
            {showCustomBuilder && (
              <div className="rounded-xl bg-[#0B171C]/85 border border-[#8CD8F5]/30 p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#8CD8F5]">
                    Formula Builder z = f(x, y)
                  </span>
                  {compiledDraft.isValid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  )}
                </div>

                <input
                  type="text"
                  value={formulaDraft}
                  onChange={(e) => setFormulaDraft(e.target.value)}
                  placeholder="sin(x) * cos(y)"
                  spellCheck={false}
                  className="w-full rounded-lg bg-[#081216] border border-[#F5F1E8]/20 px-2.5 py-1.5 text-xs font-mono-tech text-[#F5F1E8] focus:outline-none focus:border-[#8CD8F5]"
                />

                {compiledDraft.isValid ? (
                  <div className="text-[11px] text-[#8CD8F5] overflow-x-auto px-1">
                    <KatexMath math={`z = ${compiledDraft.formulaTex}`} />
                  </div>
                ) : (
                  <p className="text-[10px] text-red-300 leading-snug">{compiledDraft.error}</p>
                )}

                <div className="flex flex-wrap gap-1">
                  {CUSTOM_FORMULA_EXAMPLES.map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      onClick={() => setFormulaDraft(ex.formula)}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#F5F1E8]/8 hover:bg-[#8CD8F5]/20 border border-[#F5F1E8]/12 text-[#E8DFCF] cursor-pointer"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={!compiledDraft.isValid}
                    onClick={handleGenerateCustomTerrain}
                    className="col-span-2 rounded-lg bg-[#8CD8F5] hover:bg-[#a6e3fb] disabled:opacity-40 text-[#081A21] font-bold text-[11px] py-1.5 cursor-pointer"
                  >
                    Generate Terrain
                  </button>
                  <button
                    type="button"
                    onClick={handleResetFormula}
                    className="rounded-lg bg-[#F5F1E8]/10 hover:bg-[#F5F1E8]/18 text-[11px] py-1.5 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Save preset name..."
                    className="flex-1 rounded-lg bg-[#081216] border border-[#F5F1E8]/15 px-2 py-1 text-[11px] focus:outline-none focus:border-[#F2BE68]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomPreset}
                    disabled={!compiledDraft.isValid}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F2BE68]/20 hover:bg-[#F2BE68]/30 border border-[#F2BE68]/40 text-[#F2BE68] text-[10px] font-semibold px-2 py-1 cursor-pointer disabled:opacity-40"
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                </div>

                {customPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {customPresets.map((cp) => (
                      <span
                        key={cp.id}
                        className="inline-flex items-center gap-1 rounded bg-[#142329] px-1.5 py-0.5 text-[10px]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSurface(cp.id)}
                          className="hover:text-[#F2BE68] cursor-pointer"
                        >
                          {cp.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPreset(cp.id)}
                          className="text-red-300/75 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-1.5 border-t border-[#F5F1E8]/10 flex flex-col gap-2">
                  <SliderRow
                    label="Elevation scale"
                    value={terrain.elevationScale}
                    min={0.3}
                    max={2.2}
                    step={0.1}
                    suffix="×"
                    decimals={1}
                    onChange={(v) => setTerrain((p) => ({ ...p, elevationScale: v }))}
                  />
                  <SliderRow
                    label="Grid density"
                    value={terrain.gridDensity}
                    min={4}
                    max={18}
                    step={1}
                    suffix=""
                    decimals={0}
                    onChange={(v) => setTerrain((p) => ({ ...p, gridDensity: v }))}
                  />
                  <label className="flex items-center justify-between text-[11px] text-[#E8DFCF] cursor-pointer">
                    <span>Show contour lines</span>
                    <input
                      type="checkbox"
                      checked={overlays.contourLines}
                      onChange={(e) =>
                        setOverlays((p) => ({ ...p, contourLines: e.target.checked }))
                      }
                      className="accent-[#8CD8F5]"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Sun & Panel Controls */}
            <SliderRow
              icon={<Compass className="w-3.5 h-3.5 text-[#F2BE68]" />}
              label="Sun direction (θ)"
              value={sun.azimuthDeg}
              min={0}
              max={360}
              step={1}
              suffix="°"
              decimals={1}
              onChange={(v) => {
                if (resultState === 'full-day-optimized') clearOptimizationOverlay()
                setSun((p) => ({ ...p, azimuthDeg: v }))
              }}
            />

            <SliderRow
              icon={<Sun className="w-3.5 h-3.5 text-[#F2BE68]" />}
              label="Sun height (φ)"
              value={sun.elevationDeg}
              min={5}
              max={90}
              step={1}
              suffix="°"
              decimals={1}
              onChange={(v) => {
                if (resultState === 'full-day-optimized') clearOptimizationOverlay()
                setSun((p) => ({ ...p, elevationDeg: v }))
              }}
            />

            <SliderRow
              icon={<Triangle className="w-3.5 h-3.5 text-[#E8DFCF]/80" />}
              label="Panel tilt"
              value={panel.tiltDeg}
              min={-60}
              max={60}
              step={0.5}
              suffix="°"
              decimals={1}
              onChange={(v) => {
                if (resultState !== 'manual') clearOptimizationOverlay()
                setPanel((p) => ({ ...p, tiltDeg: v }))
              }}
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#E8DFCF]/85">
                Panel facing direction
              </label>
              <select
                aria-label="Panel facing direction"
                value={matchingCardinal ? String(matchingCardinal.deg) : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    if (resultState !== 'manual') clearOptimizationOverlay()
                    setPanel((p) => ({ ...p, azimuthDeg: Number(e.target.value) }))
                  }
                }}
                className="w-full rounded-xl bg-[#1A1713]/80 border border-[#F5F1E8]/20 px-3 py-2 text-xs font-medium text-[#F5F1E8] focus:outline-none focus:border-[#F2BE68] cursor-pointer"
              >
                {CARDINAL_FACES.map((c) => (
                  <option key={c.deg} value={String(c.deg)} className="bg-[#1C1915]">
                    {c.label}
                  </option>
                ))}
                {!matchingCardinal && (
                  <option value="custom" className="bg-[#1C1915] text-[#F2BE68]">
                    Custom: {formatCompassDirection(panel.azimuthDeg)}
                  </option>
                )}
              </select>
            </div>

            {/* Explicit On-Demand Optimization Actions */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#F5F1E8]/12 mt-auto">
              <button
                type="button"
                onClick={handleOptimizeCurrentSun}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-xs py-2.5 px-3 transition-all shadow-lg shadow-[#F2BE68]/20 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Optimize Current Sun</span>
              </button>

              <div className="grid grid-cols-5 gap-2">
                <button
                  type="button"
                  onClick={handleRunFullDay}
                  className="col-span-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#8CD8F5]/18 hover:bg-[#8CD8F5]/28 border border-[#8CD8F5]/40 text-[#8CD8F5] font-semibold text-xs py-2 px-2.5 transition-all cursor-pointer"
                >
                  <Sunrise className="w-3.5 h-3.5" />
                  <span>{isSweepingDay ? 'Sweeping...' : 'Full-Day Analysis'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="col-span-2 flex items-center justify-center gap-1 rounded-xl bg-[#F5F1E8]/10 hover:bg-[#F5F1E8]/18 border border-[#F5F1E8]/18 text-[#F5F1E8] font-medium text-xs py-2 px-2.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* CENTER PANEL: Scientific 3D Visualization Chamber */}
        <div className="lg:col-span-6 h-[460px] sm:h-[540px] lg:h-[580px] rounded-2xl overflow-hidden border border-[#F5F1E8]/40 shadow-2xl relative bg-[#0B1519]">
          <TerrainCanvas
            ref={canvasRef}
            surface={compiledSurface}
            config={terrain}
            sun={sun}
            panel={panel}
            evaluation={evaluation}
            stats={stats}
            overlays={overlays}
            analysisMode={analysisMode}
            dailyPath={dailyPath}
            highlightSpot={highlightSpot}
            interactionMode={interactionMode}
            onSelectPoint={handleMovePanelByMouse}
            compact
            cameraTrigger={cameraTrigger}
          />

          {/* Top Interaction Mode Switcher ("Move Panel" vs "Drag to rotate") */}
          <div className="pointer-events-none absolute top-3 inset-x-4 flex flex-wrap items-center justify-between gap-2">
            <div className="px-2.5 py-1 rounded-full bg-[#0C181D]/80 backdrop-blur-md border border-[#8CD8F5]/25 text-[10px] font-mono-tech text-[#8CD8F5]">
              {terrain.name}
            </div>

            <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#121D21]/88 backdrop-blur-md border border-[#F5F1E8]/22 p-0.5 shadow-lg">
              <button
                type="button"
                onClick={() => setInteractionMode('move-panel')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  interactionMode === 'move-panel'
                    ? 'bg-[#F2BE68] text-[#171B1B]'
                    : 'text-[#E8DFCF]/80 hover:text-[#F5F1E8]'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Move Panel</span>
              </button>
              <button
                type="button"
                onClick={() => setInteractionMode('orbit')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  interactionMode === 'orbit'
                    ? 'bg-[#8CD8F5] text-[#081A21]'
                    : 'text-[#E8DFCF]/80 hover:text-[#F5F1E8]'
                }`}
              >
                <Move className="w-3 h-3" />
                <span>Drag to rotate</span>
              </button>
            </div>

            <div className="px-2.5 py-1 rounded-full bg-[#0C181D]/80 backdrop-blur-md border border-[#F2BE68]/30 text-[10px] font-mono-tech text-[#F2BE68]">
              {isSweepingDay
                ? sweepProgressLabel
                : resultState === 'full-day-optimized'
                ? 'Full-Day Arc'
                : `(${panel.x.toFixed(1)}, ${panel.y.toFixed(1)})`}
            </div>
          </div>

          {/* Bottom Ruler Tick Strip + Camera View Buttons */}
          <div className="pointer-events-none absolute bottom-0 inset-x-0 h-9 bg-gradient-to-t from-[#071115]/95 to-transparent flex items-end justify-between px-4 pb-2">
            <div
              className="flex-1 h-2.5 opacity-45 mr-4"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to right, rgba(245,241,232,0.75) 0px, rgba(245,241,232,0.75) 1px, transparent 1px, transparent 8px)',
              }}
            />
            <div className="pointer-events-auto flex items-center gap-1">
              <CamPill
                icon={<Camera className="w-3 h-3" />}
                label="3D"
                onClick={() => setCameraTrigger({ preset: 'perspective', seq: Date.now() })}
              />
              <CamPill
                icon={<Eye className="w-3 h-3" />}
                label="Top"
                onClick={() => setCameraTrigger({ preset: 'top', seq: Date.now() })}
              />
              <CamPill
                icon={<Layers className="w-3 h-3" />}
                label="Side"
                onClick={() => setCameraTrigger({ preset: 'side', seq: Date.now() })}
              />
              <CamPill
                icon={<RotateCcw className="w-3 h-3" />}
                label="Reset"
                onClick={() => setCameraTrigger({ preset: 'reset', seq: Date.now() })}
              />
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Real-Time Manual Results (or Triggered Optimization Results) */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="helio-glass-warm rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 text-[#F5F1E8] h-full">
            <div className="flex items-center justify-between border-b border-[#F5F1E8]/15 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#F2BE68]" />
                <h3 className="text-sm font-semibold tracking-tight">Optimization Results</h3>
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  resultState === 'full-day-optimized'
                    ? 'bg-[#8CD8F5]/15 border-[#8CD8F5]/45 text-[#8CD8F5]'
                    : resultState === 'single-optimized'
                    ? 'bg-[#F2BE68]/15 border-[#F2BE68]/45 text-[#F2BE68]'
                    : 'bg-[#F5F1E8]/10 border-[#F5F1E8]/25 text-[#E8DFCF]'
                }`}
              >
                {resultState === 'full-day-optimized'
                  ? 'Full-Day Optimization'
                  : resultState === 'single-optimized'
                  ? 'Current Sun Optimized'
                  : 'Live Position'}
              </span>
            </div>

            {/* Highlighted Live Efficiency Card */}
            <div className="rounded-xl bg-gradient-to-r from-[#F2BE68]/24 via-[#C89342]/16 to-[#F2BE68]/10 border border-[#F2BE68]/45 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F5F1E8]">
                  <Zap className="w-4 h-4 text-[#F2BE68]" />
                  <span>
                    {resultState === 'full-day-optimized'
                      ? 'Daily avg efficiency'
                      : 'Live efficiency'}
                  </span>
                </div>
                <div className="text-[10px] text-[#E8DFCF]/75 mt-0.5">
                  {resultState === 'full-day-optimized' && triggeredFullDayResult
                    ? `Noon peak: ${triggeredFullDayResult.peakNoonAlignmentPercent.toFixed(1)}%`
                    : `Incidence β = ${evaluation.angleOfIncidenceDeg.toFixed(1)}°`}
                </div>
              </div>
              <span className="text-2xl font-bold tracking-tight text-[#F5F1E8] font-mono-tech">
                {displayedEfficiency.toFixed(1)} %
              </span>
            </div>

            {/* Live Metrics for Selected Panel Position */}
            <div className="flex flex-col divide-y divide-[#F5F1E8]/12 text-xs">
              <ResultRow
                icon={<MapPin className="w-3.5 h-3.5 text-[#F2BE68]" />}
                label={
                  resultState === 'manual' ? 'Panel position' : 'Best spot coordinates'
                }
                value={`(${evaluation.x.toFixed(2)}, ${evaluation.y.toFixed(2)}, ${evaluation.scaledZ.toFixed(2)})`}
                highlight
              />
              <ResultRow
                icon={<Triangle className="w-3.5 h-3.5 text-[#E8DFCF]/75" />}
                label="Gradient ∇f"
                value={`(${evaluation.fx.toFixed(3)}, ${evaluation.fy.toFixed(3)})`}
              />
              <ResultRow
                icon={<ArrowUpRight className="w-3.5 h-3.5 text-[#E8DFCF]/75" />}
                label="Directional derivative"
                value={`Du f = ${evaluation.terrainDirectionalDerivative.toFixed(3)}`}
              />
              <ResultRow
                icon={<Crosshair className="w-3.5 h-3.5 text-[#F2BE68]" />}
                label={resultState === 'manual' ? 'Panel tilt (τ)' : 'Optimal tilt (τ*)'}
                value={`${panel.tiltDeg.toFixed(1)}°`}
              />
              <ResultRow
                icon={<Compass className="w-3.5 h-3.5 text-[#F2BE68]" />}
                label={resultState === 'manual' ? 'Panel facing' : 'Optimal face'}
                value={formatCompassDirection(panel.azimuthDeg)}
              />
            </div>

            {/* Conditional Bottom Card: ONLY shows Full-Day curve if explicitly triggered! */}
            {resultState === 'full-day-optimized' && triggeredFullDayResult ? (
              <div className="mt-auto rounded-xl bg-[#081A21]/65 border border-[#8CD8F5]/25 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#8CD8F5]">
                    Cumulative Daily Exposure
                  </span>
                  <button
                    type="button"
                    onClick={clearOptimizationOverlay}
                    className="text-[10px] text-[#D3C3AA] hover:text-[#F5F1E8] underline cursor-pointer"
                  >
                    Back to manual
                  </button>
                </div>
                <div className="flex items-end gap-1 h-12 pt-1">
                  {triggeredFullDayResult.hourlyCurve.map((pt, i) => (
                    <div
                      key={i}
                      title={`${pt.hourLabel}: ${pt.alignmentPercent}%`}
                      className="flex-1 rounded-t bg-gradient-to-t from-[#8CD8F5]/65 to-[#F2BE68]"
                      style={{ height: `${Math.max(10, pt.alignmentPercent)}%` }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[9px] font-mono-tech text-[#D3C3AA]/75">
                  <span>06:30</span>
                  <span>12:30</span>
                  <span>18:30</span>
                </div>
              </div>
            ) : resultState === 'single-optimized' && triggeredSingleSpot ? (
              <div className="mt-auto rounded-xl bg-[#081A21]/60 border border-[#F2BE68]/30 px-3 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#E8DFCF]/85 leading-snug">
                  {triggeredSingleSpot.reason}
                </span>
                <button
                  type="button"
                  onClick={clearOptimizationOverlay}
                  className="text-[10px] text-[#F2BE68] hover:underline shrink-0 cursor-pointer"
                >
                  Manual
                </button>
              </div>
            ) : (
              <div className="mt-auto rounded-xl bg-[#14120F]/55 border border-[#F5F1E8]/12 px-3 py-2.5 text-[11px] text-[#D3C3AA]/85 leading-snug">
                {interactionMode === 'move-panel'
                  ? 'Drag or click anywhere on the 3D terrain to move the panel and inspect live solar efficiency.'
                  : 'Click any terrain point or drag the panel directly to test solar efficiency.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

const SliderRow: React.FC<{
  icon?: React.ReactNode
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix: string
  decimals: number
  onChange: (val: number) => void
}> = ({ icon, label, value, min, max, step, suffix, decimals, onChange }) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-xs">
      <span className="flex items-center gap-2 text-[#E8DFCF]/90 font-medium">
        {icon}
        {label}
      </span>
      <span className="font-mono-tech font-semibold text-[#F5F1E8]">
        {value.toFixed(decimals)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={label}
      className="helio-slider gold"
    />
  </div>
)

const ResultRow: React.FC<{
  icon: React.ReactNode
  label: string
  value: string
  highlight?: boolean
}> = ({ icon, label, value, highlight = false }) => (
  <div className="flex items-center justify-between py-2.5 gap-2">
    <span className="flex items-center gap-2 text-[#E8DFCF]/85">
      {icon}
      {label}
    </span>
    <span
      className={`font-mono-tech font-semibold text-right ${
        highlight ? 'text-[#F2BE68]' : 'text-[#F5F1E8]'
      }`}
    >
      {value}
    </span>
  </div>
)

const CamPill: React.FC<{
  icon: React.ReactNode
  label: string
  onClick: () => void
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#121D21]/85 hover:bg-[#8CD8F5]/20 text-[10px] font-medium text-[#E8DFCF] border border-[#F5F1E8]/15 cursor-pointer"
  >
    {icon}
    <span>{label}</span>
  </button>
)
