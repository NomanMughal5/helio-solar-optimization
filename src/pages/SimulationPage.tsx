import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Camera,
  Download,
  Eye,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react'
import { HelioLogo } from '../components/shared/HelioLogo'
import { TerrainCanvas, type TerrainCanvasHandle } from '../components/three/TerrainCanvas'
import { LeftSidebar } from '../components/workspace/LeftSidebar'
import { RightSidebar } from '../components/workspace/RightSidebar'
import { BottomAnalysisPanel } from '../components/workspace/BottomAnalysisPanel'
import {
  compileSurfaceFormula,
  evaluateSurfacePoint,
  evaluateTerrainStats,
} from '../engine/calculus'
import {
  findBestPlantingSpots,
  generateDailySunPath,
  runFullDayAnalysis,
  runOptimization,
  type PlantingSpotCandidate,
} from '../engine/optimizer'
import {
  ADVANCED_SURFACE_PRESETS,
  DEFAULT_OVERLAYS,
  DEFAULT_PANEL_STATE,
  DEFAULT_SUN_STATE,
  DEFAULT_WORKSPACE_TERRAIN,
} from '../engine/presets'
import type {
  AnalysisMode,
  CameraPreset,
  OptimizationMode,
  OptimizationResult,
  PanelState,
  SavedWorkspaceConfig,
  ScientificOverlays,
  SunState,
  SurfacePreset,
  TerrainConfig,
} from '../types/simulation'

const CUSTOM_PRESETS_KEY = 'helio_custom_presets_v1'
const SAVED_WORKSPACES_KEY = 'helio_saved_workspaces_v1'

export const SimulationPage: React.FC = () => {
  const [terrain, setTerrain] = useState<TerrainConfig>(DEFAULT_WORKSPACE_TERRAIN)
  const [formulaDraft, setFormulaDraft] = useState(DEFAULT_WORKSPACE_TERRAIN.formula)
  const [livePreview, setLivePreview] = useState(true)
  const [sun, setSun] = useState<SunState>(DEFAULT_SUN_STATE)
  const [panel, setPanel] = useState<PanelState>(DEFAULT_PANEL_STATE)
  const [overlays, setOverlays] = useState<ScientificOverlays>(DEFAULT_OVERLAYS)
  const [interactionMode, setInteractionMode] = useState<'orbit' | 'move-panel'>('move-panel')
  const [optimizationTriggered, setOptimizationTriggered] = useState<'none' | 'single' | 'full-day'>(
    'none'
  )
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('single')
  const [optimizationMode, setOptimizationMode] = useState<OptimizationMode>('all')
  const [lastOptimization, setLastOptimization] = useState<OptimizationResult | null>(null)

  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [bottomOpen, setBottomOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [cameraTrigger, setCameraTrigger] = useState<{
    preset: CameraPreset
    seq: number
  } | null>(null)

  const [customPresets, setCustomPresets] = useState<SurfacePreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PRESETS_KEY)
      return raw ? (JSON.parse(raw) as SurfacePreset[]) : []
    } catch {
      return []
    }
  })

  const [savedConfigs, setSavedConfigs] = useState<SavedWorkspaceConfig[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_WORKSPACES_KEY)
      return raw ? (JSON.parse(raw) as SavedWorkspaceConfig[]) : []
    } catch {
      return []
    }
  })

  const canvasRef = useRef<TerrainCanvasHandle>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)

  // Validate formula draft
  const compiledDraft = useMemo(
    () => compileSurfaceFormula(formulaDraft, terrain.elevationScale),
    [formulaDraft, terrain.elevationScale]
  )

  // Live preview sync if valid
  useEffect(() => {
    if (livePreview && compiledDraft.isValid && formulaDraft.trim() !== terrain.formula) {
      setTerrain((prev) => ({
        ...prev,
        presetId: 'custom',
        name: 'Custom Equation',
        formula: formulaDraft.trim(),
      }))
      setLastOptimization(null)
    }
  }, [livePreview, compiledDraft.isValid, formulaDraft, terrain.formula])

  // Active compiled terrain surface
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
    () => evaluateTerrainStats(compiledSurface, terrain, sun, panel, 21),
    [compiledSurface, terrain, sun, panel]
  )

  const singleBestSpots = useMemo(
    () => findBestPlantingSpots(compiledSurface, terrain, sun, 3),
    [compiledSurface, terrain, sun]
  )

  const fullDayResult = useMemo(() => {
    if (analysisMode !== 'full-day') return null
    return runFullDayAnalysis(compiledSurface, terrain, panel, 3)
  }, [analysisMode, compiledSurface, terrain, panel])

  const dailyPath = useMemo(() => generateDailySunPath(15), [])
  const bestSpots =
    analysisMode === 'full-day' && fullDayResult ? fullDayResult.topSpots : singleBestSpots

  // Sun daylight timeline animation
  useEffect(() => {
    if (!sun.autoPlay) return
    let rafId = 0
    let lastTime = performance.now()

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000)
      lastTime = now
      setSun((prev) => {
        const nextAz = (prev.azimuthDeg + prev.speed * dt) % 360
        // Smooth daylight arc φ between 12° and 72° across azimuth
        const rad = (nextAz * Math.PI) / 180
        const nextEl = Math.max(8, Math.min(82, 42 + 30 * Math.sin(rad)))
        return {
          ...prev,
          azimuthDeg: Number(nextAz.toFixed(1)),
          elevationDeg: Number(nextEl.toFixed(1)),
        }
      })
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [sun.autoPlay, sun.speed])

  // Fullscreen state listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && workspaceRef.current) {
        await workspaceRef.current.requestFullscreen()
      } else if (document.fullscreenElement) {
        await document.exitFullscreen()
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  const handleSelectPreset = (preset: SurfacePreset) => {
    setFormulaDraft(preset.formula)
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
    setLastOptimization(null)
  }

  const handleApplyFormula = () => {
    if (!compiledDraft.isValid) return
    setTerrain((prev) => ({
      ...prev,
      presetId: 'custom',
      name: 'Custom Equation',
      formula: formulaDraft.trim(),
    }))
    setLastOptimization(null)
  }

  const handleResetFormula = () => {
    const def = ADVANCED_SURFACE_PRESETS[0]
    setFormulaDraft(def.formula)
    handleSelectPreset(def)
  }

  const handleSaveCustomPreset = (name: string) => {
    if (!compiledDraft.isValid) return
    const newPreset: SurfacePreset = {
      id: `custom-${Date.now()}`,
      name,
      formula: formulaDraft.trim(),
      description: 'User-defined mathematical surface',
      calculusConcept: 'Custom Multivariable Surface',
      defaultDomain: {
        xMin: terrain.xMin,
        xMax: terrain.xMax,
        yMin: terrain.yMin,
        yMax: terrain.yMax,
      },
      defaultElevationScale: terrain.elevationScale,
      isCustom: true,
    }
    const next = [...customPresets, newPreset]
    setCustomPresets(next)
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage quota
    }
    setTerrain((prev) => ({ ...prev, presetId: newPreset.id, name: newPreset.name }))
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

  const handleRunOptimize = () => {
    if (analysisMode === 'full-day') {
      const res = runFullDayAnalysis(compiledSurface, terrain, panel, 3)
      const noon = dailyPath[Math.floor(dailyPath.length / 2)]
      setSun((prev) => ({
        ...prev,
        azimuthDeg: noon.azimuthDeg,
        elevationDeg: noon.elevationDeg,
      }))
      setOptimizationTriggered('full-day')
      setOverlays((prev) => ({ ...prev, optimalMarker: true }))
      setPanel((prev) => ({
        ...prev,
        x: res.bestSpot.x,
        y: res.bestSpot.y,
        tiltDeg: res.bestSpot.bestTiltDeg,
        azimuthDeg: res.bestSpot.bestAzimuthDeg,
      }))
      return
    }
    const res = runOptimization(compiledSurface, terrain, sun, panel, optimizationMode)
    setLastOptimization(res)
    setOptimizationTriggered('single')
    setOverlays((prev) => ({ ...prev, optimalMarker: true }))
    setPanel((prev) => ({
      ...prev,
      x: res.after.x,
      y: res.after.y,
      tiltDeg: res.after.tiltDeg,
      azimuthDeg: res.after.azimuthDeg,
    }))
  }

  const handleChangeAnalysisMode = (mode: AnalysisMode) => {
    setAnalysisMode(mode)
    if (mode === 'full-day') {
      const res = runFullDayAnalysis(compiledSurface, terrain, panel, 3)
      const noon = dailyPath[Math.floor(dailyPath.length / 2)]
      setSun((prev) => ({
        ...prev,
        autoPlay: false,
        azimuthDeg: noon.azimuthDeg,
        elevationDeg: noon.elevationDeg,
      }))
      setOptimizationTriggered('full-day')
      setOverlays((prev) => ({ ...prev, optimalMarker: true }))
      setPanel((prev) => ({
        ...prev,
        x: res.bestSpot.x,
        y: res.bestSpot.y,
        tiltDeg: res.bestSpot.bestTiltDeg,
        azimuthDeg: res.bestSpot.bestAzimuthDeg,
      }))
    } else {
      setOptimizationTriggered('none')
      setOverlays((prev) => ({ ...prev, optimalMarker: false }))
    }
  }

  const handleMovePanelPoint = (x: number, y: number) => {
    if (optimizationTriggered !== 'none') {
      setOptimizationTriggered('none')
      setOverlays((prev) => ({ ...prev, optimalMarker: false }))
    }
    setPanel((p) => ({ ...p, x, y }))
  }

  const handleSelectSpot = (spot: PlantingSpotCandidate) => {
    setPanel((prev) => ({
      ...prev,
      x: spot.x,
      y: spot.y,
      tiltDeg: spot.bestTiltDeg,
      azimuthDeg: spot.bestAzimuthDeg,
    }))
  }

  const handleResetWorkspace = () => {
    setTerrain(DEFAULT_WORKSPACE_TERRAIN)
    setFormulaDraft(DEFAULT_WORKSPACE_TERRAIN.formula)
    setSun(DEFAULT_SUN_STATE)
    setPanel(DEFAULT_PANEL_STATE)
    setOverlays(DEFAULT_OVERLAYS)
    setAnalysisMode('single')
    setOptimizationTriggered('none')
    setLastOptimization(null)
    setCameraTrigger({ preset: 'reset', seq: Date.now() })
  }

  const handleSaveWorkspace = (name: string) => {
    const cfg: SavedWorkspaceConfig = {
      id: `ws-${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      terrain,
      sun: { ...sun, autoPlay: false },
      panel,
      overlays,
    }
    const next = [cfg, ...savedConfigs]
    setSavedConfigs(next)
    try {
      localStorage.setItem(SAVED_WORKSPACES_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  const handleLoadWorkspace = (cfg: SavedWorkspaceConfig) => {
    setTerrain(cfg.terrain)
    setFormulaDraft(cfg.terrain.formula)
    setSun(cfg.sun)
    setPanel(cfg.panel)
    setOverlays(cfg.overlays)
    setLastOptimization(null)
  }

  const handleDeleteWorkspace = (id: string) => {
    const next = savedConfigs.filter((c) => c.id !== id)
    setSavedConfigs(next)
    try {
      localStorage.setItem(SAVED_WORKSPACES_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  const handleExportCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Terrain Name', terrain.name],
      ['Formula z = f(x, y)', terrain.formula],
      ['Elevation Scale', String(terrain.elevationScale)],
      ['Sun Azimuth (deg)', String(sun.azimuthDeg)],
      ['Sun Elevation (deg)', String(sun.elevationDeg)],
      ['Panel X', String(evaluation.x)],
      ['Panel Y', String(evaluation.y)],
      ['Terrain Elevation Z', evaluation.scaledZ.toFixed(4)],
      ['Additional Panel Tilt tau (deg)', String(panel.tiltDeg)],
      ['Panel Facing alpha (deg)', String(panel.azimuthDeg)],
      ['Physical Tilt vs Horizontal (deg)', evaluation.physicalTiltDeg.toFixed(4)],
      ['Partial fx', evaluation.fx.toFixed(6)],
      ['Partial fy', evaluation.fy.toFixed(6)],
      ['Gradient Magnitude |nabla f|', evaluation.gradientMagnitude.toFixed(6)],
      ['Panel Gradient gx', evaluation.gx.toFixed(6)],
      ['Panel Gradient gy', evaluation.gy.toFixed(6)],
      ['Directional Derivative Du g', evaluation.directionalDerivative.toFixed(6)],
      ['Normal Vector n', `(${evaluation.normal.x.toFixed(5)}, ${evaluation.normal.y.toFixed(5)}, ${evaluation.normal.z.toFixed(5)})`],
      ['Sun Vector s', `(${evaluation.sunVector.x.toFixed(5)}, ${evaluation.sunVector.y.toFixed(5)}, ${evaluation.sunVector.z.toFixed(5)})`],
      ['Dot Product n . s', evaluation.dotProduct.toFixed(6)],
      ['Selected Solar Alignment (%)', evaluation.alignmentPercent.toFixed(2)],
      ['Angle of Incidence beta (deg)', evaluation.angleOfIncidenceDeg.toFixed(2)],
      ['Terrain Peak Alignment (%)', stats.peakAlignmentPercent.toFixed(2)],
      ['Terrain Average Alignment (%)', stats.averageAlignmentPercent.toFixed(2)],
      ['Most Efficient Coordinates', `(${stats.bestPoint.x.toFixed(3)}, ${stats.bestPoint.y.toFixed(3)}, ${stats.bestPoint.scaledZ.toFixed(3)})`],
    ]
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `helio-${terrain.presetId}-results.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCapturePng = () => {
    const dataUrl = canvasRef.current?.capturePng()
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `helio-${terrain.presetId}-3d.png`
    a.click()
  }

  const overlayChips: [keyof ScientificOverlays, string][] = [
    ['gradientArrows', '∇f Arrows'],
    ['normalVectors', 'Normals'],
    ['sunDirectionVector', 'Sun Ray'],
    ['directionalDerivativeVector', 'Du g'],
    ['tangentPlane', 'Tangent Plane'],
    ['contourLines', 'Contours'],
    ['optimalMarker', 'Peak Marker'],
    ['coordinateGrid', 'Grid Box'],
    ['efficiencyHeatmap', 'Heatmap'],
    ['elevationMarkers', 'Labels'],
  ]

  return (
    <div
      ref={workspaceRef}
      className="relative h-screen w-screen overflow-hidden bg-[#1A1815] text-[#F5F1E8] flex flex-col"
    >
      {/* Subtle Warm Solar House Atmosphere Behind Workspace */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src="/images/hero-solar-house.jpg"
          alt=""
          className="w-full h-full object-cover scale-105 blur-[10px] opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#2C251C]/75 via-[#141A1D]/88 to-[#081A21]/92" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 h-14 shrink-0 px-4 border-b border-[#F5F1E8]/12 bg-[#1A1713]/75 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="hover:opacity-85 transition-opacity">
            <HelioLogo size="sm" />
          </Link>
          <span className="h-5 w-px bg-[#F5F1E8]/15 hidden sm:block" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#D3C3AA] hover:text-[#F5F1E8] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Home</span>
          </Link>
          <span className="h-5 w-px bg-[#F5F1E8]/15 hidden md:block" />
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-[#F5F1E8] truncate">
              {terrain.name}
            </span>
            <span className="text-[11px] font-mono-tech text-[#8CD8F5]/80 truncate max-w-[220px]">
              z = {terrain.formula}
            </span>
          </div>
        </div>

        {/* Status + Actions */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 p-0.5 rounded-lg bg-[#14120F]/80 border border-[#F5F1E8]/15">
            <button
              type="button"
              onClick={() => handleChangeAnalysisMode('single')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                analysisMode === 'single'
                  ? 'bg-[#F2BE68] text-[#171B1B]'
                  : 'text-[#E8DFCF]/75 hover:text-[#F5F1E8]'
              }`}
            >
              Single Sun
            </button>
            <button
              type="button"
              onClick={() => handleChangeAnalysisMode('full-day')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                analysisMode === 'full-day'
                  ? 'bg-[#8CD8F5] text-[#081A21]'
                  : 'text-[#E8DFCF]/75 hover:text-[#F5F1E8]'
              }`}
            >
              Full Day
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-2 rounded-full bg-[#171B1B]/80 border border-[#F5F1E8]/10 px-3 py-1 text-[11px] font-mono-tech">
            <span
              className={`h-2 w-2 rounded-full ${
                !compiledDraft.isValid
                  ? 'bg-red-400'
                  : sun.autoPlay
                  ? 'bg-[#F2BE68] animate-pulse'
                  : 'bg-[#8CD8F5]'
              }`}
            />
            <span>
              {!compiledDraft.isValid
                ? 'FORMULA ERROR'
                : sun.autoPlay
                ? 'DAYLIGHT ACTIVE'
                : 'READY'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRunOptimize}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-xs px-3 py-1.5 cursor-pointer shadow-sm"
            title="Find best position and angles for planting solar panel"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Find Best Spot</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#F5F1E8]/8 hover:bg-[#F5F1E8]/15 border border-[#F5F1E8]/15 text-xs px-2.5 py-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#8CD8F5]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handleResetWorkspace}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F1E8]/8 hover:bg-[#F5F1E8]/15 border border-[#F5F1E8]/15 text-xs px-2.5 py-1.5 cursor-pointer"
            title="Reset workspace"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center justify-center rounded-lg bg-[#F5F1E8]/8 hover:bg-[#F5F1E8]/15 border border-[#F5F1E8]/15 p-1.5 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="relative z-10 flex-1 flex flex-col gap-3 p-3 min-h-0">
        <div className="flex-1 flex gap-3 min-h-0 relative">
          {/* Left Collapsible Sidebar */}
          {leftOpen && (
            <aside className="w-80 xl:w-[340px] shrink-0 h-full hidden lg:block">
              <LeftSidebar
                terrain={terrain}
                formulaDraft={formulaDraft}
                livePreview={livePreview}
                compiledDraft={compiledDraft}
                customPresets={customPresets}
                sun={sun}
                panel={panel}
                optimizationMode={optimizationMode}
                analysisMode={analysisMode}
                fullDayResult={fullDayResult}
                lastOptimization={lastOptimization}
                bestSpots={bestSpots}
                onChangeAnalysisMode={handleChangeAnalysisMode}
                onSelectSpot={handleSelectSpot}
                onChangeFormulaDraft={setFormulaDraft}
                onToggleLivePreview={setLivePreview}
                onApplyFormula={handleApplyFormula}
                onResetFormula={handleResetFormula}
                onSelectPreset={handleSelectPreset}
                onSaveCustomPreset={handleSaveCustomPreset}
                onDeleteCustomPreset={handleDeleteCustomPreset}
                onChangeTerrain={(patch) =>
                  setTerrain((prev) => ({ ...prev, ...patch }))
                }
                onChangeSun={(patch) => setSun((prev) => ({ ...prev, ...patch }))}
                onResetSun={() => setSun(DEFAULT_SUN_STATE)}
                onChangePanel={(patch) => setPanel((prev) => ({ ...prev, ...patch }))}
                onChangeOptimizationMode={setOptimizationMode}
                onRunOptimize={handleRunOptimize}
              />
            </aside>
          )}

          {/* Center 3D Viewport */}
          <main className="flex-1 rounded-2xl overflow-hidden border border-[#F5F1E8]/30 shadow-2xl relative min-w-0 bg-[#0B1519]">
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
              highlightSpot={
                optimizationTriggered !== 'none' && bestSpots[0]
                  ? {
                      x: bestSpots[0].x,
                      y: bestSpots[0].y,
                      z: bestSpots[0].z,
                      alignment: bestSpots[0].optimizedAlignmentPercent,
                      label:
                        optimizationTriggered === 'full-day' ? 'Full-Day Best Spot' : 'Best Spot',
                    }
                  : null
              }
              interactionMode={interactionMode}
              onSelectPoint={handleMovePanelPoint}
              cameraTrigger={cameraTrigger}
            />

            {/* Top Center Interaction Switcher */}
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 hidden sm:flex">
              <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#121D21]/88 backdrop-blur-md border border-[#F5F1E8]/20 p-0.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => setInteractionMode('move-panel')}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    interactionMode === 'move-panel'
                      ? 'bg-[#F2BE68] text-[#171B1B]'
                      : 'text-[#E8DFCF]/80 hover:text-[#F5F1E8]'
                  }`}
                >
                  Move Panel
                </button>
                <button
                  type="button"
                  onClick={() => setInteractionMode('orbit')}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    interactionMode === 'orbit'
                      ? 'bg-[#8CD8F5] text-[#081A21]'
                      : 'text-[#E8DFCF]/80 hover:text-[#F5F1E8]'
                  }`}
                >
                  Rotate View
                </button>
              </div>
            </div>

            {/* Top Left: Sidebar Toggle & Selected Point Inspector HUD */}
            <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none">
              <button
                type="button"
                onClick={() => setLeftOpen((v) => !v)}
                className="pointer-events-auto hidden lg:inline-flex items-center gap-1.5 helio-glass-subtle rounded-lg px-2.5 py-1.5 text-xs text-[#E8DFCF] hover:text-[#F5F1E8] cursor-pointer"
                title="Toggle Left Controls"
              >
                {leftOpen ? (
                  <PanelLeftClose className="w-4 h-4 text-[#8CD8F5]" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4 text-[#8CD8F5]" />
                )}
              </button>

              <div className="helio-glass-subtle rounded-xl px-3 py-1.5 text-[11px] font-mono-tech flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-[#F2BE68]">
                  ({evaluation.x.toFixed(2)}, {evaluation.y.toFixed(2)},{' '}
                  {evaluation.scaledZ.toFixed(2)})
                </span>
                <span className="text-[#8CD8F5]">
                  ∇f=({evaluation.fx.toFixed(2)}, {evaluation.fy.toFixed(2)})
                </span>
                <span className="text-[#E8DFCF]">
                  |∇f|={evaluation.gradientMagnitude.toFixed(2)}
                </span>
                <span className="text-emerald-300">
                  E={evaluation.alignmentPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Top Right: Right Sidebar Toggle */}
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRightOpen((v) => !v)}
                className="hidden lg:inline-flex items-center gap-1.5 helio-glass-subtle rounded-lg px-2.5 py-1.5 text-xs text-[#E8DFCF] hover:text-[#F5F1E8] cursor-pointer"
                title="Toggle Right Analysis"
              >
                {rightOpen ? (
                  <PanelRightClose className="w-4 h-4 text-[#F2BE68]" />
                ) : (
                  <PanelRightOpen className="w-4 h-4 text-[#F2BE68]" />
                )}
              </button>
            </div>

            {/* Bottom Floating Scientific Overlays + Camera Bar */}
            <div className="absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              {/* Scientific Overlay Toggles */}
              <div className="pointer-events-auto flex flex-wrap items-center gap-1 helio-glass-subtle rounded-xl px-2 py-1.5 max-w-full">
                {overlayChips.map(([key, label]) => {
                  const active = overlays[key]
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#8CD8F5]/22 text-[#8CD8F5] border border-[#8CD8F5]/40'
                          : 'text-[#D3C3AA]/70 hover:text-[#F5F1E8] border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>

              {/* Camera Presets */}
              <div className="pointer-events-auto flex items-center gap-1 helio-glass-subtle rounded-full px-2.5 py-1">
                <CamBtn
                  icon={<Camera className="w-3 h-3" />}
                  label="3D"
                  onClick={() => setCameraTrigger({ preset: 'perspective', seq: Date.now() })}
                />
                <CamBtn
                  icon={<Eye className="w-3 h-3" />}
                  label="Top"
                  onClick={() => setCameraTrigger({ preset: 'top', seq: Date.now() })}
                />
                <CamBtn
                  icon={<Layers className="w-3 h-3" />}
                  label="Side"
                  onClick={() => setCameraTrigger({ preset: 'side', seq: Date.now() })}
                />
                <CamBtn
                  icon={<RotateCcw className="w-3 h-3" />}
                  label="Reset"
                  onClick={() => setCameraTrigger({ preset: 'reset', seq: Date.now() })}
                />
              </div>
            </div>
          </main>

          {/* Right Collapsible Sidebar */}
          {rightOpen && (
            <aside className="w-80 xl:w-[350px] shrink-0 h-full hidden lg:block">
              <RightSidebar
                terrain={terrain}
                compiledSurface={compiledSurface}
                sun={sun}
                panel={panel}
                evaluation={evaluation}
                stats={stats}
                analysisMode={analysisMode}
                fullDayResult={fullDayResult}
                lastOptimization={lastOptimization}
                savedConfigs={savedConfigs}
                onSaveWorkspace={handleSaveWorkspace}
                onLoadWorkspace={handleLoadWorkspace}
                onDeleteWorkspace={handleDeleteWorkspace}
                onExportCsv={handleExportCsv}
                onCapturePng={handleCapturePng}
              />
            </aside>
          )}
        </div>

        {/* Mobile/Tablet Quick Drawers Notice */}
        <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[38vh] overflow-y-auto helio-scroll">
          <LeftSidebar
            terrain={terrain}
            formulaDraft={formulaDraft}
            livePreview={livePreview}
            compiledDraft={compiledDraft}
            customPresets={customPresets}
            sun={sun}
            panel={panel}
            optimizationMode={optimizationMode}
            analysisMode={analysisMode}
            fullDayResult={fullDayResult}
            lastOptimization={lastOptimization}
            bestSpots={bestSpots}
            onChangeAnalysisMode={handleChangeAnalysisMode}
            onSelectSpot={handleSelectSpot}
            onChangeFormulaDraft={setFormulaDraft}
            onToggleLivePreview={setLivePreview}
            onApplyFormula={handleApplyFormula}
            onResetFormula={handleResetFormula}
            onSelectPreset={handleSelectPreset}
            onSaveCustomPreset={handleSaveCustomPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onChangeTerrain={(patch) => setTerrain((prev) => ({ ...prev, ...patch }))}
            onChangeSun={(patch) => setSun((prev) => ({ ...prev, ...patch }))}
            onResetSun={() => setSun(DEFAULT_SUN_STATE)}
            onChangePanel={(patch) => setPanel((prev) => ({ ...prev, ...patch }))}
            onChangeOptimizationMode={setOptimizationMode}
            onRunOptimize={handleRunOptimize}
          />
          <RightSidebar
            terrain={terrain}
            compiledSurface={compiledSurface}
            sun={sun}
            panel={panel}
            evaluation={evaluation}
            stats={stats}
            analysisMode={analysisMode}
            fullDayResult={fullDayResult}
            lastOptimization={lastOptimization}
            savedConfigs={savedConfigs}
            onSaveWorkspace={handleSaveWorkspace}
            onLoadWorkspace={handleLoadWorkspace}
            onDeleteWorkspace={handleDeleteWorkspace}
            onExportCsv={handleExportCsv}
            onCapturePng={handleCapturePng}
          />
        </div>

        {/* Bottom Collapsible Mathematical Graphs & Breakdown */}
        <BottomAnalysisPanel
          isOpen={bottomOpen}
          onToggle={() => setBottomOpen((v) => !v)}
          compiledSurface={compiledSurface}
          terrain={terrain}
          sun={sun}
          panel={panel}
          evaluation={evaluation}
          lastOptimization={lastOptimization}
        />
      </div>
    </div>
  )
}

const CamBtn: React.FC<{
  icon: React.ReactNode
  label: string
  onClick: () => void
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-[#E8DFCF]/85 hover:text-[#F5F1E8] hover:bg-[#8CD8F5]/15 transition-colors cursor-pointer"
  >
    {icon}
    <span>{label}</span>
  </button>
)
