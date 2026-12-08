import React, { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts'
import { ChevronDown, ChevronUp, LineChart as ChartIcon, Sigma, ListOrdered } from 'lucide-react'
import { type CompiledSurface, generateAnalysisSeries } from '../../engine/calculus'
import type {
  OptimizationResult,
  PanelState,
  PointCalculusResult,
  SunState,
  TerrainConfig,
} from '../../types/simulation'
import { KatexMath } from '../shared/KatexMath'

type BottomTab = 'graphs' | 'formula' | 'steps'

interface BottomAnalysisPanelProps {
  isOpen: boolean
  onToggle: () => void
  compiledSurface: CompiledSurface
  terrain: TerrainConfig
  sun: SunState
  panel: PanelState
  evaluation: PointCalculusResult
  lastOptimization: OptimizationResult | null
}

export const BottomAnalysisPanel: React.FC<BottomAnalysisPanelProps> = ({
  isOpen,
  onToggle,
  compiledSurface,
  terrain,
  sun,
  panel,
  evaluation,
  lastOptimization,
}) => {
  const [activeTab, setActiveTab] = useState<BottomTab>('graphs')

  const series = useMemo(
    () => generateAnalysisSeries(compiledSurface, terrain, sun, panel),
    [compiledSurface, terrain, sun, panel]
  )

  const beforeAfterData = useMemo(() => {
    if (lastOptimization) {
      return [
        {
          label: 'Before Opt.',
          alignment: Number(lastOptimization.before.alignmentPercent.toFixed(1)),
          fill: '#8CD8F5',
        },
        {
          label: 'After Opt.',
          alignment: Number(lastOptimization.after.alignmentPercent.toFixed(1)),
          fill: '#F2BE68',
        },
      ]
    }
    return [
      {
        label: 'Current',
        alignment: Number(evaluation.alignmentPercent.toFixed(1)),
        fill: '#8CD8F5',
      },
      {
        label: 'Target (100%)',
        alignment: 100,
        fill: 'rgba(242, 190, 104, 0.35)',
      },
    ]
  }, [lastOptimization, evaluation.alignmentPercent])

  return (
    <div className="helio-glass rounded-2xl overflow-hidden text-[#F5F1E8] transition-all">
      {/* Header Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#081A21]/75 border-b border-[#F5F1E8]/10">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggle}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#E8DFCF] hover:text-[#F2BE68] transition-colors cursor-pointer"
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            <span>Mathematical Analysis & Curves</span>
          </button>

          {isOpen && (
            <div className="hidden sm:flex items-center gap-1 bg-[#171B1B]/70 rounded-lg p-0.5 border border-[#F5F1E8]/10">
              <SubTab
                active={activeTab === 'graphs'}
                onClick={() => setActiveTab('graphs')}
                icon={<ChartIcon className="w-3 h-3" />}
                label="6 Live Graphs"
              />
              <SubTab
                active={activeTab === 'formula'}
                onClick={() => setActiveTab('formula')}
                icon={<Sigma className="w-3 h-3" />}
                label="Formula Breakdown"
              />
              <SubTab
                active={activeTab === 'steps'}
                onClick={() => setActiveTab('steps')}
                icon={<ListOrdered className="w-3 h-3" />}
                label="Calculation Steps"
              />
            </div>
          )}
        </div>

        <span className="text-[11px] font-mono-tech text-[#8CD8F5]/80">
          {isOpen ? 'Click to collapse' : 'Expand graphs & symbolic breakdown'}
        </span>
      </div>

      {/* Expandable Content */}
      {isOpen && (
        <div className="p-4 max-h-[340px] overflow-y-auto helio-scroll">
          {activeTab === 'graphs' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* 1. Alignment vs Panel Tilt */}
              <ChartCard title="Solar Alignment vs. Panel Tilt (τ)">
                <ResponsiveContainer width="100%" height={155}>
                  <LineChart data={series.alignmentVsTilt}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="tilt"
                      stroke="#D3C3AA"
                      tick={{ fontSize: 10 }}
                      unit="°"
                    />
                    <YAxis domain={[0, 100]} stroke="#D3C3AA" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="alignment"
                      stroke="#8CD8F5"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 2. Alignment vs Sun Elevation */}
              <ChartCard title="Solar Alignment vs. Sun Elevation (φ)">
                <ResponsiveContainer width="100%" height={155}>
                  <LineChart data={series.alignmentVsElevation}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="elevation"
                      stroke="#D3C3AA"
                      tick={{ fontSize: 10 }}
                      unit="°"
                    />
                    <YAxis domain={[0, 100]} stroke="#D3C3AA" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="alignment"
                      stroke="#F2BE68"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 3. Alignment vs Panel Azimuth */}
              <ChartCard title="Solar Alignment vs. Panel Azimuth (α)">
                <ResponsiveContainer width="100%" height={155}>
                  <LineChart data={series.alignmentVsAzimuth}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="azimuth"
                      stroke="#D3C3AA"
                      tick={{ fontSize: 10 }}
                      unit="°"
                    />
                    <YAxis domain={[0, 100]} stroke="#D3C3AA" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="alignment"
                      stroke="#8CD8F5"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 4. Alignment Across Terrain */}
              <ChartCard title={`Solar Alignment Across X (y = ${panel.y.toFixed(1)})`}>
                <ResponsiveContainer width="100%" height={155}>
                  <AreaChart data={series.alignmentAcrossTerrain}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis dataKey="x" stroke="#D3C3AA" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} stroke="#D3C3AA" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area
                      type="monotone"
                      dataKey="alignment"
                      stroke="#F2BE68"
                      fill="rgba(242,190,104,0.18)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 5. Terrain Elevation Cross-Section */}
              <ChartCard title={`Terrain Elevation Cross-Section (y = ${panel.y.toFixed(1)})`}>
                <ResponsiveContainer width="100%" height={155}>
                  <AreaChart data={series.alignmentAcrossTerrain}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis dataKey="x" stroke="#D3C3AA" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#D3C3AA" tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area
                      type="monotone"
                      dataKey="z"
                      stroke="#8CD8F5"
                      fill="rgba(140,216,245,0.16)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 6. Alignment Before vs After Optimization */}
              <ChartCard title="Alignment Before & After Optimization">
                <ResponsiveContainer width="100%" height={155}>
                  <BarChart data={beforeAfterData}>
                    <CartesianGrid stroke="rgba(245,241,232,0.07)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" stroke="#D3C3AA" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} stroke="#D3C3AA" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="alignment" radius={[6, 6, 0, 0]}>
                      {beforeAfterData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}

          {activeTab === 'formula' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-[#081A21]/80 border border-[#F5F1E8]/10 p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8CD8F5] font-semibold mb-2">
                  Surface Function
                </p>
                <KatexMath math={`f(x, y) = ${compiledSurface.formulaTex || terrain.formula}`} block />
              </div>
              <div className="rounded-xl bg-[#081A21]/80 border border-[#F5F1E8]/10 p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8CD8F5] font-semibold mb-2">
                  Symbolic Partial fx
                </p>
                <KatexMath math={`\\frac{\\partial f}{\\partial x} = ${compiledSurface.dfdxTex}`} block />
              </div>
              <div className="rounded-xl bg-[#081A21]/80 border border-[#F5F1E8]/10 p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8CD8F5] font-semibold mb-2">
                  Symbolic Partial fy
                </p>
                <KatexMath math={`\\frac{\\partial f}{\\partial y} = ${compiledSurface.dfdyTex}`} block />
              </div>
            </div>
          )}

          {activeTab === 'steps' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <StepTile
                num="01"
                title="Terrain Gradient"
                body={`∇f = (${evaluation.fx.toFixed(3)}, ${evaluation.fy.toFixed(3)})`}
              />
              <StepTile
                num="02"
                title="Panel Gradient"
                body={`g = (${evaluation.gx.toFixed(3)}, ${evaluation.gy.toFixed(3)})`}
              />
              <StepTile
                num="03"
                title="Normal · Sun"
                body={`n · s = ${evaluation.dotProduct.toFixed(4)}`}
              />
              <StepTile
                num="04"
                title="Incidence & Alignment"
                body={`β = ${evaluation.angleOfIncidenceDeg.toFixed(1)}° | E = ${evaluation.alignmentPercent.toFixed(1)}%`}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const tooltipStyle: React.CSSProperties = {
  backgroundColor: '#081A21',
  border: '1px solid rgba(140, 216, 245, 0.25)',
  borderRadius: '10px',
  fontSize: '11px',
  color: '#F5F1E8',
}

const ChartCard: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="rounded-xl bg-[#081A21]/65 border border-[#F5F1E8]/10 p-3 flex flex-col gap-2">
    <h4 className="text-[11px] font-semibold text-[#E8DFCF] tracking-wide">{title}</h4>
    {children}
  </div>
)

const SubTab: React.FC<{
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
      active ? 'bg-[#8CD8F5]/20 text-[#F5F1E8]' : 'text-[#D3C3AA]/75 hover:text-[#F5F1E8]'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
)

const StepTile: React.FC<{ num: string; title: string; body: string }> = ({
  num,
  title,
  body,
}) => (
  <div className="rounded-xl bg-[#081A21]/75 border border-[#F5F1E8]/10 p-3">
    <span className="text-[10px] font-mono-tech text-[#F2BE68]">STEP {num}</span>
    <div className="font-semibold text-[#F5F1E8] mt-0.5">{title}</div>
    <div className="font-mono-tech text-[#8CD8F5] mt-1">{body}</div>
  </div>
)
