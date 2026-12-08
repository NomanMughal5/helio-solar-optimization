import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import type { PointCalculusResult, ScientificOverlays } from '../../types/simulation'

interface SolarPanel3DProps {
  evaluation: PointCalculusResult
  visible: boolean
  showNormalVector: boolean
  showSunVector: boolean
  showIncidenceAngle: boolean
  overlays: ScientificOverlays
  compact?: boolean
  onStartPanelDrag?: () => void
}

const UP_VEC = new THREE.Vector3(0, 1, 0)

export const SolarPanel3D: React.FC<SolarPanel3DProps> = ({
  evaluation,
  visible,
  showNormalVector,
  showSunVector,
  showIncidenceAngle,
  overlays,
  compact = false,
  onStartPanelDrag,
}) => {
  const panelGroupRef = useRef<THREE.Group>(null)
  const panelBodyRef = useRef<THREE.Group>(null)
  const tangentRef = useRef<THREE.Group>(null)

  const targetPosition = useMemo(
    () => new THREE.Vector3(evaluation.x, evaluation.scaledZ + 0.14, -evaluation.y),
    [evaluation.x, evaluation.y, evaluation.scaledZ]
  )

  const targetNormal3D = useMemo(() => {
    const v = new THREE.Vector3(
      evaluation.normal.x,
      evaluation.normal.z,
      -evaluation.normal.y
    )
    return v.lengthSq() > 1e-8 ? v.normalize() : new THREE.Vector3(0, 1, 0)
  }, [evaluation.normal])

  const targetQuaternion = useMemo(() => {
    const q = new THREE.Quaternion()
    q.setFromUnitVectors(UP_VEC, targetNormal3D)
    return q
  }, [targetNormal3D])

  // Terrain-only normal for tangent plane
  const terrainQuaternion = useMemo(() => {
    const len = Math.sqrt(1 + evaluation.fx * evaluation.fx + evaluation.fy * evaluation.fy)
    const tNorm = new THREE.Vector3(-evaluation.fx / len, 1 / len, evaluation.fy / len).normalize()
    const q = new THREE.Quaternion()
    q.setFromUnitVectors(UP_VEC, tNorm)
    return q
  }, [evaluation.fx, evaluation.fy])

  useFrame((_state, delta) => {
    const alpha = Math.min(1, delta * 9)
    if (panelGroupRef.current) {
      panelGroupRef.current.position.lerp(targetPosition, alpha)
    }
    if (panelBodyRef.current) {
      panelBodyRef.current.quaternion.slerp(targetQuaternion, alpha)
    }
    if (tangentRef.current) {
      tangentRef.current.quaternion.slerp(terrainQuaternion, alpha)
    }
  })

  // Vectors anchored at current mathematical position
  const anchor = useMemo(
    () => new THREE.Vector3(evaluation.x, evaluation.scaledZ + 0.16, -evaluation.y),
    [evaluation.x, evaluation.y, evaluation.scaledZ]
  )

  const sunVec3D = useMemo(() => {
    const v = new THREE.Vector3(
      evaluation.sunVector.x,
      evaluation.sunVector.z,
      -evaluation.sunVector.y
    )
    return v.normalize()
  }, [evaluation.sunVector])

  const normalEnd = useMemo(
    () => anchor.clone().addScaledVector(targetNormal3D, 1.55),
    [anchor, targetNormal3D]
  )

  const sunEnd = useMemo(
    () => anchor.clone().addScaledVector(sunVec3D, 1.85),
    [anchor, sunVec3D]
  )

  // Curved arc representing angle of incidence β between normal vector n and sun vector s
  const incidenceArcPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    const dot = THREE.MathUtils.clamp(targetNormal3D.dot(sunVec3D), -1, 1)
    const angle = Math.acos(dot)
    if (angle < 0.03) return pts

    const radius = 0.72
    const steps = 20
    const axis = new THREE.Vector3().crossVectors(targetNormal3D, sunVec3D)
    if (axis.lengthSq() < 1e-8) return pts
    axis.normalize()

    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * angle
      const dir = targetNormal3D.clone().applyAxisAngle(axis, t)
      const p = anchor.clone().addScaledVector(dir, radius)
      pts.push([p.x, p.y, p.z])
    }
    return pts
  }, [anchor, targetNormal3D, sunVec3D])

  const incidenceMidpoint = useMemo(() => {
    if (incidenceArcPoints.length === 0) return null
    const mid = incidenceArcPoints[Math.floor(incidenceArcPoints.length / 2)]
    return mid
  }, [incidenceArcPoints])

  // Directional derivative vector along horizontal unit vector u = (sin θ, cos θ)
  const dirDerivPoints = useMemo(() => {
    const u3D = new THREE.Vector3(
      evaluation.unitHorizontalSun.x,
      0,
      -evaluation.unitHorizontalSun.y
    ).normalize()
    const slopeScale = THREE.MathUtils.clamp(evaluation.directionalDerivative, -2.5, 2.5)
    const dir3D = new THREE.Vector3(
      u3D.x,
      slopeScale * 0.55,
      u3D.z
    )
    const end = anchor.clone().addScaledVector(dir3D, 1.15)
    return [
      [anchor.x, anchor.y, anchor.z] as [number, number, number],
      [end.x, end.y, end.z] as [number, number, number],
    ]
  }, [anchor, evaluation.directionalDerivative, evaluation.unitHorizontalSun])

  // Arrowhead helper
  const normalArrowQuat = useMemo(() => {
    const q = new THREE.Quaternion()
    q.setFromUnitVectors(UP_VEC, targetNormal3D)
    return q
  }, [targetNormal3D])

  const sunArrowQuat = useMemo(() => {
    const q = new THREE.Quaternion()
    q.setFromUnitVectors(UP_VEC, sunVec3D)
    return q
  }, [sunVec3D])

  const panelScale = compact ? 0.92 : 1.05

  return (
    <group>
      {/* Moving panel + tangent plane group */}
      <group
        ref={panelGroupRef}
        position={[evaluation.x, evaluation.scaledZ + 0.14, -evaluation.y]}
      >
        {/* Mounting pedestal */}
        {visible && (
          <mesh position={[0, -0.08, 0]}>
            <cylinderGeometry args={[0.045, 0.065, 0.22, 12]} />
            <meshStandardMaterial color="#8CD8F5" metalness={0.6} roughness={0.3} transparent opacity={0.75} />
          </mesh>
        )}

        {/* Tangent plane visualization */}
        {overlays.tangentPlane && (
          <group ref={tangentRef}>
            <mesh>
              <boxGeometry args={[2.1, 0.012, 2.1]} />
              <meshBasicMaterial
                color="#8CD8F5"
                transparent
                opacity={0.14}
                depthWrite={false}
              />
            </mesh>
            <lineSegments>
              <edgesGeometry args={[new THREE.BoxGeometry(2.1, 0.012, 2.1)]} />
              <lineBasicMaterial color="#8CD8F5" transparent opacity={0.5} />
            </lineSegments>
          </group>
        )}

        {/* Actual 3D Solar Panel Assembly */}
        {visible && (
          <group
            ref={panelBodyRef}
            scale={[panelScale, panelScale, panelScale]}
            onPointerDown={(e) => {
              if (!onStartPanelDrag) return
              e.stopPropagation()
              onStartPanelDrag()
            }}
          >
            {/* Anodized outer frame */}
            <mesh castShadow>
              <boxGeometry args={[1.18, 0.045, 0.86]} />
              <meshStandardMaterial color="#243036" metalness={0.8} roughness={0.25} />
            </mesh>
            {/* Photovoltaic silicon cell surface */}
            <mesh position={[0, 0.025, 0]}>
              <boxGeometry args={[1.08, 0.012, 0.76]} />
              <meshStandardMaterial
                color="#0A2334"
                emissive="#124563"
                emissiveIntensity={0.45 + evaluation.solarAlignment * 0.55}
                metalness={0.65}
                roughness={0.18}
              />
            </mesh>
            {/* Gold solar rim highlight */}
            <mesh position={[0, 0.026, 0]}>
              <boxGeometry args={[1.12, 0.006, 0.80]} />
              <meshBasicMaterial color="#F2BE68" wireframe transparent opacity={0.42} />
            </mesh>
            {/* PV Cell grid lines */}
            {[-0.36, -0.18, 0, 0.18, 0.36].map((xOff) => (
              <mesh key={`cell-x-${xOff}`} position={[xOff, 0.032, 0]}>
                <boxGeometry args={[0.008, 0.004, 0.74]} />
                <meshBasicMaterial color="#8CD8F5" transparent opacity={0.35} />
              </mesh>
            ))}
            {[-0.19, 0, 0.19].map((zOff) => (
              <mesh key={`cell-z-${zOff}`} position={[0, 0.032, zOff]}>
                <boxGeometry args={[1.06, 0.004, 0.008]} />
                <meshBasicMaterial color="#8CD8F5" transparent opacity={0.35} />
              </mesh>
            ))}
          </group>
        )}
      </group>

      {/* Surface normal vector n */}
      {showNormalVector && (
        <group>
          <Line
            points={[
              [anchor.x, anchor.y, anchor.z],
              [normalEnd.x, normalEnd.y, normalEnd.z],
            ]}
            color="#8CD8F5"
            lineWidth={2.2}
          />
          <mesh position={[normalEnd.x, normalEnd.y, normalEnd.z]} quaternion={normalArrowQuat}>
            <coneGeometry args={[0.065, 0.18, 12]} />
            <meshBasicMaterial color="#8CD8F5" />
          </mesh>
        </group>
      )}

      {/* Sunlight direction vector s */}
      {showSunVector && (
        <group>
          <Line
            points={[
              [anchor.x, anchor.y, anchor.z],
              [sunEnd.x, sunEnd.y, sunEnd.z],
            ]}
            color="#F2BE68"
            lineWidth={2.2}
          />
          <mesh position={[sunEnd.x, sunEnd.y, sunEnd.z]} quaternion={sunArrowQuat}>
            <coneGeometry args={[0.065, 0.18, 12]} />
            <meshBasicMaterial color="#F2BE68" />
          </mesh>
        </group>
      )}

      {/* Directional derivative vector Du g */}
      {overlays.directionalDerivativeVector && (
        <Line
          points={dirDerivPoints}
          color="#5EEAD4"
          lineWidth={2}
        />
      )}

      {/* Angle of incidence arc β */}
      {showIncidenceAngle && incidenceArcPoints.length > 1 && (
        <group>
          <Line
            points={incidenceArcPoints}
            color="#F5F1E8"
            lineWidth={1.6}
            transparent
            opacity={0.85}
          />
          {incidenceMidpoint && !compact && (
            <Html position={incidenceMidpoint} center distanceFactor={11}>
              <div className="px-1.5 py-0.5 rounded bg-[#081A21]/90 border border-[#F2BE68]/40 text-[10px] font-mono-tech text-[#F2BE68] whitespace-nowrap pointer-events-none">
                β {evaluation.angleOfIncidenceDeg.toFixed(1)}°
              </div>
            </Html>
          )}
        </group>
      )}
    </group>
  )
}
