import type { Vector3Tuple } from '@xcymm3/tres-insight'
import { obstaclePositions } from './mapLayout'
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

const rightAngleBarrierPositions: Vector3Tuple[] = [
  [-5, 0.38, -1],
  [-4.25, 0.38, -1],
  [-3.5, 0.38, -1],
  [-2.5, 0.38, -1],
  [2.5, 0.38, -1],
  [3.5, 0.38, -1],
  [4.25, 0.38, -1],
  [5, 0.38, -1],
  [5, 0.38, -1.75],
  [5, 0.38, -2.5],
  [5, 0.38, -3.25],
  [5, 0.38, -4],
  [5, 0.38, -4.75],
]

export const staticObstacleDefinitions: StaticObstacleDefinition[] = [
  {
    id: 'obs-point-a-pallet',
    target: 'Point A',
    label: 'Pallet on route to Point A',
    alertLabel: 'Pallet blocking patrol route',
    position: obstaclePositions['Point A'],
    size: [0.58, 0.5, 0.52],
    shape: 'box',
  },
  {
    id: 'obs-east-storage-stack-01',
    target: 'East storage stack',
    label: 'Storage crate stack 1',
    alertLabel: 'Storage crate stack blocking route',
    position: [3.35, 0.38, 3.55],
    size: [0.68, 0.76, 0.68],
    shape: 'box',
  },
  {
    id: 'obs-east-storage-stack-02',
    target: 'East storage stack',
    label: 'Storage crate stack 2',
    alertLabel: 'Storage crate stack blocking route',
    position: [4.1, 0.38, 3.55],
    size: [0.68, 0.76, 0.68],
    shape: 'box',
  },
  {
    id: 'obs-east-storage-stack-03',
    target: 'East storage stack',
    label: 'Storage crate stack 3',
    alertLabel: 'Storage crate stack blocking route',
    position: [3.35, 0.38, 4.3],
    size: [0.68, 0.76, 0.68],
    shape: 'box',
  },
  {
    id: 'obs-east-storage-stack-04',
    target: 'East storage stack',
    label: 'Storage crate stack 4',
    alertLabel: 'Storage crate stack blocking route',
    position: [4.1, 0.38, 4.3],
    size: [0.68, 0.76, 0.68],
    shape: 'box',
  },
  {
    id: 'obs-south-support-column',
    target: 'South loading lane',
    label: 'Support column beside south loading lane',
    alertLabel: 'Support column blocking south loading lane',
    position: [-3.8, 0.9, 2.6],
    size: [0.36, 1.8, 0.36],
    shape: 'cylinder',
  },
  {
    id: 'obs-north-cable-reel',
    target: 'North staging area',
    label: 'Cable reel in north staging area',
    alertLabel: 'Cable reel blocking north staging area',
    position: [-0.28, 0.34, 2.55],
    size: [0.68, 0.68, 0.68],
    shape: 'sphere',
  },
  ...rightAngleBarrierPositions.map((position, index) => ({
    id: `obs-corner-aisle-crate-${String(index + 1).padStart(2, '0')}`,
    target: 'Right-angle aisle',
    label: `Right-angle aisle barrier crate ${index + 1}`,
    alertLabel: 'Right-angle aisle barrier blocking route',
    position,
    size: [0.68, 0.76, 0.64] as Vector3Tuple,
    shape: 'box' as const,
  })),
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
  return `${round(distanceBetween(robotPosition, obstaclePosition) * 10, 1)} m`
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
