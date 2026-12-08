import React from 'react'
import {
  Compass,
  MapPin,
  Mountain,
  RotateCcw,
  Sliders,
  Sun,
  TrendingUp,
  Zap,
  Crosshair,
  ArrowUpRight,
  Triangle,
} from 'lucide-react'
import { HOMEPAGE_SURFACE_PRESETS } from '../../engine/presets'
import { formatCompassDirection, type PlantingSpotCandidate } from '../../engine/optimizer'
import type {
  PanelState,
  PointCalculusResult,
  SunState,
  TerrainAggregateStats,
  TerrainConfig,
} from '../../types/simulation'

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

interface LeftControlsProps {
  terrain: TerrainConfig
  sun: SunState
  panel: PanelState
  onSelectPreset: (presetId: string) => void
  onChangeSun: (patch: Partial<SunState>) => void
  onChangePanel: (patch: Partial<PanelState>) => void
  onFindBestSpot: () => void
  onReset: () => void
}

export const HomepageControlsPanel: React.FC<LeftControlsProps> = ({
  terrain,
  sun,
  panel,
  onSelectPreset,
  onChangeSun,
  onChangePanel,
  onFindBestSpot,
  onReset,
}) => {
  const matchingCardinal = CARDINAL_FACES.find(
    (c) => Math.abs(((panel.azimuthDeg % 360) + 360) % 360 - c.deg) < 0.6
  )

  return (
    <div className="helio-glass-warm rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 text-[#F5F1E8] w-full">
      <div className="flex items-center gap-2.5 border-b border-[#F5F1E8]/15 pb-3">
        <Sliders className="w-4 h-4 text-[#F2BE68]" />
        <h3 className="text-sm font-semibold tracking-tight text-[#F5F1E8]">
          Simulation Controls
        </h3>
      </div>

      {/* Surface Dropdown */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-[#E8DFCF]/85">Surface</label>
        <div className="relative">
          <Mountain className="w-3.5 h-3.5 text-[#D3C3AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Surface"
            value={terrain.presetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            className="w-full rounded-xl bg-[#1A1713]/75 border border-[#F5F1E8]/20 pl-9 pr-3 py-2 text-xs font-medium text-[#F5F1E8] focus:outline-none focus:border-[#F2BE68] transition-colors cursor-pointer"
          >
            {HOMEPAGE_SURFACE_PRESETS.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#1C1915] text-[#F5F1E8]">
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sun Direction (θ) */}
      <SliderRow
        icon={<Compass className="w-3.5 h-3.5 text-[#F2BE68]" />}
        label="Sun direction (θ)"
        value={sun.azimuthDeg}
        min={0}
        max={360}
        step={1}
        onChange={(v) => onChangeSun({ azimuthDeg: v })}
      />

      {/* Sun Height (φ) */}
      <SliderRow
        icon={<Sun className="w-3.5 h-3.5 text-[#F2BE68]" />}
        label="Sun height (φ)"
        value={sun.elevationDeg}
        min={5}
        max={90}
        step={1}
        onChange={(v) => onChangeSun({ elevationDeg: v })}
      />

      {/* Panel Tilt (τ) */}
      <SliderRow
        icon={<Triangle className="w-3.5 h-3.5 text-[#E8DFCF]/80" />}
        label="Panel tilt"
        value={panel.tiltDeg}
        min={-60}
        max={60}
        step={0.5}
        onChange={(v) => onChangePanel({ tiltDeg: v })}
      />

      {/* Panel Faces Dropdown */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-[#E8DFCF]/85">Panel faces</label>
        <select
          aria-label="Panel faces"
          value={matchingCardinal ? String(matchingCardinal.deg) : 'custom'}
          onChange={(e) => {
            if (e.target.value !== 'custom') {
              onChangePanel({ azimuthDeg: Number(e.target.value) })
            }
          }}
          className="w-full rounded-xl bg-[#1A1713]/75 border border-[#F5F1E8]/20 px-3 py-2 text-xs font-medium text-[#F5F1E8] focus:outline-none focus:border-[#F2BE68] transition-colors cursor-pointer"
        >
          {CARDINAL_FACES.map((c) => (
            <option key={c.deg} value={String(c.deg)} className="bg-[#1C1915] text-[#F5F1E8]">
              {c.label}
            </option>
          ))}
          {!matchingCardinal && (
            <option value="custom" className="bg-[#1C1915] text-[#F2BE68]">
              Optimal: {formatCompassDirection(panel.azimuthDeg)}
            </option>
          )}
        </select>
      </div>

      {/* Simple Best-Spot Planting Action + Reset */}
      <div className="grid grid-cols-5 gap-2 pt-2 border-t border-[#F5F1E8]/12">
        <button
          type="button"
          onClick={onFindBestSpot}
          className="col-span-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-xs py-2.5 px-3 transition-all shadow-lg shadow-[#F2BE68]/20 cursor-pointer"
          title="Automatically locate the best coordinates and angles for planting the panel"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Find Best Spot</span>
        </button>
        <button
          type="button"
          onClick={onReset}
          className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-[#F5F1E8]/10 hover:bg-[#F5F1E8]/18 border border-[#F5F1E8]/18 text-[#F5F1E8] font-medium text-xs py-2.5 px-3 transition-all cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  )
}

interface RightResultsProps {
  evaluation: PointCalculusResult
  stats: TerrainAggregateStats
  bestSpot: PlantingSpotCandidate | null
  onJumpToBestSpot: () => void
}

export const HomepageResultsPanel: React.FC<RightResultsProps> = ({
  evaluation,
  stats,
  bestSpot,
  onJumpToBestSpot,
}) => {
  const displayPeak = bestSpot
    ? Math.max(bestSpot.optimizedAlignmentPercent, stats.peakAlignmentPercent)
    : stats.peakAlignmentPercent

  const optTilt = bestSpot ? bestSpot.bestTiltDeg : evaluation.physicalTiltDeg
  const optFace = bestSpot
    ? formatCompassDirection(bestSpot.bestAzimuthDeg)
    : formatCompassDirection(evaluation.physicalAzimuthDeg)

  return (
    <div className="helio-glass-warm rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 text-[#F5F1E8] w-full">
      <div className="flex items-center gap-2.5 border-b border-[#F5F1E8]/15 pb-3">
        <TrendingUp className="w-4 h-4 text-[#F2BE68]" />
        <h3 className="text-sm font-semibold tracking-tight text-[#F5F1E8]">
          Optimization Results
        </h3>
      </div>

      {/* Highlighted Warm Gold Peak Efficiency Card */}
      <div className="rounded-xl bg-gradient-to-r from-[#F2BE68]/22 via-[#C89342]/16 to-[#F2BE68]/10 border border-[#F2BE68]/45 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#F5F1E8]">
          <Zap className="w-4 h-4 text-[#F2BE68]" />
          <span>Peak efficiency</span>
        </div>
        <span className="text-2xl font-bold tracking-tight text-[#F5F1E8] font-mono-tech">
          {displayPeak.toFixed(1)} %
        </span>
      </div>

      {/* Clean, Simple Result Rows */}
      <div className="flex flex-col divide-y divide-[#F5F1E8]/12 text-xs">
        <ResultRow
          icon={<MapPin className="w-3.5 h-3.5 text-[#F2BE68]" />}
          label="Best planting spot"
          value={
            bestSpot
              ? `(${bestSpot.x.toFixed(1)}, ${bestSpot.y.toFixed(1)})`
              : `(${stats.bestPoint.x.toFixed(1)}, ${stats.bestPoint.y.toFixed(1)})`
          }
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
          label="Optimal tilt"
          value={`${optTilt.toFixed(1)}°`}
        />
        <ResultRow
          icon={<Compass className="w-3.5 h-3.5 text-[#F2BE68]" />}
          label="Optimal face"
          value={optFace}
        />
      </div>

      {/* Simple Plain-English Planting Guidance */}
      {bestSpot && (
        <button
          type="button"
          onClick={onJumpToBestSpot}
          className="text-left rounded-xl bg-[#081A21]/55 hover:bg-[#081A21]/75 border border-[#8CD8F5]/25 px-3 py-2.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#F2BE68]">
            <span>Recommended Planting Spot</span>
            <span className="font-mono-tech text-[#8CD8F5]">
              Current: {evaluation.alignmentPercent.toFixed(1)}%
            </span>
          </div>
          <p className="text-[11px] text-[#E8DFCF]/85 mt-1 leading-snug">
            {bestSpot.reason} at ({bestSpot.x}, {bestSpot.y}), z = {bestSpot.z} m.
          </p>
        </button>
      )}
    </div>
  )
}

const SliderRow: React.FC<{
  icon: React.ReactNode
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (val: number) => void
}> = ({ icon, label, value, min, max, step, onChange }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="flex items-center gap-2 text-[#E8DFCF]/90 font-medium">
        {icon}
        {label}
      </span>
      <span className="font-mono-tech font-semibold text-[#F5F1E8]">
        {value.toFixed(1)}°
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
