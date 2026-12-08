import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { KatexMath } from '../shared/KatexMath'

const CALCULUS_CONCEPTS = [
  {
    title: 'Multivariable Functions',
    symbol: 'z = f(x, y)',
    description:
      'Terrain elevation across East–West (x) and North–South (y) coordinates forms a continuous two-variable surface.',
  },
  {
    title: 'Partial Derivatives',
    symbol: 'f_x = \\frac{\\partial f}{\\partial x},\\; f_y = \\frac{\\partial f}{\\partial y}',
    description:
      'Measure the instantaneous terrain slope along each coordinate axis independently while holding the other fixed.',
  },
  {
    title: 'Terrain Gradients',
    symbol: '\\nabla f(x,y) = \\langle f_x, f_y \\rangle',
    description:
      'Points directly in the direction of steepest terrain ascent, establishing the local slope baseline under a solar array.',
  },
  {
    title: 'Directional Derivatives',
    symbol: 'D_{\\mathbf{u}} g = g_x \\sin\\theta + g_y \\cos\\theta',
    description:
      'Quantifies how rapidly the tilted panel elevation changes along the sun’s horizontal azimuth direction u.',
  },
  {
    title: 'Vector Mathematics',
    symbol: 'E = \\max(0,\\, \\mathbf{n} \\cdot \\mathbf{s})',
    description:
      'The dot product between unit panel normal n and unit sun vector s directly yields cosine alignment cos(β).',
  },
  {
    title: 'Maxima & Minima',
    symbol: '\\max_{(x,y,\\tau,\\alpha)} \\mathbf{n}(x,y,\\tau,\\alpha)\\cdot\\mathbf{s}(\\theta,\\phi)',
    description:
      'Numerical search across feasible panel tilts, azimuths, and terrain coordinates locates optimal geometric energy capture.',
  },
]

const PIPELINE_STEPS = [
  { label: 'Surface Function', math: 'z = f(x, y)' },
  { label: 'Partial Derivatives', math: 'f_x, f_y' },
  { label: 'Gradient', math: '\\nabla f' },
  { label: 'Normal Vector', math: '\\mathbf{n}' },
  { label: 'Sunlight Alignment', math: '\\mathbf{n} \\cdot \\mathbf{s}' },
  { label: 'Optimization', math: '(\\tau^*, \\alpha^*)' },
]

export const EducationalSections: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0)

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    const id = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % PIPELINE_STEPS.length)
    }, 1800)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="relative bg-[#171B1B] text-[#F5F1E8]">
      {/* Subtle warm radial transition divider */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E8DFCF]/20 to-transparent" />

      {/* Section: The Mathematics Behind Solar Energy */}
      <section id="math-model" className="max-w-7xl mx-auto px-6 lg:px-10 py-24 lg:py-28">
        <div className="max-w-3xl mb-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#F2BE68] mb-3">
            Mathematical Foundation
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#F5F1E8] leading-[1.12]">
            The Mathematics Behind Solar Energy
          </h2>
          <p className="mt-4 text-base sm:text-lg text-[#D3C3AA]/85 leading-relaxed">
            Every photovoltaic panel interacts with three-dimensional terrain geometry and solar
            incidence vectors. Six core concepts from Multivariable Calculus power HELIO’s engine.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CALCULUS_CONCEPTS.map((item) => (
            <div
              key={item.title}
              className="helio-glass rounded-2xl p-6 flex flex-col justify-between gap-4 hover:border-[#8CD8F5]/30 transition-colors"
            >
              <div>
                <h3 className="text-lg font-semibold text-[#F5F1E8] mb-3">{item.title}</h3>
                <div className="rounded-xl bg-[#081A21]/80 border border-[#8CD8F5]/15 px-3.5 py-3 mb-4 overflow-x-auto">
                  <KatexMath math={item.symbol} className="text-[#8CD8F5] text-sm" />
                </div>
              </div>
              <p className="text-sm text-[#D3C3AA]/80 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section: From Mathematics to Solar Optimization */}
      <section
        id="how-it-works"
        className="border-t border-[#F5F1E8]/10 bg-gradient-to-b from-[#081A21]/55 to-[#171B1B]"
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-24">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8CD8F5] mb-3">
              Computational Pipeline
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F1E8]">
              From Mathematics to Solar Optimization
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 lg:gap-4 items-stretch">
            {PIPELINE_STEPS.map((step, idx) => {
              const isActive = idx === activeStep
              return (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`relative rounded-2xl p-4 text-left transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-[#081A21] border-[#F2BE68]/60 shadow-lg shadow-[#F2BE68]/10 -translate-y-0.5'
                      : 'bg-[#171B1B]/75 border-[#F5F1E8]/10 hover:border-[#8CD8F5]/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className={`text-[10px] font-mono-tech px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-[#F2BE68]/20 text-[#F2BE68]'
                          : 'bg-[#F5F1E8]/5 text-[#D3C3AA]/70'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    {idx < PIPELINE_STEPS.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-[#8CD8F5]/50 hidden lg:block" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#F5F1E8] mb-2">{step.label}</p>
                  <div className="text-xs text-[#8CD8F5]">
                    <KatexMath math={step.math} />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="border-t border-[#F5F1E8]/10 bg-gradient-to-b from-[#171B1B] via-[#0B1E25] to-[#081A21]">
        <div className="max-w-5xl mx-auto px-6 py-24 lg:py-32 text-center flex flex-col items-center">
          <span className="inline-block text-xs font-semibold uppercase tracking-[0.24em] text-[#F2BE68] mb-5">
            Ready to Explore
          </span>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#F5F1E8] max-w-3xl leading-[1.1]">
            Turn Mathematical Functions Into Real-World Solutions.
          </h2>
          <p className="mt-5 text-base sm:text-lg text-[#D3C3AA]/85 max-w-2xl">
            Enter custom multivariable equations, inspect symbolic gradients and normal vectors,
            and compute optimal solar alignment in real time.
          </p>
          <Link
            to="/simulation"
            className="mt-9 inline-flex items-center gap-2.5 rounded-full bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-sm px-8 py-4 transition-all shadow-xl shadow-[#F2BE68]/20"
          >
            <span>Launch Simulation</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#F5F1E8]/10 bg-[#081A21] py-8 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#D3C3AA]/70">
          <span>HELIO — A Calculus-Based Solar Optimization Project</span>
          <span>Multivariable Calculus • Geometric Solar Alignment Model (n · s)</span>
        </div>
      </footer>
    </div>
  )
}
