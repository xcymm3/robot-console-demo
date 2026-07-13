import type { Vector3Tuple } from '@xcymm3/tres-insight'

export interface PatrolTargetMarker {
  id: string
  label: string
  name: string
  zone: string
  position: Vector3Tuple
  color: string
  viaPoints?: Vector3Tuple[]
}

export const startPoint: Vector3Tuple = [0, 0, 0]

export const mapBounds = {
  minX: -6,
  maxX: 6,
  minZ: -6,
  maxZ: 6,
}

export const mapCenter: Vector3Tuple = [
  (mapBounds.minX + mapBounds.maxX) / 2,
  0,
  (mapBounds.minZ + mapBounds.maxZ) / 2,
]

export const mapSize: [number, number] = [
  mapBounds.maxX - mapBounds.minX,
  mapBounds.maxZ - mapBounds.minZ,
]

export const startTarget: PatrolTargetMarker = {
  id: 'start-point',
  label: 'S',
  name: 'Start point',
  zone: 'Patrol staging area',
  position: startPoint,
  color: '#f59e0b',
}

export const pointATarget: PatrolTargetMarker = {
  id: 'point-a',
  label: 'A',
  name: 'Point A',
  zone: 'Inspection target',
  position: [4.35, 0, 2.1],
  color: '#38bdf8',
}

export const pointBTarget: PatrolTargetMarker = {
  id: 'point-b',
  label: 'B',
  name: 'Point B',
  zone: 'Inspection target',
  position: [3.2, 0, -2.5],
  color: '#a3e635',
}

export const cornerTarget: PatrolTargetMarker = {
  id: 'corner-point',
  label: 'C',
  name: 'Corner inspection point',
  zone: 'Right-angle aisle',
  position: [3.2, 0, -3.85],
  color: '#f472b6',
}

export const patrolTargets: PatrolTargetMarker[] = [
  startTarget,
  pointATarget,
  pointBTarget,
  cornerTarget,
]

export const targetPositions: Record<string, Vector3Tuple> = {
  'Point A': pointATarget.position,
  'Point B': pointBTarget.position,
  'Corner inspection point': cornerTarget.position,
  'Start point': startPoint,
}

export const obstaclePositions: Record<string, Vector3Tuple> = {
  'Point A': [2.85, 0.24, 1.05],
}

export const robotSafetyRadius = 0.72
export const obstacleSafetyRadius = 0.62
export const routeClearanceMargin = 0.22
// Keep enough room to stop and turn before the planner's occupancy boundary.
export const sensorWarningMargin = 1
export const navigationCruiseSpeedMetersPerSecond = 1.35

// The visual grid spans -6 to 6. Reserve a footprint-width inset for the AMR center.
export const navigableMapBounds = {
  minX: -5.25,
  maxX: 5.25,
  minZ: -5.25,
  maxZ: 5.25,
}

export const routeSafetyClearance = robotSafetyRadius + obstacleSafetyRadius + routeClearanceMargin
export const obstacleDetectionDistanceMeters = (
  robotSafetyRadius + obstacleSafetyRadius + sensorWarningMargin
) * 10

export function isPointWithinMapBounds(position: Vector3Tuple) {
  return (
    position[0] >= mapBounds.minX
    && position[0] <= mapBounds.maxX
    && position[2] >= mapBounds.minZ
    && position[2] <= mapBounds.maxZ
  )
}

export function isPointWithinNavigableMap(position: Vector3Tuple) {
  return (
    position[0] >= navigableMapBounds.minX
    && position[0] <= navigableMapBounds.maxX
    && position[2] >= navigableMapBounds.minZ
    && position[2] <= navigableMapBounds.maxZ
  )
}
