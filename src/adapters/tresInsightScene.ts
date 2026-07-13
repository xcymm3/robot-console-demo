import type {
  ObstacleLevel,
  RobotModelConfig,
  RobotPartStatus,
  RobotSceneConfig,
  SensorFieldConfig,
  SensorStatus,
} from '@xcymm3/tres-insight'
import type {
  AlertLevel,
  ConsoleRobot,
  ConsoleRobotStatus,
  RobotObstacleAlert,
  RobotSensorState,
  SensorHealth,
} from '../types/robot'
import type { VehicleCartAppearance, VehicleProfile } from '../data/vehicleProfiles'
import {
  obstacleSafetyRadius,
  robotSafetyRadius,
} from '../data/mapLayout'

interface RobotModelConfigInput {
  robot: ConsoleRobot
  vehicleProfile: VehicleProfile
  selectedPartId: string
  lidarPartStatus?: RobotPartStatus
}

interface SensorFieldConfigInput {
  robot: ConsoleRobot
  vehicleProfile: VehicleProfile
  sensors: RobotSensorState[]
  obstacles: RobotObstacleAlert[]
  path: ConsoleRobot['path']
}

type ConfiguredRobotModelConfig = RobotModelConfig & {
  appearance: VehicleCartAppearance
}

export function createRobotSceneConfig(): RobotSceneConfig {
  return {
    cameraPreset: 'follow',
    cameraDistance: 10.2,
    cameraTarget: [3.1, 0.8, -0.8],
    height: '100%',
    backgroundColor: '#0a1014',
    showAxes: false,
    showOriginMarker: false,
  }
}

export function createRobotModelConfig(input: RobotModelConfigInput): ConfiguredRobotModelConfig {
  const lidarStatus = input.lidarPartStatus
  const partStatuses: Record<string, RobotPartStatus> = lidarStatus ? { lidar: lidarStatus } : {}

  return {
    variant: input.robot.variant,
    status: mapRobotStatus(input.robot.status),
    highlightedParts: lidarStatus ? ['lidar', 'body'] : ['lidar'],
    faultParts: lidarStatus === 'error' ? ['lidar'] : [],
    partStatuses,
    selectedPartId: input.selectedPartId,
    appearance: input.vehicleProfile.appearance,
    showAxes: false,
    showToolFrame: false,
    position: input.robot.position,
    rotation: [0, input.robot.heading, 0],
    safetyEnvelope: {
      radius: robotSafetyRadius,
      color: input.robot.status === 'warning' ? '#f59e0b' : '#22c55e',
      opacity: input.robot.status === 'warning' ? 0.14 : 0.1,
      outlineColor: input.robot.status === 'warning' ? '#f59e0b' : '#22c55e',
      outlineOpacity: 0.72,
    },
  }
}

export function createSensorFieldConfig(input: SensorFieldConfigInput): SensorFieldConfig {
  return {
    sensors: input.sensors
      .filter((sensor) => sensor.health !== 'offline')
      .map((sensor) => ({
        id: sensor.id,
        type: sensor.fieldType,
        position: transformRobotLocalPosition(
          input.robot,
          input.vehicleProfile.sensorMounts[sensor.id] ?? sensor.position,
        ),
        direction: input.robot.heading + (sensor.direction ?? 0),
        range: sensor.range,
        fov: sensor.fov,
        status: mapSensorHealthToFieldStatus(sensor.health),
      })),
    obstacles: input.obstacles.flatMap((alert) => {
      if (!alert.position) return []

      return [
        {
          id: alert.id,
          position: alert.position,
          size: alert.size ?? 0.38,
          level: mapAlertLevelToObstacleLevel(alert.level),
          shape: alert.shape ?? 'box',
          safetyEnvelope: {
            radius: obstacleSafetyRadius,
            color: getObstacleSafetyColor(alert.level),
            opacity: alert.level === 'normal' ? 0.07 : 0.12,
            outlineColor: getObstacleSafetyColor(alert.level),
            outlineOpacity: alert.level === 'normal' ? 0.42 : 0.7,
          },
        },
      ]
    }),
    path: input.path,
    showSafetyEnvelopes: true,
  }
}

function transformRobotLocalPosition(
  robot: ConsoleRobot,
  localPosition: RobotSensorState['position'],
): RobotSensorState['position'] {
  const cos = Math.cos(robot.heading)
  const sin = Math.sin(robot.heading)
  const rotatedX = localPosition[0] * cos + localPosition[2] * sin
  const rotatedZ = -localPosition[0] * sin + localPosition[2] * cos

  return [
    robot.position[0] + rotatedX,
    robot.position[1] + localPosition[1],
    robot.position[2] + rotatedZ,
  ]
}

export function getRobotLidarPartStatus(robot: ConsoleRobot): RobotPartStatus | undefined {
  if (robot.status === 'offline') return 'offline'

  const lidar = robot.sensors.find((sensor) => sensor.id === 'front-lidar')

  return lidar ? mapSensorHealthToPartStatus(lidar.health) : undefined
}

function mapRobotStatus(status: ConsoleRobotStatus): RobotPartStatus {
  if (status === 'offline') return 'offline'
  if (status === 'warning') return 'warning'
  return 'normal'
}

function mapSensorHealthToFieldStatus(health: SensorHealth): SensorStatus {
  if (health === 'error' || health === 'offline') return 'error'
  if (health === 'warning') return 'warning'
  return 'normal'
}

function mapSensorHealthToPartStatus(health: SensorHealth): RobotPartStatus | undefined {
  if (health === 'error') return 'error'
  if (health === 'offline') return 'offline'
  if (health === 'warning') return 'warning'
  return undefined
}

function mapAlertLevelToObstacleLevel(level: AlertLevel): ObstacleLevel {
  return level
}

function getObstacleSafetyColor(level: AlertLevel) {
  if (level === 'danger') return '#ef4444'
  if (level === 'warning') return '#f97316'
  return '#94a3b8'
}
