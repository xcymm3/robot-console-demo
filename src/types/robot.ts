import type {
  ObstacleShape,
  RobotModelVariant,
  SensorType,
  Vector3Tuple,
} from '@xcymm3/tres-insight'

export type ConsoleRobotStatus = 'online' | 'warning' | 'offline'
export type ConnectionState = 'connecting' | 'live' | 'reconnecting'
export type StepState = 'done' | 'active' | 'pending'
export type AlertLevel = 'normal' | 'warning' | 'danger'
export type ObstacleSource = 'mockTelemetry' | 'safetySystem' | 'operator'
export type SensorHealth = 'normal' | 'warning' | 'error' | 'offline'
export type RobotRunState =
  | 'idle'
  | 'planning'
  | 'moving'
  | 'executing'
  | 'paused'
  | 'blocked'
  | 'reversing'
  | 'rerouting'
  | 'arrived'
  | 'returning'
  | 'charging'
  | 'offline'
export type RobotTaskType = 'inspection' | 'delivery' | 'return' | 'move'
export type RobotTaskPriority = 'normal' | 'high' | 'urgent'
export type RobotCommandType =
  | 'dispatchTask'
  | 'pauseTask'
  | 'resumeTask'
  | 'returnToDock'
  | 'emergencyStop'
  | 'confirmSafetyHold'
  | 'resetTask'
  | 'reroutePath'
export type CommandLogLevel = 'info' | 'warning' | 'danger'

export interface RobotTask {
  id: string
  type: RobotTaskType
  title: string
  target: string
  targetPosition?: Vector3Tuple
  priority: RobotTaskPriority
  createdAt: number
}

export interface CommandLogEntry {
  id: string
  at: number
  robotId: string
  command: RobotCommandType
  label: string
  level: CommandLogLevel
}

export interface RobotWaypoint {
  id: string
  name: string
  zone: string
  position: Vector3Tuple
  reached: boolean
}

export interface RobotObstacleAlert {
  id: string
  label: string
  distance: string
  level: AlertLevel
  source: ObstacleSource
  detectedBy: string
  position?: Vector3Tuple
  size?: number | Vector3Tuple
  shape?: ObstacleShape
}

export interface RobotSensorState {
  id: string
  name: string
  type: string
  fieldType: SensorType
  health: SensorHealth
  value: string
  position: Vector3Tuple
  direction?: number
  range: number
  fov?: number
}

export interface ConsoleRobot {
  id: string
  name: string
  model: string
  variant: RobotModelVariant
  status: ConsoleRobotStatus
  battery: number
  speed: number
  signal: number
  temperature: number
  runState: RobotRunState
  task: string
  taskProgress: number
  currentTask?: RobotTask | null
  mode: string
  location: string
  position: Vector3Tuple
  heading: number
  path: Vector3Tuple[]
  waypoints: RobotWaypoint[]
  obstacles: RobotObstacleAlert[]
  sensors: RobotSensorState[]
  commandLog: CommandLogEntry[]
  lastSeen: string
  updatedAt: number
}

export interface RobotTelemetryFrame {
  robotId: string
  sequence: number
  at: number
  status?: ConsoleRobotStatus
  battery?: number
  speed?: number
  signal?: number
  temperature?: number
  runState?: RobotRunState
  task?: string
  taskProgress?: number
  currentTask?: RobotTask | null
  mode?: string
  location?: string
  position?: Vector3Tuple
  heading?: number
  path?: Vector3Tuple[]
  waypoints?: RobotWaypoint[]
  obstacles?: RobotObstacleAlert[]
  sensors?: RobotSensorState[]
  commandLog?: CommandLogEntry[]
  lastSeen?: string
}
