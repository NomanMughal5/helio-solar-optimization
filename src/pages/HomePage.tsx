import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowDown, ArrowRight, Compass, Sparkles, Sun, Zap } from 'lucide-react'
import { HelioLogo } from '../components/shared/HelioLogo'
import { SolarAnalysisChamber } from '../components/simulation/SolarAnalysisChamber'
import { EducationalSections } from '../components/home/EducationalSections'
import type { AnalysisMode, TerrainConfig } from '../types/simulation'
import type { FullDayAnalysisResult } from '../engine/optimizer'

gsap.registerPlugin(ScrollTrigger)

export const HomePage: React.FC = () => {
  const [chamberSummary, setChamberSummary] = useState<{
    terrain: TerrainConfig | null
    analysisMode: AnalysisMode
    fullDayResult: FullDayAnalysisResult | null
  }>({
    terrain: null,
    analysisMode: 'single',
    fullDayResult: null,
  })

  const [scrolledPastHero, setScrolledPastHero] = useState(false)

  const heroSectionRef = useRef<HTMLElement>(null)
  const heroBgRef = useRef<HTMLDivElement>(null)
  const heroContentRef = useRef<HTMLDivElement>(null)
  const simSectionRef = useRef<HTMLElement>(null)
  const optimizerWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => {
      setScrolledPastHero(window.scrollY > window.innerHeight * 0.65)
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      return () => window.removeEventListener('scroll', onScroll)
    }

    const ctx = gsap.context(() => {
      // Gentle, seamless normal-scroll parallax inside hero (no empty gap, no sticky stall)
      if (heroSectionRef.current && heroBgRef.current) {
        gsap.to(heroBgRef.current, {
          yPercent: 12,
          ease: 'none',
          scrollTrigger: {
            trigger: heroSectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        })
      }

      if (heroSectionRef.current && heroContentRef.current) {
        gsap.to(heroContentRef.current, {
          y: -28,
          opacity: 0.25,
          ease: 'none',
          scrollTrigger: {
            trigger: heroSectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        })
      }

      // Smooth fade-up entrance for the optimizer chamber on normal scroll
      if (simSectionRef.current && optimizerWrapRef.current) {
        gsap.fromTo(
          optimizerWrapRef.current,
          { y: 28, opacity: 0.4 },
          {
            y: 0,
            opacity: 1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: simSectionRef.current,
              start: 'top 90%',
              end: 'top 40%',
              scrub: true,
            },
          }
        )
      }
    })

    return () => {
      window.removeEventListener('scroll', onScroll)
      ctx.revert()
    }
  }, [])

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="min-h-screen bg-[#171B1B] text-[#F5F1E8]">
      {/* Fixed Minimal Top Navigation Bar */}
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
          scrolledPastHero
            ? 'bg-[#191612]/88 backdrop-blur-md border-b border-[#F5F1E8]/15 shadow-lg'
            : ''
        }`}
        style={
          scrolledPastHero
            ? undefined
            : {
                background:
                  'linear-gradient(to bottom, rgba(16, 14, 11, 0.72) 0%, rgba(16, 14, 11, 0.34) 65%, transparent 100%)',
              }
        }
      >
        <div className="max-w-[1460px] mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3.5 text-left cursor-pointer"
          >
            <HelioLogo theme="dark" />
            <span className="hidden sm:block h-6 w-px bg-[#F5F1E8]/25" />
            <span className="hidden sm:block text-[11px] leading-tight font-medium text-[#E8DFCF]/85 max-w-[175px]">
              A Calculus-Based Solar Optimization Project
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-8 text-sm font-medium text-[#F5F1E8]/90">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-[#F2BE68] transition-colors cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('simulation')}
              className="hover:text-[#F2BE68] transition-colors cursor-pointer"
            >
              Simulation
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('math-model')}
              className="hover:text-[#F2BE68] transition-colors cursor-pointer"
            >
              Math Model
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('results-summary')}
              className="hover:text-[#F2BE68] transition-colors cursor-pointer"
            >
              Results
            </button>
          </nav>

          <Link
            to="/simulation"
            className="inline-flex items-center gap-2 rounded-full bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] text-xs sm:text-sm font-bold px-5 py-2.5 transition-all shadow-lg cursor-pointer"
          >
            <span>Try Simulation</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* =========================================================
          1. FULL-SCREEN HERO (Normal Smooth Scroll, Seamless Bottom Blend)
         ========================================================= */}
      <section
        id="hero"
        ref={heroSectionRef}
        className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between bg-[#E2D6C1]"
      >
        {/* Oversized Parallax Background Container (-top/bottom 10% prevents any edge gaps) */}
        <div
          ref={heroBgRef}
          className="absolute -inset-x-0 -top-[10%] -bottom-[12%] will-change-transform pointer-events-none"
        >
          <img
            src="/images/hero-solar-house.jpg"
            alt="Modern solar-powered house in warm golden-hour sunlight"
            className="w-full h-full object-cover object-center"
          />
          {/* Left-side warm dark scrim for guaranteed readability while keeping house & panels glowing */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(102deg, rgba(16, 14, 11, 0.82) 0%, rgba(18, 15, 11, 0.56) 42%, rgba(18, 15, 11, 0.14) 72%, transparent 100%)',
            }}
          />
        </div>

        {/* Seamless atmospheric transition gradient at bottom edge matching #simulation top color (#E2D6C1) */}
        <div
          className="absolute inset-x-0 bottom-0 h-52 pointer-events-none z-10"
          style={{
            background:
              'linear-gradient(to bottom, rgba(226, 214, 193, 0) 0%, rgba(226, 214, 193, 0.55) 55%, #E2D6C1 100%)',
          }}
        />

        {/* Spacer for fixed header */}
        <div className="h-20 shrink-0" />

        {/* Hero Content Grid (No Mobile App Mockup) */}
        <div
          ref={heroContentRef}
          className="relative z-20 max-w-[1460px] w-full mx-auto px-5 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 will-change-transform"
        >
          {/* Upper-Left Bold Editorial Display Layout (Reference 2 style) */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#191612]/75 backdrop-blur-md border border-[#F2BE68]/35 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F2BE68] mb-5 shadow-md">
              <Sun className="w-3.5 h-3.5 text-[#F2BE68]" />
              <span>Multivariable Calculus Solar Engine</span>
            </div>

            <h1 className="text-4xl sm:text-6xl xl:text-[68px] font-extrabold tracking-tight text-[#FAF6EE] leading-[1.04] uppercase drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
              <span className="inline-flex flex-wrap items-center gap-3">
                <span>OPTIMIZE</span>
                <span className="inline-flex items-center w-14 sm:w-16 h-8 sm:h-9 rounded-full bg-[#24201A]/90 border border-[#F2BE68]/45 p-1 shadow-md align-middle">
                  <span className="ml-auto w-6 sm:w-7 h-6 sm:h-7 rounded-full bg-[#F2BE68] flex items-center justify-center shadow">
                    <Sun className="w-3.5 h-3.5 text-[#171B1B]" />
                  </span>
                </span>
                <span>SOLAR</span>
              </span>
              <br />
              <span>ANGLES WITH</span>
              <br />
              <span className="inline-flex flex-wrap items-center gap-3">
                <span>CALCULUS</span>
                <span className="inline-flex items-center gap-1 px-3.5 h-8 sm:h-9 rounded-full bg-[#24201A]/90 border border-[#F5F1E8]/25 text-[#F2BE68] text-sm sm:text-base font-bold shadow-md align-middle">
                  <span>→→→</span>
                </span>
              </span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[#EDE6D8] font-medium max-w-xl leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
              An interactive 3D terrain model using sun vectors, surface gradients, and
              directional derivatives to maximize solar panel energy capture.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => scrollToSection('simulation')}
                className="inline-flex items-center gap-2 rounded-full bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-sm px-6 py-3.5 shadow-xl transition-all cursor-pointer"
              >
                <span>Open 3D Optimizer</span>
                <ArrowDown className="w-4 h-4" />
              </button>
              <Link
                to="/simulation"
                className="inline-flex items-center gap-2 rounded-full bg-[#1C1915]/80 hover:bg-[#1C1915] backdrop-blur-md border border-[#F5F1E8]/25 text-[#F5F1E8] font-semibold text-sm px-6 py-3.5 shadow-lg transition-all"
              >
                <span>Full Workspace</span>
                <ArrowRight className="w-4 h-4 text-[#F2BE68]" />
              </Link>
            </div>
          </div>

          {/* Right Side Floating Rooftop Callout Tags */}
          <div className="hidden lg:block lg:col-span-5 relative h-[380px] pointer-events-none">
            <div className="absolute top-6 right-8 flex flex-col items-start">
              <div className="rounded-xl bg-[#191612]/80 backdrop-blur-md border border-[#F5F1E8]/20 px-3.5 py-2 shadow-xl flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-[#F2BE68]" />
                <span className="text-xs font-semibold text-[#F5F1E8]">
                  Live Alignment Model
                </span>
              </div>
              <div className="ml-6 h-10 w-px bg-[#F5F1E8]/70" />
              <div className="ml-[21px] w-2 h-2 rounded-full bg-[#F2BE68] ring-4 ring-[#F2BE68]/30" />
            </div>

            <div className="absolute top-28 left-2 flex flex-col items-end">
              <div className="rounded-xl bg-[#191612]/80 backdrop-blur-md border border-[#8CD8F5]/30 px-3.5 py-2 shadow-xl flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-[#8CD8F5]" />
                <span className="text-xs font-semibold text-[#F5F1E8] font-mono-tech">
                  ∇f = ⟨fx, fy⟩
                </span>
              </div>
              <div className="mr-5 h-9 w-px bg-[#F5F1E8]/70" />
              <div className="mr-[17px] w-2 h-2 rounded-full bg-[#8CD8F5] ring-4 ring-[#8CD8F5]/30" />
            </div>

            <div className="absolute bottom-8 right-12 flex items-center gap-2.5">
              <div className="w-2 h-2 rounded-full bg-[#F2BE68] ring-4 ring-[#F2BE68]/30" />
              <div className="w-8 h-px bg-[#F5F1E8]/70" />
              <div className="rounded-xl bg-[#191612]/80 backdrop-blur-md border border-[#F2BE68]/30 px-3.5 py-2 shadow-xl flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#F2BE68]" />
                <span className="text-xs font-semibold text-[#F5F1E8]">
                  Optimal Panel Angle τ*
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Normal Scroll Down Pill at Bottom of Hero */}
        <div className="relative z-20 pb-7 flex items-center justify-center">
          <button
            type="button"
            onClick={() => scrollToSection('simulation')}
            className="inline-flex items-center gap-2 rounded-full bg-[#1C1915]/85 hover:bg-[#171B1B] backdrop-blur-md border border-[#F5F1E8]/25 text-[#F5F1E8] text-xs font-medium px-6 py-2.5 shadow-xl transition-all cursor-pointer"
          >
            <span>Scroll Down</span>
            <ArrowDown className="w-3.5 h-3.5 text-[#F2BE68]" />
          </button>
        </div>
      </section>

      {/* =========================================================
          2. INTERACTIVE SOLAR TERRAIN ANALYSIS CHAMBER (Seamless #E2D6C1 Top)
         ========================================================= */}
      <section
        id="simulation"
        ref={simSectionRef}
        className="relative z-20 pt-10 pb-20 overflow-hidden bg-[#E2D6C1]"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, #E2D6C1 0%, #D9CAB0 45%, #302A22 86%, #171B1B 100%)',
          }}
        />

        <div ref={optimizerWrapRef} className="relative z-10 will-change-transform">
          <SolarAnalysisChamber onStateChange={setChamberSummary} />
        </div>
      </section>

      {/* =========================================================
          3. RESULTS SUMMARY STRIP
         ========================================================= */}
      <section
        id="results-summary"
        className="border-t border-[#F5F1E8]/10 bg-[#14191A] py-14 px-6 lg:px-10"
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F2BE68] mb-2">
              {chamberSummary.analysisMode === 'full-day'
                ? 'Full-Day Optimization Active'
                : 'Real-Time Calculus Evaluation'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F5F1E8]">
              {chamberSummary.terrain?.name ?? 'Terrain A (Hillside)'} — Full Mathematical Workspace
            </h2>
            <p className="text-sm text-[#D3C3AA]/80 mt-2 max-w-2xl">
              Open the dedicated simulation workspace to inspect the 10-step KaTeX calculus
              derivation, export CSV/PNG reports, and plot alignment curves across tilt, azimuth,
              and elevation.
            </p>
          </div>
          <Link
            to="/simulation"
            className="inline-flex items-center gap-2 rounded-full bg-[#F2BE68] hover:bg-[#f6ca82] text-[#171B1B] font-bold text-sm px-7 py-3.5 shrink-0 transition-colors shadow-lg shadow-[#F2BE68]/15"
          >
            <span>Open Full Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* =========================================================
          4. EDUCATIONAL SECTIONS
         ========================================================= */}
      <EducationalSections />
    </div>
  )
}
