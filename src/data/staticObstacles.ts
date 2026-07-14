import type { Vector3Tuple } from '@xcymm3/tres-insight'
import { mapMetersPerSceneUnit, obstaclePositions } from './mapLayout'
import type { RobotObstacleAlert } from '../types/robot'

export interface StaticObstacleDefinition {
  id: string
  target: string
  label: string
  alertLabel: string
  position: Vector3Tuple
  size: Vector3Tuple
  shape: NonNullable<RobotObstacleAlert['shape']>
}

export const staticObstacleDefinitions: StaticObstacleDefinition[] = [
  {
    id: 'obs-point-a-pallet',
    target: 'Point A',
    label: 'Pallet on route to Point A',
    alertLabel: 'Pallet blocking patrol route',
    position: obstaclePositions['Point A'],
    size: [0.62, 0.5, 0.56],
    shape: 'box',
  },
  {
    id: 'obs-south-support-column',
    target: 'West inspection area',
    label: 'Support column in west inspection area',
    alertLabel: 'Support column blocking route',
    position: [-3.3, 0.9, 2.7],
    size: [0.36, 1.8, 0.36],
    shape: 'cylinder',
  },
  {
    id: 'obs-north-cable-reel',
    target: 'South staging area',
    label: 'Cable reel in south staging area',
    alertLabel: 'Cable reel blocking route',
    position: [1.4, 0.34, -3.7],
    size: [0.68, 0.68, 0.68],
    shape: 'sphere',
  },
]

function round(value: number, digits = 1) {
  const factor = 10 ** digits

  return Math.round(value * factor) / factor
}

function distanceBetween(a: Vector3Tuple, b: Vector3Tuple) {
  const dx = a[0] - b[0]
  const dz = a[2] - b[2]

  return Math.sqrt(dx * dx + dz * dz)
}

function formatDistance(robotPosition: Vector3Tuple, obstaclePosition: Vector3Tuple) {
  return `${round(distanceBetween(robotPosition, obstaclePosition) * mapMetersPerSceneUnit, 1)} m`
}

export function getStaticObstacleForTarget(target: string) {
  return staticObstacleDefinitions.find((obstacle) => obstacle.target === target)
}

export function getStaticObstacleById(id: string) {
  return staticObstacleDefinitions.find((obstacle) => obstacle.id === id)
}

export function getStaticObstacleWithinRadius(position: Vector3Tuple, radius: number) {
  return staticObstacleDefinitions.find((obstacle) => (
    distanceBetween(position, obstacle.position) <= radius
  ))
}

export function createStaticObstacleAlerts(robotPosition: Vector3Tuple): RobotObstacleAlert[] {
  return staticObstacleDefinitions.map((obstacle) => (
    createStaticObstacleAlertFromDefinition(robotPosition, obstacle)
  ))
}

export function createStaticObstacleAlertFromDefinition(
  robotPosition: Vector3Tuple,
  obstacle: StaticObstacleDefinition,
  level: RobotObstacleAlert['level'] = 'normal',
): RobotObstacleAlert {
  const activeAlert = level === 'warning' || level === 'danger'

  return {
    id: obstacle.id,
    label: activeAlert ? obstacle.alertLabel : obstacle.label,
    distance: formatDistance(robotPosition, obstacle.position),
    level,
    source: activeAlert ? 'mockTelemetry' : 'safetySystem',
    detectedBy: activeAlert ? 'Front LiDAR' : 'Local map',
    position: obstacle.position,
    size: obstacle.size,
    shape: obstacle.shape,
  }
}

export function createStaticObstacleAlert(
  robotPosition: Vector3Tuple,
  target: string,
  level: RobotObstacleAlert['level'] = 'normal',
): RobotObstacleAlert {
  const obstacle = getStaticObstacleForTarget(target) ?? staticObstacleDefinitions[0]

  return createStaticObstacleAlertFromDefinition(robotPosition, obstacle, level)
}
