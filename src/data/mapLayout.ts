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
  minX: -1.2,
  maxX: 8.4,
  minZ: -4.8,
  maxZ: 3.2,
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
  position: [5.2, 0, 2.05],
  color: '#38bdf8',
}

export const pointBTarget: PatrolTargetMarker = {
  id: 'point-b',
  label: 'B',
  name: 'Point B',
  zone: 'Inspection target',
  position: [5.2, 0, -2.05],
  color: '#a3e635',
}

export const cornerTarget: PatrolTargetMarker = {
  id: 'corner-point',
  label: 'C',
  name: 'Corner inspection point',
  zone: 'Right-angle aisle',
  position: [5.8, 0, -3.25],
  color: '#f472b6',
  viaPoints: [
    [0, 0, -4.3],
    [5.8, 0, -4.3],
  ],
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
  'Point B': [2.85, 0.24, -1.05],
}

export const robotSafetyRadius = 0.72
export const obstacleSafetyRadius = 0.62
export const routeClearanceMargin = 0.22
export const sensorWarningMargin = 0.28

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
