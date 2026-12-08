import React, { useState } from 'react'
import {
  BookmarkPlus,
  Compass,
  Play,
  Pause,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Mountain,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { ADVANCED_SURFACE_PRESETS, EXAMPLE_FORMULAS } from '../../engine/presets'
import {
  formatCompassDirection,
  type FullDayAnalysisResult,
  type PlantingSpotCandidate,
} from '../../engine/optimizer'
import type { CompiledSurface } from '../../engine/calculus'
import type {
  AnalysisMode,
  OptimizationMode,
  OptimizationResult,
  PanelState,
  SunState,
  SurfacePreset,
  TerrainConfig,
  VisualizationMode,
} from '../../types/simulation'
import { KatexMath } from '../shared/KatexMath'

type LeftTab = 'terrain' | 'sun' | 'panel' | 'optimize'

interface LeftSidebarProps {
  terrain: TerrainConfig
  formulaDraft: string
  livePreview: boolean
  compiledDraft: CompiledSurface
  customPresets: SurfacePreset[]
  sun: SunState
  panel: PanelState
  optimizationMode: OptimizationMode
  analysisMode: AnalysisMode
  fullDayResult: FullDayAnalysisResult | null
  lastOptimization: OptimizationResult | null
  bestSpots: PlantingSpotCandidate[]
  onChangeAnalysisMode: (mode: AnalysisMode) => void
  onSelectSpot: (spot: PlantingSpotCandidate) => void
  onChangeFormulaDraft: (val: string) => void
  onToggleLivePreview: (val: boolean) => void
  onApplyFormula: () => void
  onResetFormula: () => void
  onSelectPreset: (preset: SurfacePreset) => void
  onSaveCustomPreset: (name: string) => void
  onDeleteCustomPreset: (id: string) => void
  onChangeTerrain: (patch: Partial<TerrainConfig>) => void
  onChangeSun: (patch: Partial<SunState>) => void
  onResetSun: () => void
  onChangePanel: (patch: Partial<PanelState>) => void
  onChangeOptimizationMode: (mode: OptimizationMode) => void
  onRunOptimize: () => void
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  terrain,
  formulaDraft,
  livePreview,
  compiledDraft,
  customPresets,
  sun,
  panel,
  optimizationMode,
  analysisMode,
  fullDayResult,
  lastOptimization,
  bestSpots,
  onChangeAnalysisMode,
  onSelectSpot,
  onChangeFormulaDraft,
  onToggleLivePreview,
  onApplyFormula,
  onResetFormula,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onChangeTerrain,
  onChangeSun,
  onResetSun,
  onChangePanel,
  onChangeOptimizationMode,
  onRunOptimize,
}) => {
  const [activeTab, setActiveTab] = useState<LeftTab>('terrain')
  const [presetName, setPresetName] = useState('')

  const allPresets = [...ADVANCED_SURFACE_PRESETS, ...customPresets]

  const handleSavePreset = () => {
    const name = presetName.trim() || `Custom ${customPresets.length + 1}`
    onSaveCustomPreset(name)
    setPresetName('')
  }

  return (
    <div className="helio-glass-warm rounded-2xl flex flex-col h-full overflow-hidden text-[#F5F1E8]">
      {/* Tab Header */}
      <div className="grid grid-cols-4 border-b border-[#F5F1E8]/10 bg-[#081A21]/60 shrink-0">
        <TabButton
          active={activeTab === 'terrain'}
          onClick={() => setActiveTab('terrain')}
          icon={<Mountain className="w-3.5 h-3.5" />}
          label="Terrain"
        />
        <TabButton
          active={activeTab === 'sun'}
          onClick={() => setActiveTab('sun')}
          icon={<Sun className="w-3.5 h-3.5" />}
          label="Sun"
        />
        <TabButton
          active={activeTab === 'panel'}
          onClick={() => setActiveTab('panel')}
          icon={<Compass className="w-3.5 h-3.5" />}
          label="Panel"
        />
        <TabButton
          active={activeTab === 'optimize'}
          onClick={() => setActiveTab('optimize')}
          icon={<Sparkles className="w-3.5 h-3.5" />}
          label="Optimize"
        />
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto helio-scroll p-4 flex flex-col gap-4">
        {activeTab === 'terrain' && (
          <>
            {/* Preset Selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#D3C3AA]">
                Mathematical Surface Preset
              </label>
              <select
                aria-label="Mathematical Surface Preset"
                value={terrain.presetId}
                onChange={(e) => {
                  const found = allPresets.find((p) => p.id === e.target.value)
                  if (found) onSelectPreset(found)
                }}
                className="w-full rounded-xl bg-[#081A21] border border-[#F5F1E8]/15 px-3 py-2 text-xs text-[#F5F1E8] focus:outline-none focus:border-[#8CD8F5]"
              >
                <optgroup label="Standard Calculus Surfaces">
                  {ADVANCED_SURFACE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
                {customPresets.length > 0 && (
                  <optgroup label="Saved Custom Presets">
                    {customPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Custom Formula Editor */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#F5F1E8]/10">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8CD8F5]">
                  Surface Equation z = f(x, y)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-[#D3C3AA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={livePreview}
                    onChange={(e) => onToggleLivePreview(e.target.checked)}
                    className="accent-[#8CD8F5]"
                  />
                  Live preview
                </label>
              </div>

              <textarea
                rows={2}
                value={formulaDraft}
                onChange={(e) => onChangeFormulaDraft(e.target.value)}
                placeholder="e.g. sin(x) * cos(y)"
                spellCheck={false}
                className="w-full rounded-xl bg-[#081A21]/90 border border-[#F5F1E8]/18 px-3 py-2 text-xs font-mono-tech text-[#F5F1E8] focus:outline-none focus:border-[#8CD8F5] resize-none"
              />

              {/* Validation & Rendered KaTeX Preview */}
              {compiledDraft.isValid ? (
                <div className="rounded-xl bg-[#081A21]/70 border border-[#8CD8F5]/20 px-3 py-2 flex items-center justify-between gap-2 overflow-x-auto">
                  <div className="text-xs text-[#8CD8F5]">
                    <KatexMath math={`z = ${compiledDraft.formulaTex}`} />
                  </div>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </div>
              ) : (
                <div className="rounded-xl bg-red-950/50 border border-red-400/35 px-3 py-2 flex items-start gap-2 text-[11px] text-red-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-300 shrink-0 mt-0.5" />
                  <span>{compiledDraft.error}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onApplyFormula}
                  disabled={!compiledDraft.isValid}
                  className="col-span-2 rounded-xl bg-[#8CD8F5] hover:bg-[#a7e3fa] disabled:opacity-40 text-[#081A21] font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                >
                  Generate Terrain
                </button>
                <button
                  type="button"
                  onClick={onResetFormula}
                  className="rounded-xl bg-[#F5F1E8]/8 hover:bg-[#F5F1E8]/15 border border-[#F5F1E8]/15 text-xs py-2 px-2 cursor-pointer"
                >
                  Reset
                </button>
              </div>

              {/* Example Formulas */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {EXAMPLE_FORMULAS.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => onChangeFormulaDraft(ex.formula)}
                    className="text-[10px] px-2 py-1 rounded-lg bg-[#F5F1E8]/6 hover:bg-[#8CD8F5]/15 border border-[#F5F1E8]/10 text-[#E8DFCF]/85 transition-colors cursor-pointer"
                    title={ex.formula}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>

              {/* Save Custom Preset */}
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="flex-1 rounded-lg bg-[#081A21]/80 border border-[#F5F1E8]/12 px-2.5 py-1.5 text-[11px] text-[#F5F1E8] focus:outline-none focus:border-[#F2BE68]"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={!compiledDraft.isValid}
                  title="Save custom terrain preset"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F2BE68]/20 hover:bg-[#F2BE68]/30 border border-[#F2BE68]/35 text-[#F2BE68] text-[11px] font-medium px-2.5 py-1.5 cursor-pointer disabled:opacity-40"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>

              {customPresets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {customPresets.map((cp) => (
                    <div
                      key={cp.id}
                      className="inline-flex items-center gap-1 rounded-md bg-[#081A21] border border-[#F2BE68]/25 px-2 py-0.5 text-[10px] text-[#E8DFCF]"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPreset(cp)}
                        className="hover:text-[#F2BE68] cursor-pointer"
                      >
                        {cp.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(cp.id)}
                        className="text-red-300/70 hover:text-red-300 cursor-pointer"
                        aria-label={`Delete ${cp.name}`}
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Visualization Mode */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#F5F1E8]/10">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#D3C3AA]">
                Visualization Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['wireframe', 'Wireframe'],
                    ['contour', 'Contour Map'],
                    ['solid', 'Solid Surface'],
                    ['heatmap', 'Efficiency Heat'],
                    ['combined', 'Wire + Heat'],
                  ] as [VisualizationMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeTerrain({ visualizationMode: mode })}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border text-left transition-colors cursor-pointer ${
                      terrain.visualizationMode === mode
                        ? 'bg-[#8CD8F5]/20 border-[#8CD8F5] text-[#F5F1E8]'
                        : 'bg-[#081A21]/60 border-[#F5F1E8]/10 text-[#D3C3AA] hover:border-[#F5F1E8]/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Domain & Mesh Customization */}
            <div className="flex flex-col gap-3 pt-2 border-t border-[#F5F1E8]/10">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#D3C3AA]">
                <Sliders className="w-3.5 h-3.5" />
                <span>Domain & Mesh</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="X min"
                  value={terrain.xMin}
                  onChange={(v) => v < terrain.xMax - 0.5 && onChangeTerrain({ xMin: v })}
                />
                <NumberField
                  label="X max"
                  value={terrain.xMax}
                  onChange={(v) => v > terrain.xMin + 0.5 && onChangeTerrain({ xMax: v })}
                />
                <NumberField
                  label="Y min"
                  value={terrain.yMin}
                  onChange={(v) => v < terrain.yMax - 0.5 && onChangeTerrain({ yMin: v })}
                />
                <NumberField
                  label="Y max"
                  value={terrain.yMax}
                  onChange={(v) => v > terrain.yMin + 0.5 && onChangeTerrain({ yMax: v })}
                />
              </div>

              <RangeRow
                label="Resolution"
                value={terrain.resolution}
                min={20}
                max={90}
                step={2}
                suffix=" seg"
                onChange={(v) => onChangeTerrain({ resolution: v })}
              />
              <RangeRow
                label="Elevation scale"
                value={terrain.elevationScale}
                min={0.2}
                max={2.5}
                step={0.05}
                suffix="×"
                decimals={2}
                onChange={(v) => onChangeTerrain({ elevationScale: v })}
              />
              <RangeRow
                label="Grid density"
                value={terrain.gridDensity}
                min={4}
                max={20}
                step={1}
                onChange={(v) => onChangeTerrain({ gridDensity: v })}
              />
              <RangeRow
                label="Contour interval"
                value={terrain.contourInterval}
                min={0.15}
                max={1.5}
                step={0.05}
                decimals={2}
                onChange={(v) => onChangeTerrain({ contourInterval: v })}
              />
              <RangeRow
                label="Surface opacity"
                value={terrain.surfaceOpacity}
                min={0}
                max={1}
                step={0.05}
                decimals={2}
                onChange={(v) => onChangeTerrain({ surfaceOpacity: v })}
              />

              <label className="flex items-center justify-between text-xs text-[#E8DFCF] pt-1 cursor-pointer">
                <span>Show wireframe</span>
                <input
                  type="checkbox"
                  checked={terrain.showWireframe}
                  onChange={(e) => onChangeTerrain({ showWireframe: e.target.checked })}
                  className="accent-[#8CD8F5]"
                />
              </label>
            </div>
          </>
        )}

        {activeTab === 'sun' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-[#F2BE68]/10 border border-[#F2BE68]/25 p-3 text-[11px] text-[#E8DFCF]/90 leading-relaxed">
              <span className="font-semibold text-[#F2BE68] block mb-0.5">
                Simulated Solar Trajectory
              </span>
              Simplified geometric sun trajectory model for calculus demonstration — not
              location-specific astronomical ephemeris data.
            </div>

            <RangeRow
              label="Sun azimuth (θ)"
              value={sun.azimuthDeg}
              min={0}
              max={360}
              step={1}
              suffix="°"
              gold
              onChange={(v) => onChangeSun({ azimuthDeg: v })}
            />

            <RangeRow
              label="Sun elevation (φ)"
              value={sun.elevationDeg}
              min={0}
              max={90}
              step={1}
              suffix="°"
              gold
              onChange={(v) => onChangeSun({ elevationDeg: v })}
            />

            {/* Daylight Timeline Controls */}
            <div className="pt-3 border-t border-[#F5F1E8]/10 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F2BE68]">
                  Daylight Timeline
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeSun({ autoPlay: !sun.autoPlay })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-semibold text-xs px-3 py-1.5 cursor-pointer"
                  >
                    {sun.autoPlay ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onResetSun}
                    title="Reset sun position"
                    className="rounded-lg bg-[#F5F1E8]/10 hover:bg-[#F5F1E8]/20 p-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <RangeRow
                label="Animation speed"
                value={sun.speed}
                min={2}
                max={45}
                step={1}
                suffix="°/s"
                gold
                onChange={(v) => onChangeSun({ speed: v })}
              />

              <label className="flex items-center justify-between text-xs text-[#E8DFCF] cursor-pointer">
                <span>Sun orbital trajectory</span>
                <input
                  type="checkbox"
                  checked={sun.showTrajectory}
                  onChange={(e) => onChangeSun({ showTrajectory: e.target.checked })}
                  className="accent-[#F2BE68]"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-[#E8DFCF] cursor-pointer">
                <span>Sun direction vector</span>
                <input
                  type="checkbox"
                  checked={sun.showVector}
                  onChange={(e) => onChangeSun({ showVector: e.target.checked })}
                  className="accent-[#F2BE68]"
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'panel' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-[#8CD8F5]/10 border border-[#8CD8F5]/20 p-3 text-[11px] text-[#E8DFCF]/85 leading-relaxed">
              Click any point on the 3D terrain surface or adjust coordinates below to place and
              inspect the solar panel.
            </div>

            <RangeRow
              label="Panel X coordinate"
              value={panel.x}
              min={terrain.xMin}
              max={terrain.xMax}
              step={0.1}
              decimals={2}
              onChange={(v) => onChangePanel({ x: v })}
            />

            <RangeRow
              label="Panel Y coordinate"
              value={panel.y}
              min={terrain.yMin}
              max={terrain.yMax}
              step={0.1}
              decimals={2}
              onChange={(v) => onChangePanel({ y: v })}
            />

            <RangeRow
              label="Additional panel tilt (τ)"
              value={panel.tiltDeg}
              min={-60}
              max={60}
              step={0.5}
              suffix="°"
              decimals={1}
              onChange={(v) => onChangePanel({ tiltDeg: v })}
            />

            <RangeRow
              label="Panel facing direction (α)"
              value={panel.azimuthDeg}
              min={0}
              max={360}
              step={1}
              suffix="°"
              onChange={(v) => onChangePanel({ azimuthDeg: v })}
            />

            <div className="pt-3 border-t border-[#F5F1E8]/10 flex flex-col gap-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8CD8F5]">
                Panel Visualizations
              </span>

              <ToggleRow
                label="Show 3D solar panel"
                checked={panel.visible}
                onChange={(v) => onChangePanel({ visible: v })}
              />
              <ToggleRow
                label="Surface normal vector (n)"
                checked={panel.showNormalVector}
                onChange={(v) => onChangePanel({ showNormalVector: v })}
              />
              <ToggleRow
                label="Sunlight vector (s)"
                checked={panel.showSunVector}
                onChange={(v) => onChangePanel({ showSunVector: v })}
              />
              <ToggleRow
                label="Angle of incidence (β)"
                checked={panel.showIncidenceAngle}
                onChange={(v) => onChangePanel({ showIncidenceAngle: v })}
              />
            </div>
          </div>
        )}

        {activeTab === 'optimize' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#D3C3AA]">
                Solar Analysis Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#14120F]/75 border border-[#F5F1E8]/15">
                <button
                  type="button"
                  onClick={() => onChangeAnalysisMode('single')}
                  className={`rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all cursor-pointer ${
                    analysisMode === 'single'
                      ? 'bg-[#F2BE68] text-[#171B1B]'
                      : 'text-[#E8DFCF]/75 hover:text-[#F5F1E8]'
                  }`}
                >
                  Current Sun
                </button>
                <button
                  type="button"
                  onClick={() => onChangeAnalysisMode('full-day')}
                  className={`rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all cursor-pointer ${
                    analysisMode === 'full-day'
                      ? 'bg-[#8CD8F5] text-[#081A21]'
                      : 'text-[#E8DFCF]/75 hover:text-[#F5F1E8]'
                  }`}
                >
                  Full-Day Arc
                </button>
              </div>
            </div>

            {analysisMode === 'full-day' && fullDayResult && (
              <div className="rounded-xl bg-[#081A21]/80 border border-[#8CD8F5]/30 p-3 text-[11px] flex flex-col gap-1">
                <div className="flex items-center justify-between text-[#8CD8F5] font-semibold">
                  <span>Full-Day Cumulative Average</span>
                  <span className="font-mono-tech text-[#F2BE68]">
                    {fullDayResult.dailyAverageAlignmentPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="text-[10px] text-[#D3C3AA]/80">
                  Evaluated {fullDayResult.evaluatedSamples} solar-terrain combinations across
                  06:30–18:30.
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#D3C3AA]">
                Optimization Mode
              </label>
              {(
                [
                  ['all', 'Optimize All Parameters', 'Search best (x, y, τ, α) globally'],
                  ['tilt', 'Optimize Panel Tilt (τ)', 'Hold position & facing fixed'],
                  ['azimuth', 'Optimize Facing Direction (α)', 'Hold position & tilt fixed'],
                  ['location', 'Optimize Terrain Location (x, y)', 'Find optimal site on surface'],
                ] as [OptimizationMode, string, string][]
              ).map(([mode, title, sub]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeOptimizationMode(mode)}
                  className={`rounded-xl p-3 text-left border transition-all cursor-pointer ${
                    optimizationMode === mode
                      ? 'bg-[#F2BE68]/15 border-[#F2BE68] text-[#F5F1E8]'
                      : 'bg-[#081A21]/60 border-[#F5F1E8]/10 text-[#D3C3AA] hover:border-[#F5F1E8]/25'
                  }`}
                >
                  <div className="text-xs font-semibold">{title}</div>
                  <div className="text-[10px] opacity-75 mt-0.5">{sub}</div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRunOptimize}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-xs py-3 px-4 transition-all shadow-lg shadow-[#F2BE68]/20 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Find Best Spot & Angles</span>
            </button>

            {bestSpots.length > 0 && (
              <div className="flex flex-col gap-2 pt-2 border-t border-[#F5F1E8]/10">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8CD8F5]">
                  Best Locations to Plant Panel
                </span>
                {bestSpots.map((spot, idx) => (
                  <button
                    key={`${spot.x}-${spot.y}`}
                    type="button"
                    onClick={() => onSelectSpot(spot)}
                    className={`rounded-xl p-2.5 text-left border transition-colors cursor-pointer ${
                      idx === 0
                        ? 'bg-[#F2BE68]/12 border-[#F2BE68]/45 hover:bg-[#F2BE68]/20'
                        : 'bg-[#081A21]/70 border-[#F5F1E8]/10 hover:border-[#8CD8F5]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono-tech">
                      <span className="font-semibold text-[#F5F1E8]">
                        #{idx + 1} ({spot.x}, {spot.y})
                      </span>
                      <span className="font-bold text-[#F2BE68]">
                        {spot.optimizedAlignmentPercent}%
                      </span>
                    </div>
                    <div className="text-[10px] text-[#8CD8F5] mt-0.5">
                      Tilt {spot.bestTiltDeg}° • {formatCompassDirection(spot.bestAzimuthDeg)}
                    </div>
                    <div className="text-[10px] text-[#D3C3AA]/75 mt-0.5">{spot.reason}</div>
                  </button>
                ))}
              </div>
            )}

            {lastOptimization && (
              <div className="rounded-xl bg-[#081A21]/85 border border-[#F2BE68]/35 p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[#F2BE68] font-semibold">
                    Before → After
                  </span>
                  <span className="text-[10px] font-mono-tech text-[#8CD8F5]">
                    +{lastOptimization.improvementPoints.toFixed(1)} pts
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono-tech">
                  <div className="rounded-lg bg-[#171B1B]/70 p-2">
                    <div className="text-[10px] text-[#D3C3AA]">Before</div>
                    <div className="text-sm font-bold text-[#F5F1E8]">
                      {lastOptimization.before.alignmentPercent.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F2BE68]/15 p-2 border border-[#F2BE68]/30">
                    <div className="text-[10px] text-[#F2BE68]">After</div>
                    <div className="text-sm font-bold text-[#F2BE68]">
                      {lastOptimization.after.alignmentPercent.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-[#D3C3AA]/75">
                  Numerical approximation across {lastOptimization.evaluatedSamples} evaluated
                  configurations.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const TabButton: React.FC<{
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors cursor-pointer border-b-2 ${
      active
        ? 'border-[#8CD8F5] text-[#F5F1E8] bg-[#8CD8F5]/10'
        : 'border-transparent text-[#D3C3AA]/70 hover:text-[#F5F1E8]'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
)

const NumberField: React.FC<{
  label: string
  value: number
  onChange: (val: number) => void
}> = ({ label, value, onChange }) => (
  <label className="flex flex-col gap-1">
    <span className="text-[10px] text-[#D3C3AA]">{label}</span>
    <input
      type="number"
      step={0.5}
      value={value}
      onChange={(e) => {
        const n = Number(e.target.value)
        if (Number.isFinite(n)) onChange(n)
      }}
      className="rounded-lg bg-[#081A21]/90 border border-[#F5F1E8]/15 px-2.5 py-1.5 text-xs font-mono-tech text-[#F5F1E8] focus:outline-none focus:border-[#8CD8F5]"
    />
  </label>
)

const RangeRow: React.FC<{
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix?: string
  decimals?: number
  gold?: boolean
  onChange: (val: number) => void
}> = ({ label, value, min, max, step, suffix = '', decimals = 0, gold = false, onChange }) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#E8DFCF]/85">{label}</span>
      <span className="font-mono-tech font-medium text-[#F5F1E8]">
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
      className={`helio-slider ${gold ? 'gold' : ''}`}
    />
  </div>
)

const ToggleRow: React.FC<{
  label: string
  checked: boolean
  onChange: (val: boolean) => void
}> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between text-xs text-[#E8DFCF] cursor-pointer">
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="accent-[#8CD8F5]"
    />
  </label>
)
