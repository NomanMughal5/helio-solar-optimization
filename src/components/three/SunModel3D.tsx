import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { computeSunVector, degToRad } from '../../engine/calculus'
import type { AnalysisMode, SunState, Vec3 } from '../../types/simulation'

interface SunModel3DProps {
  sun: SunState
  orbitalRadius: number
  targetPoint: Vec3 // in math coords (x, y, z)
  showTrajectory?: boolean
  showVector?: boolean
  analysisMode?: AnalysisMode
  dailyPath?: { azimuthDeg: number; elevationDeg: number; hourLabel: string }[]
}

export const SunModel3D: React.FC<SunModel3DProps> = ({
  sun,
  orbitalRadius,
  targetPoint,
  showTrajectory = true,
  showVector = true,
  analysisMode = 'single',
  dailyPath = [],
}) => {
  const sunMeshRef = useRef<THREE.Mesh>(null)
  const coronaRef = useRef<THREE.Mesh>(null)

  const sunDir = useMemo(
    () => computeSunVector(sun.azimuthDeg, sun.elevationDeg),
    [sun.azimuthDeg, sun.elevationDeg]
  )

  // Map math (x, y, z) -> Three.js (x, z, -y)
  const sunPos3D: [number, number, number] = [
    sunDir.x * orbitalRadius,
    sunDir.z * orbitalRadius,
    -sunDir.y * orbitalRadius,
  ]

  const targetPos3D: [number, number, number] = [
    targetPoint.x,
    targetPoint.z + 0.05,
    -targetPoint.y,
  ]

  // Dotted azimuth ring at current elevation φ
  const azimuthRingPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    const steps = 96
    for (let i = 0; i <= steps; i++) {
      const az = (i / steps) * 360
      const v = computeSunVector(az, sun.elevationDeg)
      pts.push([v.x * orbitalRadius, v.z * orbitalRadius, -v.y * orbitalRadius])
    }
    return pts
  }, [sun.elevationDeg, orbitalRadius])

  // Elevation meridian arc at current azimuth θ (from horizon 0° to zenith 90°)
  const elevationArcPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    const steps = 40
    for (let i = 0; i <= steps; i++) {
      const el = (i / steps) * 90
      const v = computeSunVector(sun.azimuthDeg, el)
      pts.push([v.x * orbitalRadius, v.z * orbitalRadius, -v.y * orbitalRadius])
    }
    return pts
  }, [sun.azimuthDeg, orbitalRadius])

  // Full-day solar path points (sunrise -> noon -> sunset)
  const fullDayArcPoints = useMemo(() => {
    if (analysisMode !== 'full-day' || dailyPath.length < 2) return []
    return dailyPath.map((pt) => {
      const v = computeSunVector(pt.azimuthDeg, pt.elevationDeg)
      return [v.x * orbitalRadius, v.z * orbitalRadius, -v.y * orbitalRadius] as [
        number,
        number,
        number,
      ]
    })
  }, [analysisMode, dailyPath, orbitalRadius])

  // Subtle slow rotation around sun's own axis
  useFrame((_state, delta) => {
    if (sunMeshRef.current) {
      sunMeshRef.current.rotation.y += delta * 0.35
      sunMeshRef.current.rotation.z += delta * 0.12
    }
    if (coronaRef.current) {
      const pulse = 1 + Math.sin(performance.now() * 0.0022) * 0.045
      coronaRef.current.scale.set(pulse, pulse, pulse)
    }
  })

  // Compute directional light rotation cleanly
  const lightIntensity = 0.8 + 1.4 * Math.sin(degToRad(Math.max(5, sun.elevationDeg)))

  return (
    <group>
      {/* Real directional illumination from the mathematical sun vector */}
      <directionalLight
        position={sunPos3D}
        intensity={lightIntensity}
        color="#FFE2AD"
      />
      <pointLight
        position={sunPos3D}
        intensity={2.2}
        distance={orbitalRadius * 3.2}
        color="#F2BE68"
        decay={1.4}
      />

      {/* Dotted mathematical orbital path */}
      {showTrajectory && (
        <group>
          <Line
            points={azimuthRingPoints}
            color="#F2BE68"
            lineWidth={1}
            dashed
            dashScale={1.8}
            dashSize={0.28}
            gapSize={0.24}
            transparent
            opacity={analysisMode === 'full-day' ? 0.16 : 0.34}
          />
          <Line
            points={elevationArcPoints}
            color="#8CD8F5"
            lineWidth={1}
            dashed
            dashScale={2}
            dashSize={0.22}
            gapSize={0.22}
            transparent
            opacity={0.28}
          />
          {/* Full-day sunrise-to-sunset daily rotation arc + hourly nodes */}
          {fullDayArcPoints.length > 1 && (
            <group>
              <Line
                points={fullDayArcPoints}
                color="#F2BE68"
                lineWidth={2}
                dashed
                dashScale={1.5}
                dashSize={0.35}
                gapSize={0.18}
                transparent
                opacity={0.85}
              />
              {fullDayArcPoints.map((pt, idx) => (
                <mesh key={`day-node-${idx}`} position={pt}>
                  <sphereGeometry args={[0.075, 10, 10]} />
                  <meshBasicMaterial
                    color={idx === Math.floor(fullDayArcPoints.length / 2) ? '#F5F1E8' : '#F2BE68'}
                    transparent
                    opacity={0.9}
                  />
                </mesh>
              ))}
            </group>
          )}
        </group>
      )}

      {/* Illustrative ray from sun to selected panel coordinate */}
      {showVector && (
        <Line
          points={[sunPos3D, targetPos3D]}
          color="#F2BE68"
          lineWidth={1.35}
          dashed
          dashScale={2.2}
          dashSize={0.35}
          gapSize={0.2}
          transparent
          opacity={0.62}
        />
      )}

      {/* Glowing golden sun sphere */}
      <group position={sunPos3D}>
        <mesh ref={sunMeshRef}>
          <icosahedronGeometry args={[0.42, 2]} />
          <meshStandardMaterial
            color="#F2BE68"
            emissive="#F2BE68"
            emissiveIntensity={1.65}
            roughness={0.25}
            metalness={0.1}
            wireframe={false}
          />
        </mesh>
        {/* Inner corona */}
        <mesh ref={coronaRef}>
          <sphereGeometry args={[0.64, 24, 24]} />
          <meshBasicMaterial
            color="#F2BE68"
            transparent
            opacity={0.22}
            depthWrite={false}
          />
        </mesh>
        {/* Outer atmospheric bloom */}
        <mesh>
          <sphereGeometry args={[1.05, 24, 24]} />
          <meshBasicMaterial
            color="#F2BE68"
            transparent
            opacity={0.07}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  )
}
