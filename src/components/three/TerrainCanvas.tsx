import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { CompiledSurface } from '../../engine/calculus'
import type {
  AnalysisMode,
  CameraPreset,
  PanelState,
  PointCalculusResult,
  ScientificOverlays,
  SunState,
  TerrainAggregateStats,
  TerrainConfig,
} from '../../types/simulation'
import { SunModel3D } from './SunModel3D'
import { TerrainMesh3D } from './TerrainMesh3D'
import { SolarPanel3D } from './SolarPanel3D'

export interface TerrainCanvasHandle {
  capturePng: () => string | null
  setCameraPreset: (preset: CameraPreset) => void
}

interface TerrainCanvasProps {
  surface: CompiledSurface
  config: TerrainConfig
  sun: SunState
  panel: PanelState
  evaluation: PointCalculusResult
  stats: TerrainAggregateStats
  overlays: ScientificOverlays
  analysisMode?: AnalysisMode
  dailyPath?: { azimuthDeg: number; elevationDeg: number; hourLabel: string }[]
  highlightSpot?: { x: number; y: number; z: number; alignment: number; label?: string } | null
  interactionMode?: 'orbit' | 'move-panel'
  onSelectPoint?: (x: number, y: number) => void
  compact?: boolean
  cameraTrigger?: { preset: CameraPreset; seq: number } | null
  className?: string
}

interface CameraControllerProps {
  presetTrigger: { preset: CameraPreset; seq: number } | null
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  span: number
}

const CameraController: React.FC<CameraControllerProps> = ({
  presetTrigger,
  controlsRef,
  span,
}) => {
  const { camera } = useThree()
  const targetCamPos = useRef<THREE.Vector3 | null>(null)
  const targetLookAt = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.5, 0))

  useEffect(() => {
    if (!presetTrigger) return
    const dist = Math.max(9.5, span * 1.15)
    if (presetTrigger.preset === 'top') {
      targetCamPos.current = new THREE.Vector3(0.01, dist * 1.25, 0.01)
      targetLookAt.current.set(0, 0, 0)
    } else if (presetTrigger.preset === 'side') {
      targetCamPos.current = new THREE.Vector3(dist * 1.2, dist * 0.28, 0.01)
      targetLookAt.current.set(0, 0.7, 0)
    } else {
      // perspective or reset — frontal perspective matching reference enclosure
      targetCamPos.current = new THREE.Vector3(1.8, dist * 0.48, dist * 1.12)
      targetLookAt.current.set(0, 0.85, 0)
    }
  }, [presetTrigger, span])

  useFrame((_state, delta) => {
    if (!targetCamPos.current) return
    const alpha = Math.min(1, delta * 6.5)
    camera.position.lerp(targetCamPos.current, alpha)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(targetLookAt.current, alpha)
      controlsRef.current.update()
    }
    if (camera.position.distanceTo(targetCamPos.current) < 0.04) {
      targetCamPos.current = null
    }
  })

  return null
}

const SceneCaptureBridge: React.FC<{
  glRef: React.MutableRefObject<THREE.WebGLRenderer | null>
}> = ({ glRef }) => {
  const { gl } = useThree()
  useEffect(() => {
    glRef.current = gl
  }, [gl, glRef])
  return null
}

export const TerrainCanvas = forwardRef<TerrainCanvasHandle, TerrainCanvasProps>(
  (
    {
      surface,
      config,
      sun,
      panel,
      evaluation,
      stats,
      overlays,
      analysisMode = 'single',
      dailyPath = [],
      highlightSpot = null,
      interactionMode = 'orbit',
      onSelectPoint,
      compact = false,
      cameraTrigger = null,
      className = '',
    },
    ref
  ) => {
    const controlsRef = useRef<OrbitControlsImpl | null>(null)
    const glRef = useRef<THREE.WebGLRenderer | null>(null)
    const [draggingPanel, setDraggingPanel] = React.useState(false)
    const [internalTrigger, setInternalTrigger] = React.useState<{
      preset: CameraPreset
      seq: number
    } | null>(cameraTrigger)

    useEffect(() => {
      const stopDrag = () => setDraggingPanel(false)
      window.addEventListener('pointerup', stopDrag)
      return () => window.removeEventListener('pointerup', stopDrag)
    }, [])

    useEffect(() => {
      if (cameraTrigger) {
        setInternalTrigger(cameraTrigger)
      }
    }, [cameraTrigger])

    useImperativeHandle(ref, () => ({
      capturePng: () => {
        if (!glRef.current) return null
        return glRef.current.domElement.toDataURL('image/png')
      },
      setCameraPreset: (preset: CameraPreset) => {
        setInternalTrigger({ preset, seq: Date.now() })
      },
    }))

    const span = Math.max(config.xMax - config.xMin, config.yMax - config.yMin, 6)
    const orbitalRadius = span * 0.72

    return (
      <div
        className={`relative w-full h-full overflow-hidden ${className}`}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(12, 42, 54, 0.86) 0%, rgba(8, 22, 28, 0.96) 58%, rgba(16, 20, 21, 1) 100%)',
        }}
      >
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [1.8, 5.4, 12.6], fov: 42, near: 0.1, far: 160 }}
          gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true }}
        >
          <SceneCaptureBridge glRef={glRef} />
          <fog attach="fog" args={['#081A21', 22, 58]} />

          <ambientLight intensity={0.42} color="#CBEBFB" />
          <hemisphereLight args={['#8CD8F5', '#081A21', 0.45]} />

          <SunModel3D
            sun={sun}
            orbitalRadius={orbitalRadius}
            targetPoint={{
              x: evaluation.x,
              y: evaluation.y,
              z: evaluation.scaledZ,
            }}
            showTrajectory={sun.showTrajectory}
            showVector={overlays.sunDirectionVector && sun.showVector}
            analysisMode={analysisMode}
            dailyPath={dailyPath}
          />

          <TerrainMesh3D
            surface={surface}
            config={config}
            sun={sun}
            panel={panel}
            evaluation={evaluation}
            stats={stats}
            overlays={overlays}
            highlightSpot={highlightSpot}
            interactionMode={interactionMode}
            isDraggingPanel={draggingPanel}
            onSelectPoint={onSelectPoint}
            compactLabels={compact}
          />

          <SolarPanel3D
            evaluation={evaluation}
            visible={panel.visible}
            showNormalVector={panel.showNormalVector}
            showSunVector={panel.showSunVector}
            showIncidenceAngle={panel.showIncidenceAngle}
            overlays={overlays}
            compact={compact}
            onStartPanelDrag={() => setDraggingPanel(true)}
          />

          <OrbitControls
            ref={controlsRef}
            enabled={interactionMode === 'orbit' && !draggingPanel}
            enableDamping
            dampingFactor={0.06}
            rotateSpeed={0.75}
            zoomSpeed={0.85}
            panSpeed={0.75}
            minDistance={3.5}
            maxDistance={38}
            maxPolarAngle={Math.PI * 0.495}
          />

          <CameraController
            presetTrigger={internalTrigger}
            controlsRef={controlsRef}
            span={span}
          />
        </Canvas>
      </div>
    )
  }
)

TerrainCanvas.displayName = 'TerrainCanvas'
