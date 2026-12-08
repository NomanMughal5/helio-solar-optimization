import React, { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { type CompiledSurface, evaluateSurfacePoint } from '../../engine/calculus'
import { buildContourSegments } from '../../engine/contours'
import type {
  PanelState,
  PointCalculusResult,
  ScientificOverlays,
  SunState,
  TerrainAggregateStats,
  TerrainConfig,
} from '../../types/simulation'

interface TerrainMesh3DProps {
  surface: CompiledSurface
  config: TerrainConfig
  sun: SunState
  panel: PanelState
  evaluation: PointCalculusResult
  stats: TerrainAggregateStats
  overlays: ScientificOverlays
  highlightSpot?: { x: number; y: number; z: number; alignment: number; label?: string } | null
  interactionMode?: 'orbit' | 'move-panel'
  isDraggingPanel?: boolean
  onSelectPoint?: (x: number, y: number) => void
  compactLabels?: boolean
}

export const TerrainMesh3D: React.FC<TerrainMesh3DProps> = ({
  surface,
  config,
  sun,
  panel,
  evaluation,
  stats,
  overlays,
  highlightSpot = null,
  interactionMode = 'orbit',
  isDraggingPanel = false,
  onSelectPoint,
  compactLabels = false,
}) => {
  const geomRef = useRef<THREE.BufferGeometry>(null)
  const wireframeGeomRef = useRef<THREE.BufferGeometry>(null)
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null)
  const beaconRef = useRef<THREE.Mesh>(null)

  const res = Math.max(16, Math.min(96, Math.round(config.resolution)))
  const nx = res + 1
  const ny = res + 1

  // Precompute grid coordinates & target heights + heatmap vertex colors
  const terrainData = useMemo(() => {
    const gridX: number[] = []
    const gridY: number[] = []
    const targetZ = new Float32Array(nx * ny)
    const clampedZ = new Float32Array(nx * ny)
    const colors = new Float32Array(nx * ny * 3)
    const positions = new Float32Array(nx * ny * 3)
    const indices: number[] = []

    for (let ix = 0; ix < nx; ix++) {
      gridX.push(config.xMin + (ix / res) * (config.xMax - config.xMin))
    }
    for (let iy = 0; iy < ny; iy++) {
      gridY.push(config.yMin + (iy / res) * (config.yMax - config.yMin))
    }

    let minZ = Infinity
    let maxZ = -Infinity

    const lowColor = new THREE.Color('#0B2A35')
    const midColor = new THREE.Color('#53BCE6')
    const highColor = new THREE.Color('#F2BE68')
    const tmpColor = new THREE.Color()

    const useHeatmap =
      config.visualizationMode === 'heatmap' ||
      config.visualizationMode === 'combined' ||
      overlays.efficiencyHeatmap

    for (let iy = 0; iy < ny; iy++) {
      const y = gridY[iy]
      for (let ix = 0; ix < nx; ix++) {
        const x = gridX[ix]
        const idx = iy * nx + ix
        const zRaw = surface.evalZ(x, y)
        const zSafe = Number.isFinite(zRaw) ? THREE.MathUtils.clamp(zRaw, -14, 14) : 0
        targetZ[idx] = zSafe
        clampedZ[idx] = zSafe

        if (Number.isFinite(zRaw)) {
          if (zSafe < minZ) minZ = zSafe
          if (zSafe > maxZ) maxZ = zSafe
        }

        positions[idx * 3] = x
        positions[idx * 3 + 1] = zSafe
        positions[idx * 3 + 2] = -y

        if (useHeatmap) {
          const pt = evaluateSurfacePoint(surface, x, y, sun, panel.tiltDeg, panel.azimuthDeg)
          const t = pt.isValid ? pt.solarAlignment : 0
          if (t < 0.55) {
            tmpColor.copy(lowColor).lerp(midColor, t / 0.55)
          } else {
            tmpColor.copy(midColor).lerp(highColor, (t - 0.55) / 0.45)
          }
          colors[idx * 3] = tmpColor.r
          colors[idx * 3 + 1] = tmpColor.g
          colors[idx * 3 + 2] = tmpColor.b
        } else {
          // Elevation subtle tint
          colors[idx * 3] = 0.14
          colors[idx * 3 + 1] = 0.42
          colors[idx * 3 + 2] = 0.56
        }
      }
    }

    if (!Number.isFinite(minZ)) {
      minZ = -1
      maxZ = 1
    }

    for (let iy = 0; iy < ny - 1; iy++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = iy * nx + ix
        const b = a + 1
        const c = (iy + 1) * nx + ix
        const d = c + 1
        indices.push(a, b, c)
        indices.push(b, d, c)
      }
    }

    const contourPositions = buildContourSegments(
      gridX,
      gridY,
      clampedZ,
      nx,
      ny,
      config.contourInterval,
      minZ,
      maxZ
    )

    return {
      gridX,
      gridY,
      targetZ,
      positions,
      colors,
      indices,
      contourPositions,
      minZ,
      maxZ,
    }
  }, [
    surface,
    config.xMin,
    config.xMax,
    config.yMin,
    config.yMax,
    config.contourInterval,
    config.visualizationMode,
    res,
    nx,
    ny,
    sun,
    panel.tiltDeg,
    panel.azimuthDeg,
    overlays.efficiencyHeatmap,
  ])

  // Sync geometry topology & attributes when resolution/domain changes,
  // while smoothly morphing Y positions in useFrame for interpolated transitions
  const currentHeightsRef = useRef<Float32Array | null>(null)
  const prevResRef = useRef<number>(-1)

  useEffect(() => {
    const geom = geomRef.current
    const wireGeom = wireframeGeomRef.current
    if (!geom || !wireGeom) return

    const expectedCount = nx * ny
    if (prevResRef.current !== expectedCount || !currentHeightsRef.current) {
      currentHeightsRef.current = new Float32Array(terrainData.targetZ)
      const posAttr = new THREE.BufferAttribute(new Float32Array(terrainData.positions), 3)
      const colAttr = new THREE.BufferAttribute(new Float32Array(terrainData.colors), 3)
      geom.setAttribute('position', posAttr)
      geom.setAttribute('color', colAttr)
      geom.setIndex(terrainData.indices)
      geom.computeVertexNormals()

      wireGeom.setAttribute('position', posAttr)
      wireGeom.setIndex(terrainData.indices)
      prevResRef.current = expectedCount
    } else {
      const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
      const colAttr = geom.getAttribute('color') as THREE.BufferAttribute
      // Update X, Z immediately, keep current Y for smooth morph in useFrame
      for (let i = 0; i < expectedCount; i++) {
        posAttr.setX(i, terrainData.positions[i * 3])
        posAttr.setZ(i, terrainData.positions[i * 3 + 2])
        colAttr.setXYZ(
          i,
          terrainData.colors[i * 3],
          terrainData.colors[i * 3 + 1],
          terrainData.colors[i * 3 + 2]
        )
      }
      posAttr.needsUpdate = true
      colAttr.needsUpdate = true
    }
  }, [terrainData, nx, ny])

  useFrame((_state, delta) => {
    const geom = geomRef.current
    const heights = currentHeightsRef.current
    if (geom && heights && heights.length === terrainData.targetZ.length) {
      const posAttr = geom.getAttribute('position') as THREE.BufferAttribute | undefined
      if (posAttr) {
        const lerpAlpha = Math.min(1, delta * 9)
        let maxDiff = 0
        for (let i = 0; i < heights.length; i++) {
          const diff = terrainData.targetZ[i] - heights[i]
          if (Math.abs(diff) > 0.0008) {
            heights[i] += diff * lerpAlpha
            posAttr.setY(i, heights[i])
            if (Math.abs(diff) > maxDiff) maxDiff = Math.abs(diff)
          } else if (heights[i] !== terrainData.targetZ[i]) {
            heights[i] = terrainData.targetZ[i]
            posAttr.setY(i, heights[i])
          }
        }
        if (maxDiff > 0.0008) {
          posAttr.needsUpdate = true
          geom.computeVertexNormals()
        }
      }
    }

    if (beaconRef.current) {
      const s = 1 + Math.sin(performance.now() * 0.004) * 0.16
      beaconRef.current.scale.set(s, s, 1)
    }
  })

  // Contour line geometry
  const contourGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(terrainData.contourPositions, 3))
    return g
  }, [terrainData.contourPositions])

  // Gradient field arrows & sampled surface normals
  const vectorSamples = useMemo(() => {
    const gradSegments: number[] = []
    const normalSegments: number[] = []
    const steps = 8
    for (let iy = 1; iy < steps; iy++) {
      const y = config.yMin + (iy / steps) * (config.yMax - config.yMin)
      for (let ix = 1; ix < steps; ix++) {
        const x = config.xMin + (ix / steps) * (config.xMax - config.xMin)
        const pt = evaluateSurfacePoint(surface, x, y, sun, 0, 0)
        if (!pt.isValid) continue

        if (overlays.gradientArrows) {
          const mag = pt.gradientMagnitude
          if (mag > 0.02) {
            const len = Math.min(0.62, mag * 0.35)
            const dx = (pt.fx / mag) * len
            const dy = (pt.fy / mag) * len
            const zEnd = surface.evalZ(x + dx * 0.5, y + dy * 0.5)
            const yEnd = Number.isFinite(zEnd) ? zEnd : pt.scaledZ
            gradSegments.push(x, pt.scaledZ + 0.04, -y, x + dx, yEnd + 0.04, -(y + dy))
          }
        }

        if (overlays.normalVectors) {
          const nLen = 0.55
          normalSegments.push(
            x,
            pt.scaledZ + 0.02,
            -y,
            x + pt.normal.x * nLen,
            pt.scaledZ + 0.02 + pt.normal.z * nLen,
            -(y + pt.normal.y * nLen)
          )
        }
      }
    }
    const gGeom = new THREE.BufferGeometry()
    gGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gradSegments), 3))
    const nGeom = new THREE.BufferGeometry()
    nGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(normalSegments), 3))
    return { gGeom, nGeom }
  }, [surface, config.xMin, config.xMax, config.yMin, config.yMax, sun, overlays.gradientArrows, overlays.normalVectors])

  // Sampled elevation data pins (P1..P5) rising vertically like the HELIO reference CAD box
  const elevationPins = useMemo(() => {
    const coords: [number, number][] = [
      [-3.1, 1.4],
      [-1.5, -1.9],
      [0.2, 0.8],
      [2.1, 2.0],
      [3.2, -1.4],
    ]
    return coords
      .map(([mx, my], idx) => {
        const x = THREE.MathUtils.clamp(mx, config.xMin + 0.5, config.xMax - 0.5)
        const y = THREE.MathUtils.clamp(my, config.yMin + 0.5, config.yMax - 0.5)
        const z = surface.evalZ(x, y)
        if (!Number.isFinite(z)) return null
        const stemHeight = 1.4 + ((idx % 3) * 0.55)
        return {
          id: `P${idx + 1}`,
          x,
          y,
          z,
          tipY: z + stemHeight,
        }
      })
      .filter((p): p is { id: string; x: number; y: number; z: number; tipY: number } => p !== null)
  }, [surface, config.xMin, config.xMax, config.yMin, config.yMax])

  // Perspective grid enclosure bounds + back/side architectural grid walls
  const enclosure = useMemo(() => {
    const baseY = Math.min(-0.6, terrainData.minZ - 0.55)
    const topY = Math.max(4.4, terrainData.maxZ + 1.8)
    const x0 = config.xMin
    const x1 = config.xMax
    const z0 = -config.yMax // note math yMax -> Three -yMax
    const z1 = -config.yMin

    // Grid floor lines + back wall grid + side wall grid
    const gridPos: number[] = []
    const divisions = Math.max(4, Math.min(24, Math.round(config.gridDensity)))
    for (let i = 0; i <= divisions; i++) {
      const tx = i / divisions
      const x = x0 + tx * (x1 - x0)
      gridPos.push(x, baseY, z0, x, baseY, z1)
      // Back wall vertical lines
      gridPos.push(x, baseY, z0, x, topY, z0)

      const tz = i / divisions
      const z = z0 + tz * (z1 - z0)
      gridPos.push(x0, baseY, z, x1, baseY, z)
      // Left & right side wall vertical lines
      gridPos.push(x0, baseY, z, x0, topY, z)
      gridPos.push(x1, baseY, z, x1, topY, z)
    }

    // Horizontal lines on back & side walls
    const vDivs = 5
    for (let j = 1; j < vDivs; j++) {
      const yLevel = baseY + (j / vDivs) * (topY - baseY)
      gridPos.push(x0, yLevel, z0, x1, yLevel, z0)
      gridPos.push(x0, yLevel, z0, x0, yLevel, z1)
      gridPos.push(x1, yLevel, z0, x1, yLevel, z1)
    }

    // Glowing cyan base perimeter & subtle vertical corner posts + top frame
    const baseBorderPos: number[] = [
      x0, baseY + 0.01, z0, x1, baseY + 0.01, z0,
      x1, baseY + 0.01, z0, x1, baseY + 0.01, z1,
      x1, baseY + 0.01, z1, x0, baseY + 0.01, z1,
      x0, baseY + 0.01, z1, x0, baseY + 0.01, z0,
    ]

    const boxPos: number[] = [
      // 4 vertical corner posts
      x0, baseY, z0, x0, topY, z0,
      x1, baseY, z0, x1, topY, z0,
      x1, baseY, z1, x1, topY, z1,
      x0, baseY, z1, x0, topY, z1,
      // top rim
      x0, topY, z0, x1, topY, z0,
      x1, topY, z0, x1, topY, z1,
      x1, topY, z1, x0, topY, z1,
      x0, topY, z1, x0, topY, z0,
    ]

    const gridGeom = new THREE.BufferGeometry()
    gridGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gridPos), 3))
    const boxGeom = new THREE.BufferGeometry()
    boxGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boxPos), 3))
    const baseBorderGeom = new THREE.BufferGeometry()
    baseBorderGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(baseBorderPos), 3)
    )
    return { baseY, topY, x0, x1, z0, z1, gridGeom, boxGeom, baseBorderGeom }
  }, [config.xMin, config.xMax, config.yMin, config.yMax, config.gridDensity, terrainData.minZ, terrainData.maxZ])

  const showSurfaceMesh =
    config.visualizationMode !== 'contour' || config.surfaceOpacity > 0.05
  const showWireframeLines =
    config.showWireframe &&
    (config.visualizationMode === 'wireframe' ||
      config.visualizationMode === 'combined' ||
      config.visualizationMode === 'contour')
  const showContours =
    overlays.contourLines ||
    config.visualizationMode === 'contour' ||
    config.visualizationMode === 'wireframe' ||
    config.visualizationMode === 'combined'

  const useVertexHeatmap =
    config.visualizationMode === 'heatmap' ||
    config.visualizationMode === 'combined' ||
    overlays.efficiencyHeatmap

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY }
    if (interactionMode === 'move-panel' && onSelectPoint) {
      e.stopPropagation()
      const mathX = THREE.MathUtils.clamp(e.point.x, config.xMin, config.xMax)
      const mathY = THREE.MathUtils.clamp(-e.point.z, config.yMin, config.yMax)
      onSelectPoint(Number(mathX.toFixed(2)), Number(mathY.toFixed(2)))
    }
  }

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!onSelectPoint) return
    if ((interactionMode === 'move-panel' && e.buttons === 1) || isDraggingPanel) {
      e.stopPropagation()
      const mathX = THREE.MathUtils.clamp(e.point.x, config.xMin, config.xMax)
      const mathY = THREE.MathUtils.clamp(-e.point.z, config.yMin, config.yMax)
      onSelectPoint(Number(mathX.toFixed(2)), Number(mathY.toFixed(2)))
    }
  }

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!onSelectPoint || !pointerDownPos.current) return
    const dist = Math.hypot(
      e.clientX - pointerDownPos.current.x,
      e.clientY - pointerDownPos.current.y
    )
    pointerDownPos.current = null
    if (dist < 6 || interactionMode === 'move-panel') {
      e.stopPropagation()
      const mathX = THREE.MathUtils.clamp(e.point.x, config.xMin, config.xMax)
      const mathY = THREE.MathUtils.clamp(-e.point.z, config.yMin, config.yMax)
      onSelectPoint(Number(mathX.toFixed(2)), Number(mathY.toFixed(2)))
    }
  }

  const chamberW = enclosure.x1 - enclosure.x0
  const chamberH = enclosure.topY - enclosure.baseY
  const chamberD = enclosure.z1 - enclosure.z0
  const chamberMidX = (enclosure.x0 + enclosure.x1) / 2
  const chamberMidY = (enclosure.baseY + enclosure.topY) / 2
  const chamberMidZ = (enclosure.z0 + enclosure.z1) / 2

  // keep reference clean for optional callers
  void stats

  return (
    <group>
      {/* Interactive Surface Mesh */}
      <mesh
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        visible={showSurfaceMesh}
      >
        <bufferGeometry ref={geomRef} />
        <meshStandardMaterial
          vertexColors={useVertexHeatmap}
          color={useVertexHeatmap ? '#ffffff' : config.visualizationMode === 'solid' ? '#2A7A98' : '#0B2D3A'}
          transparent={config.surfaceOpacity < 0.99}
          opacity={
            config.visualizationMode === 'solid' || config.visualizationMode === 'heatmap'
              ? Math.max(0.78, config.surfaceOpacity)
              : config.visualizationMode === 'contour'
              ? 0.14
              : config.surfaceOpacity
          }
          roughness={0.55}
          metalness={0.18}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      {/* Blue-white Wireframe Overlay */}
      <mesh visible={showWireframeLines}>
        <bufferGeometry ref={wireframeGeomRef} />
        <meshBasicMaterial
          color="#9AE0F9"
          wireframe
          transparent
          opacity={config.visualizationMode === 'combined' ? 0.34 : 0.48}
        />
      </mesh>

      {/* Crisp Contour Lines */}
      {showContours && terrainData.contourPositions.length > 0 && (
        <lineSegments geometry={contourGeometry}>
          <lineBasicMaterial
            color={config.visualizationMode === 'contour' ? '#8CD8F5' : '#D9F3FD'}
            transparent
            opacity={config.visualizationMode === 'contour' ? 0.85 : 0.55}
          />
        </lineSegments>
      )}

      {/* Sampled Terrain Gradient Arrows ∇f */}
      {overlays.gradientArrows && (
        <lineSegments geometry={vectorSamples.gGeom}>
          <lineBasicMaterial color="#5EEAD4" transparent opacity={0.55} />
        </lineSegments>
      )}

      {/* Sampled Surface Normal Vectors */}
      {overlays.normalVectors && (
        <lineSegments geometry={vectorSamples.nGeom}>
          <lineBasicMaterial color="#8CD8F5" transparent opacity={0.35} />
        </lineSegments>
      )}

      {/* Perspective Technical Grid Enclosure, Translucent Glass Chamber Walls & Axes */}
      {overlays.coordinateGrid && (
        <group>
          {/* Subtle glass-like enclosure panes */}
          <mesh position={[chamberMidX, chamberMidY, enclosure.z0]}>
            <planeGeometry args={[chamberW, chamberH]} />
            <meshBasicMaterial color="#8CD8F5" transparent opacity={0.025} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[enclosure.x0, chamberMidY, chamberMidZ]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[chamberD, chamberH]} />
            <meshBasicMaterial color="#8CD8F5" transparent opacity={0.02} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[enclosure.x1, chamberMidY, chamberMidZ]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[chamberD, chamberH]} />
            <meshBasicMaterial color="#8CD8F5" transparent opacity={0.02} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>

          <lineSegments geometry={enclosure.gridGeom}>
            <lineBasicMaterial color="#8CD8F5" transparent opacity={0.14} />
          </lineSegments>
          <lineSegments geometry={enclosure.boxGeom}>
            <lineBasicMaterial color="#E8DFCF" transparent opacity={0.28} />
          </lineSegments>
          <lineSegments geometry={enclosure.baseBorderGeom}>
            <lineBasicMaterial color="#8CD8F5" transparent opacity={0.82} />
          </lineSegments>

          {/* X, Y, Z Coordinate Axes */}
          <Line
            points={[
              [enclosure.x0, enclosure.baseY, enclosure.z1],
              [enclosure.x1 + 0.5, enclosure.baseY, enclosure.z1],
            ]}
            color="#8CD8F5"
            lineWidth={1.3}
            transparent
            opacity={0.75}
          />
          <Line
            points={[
              [enclosure.x0, enclosure.baseY, enclosure.z1],
              [enclosure.x0, enclosure.baseY, enclosure.z0 - 0.5],
            ]}
            color="#8CD8F5"
            lineWidth={1.3}
            transparent
            opacity={0.75}
          />
          <Line
            points={[
              [enclosure.x0, enclosure.baseY, enclosure.z1],
              [enclosure.x0, enclosure.topY + 0.35, enclosure.z1],
            ]}
            color="#F2BE68"
            lineWidth={1.3}
            transparent
            opacity={0.75}
          />

          {!compactLabels && (
            <>
              <Html position={[enclosure.x1 + 0.72, enclosure.baseY, enclosure.z1]} center>
                <span className="text-[10px] font-mono-tech text-[#8CD8F5]/85 select-none pointer-events-none">
                  +X ({config.xMax})
                </span>
              </Html>
              <Html position={[enclosure.x0, enclosure.baseY, enclosure.z0 - 0.72]} center>
                <span className="text-[10px] font-mono-tech text-[#8CD8F5]/85 select-none pointer-events-none">
                  +Y ({config.yMax})
                </span>
              </Html>
              <Html position={[enclosure.x0, enclosure.topY + 0.55, enclosure.z1]} center>
                <span className="text-[10px] font-mono-tech text-[#F2BE68]/90 select-none pointer-events-none">
                  Z = f(x, y)
                </span>
              </Html>
            </>
          )}
        </group>
      )}

      {/* Technical Elevation Pins (P1..P5) */}
      {overlays.elevationMarkers &&
        elevationPins.map((pin) => (
          <group key={pin.id} position={[pin.x, 0, -pin.y]}>
            <Line
              points={[
                [0, pin.z + 0.02, 0],
                [0, pin.tipY, 0],
              ]}
              color="#F5F1E8"
              lineWidth={1}
              transparent
              opacity={0.72}
            />
            <mesh position={[0, pin.tipY, 0]}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshBasicMaterial color="#F5F1E8" />
            </mesh>
            <Html position={[0.14, pin.tipY + 0.04, 0]} distanceFactor={13}>
              <span className="text-[10px] font-mono-tech text-[#F5F1E8]/90 whitespace-nowrap select-none pointer-events-none drop-shadow">
                {pin.id}: {pin.z.toFixed(1)} m
              </span>
            </Html>
          </group>
        ))}

      {/* Optimal Terrain Location Marker (only shown when explicitly triggered) */}
      {overlays.optimalMarker && highlightSpot && Number.isFinite(highlightSpot.z) && (
        <group position={[highlightSpot.x, highlightSpot.z + 0.03, -highlightSpot.y]}>
          <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.26, 0.36, 32]} />
            <meshBasicMaterial color="#F2BE68" side={THREE.DoubleSide} transparent opacity={0.92} />
          </mesh>
          <Line
            points={[
              [0, 0, 0],
              [0, 1.05, 0],
            ]}
            color="#F2BE68"
            lineWidth={1.6}
            transparent
            opacity={0.9}
          />
          <mesh position={[0, 1.08, 0]}>
            <octahedronGeometry args={[0.1, 0]} />
            <meshBasicMaterial color="#F2BE68" />
          </mesh>
          {overlays.elevationMarkers && (
            <Html position={[0, 1.32, 0]} center distanceFactor={12}>
              <div className="px-2.5 py-0.5 rounded-full bg-[#081A21]/92 border border-[#F2BE68]/70 text-[10px] font-mono-tech text-[#F2BE68] whitespace-nowrap shadow-lg pointer-events-none">
                {highlightSpot.label ?? 'Best Spot'} {highlightSpot.alignment.toFixed(1)}%
              </div>
            </Html>
          )}
        </group>
      )}

      {/* Selected Point Coordinate & Elevation Marker */}
      {overlays.elevationMarkers && evaluation.isValid && (
        <group position={[evaluation.x, evaluation.scaledZ, -evaluation.y]}>
          <Line
            points={[
              [0, 0, 0],
              [0, enclosure.baseY - evaluation.scaledZ, 0],
            ]}
            color="#8CD8F5"
            lineWidth={1}
            dashed
            dashSize={0.14}
            gapSize={0.12}
            transparent
            opacity={0.45}
          />
          {!compactLabels && (
            <Html position={[0, -0.24, 0]} center distanceFactor={13}>
              <div className="px-2 py-0.5 rounded bg-[#171B1B]/85 border border-[#8CD8F5]/30 text-[10px] font-mono-tech text-[#E8DFCF] whitespace-nowrap pointer-events-none">
                ({evaluation.x.toFixed(2)}, {evaluation.y.toFixed(2)}, {evaluation.scaledZ.toFixed(2)})
              </div>
            </Html>
          )}
        </group>
      )}
    </group>
  )
}
