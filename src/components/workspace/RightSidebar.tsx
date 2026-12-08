import React, { useState } from 'react'
import {
  Activity,
  BookOpen,
  Check,
  Copy,
  Download,
  Save,
  Settings2,
  Target,
  Trash2,
} from 'lucide-react'
import type { CompiledSurface } from '../../engine/calculus'
import { formatCompassDirection, type FullDayAnalysisResult } from '../../engine/optimizer'
import type {
  AnalysisMode,
  OptimizationResult,
  PanelState,
  PointCalculusResult,
  SavedWorkspaceConfig,
  SunState,
  TerrainAggregateStats,
  TerrainConfig,
} from '../../types/simulation'
import { KatexMath } from '../shared/KatexMath'

type RightTab = 'results' | 'calculus' | 'optimal'

interface RightSidebarProps {
  terrain: TerrainConfig
  compiledSurface: CompiledSurface
  sun: SunState
  panel: PanelState
  evaluation: PointCalculusResult
  stats: TerrainAggregateStats
  analysisMode: AnalysisMode
  fullDayResult: FullDayAnalysisResult | null
  lastOptimization: OptimizationResult | null
  savedConfigs: SavedWorkspaceConfig[]
  onSaveWorkspace: (name: string) => void
  onLoadWorkspace: (cfg: SavedWorkspaceConfig) => void
  onDeleteWorkspace: (id: string) => void
  onExportCsv: () => void
  onCapturePng: () => void
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  terrain,
  compiledSurface,
  sun,
  panel,
  evaluation,
  stats,
  analysisMode,
  fullDayResult,
  lastOptimization,
  savedConfigs,
  onSaveWorkspace,
  onLoadWorkspace,
  onDeleteWorkspace,
  onExportCsv,
  onCapturePng,
}) => {
  const [activeTab, setActiveTab] = useState<RightTab>('results')
  const [copied, setCopied] = useState(false)
  const [configName, setConfigName] = useState('')

  const copyFormula = async () => {
    try {
      await navigator.clipboard.writeText(`z = ${terrain.formula}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  }

  const fmt = (n: number, d = 3) => (Number.isFinite(n) ? n.toFixed(d) : 'NaN')

  return (
    <div className="helio-glass-warm rounded-2xl flex flex-col h-full overflow-hidden text-[#F5F1E8]">
      {/* Tab Header */}
      <div className="grid grid-cols-3 border-b border-[#F5F1E8]/10 bg-[#081A21]/60 shrink-0">
        <RightTabBtn
          active={activeTab === 'results'}
          onClick={() => setActiveTab('results')}
          icon={<Activity className="w-3.5 h-3.5" />}
          label="Live Results"
        />
        <RightTabBtn
          active={activeTab === 'calculus'}
          onClick={() => setActiveTab('calculus')}
          icon={<BookOpen className="w-3.5 h-3.5" />}
          label="Behind Math"
        />
        <RightTabBtn
          active={activeTab === 'optimal'}
          onClick={() => setActiveTab('optimal')}
          icon={<Settings2 className="w-3.5 h-3.5" />}
          label="Config"
        />
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto helio-scroll p-4 flex flex-col gap-3.5">
        {activeTab === 'results' && (
          <>
            {/* Highlighted Alignment Card */}
            <div className="rounded-xl bg-gradient-to-br from-[#F2BE68]/22 via-[#1A1611]/80 to-[#8CD8F5]/10 border border-[#F2BE68]/40 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F2BE68]">
                    {analysisMode === 'full-day'
                      ? 'Full-Day Optimization'
                      : 'Current Sun Position'}
                  </span>
                  <div className="text-3xl font-bold font-mono-tech text-[#F5F1E8] mt-1">
                    {analysisMode === 'full-day' && fullDayResult
                      ? `${fullDayResult.dailyAverageAlignmentPercent.toFixed(1)}%`
                      : `${evaluation.alignmentPercent.toFixed(1)}%`}
                  </div>
                </div>
                <Target className="w-5 h-5 text-[#F2BE68]" />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#D3C3AA]">
                <span>
                  {analysisMode === 'full-day' && fullDayResult
                    ? `Noon Peak: ${fullDayResult.peakNoonAlignmentPercent.toFixed(1)}%`
                    : `Terrain Peak: ${stats.peakAlignmentPercent.toFixed(1)}%`}
                </span>
                <span>
                  {analysisMode === 'full-day'
                    ? formatCompassDirection(fullDayResult?.bestSpot.bestAzimuthDeg ?? panel.azimuthDeg)
                    : `Avg: ${stats.averageAlignmentPercent.toFixed(1)}%`}
                </span>
              </div>
              <p className="text-[10px] text-[#D3C3AA]/75 mt-1.5">
                Geometric sunlight alignment E = max(0, n · s) — not PV electrical efficiency.
              </p>
            </div>

            {!evaluation.isDifferentiable && (
              <div className="rounded-xl bg-amber-950/50 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200">
                Non-differentiable ridge/kink detected near ({panel.x.toFixed(2)},{' '}
                {panel.y.toFixed(2)}). Using numerical central difference approximation.
              </div>
            )}

            <div className="flex flex-col divide-y divide-[#F5F1E8]/10 text-xs">
              <Row
                label="Coordinates (x, y, z)"
                value={`(${evaluation.x.toFixed(2)}, ${evaluation.y.toFixed(2)}, ${evaluation.scaledZ.toFixed(2)})`}
              />
              <Row
                label="Partial fx = ∂f/∂x"
                value={fmt(evaluation.fx)}
                accent="cyan"
              />
              <Row
                label="Partial fy = ∂f/∂y"
                value={fmt(evaluation.fy)}
                accent="cyan"
              />
              <Row
                label="Gradient magnitude |∇f|"
                value={fmt(evaluation.gradientMagnitude)}
              />
              <Row
                label="Panel gradient (gx, gy)"
                value={`(${fmt(evaluation.gx, 2)}, ${fmt(evaluation.gy, 2)})`}
              />
              <Row
                label="Normal vector n"
                value={`(${fmt(evaluation.normal.x, 2)}, ${fmt(evaluation.normal.y, 2)}, ${fmt(evaluation.normal.z, 2)})`}
                accent="cyan"
              />
              <Row
                label="Sun vector s"
                value={`(${fmt(evaluation.sunVector.x, 2)}, ${fmt(evaluation.sunVector.y, 2)}, ${fmt(evaluation.sunVector.z, 2)})`}
                accent="gold"
              />
              <Row
                label="Directional deriv. Du g"
                value={fmt(evaluation.directionalDerivative)}
              />
              <Row
                label="Angle of incidence (β)"
                value={`${evaluation.angleOfIncidenceDeg.toFixed(1)}°`}
                accent="gold"
              />
              <Row
                label="Terrain-relative tilt (τ)"
                value={`${panel.tiltDeg.toFixed(1)}°`}
              />
              <Row
                label="Physical tilt vs horiz."
                value={`${evaluation.physicalTiltDeg.toFixed(1)}°`}
                accent="cyan"
              />
              {analysisMode === 'full-day' && (
                <Row
                  label="Full-day best site"
                  value={`(${stats.bestPoint.x.toFixed(2)}, ${stats.bestPoint.y.toFixed(2)})`}
                  accent="gold"
                />
              )}
            </div>
          </>
        )}

        {activeTab === 'calculus' && (
          <div className="flex flex-col gap-3">
            <div className="pb-2 border-b border-[#F5F1E8]/10">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#F2BE68]">
                Behind the Mathematics
              </h3>
              <p className="text-[11px] text-[#D3C3AA]/80 mt-1">
                Live step-by-step multivariable derivation at ({evaluation.x.toFixed(2)},{' '}
                {evaluation.y.toFixed(2)}).
              </p>
            </div>

            <MathStep
              step={1}
              title="Surface Function"
              tex={`z = f(x, y) = ${compiledSurface.formulaTex || terrain.formula}${
                terrain.elevationScale !== 1
                  ? `,\\; z_{\\text{scaled}} = ${terrain.elevationScale}\\cdot f(x,y) = ${fmt(evaluation.scaledZ, 3)}`
                  : ` \\Rightarrow z = ${fmt(evaluation.scaledZ, 3)}`
              }`}
            />

            <MathStep
              step={2}
              title="Partial Derivatives"
              tex={`\\frac{\\partial f}{\\partial x} = ${compiledSurface.dfdxTex} \\approx ${fmt(evaluation.fx, 3)},\\quad \\frac{\\partial f}{\\partial y} = ${compiledSurface.dfdyTex} \\approx ${fmt(evaluation.fy, 3)}`}
            />

            <MathStep
              step={3}
              title="Terrain Gradient"
              tex={`\\nabla f(${evaluation.x.toFixed(2)}, ${evaluation.y.toFixed(2)}) = \\langle ${fmt(evaluation.fx, 3)},\\, ${fmt(evaluation.fy, 3)} \\rangle,\\quad \\|\\nabla f\\| = ${fmt(evaluation.gradientMagnitude, 3)}`}
            />

            <MathStep
              step={4}
              title="Adjusted Panel Gradient"
              tex={`g_x = f_x - \\tan(${panel.tiltDeg.toFixed(1)}^\\circ)\\sin(${panel.azimuthDeg.toFixed(0)}^\\circ) = ${fmt(evaluation.gx, 3)}`}
              subTex={`g_y = f_y - \\tan(${panel.tiltDeg.toFixed(1)}^\\circ)\\cos(${panel.azimuthDeg.toFixed(0)}^\\circ) = ${fmt(evaluation.gy, 3)}`}
            />

            <MathStep
              step={5}
              title="Surface Normal Vector"
              tex={`\\mathbf{n} = \\frac{\\langle -g_x, -g_y, 1 \\rangle}{\\sqrt{1 + g_x^2 + g_y^2}} = \\langle ${fmt(evaluation.normal.x, 3)},\\, ${fmt(evaluation.normal.y, 3)},\\, ${fmt(evaluation.normal.z, 3)} \\rangle`}
            />

            <MathStep
              step={6}
              title="Sun Direction Vector"
              tex={`\\mathbf{s}(\\theta=${sun.azimuthDeg.toFixed(0)}^\\circ, \\phi=${sun.elevationDeg.toFixed(0)}^\\circ) = \\langle ${fmt(evaluation.sunVector.x, 3)},\\, ${fmt(evaluation.sunVector.y, 3)},\\, ${fmt(evaluation.sunVector.z, 3)} \\rangle`}
            />

            <MathStep
              step={7}
              title="Directional Derivative"
              tex={`D_{\\mathbf{u}} g = g_x\\sin\\theta + g_y\\cos\\theta = ${fmt(evaluation.directionalDerivative, 3)}`}
            />

            <MathStep
              step={8}
              title="Dot Product & Incidence"
              tex={`\\mathbf{n} \\cdot \\mathbf{s} = ${fmt(evaluation.dotProduct, 4)},\\quad \\beta = \\arccos(\\mathbf{n}\\cdot\\mathbf{s}) = ${evaluation.angleOfIncidenceDeg.toFixed(1)}^\\circ`}
            />

            <MathStep
              step={9}
              title="Final Solar Alignment"
              tex={`E = \\max(0, \\mathbf{n}\\cdot\\mathbf{s}) = ${fmt(evaluation.solarAlignment, 4)} \\;(${evaluation.alignmentPercent.toFixed(1)}\\%)`}
            />

            <MathStep
              step={10}
              title="Optimization Result"
              tex={
                lastOptimization
                  ? `(\\tau^*, \\alpha^*) \\approx (${lastOptimization.after.tiltDeg.toFixed(1)}^\\circ, ${lastOptimization.after.azimuthDeg.toFixed(1)}^\\circ) \\Rightarrow ${lastOptimization.after.alignmentPercent.toFixed(1)}\\%`
                  : `\\text{Best terrain sample: } (${stats.bestPoint.x.toFixed(2)}, ${stats.bestPoint.y.toFixed(2)}) \\Rightarrow ${stats.peakAlignmentPercent.toFixed(1)}\\%`
              }
            />
          </div>
        )}

        {activeTab === 'optimal' && (
          <div className="flex flex-col gap-4">
            {/* Export & Presentation Actions */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8CD8F5]">
                Export & Presentation
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#081A21] hover:bg-[#8CD8F5]/15 border border-[#8CD8F5]/25 py-2 px-3 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#8CD8F5]" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onCapturePng}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#081A21] hover:bg-[#F2BE68]/15 border border-[#F2BE68]/25 py-2 px-3 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#F2BE68]" />
                  <span>Save PNG</span>
                </button>
              </div>
              <button
                type="button"
                onClick={copyFormula}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#F5F1E8]/8 hover:bg-[#F5F1E8]/15 border border-[#F5F1E8]/15 py-2 px-3 text-xs cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied Formula!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Equation z = f(x, y)</span>
                  </>
                )}
              </button>
            </div>

            {/* Save / Reload Configurations */}
            <div className="pt-3 border-t border-[#F5F1E8]/10 flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F2BE68]">
                Save & Reload Workspace
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={configName}
                  onChange={(e) => setConfigName(e.target.value)}
                  placeholder="Snapshot name..."
                  className="flex-1 rounded-xl bg-[#081A21] border border-[#F5F1E8]/15 px-3 py-1.5 text-xs focus:outline-none focus:border-[#F2BE68]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveWorkspace(configName.trim() || `${terrain.name} Snapshot`)
                    setConfigName('')
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F2BE68] text-[#171B1B] font-semibold text-xs px-3 py-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>

              {savedConfigs.length === 0 ? (
                <p className="text-[11px] text-[#D3C3AA]/60">
                  No saved configurations yet. Snapshots persist in localStorage.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5 mt-1">
                  {savedConfigs.map((cfg) => (
                    <div
                      key={cfg.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#081A21]/75 border border-[#F5F1E8]/10 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onLoadWorkspace(cfg)}
                        className="text-left flex-1 cursor-pointer hover:text-[#8CD8F5]"
                      >
                        <div className="text-xs font-medium">{cfg.name}</div>
                        <div className="text-[10px] font-mono-tech text-[#D3C3AA]/65 truncate">
                          {cfg.terrain.formula}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWorkspace(cfg.id)}
                        className="text-red-300/70 hover:text-red-300 cursor-pointer"
                        aria-label={`Delete ${cfg.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const RightTabBtn: React.FC<{
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-medium transition-colors cursor-pointer border-b-2 ${
      active
        ? 'border-[#F2BE68] text-[#F5F1E8] bg-[#F2BE68]/10'
        : 'border-transparent text-[#D3C3AA]/70 hover:text-[#F5F1E8]'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
)

const Row: React.FC<{
  label: string
  value: string
  accent?: 'cyan' | 'gold'
}> = ({ label, value, accent }) => (
  <div className="flex items-center justify-between py-2 gap-2">
    <span className="text-[#D3C3AA]/80">{label}</span>
    <span
      className={`font-mono-tech font-medium text-right ${
        accent === 'cyan'
          ? 'text-[#8CD8F5]'
          : accent === 'gold'
          ? 'text-[#F2BE68]'
          : 'text-[#F5F1E8]'
      }`}
    >
      {value}
    </span>
  </div>
)

const MathStep: React.FC<{
  step: number
  title: string
  tex: string
  subTex?: string
}> = ({ step, title, tex, subTex }) => (
  <div className="rounded-xl bg-[#081A21]/75 border border-[#F5F1E8]/10 p-3">
    <div className="flex items-center gap-2 mb-1.5">
      <span className="text-[10px] font-mono-tech px-1.5 py-0.5 rounded bg-[#8CD8F5]/15 text-[#8CD8F5]">
        {step < 10 ? `0${step}` : step}
      </span>
      <span className="text-[11px] font-semibold text-[#E8DFCF]">{title}</span>
    </div>
    <div className="overflow-x-auto text-xs">
      <KatexMath math={tex} block />
      {subTex && <KatexMath math={subTex} block />}
    </div>
  </div>
)
