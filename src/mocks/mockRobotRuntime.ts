import type { Vector3Tuple } from '@xcymm3/tres-insight'
import { createInitialFleet } from '../data/initialFleet'
import {
  isPointWithinNavigableMap,
  mapMetersPerSceneUnit,
  navigationCruiseSpeedMetersPerSecond,
  obstacleSafetyRadius,
  robotSafetyRadius,
  startPoint,
  targetPositions,
} from '../data/mapLayout'
import {
  createStaticObstacleAlertFromDefinition,
  createStaticObstacleAlert,
  createStaticObstacleAlerts,
  staticObstacleDefinitions,
  type StaticObstacleDefinition,
} from '../data/staticObstacles'
import type {
  ConsoleRobot,
  RobotCommandType,
  RobotObstacleAlert,
  RobotSensorState,
  RobotTask,
  RobotTaskPriority,
  RobotTaskType,
  RobotTelemetryFrame,
  RobotWaypoint,
} from '../types/robot'

type ReadyState = 'connecting' | 'open' | 'closed'
type MockSocketMessageEvent = { data: string }
type MockSocketEvent = { type: 'open' | 'close' }

const geometryEpsilon = 0.01
const simpleDetourPadding = 0.4
const safeStopProgressGap = 0.03
const simulationTickMilliseconds = 100

export interface DispatchTaskInput {
  type: RobotTaskType
  title: string
  target: string
  targetPosition?: Vector3Tuple
  priority?: RobotTaskPriority
  path?: Vector3Tuple[]
}

export interface RuntimeCommandResult {
  ok: boolean
  reason?: string
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function createRuntimeFleet() {
  return clone(createInitialFleet())
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function round(value: number, digits = 1) {
  const factor = 10 ** digits

  return Math.round(value * factor) / factor
}

function wave(sequence: number, speed: number, offset = 0) {
  return Math.sin(sequence * speed + offset)
}

function createCommandId(robotId: string, command: RobotCommandType, at: number) {
  return `${robotId}-${command}-${at}`
}

function getTargetPosition(target: string, targetPosition?: Vector3Tuple) {
  return targetPosition ?? targetPositions[target] ?? targetPositions['Point A']
}

function pathDistance(path: Vector3Tuple[]) {
  return path.slice(1).reduce((total, point, index) => {
    const previous = path[index]
    const dx = point[0] - previous[0]
    const dz = point[2] - previous[2]

    return total + Math.sqrt(dx * dx + dz * dz)
  }, 0)
}

function distanceBetween(a: Vector3Tuple, b: Vector3Tuple) {
  const dx = a[0] - b[0]
  const dz = a[2] - b[2]

  return Math.sqrt(dx * dx + dz * dz)
}

function headingBetween(a: Vector3Tuple, b: Vector3Tuple, fallback = 0) {
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]

  if (Math.abs(dx) < 0.001 && Math.abs(dz) < 0.001) return fallback

  return Math.atan2(dx, dz)
}

function distancePointToSegment(point: Vector3Tuple, start: Vector3Tuple, end: Vector3Tuple) {
  const vx = end[0] - start[0]
  const vz = end[2] - start[2]
  const wx = point[0] - start[0]
  const wz = point[2] - start[2]
  const segmentLengthSquared = vx * vx + vz * vz

  if (segmentLengthSquared <= 0.000001) return distanceBetween(point, start)

  const ratio = clamp((wx * vx + wz * vz) / segmentLengthSquared, 0, 1)
  const projection: Vector3Tuple = [
    start[0] + vx * ratio,
    0,
    start[2] + vz * ratio,
  ]

  return distanceBetween(point, projection)
}

function getObstacleFootprintRadius(obstacle: StaticObstacleDefinition) {
  return Math.hypot(obstacle.size[0], obstacle.size[2]) / 2
}

function getObstacleSafetyRadius(obstacle: StaticObstacleDefinition) {
  return Math.max(obstacleSafetyRadius, getObstacleFootprintRadius(obstacle))
}

function getNavigationSafetyRadius(obstacle: StaticObstacleDefinition) {
  return getObstacleSafetyRadius(obstacle) + robotSafetyRadius
}

function isPositionInsideObstacleEnvelope(position: Vector3Tuple, obstacle: StaticObstacleDefinition) {
  return distanceBetween(position, obstacle.position) < getNavigationSafetyRadius(obstacle) - geometryEpsilon
}

function segmentIntersectsObstacleEnvelope(
  start: Vector3Tuple,
  end: Vector3Tuple,
  obstacle: StaticObstacleDefinition,
) {
  return distancePointToSegment(obstacle.position, start, end) < getNavigationSafetyRadius(obstacle) - geometryEpsilon
}

function pathClearsObstacle(path: Vector3Tuple[], obstacle: StaticObstacleDefinition) {
  if (path.length < 2) return true

  return path.slice(1).every((point, index) => (
    !segmentIntersectsObstacleEnvelope(path[index], point, obstacle)
  ))
}

function pathClearsStaticObstacles(path: Vector3Tuple[]) {
  return staticObstacleDefinitions.every((obstacle) => pathClearsObstacle(path, obstacle))
}

function remainingPathDistance(path: Vector3Tuple[], position: Vector3Tuple) {
  if (path.length < 2) return 0

  const totalDistance = pathDistance(path)
  let walked = 0
  let nearestWalked = 0
  let nearestDistance = Number.POSITIVE_INFINITY

  for (let index = 1; index < path.length; index += 1) {
    const previous = path[index - 1]
    const current = path[index]
    const segmentLength = distanceBetween(previous, current)

    if (segmentLength <= 0.000001) continue

    const vx = current[0] - previous[0]
    const vz = current[2] - previous[2]
    const wx = position[0] - previous[0]
    const wz = position[2] - previous[2]
    const ratio = clamp((wx * vx + wz * vz) / (segmentLength * segmentLength), 0, 1)
    const projection: Vector3Tuple = [
      previous[0] + vx * ratio,
      0,
      previous[2] + vz * ratio,
    ]
    const distanceToSegment = distanceBetween(position, projection)

    if (distanceToSegment < nearestDistance) {
      nearestDistance = distanceToSegment
      nearestWalked = walked + segmentLength * ratio
    }

    walked += segmentLength
  }

  return Math.max(totalDistance - nearestWalked, 0)
}

function compactPath(path: Vector3Tuple[]) {
  return path.reduce<Vector3Tuple[]>((points, point) => {
    const previous = points[points.length - 1]

    if (previous && distanceBetween(previous, point) < 0.04) return points

    points.push(point)
    return points
  }, [])
}

function interpolatePath(path: Vector3Tuple[], progress: number): Vector3Tuple {
  if (path.length === 0) return startPoint
  if (path.length === 1) return path[0]

  const distance = pathDistance(path)
  if (distance <= 0) return path[0]

  const targetDistance = distance * clamp(progress / 100, 0, 1)
  let walked = 0

  for (let index = 1; index < path.length; index += 1) {
    const previous = path[index - 1]
    const current = path[index]
    const dx = current[0] - previous[0]
    const dz = current[2] - previous[2]
    const segmentLength = Math.sqrt(dx * dx + dz * dz)

    if (walked + segmentLength >= targetDistance) {
      const ratio = segmentLength === 0 ? 0 : (targetDistance - walked) / segmentLength

      return [
        round(previous[0] + dx * ratio, 3),
        0,
        round(previous[2] + dz * ratio, 3),
      ]
    }

    walked += segmentLength
  }

  return path[path.length - 1]
}

function samplePath(path: Vector3Tuple[], progress: number, fallbackHeading = 0) {
  if (path.length === 0) {
    return {
      position: startPoint,
      heading: fallbackHeading,
    }
  }

  if (path.length === 1) {
    return {
      position: path[0],
      heading: fallbackHeading,
    }
  }

  const distance = pathDistance(path)
  if (distance <= 0) {
    return {
      position: path[0],
      heading: fallbackHeading,
    }
  }

  const targetDistance = distance * clamp(progress / 100, 0, 1)
  let walked = 0

  for (let index = 1; index < path.length; index += 1) {
    const previous = path[index - 1]
    const current = path[index]
    const segmentLength = distanceBetween(previous, current)

    if (walked + segmentLength >= targetDistance) {
      const ratio = segmentLength === 0 ? 0 : (targetDistance - walked) / segmentLength
      const position: Vector3Tuple = [
        round(previous[0] + (current[0] - previous[0]) * ratio, 3),
        0,
        round(previous[2] + (current[2] - previous[2]) * ratio, 3),
      ]

      return {
        position,
        heading: headingBetween(previous, current, fallbackHeading),
      }
    }

    walked += segmentLength
  }

  return {
    position: path[path.length - 1],
    heading: headingBetween(path[path.length - 2], path[path.length - 1], fallbackHeading),
  }
}

function createDirectPath(start: Vector3Tuple, targetPosition: Vector3Tuple): Vector3Tuple[] {
  return compactPath([start, targetPosition])
}

function segmentProgress(point: Vector3Tuple, start: Vector3Tuple, end: Vector3Tuple) {
  const dx = end[0] - start[0]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dz * dz

  if (lengthSquared <= 0.000001) return 0

  return clamp(
    ((point[0] - start[0]) * dx + (point[2] - start[2]) * dz) / lengthSquared,
    0,
    1,
  )
}

function createSimpleDetourCandidate(
  start: Vector3Tuple,
  targetPosition: Vector3Tuple,
  obstacles: StaticObstacleDefinition[],
  side: -1 | 1,
) {
  const dx = targetPosition[0] - start[0]
  const dz = targetPosition[2] - start[2]
  const length = Math.hypot(dx, dz)

  if (length <= 0.000001) return undefined

  const directionX = dx / length
  const directionZ = dz / length
  const normalX = -directionZ * side
  const normalZ = directionX * side
  const points: Vector3Tuple[] = [start]

  obstacles.forEach((obstacle, index) => {
    const clearance = getNavigationSafetyRadius(obstacle) + simpleDetourPadding
    const entry = index === 0
      ? [
        start[0] + normalX * clearance,
        0,
        start[2] + normalZ * clearance,
      ] as Vector3Tuple
      : [
        obstacle.position[0] - directionX * clearance + normalX * clearance,
        0,
        obstacle.position[2] - directionZ * clearance + normalZ * clearance,
      ] as Vector3Tuple
    const exit: Vector3Tuple = [
      obstacle.position[0] + directionX * clearance + normalX * clearance,
      0,
      obstacle.position[2] + directionZ * clearance + normalZ * clearance,
    ]

    points.push(entry, exit)
  })

  points.push(targetPosition)
  const path = compactPath(points)

  if (!path.every((position) => isPointWithinNavigableMap(position))) return undefined
  return pathClearsStaticObstacles(path) ? path : undefined
}

function createSimpleReroutePath(start: Vector3Tuple, targetPosition: Vector3Tuple) {
  const directPath = createDirectPath(start, targetPosition)

  if (pathClearsStaticObstacles(directPath)) return directPath

  const blockingObstacles = staticObstacleDefinitions
    .filter((obstacle) => !pathClearsObstacle(directPath, obstacle))
    .sort((left, right) => (
      segmentProgress(left.position, start, targetPosition)
      - segmentProgress(right.position, start, targetPosition)
    ))
  const candidates = ([-1, 1] as const)
    .map((side) => createSimpleDetourCandidate(start, targetPosition, blockingObstacles, side))
    .filter((path): path is Vector3Tuple[] => Boolean(path))
    .sort((left, right) => pathDistance(left) - pathDistance(right))

  return candidates[0]
}

function createWaypoints(robot: ConsoleRobot, path: Vector3Tuple[]): RobotWaypoint[] {
  const target = robot.currentTask?.target ?? 'Start point'
  const progress = robot.taskProgress
  const bypassLabel = path.length > 2
    ? 'Obstacle bypass'
    : 'Obstacle check'

  if (path.length === 0) {
    return [
      {
        id: `${robot.id}-start`,
        name: 'Start point',
        zone: 'Patrol staging area',
        position: robot.position,
        reached: true,
      },
    ]
  }

  return [
    {
      id: `${robot.id}-start`,
      name: 'Start point',
      zone: 'Patrol staging area',
      position: path[0],
      reached: progress > 5,
    },
    {
      id: `${robot.id}-obstacle`,
      name: bypassLabel,
      zone: 'Warehouse aisle',
      position: path[Math.max(Math.floor(path.length / 2), 1)],
      reached: progress > 55,
    },
    {
      id: `${robot.id}-target`,
      name: target,
      zone: 'Inspection target',
      position: path[path.length - 1],
      reached: progress >= 100,
    },
  ]
}

function getSensor(robot: ConsoleRobot, sensorId: string) {
  return robot.sensors.find((sensor) => sensor.id === sensorId)
}

function updateSensorHealth(
  robot: ConsoleRobot,
  sensorId: string,
  health: RobotSensorState['health'],
  value: string,
) {
  const sensor = getSensor(robot, sensorId)
  if (!sensor) return

  sensor.health = health
  sensor.value = value
}

function createObstacleAlert(
  robot: ConsoleRobot,
  level: RobotObstacleAlert['level'] = 'danger',
  obstacle?: StaticObstacleDefinition,
): RobotObstacleAlert {
  const target = robot.currentTask?.target ?? 'Point A'

  if (obstacle) {
    return createStaticObstacleAlertFromDefinition(robot.position, obstacle, level)
  }

  return createStaticObstacleAlert(robot.position, target, level)
}

function resetObstaclesToMap(robot: ConsoleRobot) {
  robot.obstacles = createStaticObstacleAlerts(robot.position)
}

function upsertObstacle(robot: ConsoleRobot, alert: RobotObstacleAlert) {
  const index = robot.obstacles.findIndex((item) => item.id === alert.id)

  if (index === -1) {
    robot.obstacles = [alert, ...robot.obstacles]
    return
  }

  robot.obstacles[index] = alert
}

function updateObstacleDistances(robot: ConsoleRobot) {
  robot.obstacles = robot.obstacles.map((alert) => {
    if (!alert.position) return alert

    return {
      ...alert,
      distance: `${round(distanceBetween(robot.position, alert.position) * mapMetersPerSceneUnit, 1)} m`,
    }
  })
}

function findStopProgressBeforeObstacle(
  path: Vector3Tuple[],
  obstacle: StaticObstacleDefinition,
  fromProgress: number,
  toProgress: number,
) {
  if (isPositionInsideObstacleEnvelope(interpolatePath(path, fromProgress), obstacle)) {
    return round(fromProgress, 3)
  }

  let previousProgress = fromProgress

  while (previousProgress < toProgress) {
    const progress = Math.min(previousProgress + 0.25, toProgress)
    const position = interpolatePath(path, progress)

    if (isPositionInsideObstacleEnvelope(position, obstacle)) {
      let safeProgress = previousProgress
      let blockedProgress = progress

      for (let iteration = 0; iteration < 12; iteration += 1) {
        const midpoint = (safeProgress + blockedProgress) / 2

        if (isPositionInsideObstacleEnvelope(interpolatePath(path, midpoint), obstacle)) {
          blockedProgress = midpoint
        } else {
          safeProgress = midpoint
        }
      }

      return round(Math.max(safeProgress - safeStopProgressGap, fromProgress), 3)
    }

    previousProgress = progress
  }

  return undefined
}

function findSafetyStopOnPath(
  path: Vector3Tuple[],
  fromProgress: number,
  toProgress: number,
) {
  return staticObstacleDefinitions.reduce<{
    obstacle: StaticObstacleDefinition
    stopProgress: number
  } | undefined>((nearest, obstacle) => {
    if (pathClearsObstacle(path, obstacle)) return nearest

    const stopProgress = findStopProgressBeforeObstacle(path, obstacle, fromProgress, toProgress)

    if (stopProgress === undefined) return nearest
    if (!nearest || stopProgress < nearest.stopProgress) {
      return {
        obstacle,
        stopProgress,
      }
    }

    return nearest
  }, undefined)
}

function normalizeSensors(robot: ConsoleRobot) {
  if (robot.runState === 'offline') {
    updateSensorHealth(robot, 'front-lidar', 'offline', 'No feed')
    updateSensorHealth(robot, 'front-camera', 'offline', 'No feed')
    updateSensorHealth(robot, 'ultrasonic-ring', 'offline', '--')
    return
  }

  if (robot.runState === 'blocked') {
    updateSensorHealth(robot, 'front-lidar', 'warning', 'Obstacle locked')
    updateSensorHealth(robot, 'front-camera', 'normal', '1080p')
    updateSensorHealth(robot, 'ultrasonic-ring', 'warning', 'Close object')
    return
  }

  updateSensorHealth(robot, 'front-lidar', 'normal', '32 fps')
  updateSensorHealth(robot, 'front-camera', 'normal', '1080p')
  updateSensorHealth(robot, 'ultrasonic-ring', 'normal', '8 nodes')
}

function hasActiveAlert(robot: ConsoleRobot) {
  return robot.obstacles.some((alert) => alert.level === 'warning' || alert.level === 'danger')
}

function applyHealthStatus(robot: ConsoleRobot) {
  if (robot.runState === 'offline') {
    robot.status = 'offline'
    return
  }

  if (robot.runState === 'blocked' || hasActiveAlert(robot) || robot.battery <= 25) {
    robot.status = 'warning'
    return
  }

  robot.status = 'online'
}

function appendCommandLog(
  robot: ConsoleRobot,
  command: RobotCommandType,
  label: string,
  level: 'info' | 'warning' | 'danger' = 'info',
) {
  const at = Date.now()

  robot.commandLog = [
    {
      id: createCommandId(robot.id, command, at),
      at,
      robotId: robot.id,
      command,
      label,
      level,
    },
    ...robot.commandLog,
  ].slice(0, 16)
}

function makeResult(ok: boolean, reason?: string): RuntimeCommandResult {
  return reason ? { ok, reason } : { ok }
}

export class MockRobotRuntime {
  readyState: ReadyState = 'connecting'
  onopen?: (event: MockSocketEvent) => void
  onmessage?: (event: MockSocketMessageEvent) => void
  onclose?: (event: MockSocketEvent) => void

  private intervalId?: number
  private openTimeoutId?: number
  private sequence = 0
  private robots = createRuntimeFleet()
  private routeProgress = new Map<string, number>()
  private lastSimulationAt?: number

  start() {
    if (this.intervalId || this.openTimeoutId) return

    this.readyState = 'connecting'
    this.openTimeoutId = window.setTimeout(() => {
      this.openTimeoutId = undefined
      if (this.readyState === 'closed') return

      this.readyState = 'open'
      this.onopen?.({ type: 'open' })
      this.emitBatch()
      this.intervalId = window.setInterval(() => this.emitBatch(), simulationTickMilliseconds)
    }, 350)
  }

  close() {
    if (this.openTimeoutId) {
      window.clearTimeout(this.openTimeoutId)
      this.openTimeoutId = undefined
    }

    if (this.intervalId) {
      window.clearInterval(this.intervalId)
      this.intervalId = undefined
    }

    this.readyState = 'closed'
    this.lastSimulationAt = undefined
    this.onclose?.({ type: 'close' })
  }

  dispatchTask(robotId: string, input: DispatchTaskInput) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')
    const targetPosition = getTargetPosition(input.target, input.targetPosition)
    const nextPath = input.path ?? createDirectPath(robot.position, targetPosition)

    if (
      !isPointWithinNavigableMap(targetPosition)
      || !nextPath.every((position) => isPointWithinNavigableMap(position))
    ) {
      return makeResult(false, 'Target outside navigable map')
    }

    const now = Date.now()
    const task: RobotTask = {
      id: `${robot.id}-${input.target}-${now}`,
      type: input.type,
      title: input.title,
      target: input.target,
      targetPosition: input.targetPosition,
      priority: input.priority ?? 'normal',
      createdAt: now,
    }

    robot.currentTask = task
    robot.task = task.title
    robot.taskProgress = 0
    robot.runState = 'moving'
    robot.mode = 'Autonomous'
    robot.speed = 0
    robot.location = 'Patrol aisle'
    robot.path = nextPath
    robot.heading = samplePath(robot.path, 0, robot.heading).heading
    resetObstaclesToMap(robot)
    robot.waypoints = createWaypoints(robot, robot.path)
    this.routeProgress.set(robot.id, 0)
    appendCommandLog(robot, 'dispatchTask', `Dispatch to ${input.target} accepted`)
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  pauseTask(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')
    if (robot.runState !== 'moving' && robot.runState !== 'rerouting') {
      return makeResult(false, 'AMR is not moving')
    }

    robot.runState = 'paused'
    robot.mode = 'Manual hold'
    robot.speed = 0
    appendCommandLog(robot, 'pauseTask', 'Task paused', 'warning')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  resumeTask(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')
    if (robot.runState !== 'paused') return makeResult(false, 'AMR is not paused')

    robot.runState = 'moving'
    robot.mode = 'Autonomous'
    robot.task = robot.currentTask?.title ?? robot.task
    appendCommandLog(robot, 'resumeTask', 'Task resumed')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  returnToDock(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')

    const now = Date.now()
    robot.currentTask = {
      id: `${robot.id}-return-${now}`,
      type: 'return',
      title: 'Return to start point',
      target: 'Start point',
      priority: 'normal',
      createdAt: now,
    }
    robot.runState = 'moving'
    robot.task = 'Return to start point'
    robot.taskProgress = 0
    robot.mode = 'Autonomous'
    robot.path = [robot.position, startPoint]
    robot.heading = samplePath(robot.path, 0, robot.heading).heading
    resetObstaclesToMap(robot)
    robot.waypoints = createWaypoints(robot, robot.path)
    this.routeProgress.set(robot.id, 0)
    appendCommandLog(robot, 'returnToDock', 'Return command accepted')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  emergencyStop(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')

    robot.runState = 'blocked'
    robot.status = 'warning'
    robot.mode = 'Safety hold'
    robot.speed = 0
    robot.task = 'Emergency stop'
    upsertObstacle(robot, createObstacleAlert(robot))
    normalizeSensors(robot)
    appendCommandLog(robot, 'emergencyStop', 'Emergency stop engaged', 'danger')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  confirmSafetyHold(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState !== 'blocked') return makeResult(false, 'AMR is not in a safety hold')

    robot.mode = 'Safety hold'
    robot.speed = 0
    appendCommandLog(robot, 'confirmSafetyHold', 'Safety stop confirmed by operator', 'warning')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  resetTask(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')

    robot.currentTask = null
    robot.runState = 'idle'
    robot.task = 'Waiting for dispatch'
    robot.taskProgress = 0
    robot.speed = 0
    robot.mode = 'Manual hold'
    robot.location = 'Start point'
    robot.position = startPoint
    robot.heading = 0
    robot.path = []
    resetObstaclesToMap(robot)
    robot.waypoints = createWaypoints(robot, robot.path)
    this.routeProgress.delete(robot.id)
    appendCommandLog(robot, 'resetTask', 'Task reset')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  reroutePath(robotId: string, path?: Vector3Tuple[]) {
    const robot = this.findRobot(robotId)
    if (!robot) return makeResult(false, 'Robot not found')
    if (robot.runState === 'offline') return makeResult(false, 'Robot is offline')
    if (robot.runState !== 'blocked' && !path) return makeResult(false, 'No blocked route to reroute')

    const target = robot.currentTask?.target ?? 'Point A'
    const targetPosition = getTargetPosition(target, robot.currentTask?.targetPosition)
    const nextPath = path ?? createSimpleReroutePath(robot.position, targetPosition)

    if (!nextPath) return makeResult(false, 'No simple reroute path found')
    if (!pathClearsStaticObstacles(nextPath)) {
      return makeResult(false, 'Reroute path still intersects obstacle envelope')
    }

    robot.path = nextPath
    robot.heading = samplePath(nextPath, 0, robot.heading).heading
    robot.runState = 'rerouting'
    robot.task = 'Rerouting around obstacle'
    robot.mode = 'Autonomous planning'
    robot.speed = 0
    robot.taskProgress = Math.max(robot.taskProgress, 52)
    robot.obstacles = robot.obstacles.map((alert) => (
      alert.level === 'danger'
        ? {
          ...alert,
          level: 'normal',
          label: 'Obstacle outside rerouted path',
          distance: `${round(distanceBetween(robot.position, alert.position ?? robot.position) * mapMetersPerSceneUnit, 1)} m`,
        }
        : alert
    ))
    robot.waypoints = createWaypoints(robot, nextPath)
    this.routeProgress.set(robot.id, 0)
    appendCommandLog(robot, 'reroutePath', 'Reroute plan generated')
    this.emitRobot(robot.id)

    return makeResult(true)
  }

  private emitBatch() {
    const at = Date.now()
    const elapsedSeconds = this.lastSimulationAt === undefined
      ? 0
      : Math.max((at - this.lastSimulationAt) / 1000, 0)
    this.lastSimulationAt = at
    this.sequence += 1

    this.robots.forEach((robot) => {
      this.tickRobot(robot, at, elapsedSeconds)
      this.emitFrame(robot, at)
    })
  }

  private emitRobot(robotId: string) {
    const robot = this.findRobot(robotId)
    if (!robot) return

    const at = Date.now()
    this.emitFrame(robot, at)
  }

  private emitFrame(robot: ConsoleRobot, at: number) {
    const frame: RobotTelemetryFrame = {
      robotId: robot.id,
      sequence: this.sequence,
      at,
      status: robot.status,
      battery: robot.battery,
      speed: robot.speed,
      signal: robot.signal,
      temperature: robot.temperature,
      runState: robot.runState,
      task: robot.task,
      taskProgress: robot.taskProgress,
      currentTask: robot.currentTask,
      mode: robot.mode,
      location: robot.location,
      position: robot.position,
      heading: robot.heading,
      path: robot.path,
      waypoints: robot.waypoints,
      obstacles: robot.obstacles,
      sensors: robot.sensors,
      commandLog: robot.commandLog,
      lastSeen: robot.lastSeen,
    }

    this.onmessage?.({ data: JSON.stringify(frame) })
  }

  private tickRobot(robot: ConsoleRobot, at: number, elapsedSeconds: number) {
    this.advanceRunState(robot, elapsedSeconds)
    this.advanceTelemetry(robot, at, elapsedSeconds)
    normalizeSensors(robot)
    applyHealthStatus(robot)
  }

  private advanceRunState(robot: ConsoleRobot, elapsedSeconds: number) {
    if (robot.runState === 'offline') return

    if (robot.runState === 'rerouting') {
      robot.runState = 'moving'
      robot.task = robot.currentTask?.title ?? 'Moving to target'
      robot.mode = 'Autonomous'
      appendCommandLog(robot, 'reroutePath', 'Reroute accepted')
    }

    if (robot.runState !== 'moving') return

    const target = robot.currentTask?.target ?? 'Point A'
    const targetPosition = getTargetPosition(target, robot.currentTask?.targetPosition)
    const currentRouteProgress = this.routeProgress.get(robot.id) ?? 0
    const routeDistanceMeters = pathDistance(robot.path) * mapMetersPerSceneUnit
    const traveledDistanceMeters = navigationCruiseSpeedMetersPerSecond * elapsedSeconds
    const progressDelta = routeDistanceMeters > 0
      ? traveledDistanceMeters / routeDistanceMeters * 100
      : 100
    const nextRouteProgress = clamp(currentRouteProgress + progressDelta, 0, 100)
    const nextSample = samplePath(robot.path, nextRouteProgress, robot.heading)
    const detectedObstacle = findSafetyStopOnPath(
      robot.path,
      currentRouteProgress,
      nextRouteProgress,
    )

    if (detectedObstacle) {
      this.routeProgress.set(robot.id, detectedObstacle.stopProgress)
      const stopSample = samplePath(robot.path, detectedObstacle.stopProgress, robot.heading)
      robot.position = stopSample.position
      robot.heading = stopSample.heading
      robot.taskProgress = round(clamp(detectedObstacle.stopProgress * 1.08, 0, 42), 1)
      robot.runState = 'blocked'
      robot.status = 'warning'
      robot.mode = 'Safety hold'
      robot.speed = 0
      robot.task = 'Obstacle detected'
      upsertObstacle(robot, createObstacleAlert(robot, 'danger', detectedObstacle.obstacle))
      appendCommandLog(robot, 'emergencyStop', 'Obstacle detected by front LiDAR', 'danger')
      return
    }

    this.routeProgress.set(robot.id, nextRouteProgress)

    if (nextRouteProgress >= 100) {
      robot.position = targetPosition
      robot.heading = nextSample.heading
      robot.runState = 'arrived'
      robot.task = `Arrived at ${target}`
      robot.taskProgress = 100
      robot.speed = 0
      robot.mode = 'Manual hold'
      robot.location = target
      resetObstaclesToMap(robot)
      appendCommandLog(robot, 'resetTask', 'Target reached')
      return
    }

    robot.taskProgress = round(clamp(Math.max(robot.taskProgress, nextRouteProgress), 0, 99), 1)
  }

  private advanceTelemetry(robot: ConsoleRobot, at: number, elapsedSeconds: number) {
    if (robot.runState === 'offline') {
      robot.speed = 0
      robot.signal = 0
      robot.temperature = round(31 + wave(this.sequence, 0.11) * 0.5, 1)
      robot.lastSeen = `${12 + (this.sequence % 4)} min ago`
      return
    }

    if (robot.runState === 'idle' || robot.runState === 'arrived') {
      robot.speed = 0
      robot.signal = Math.round(clamp(97 + wave(this.sequence, 0.045) * 1.2, 94, 100))
      robot.temperature = round(clamp(robot.temperature - 0.04, 30, 42), 1)
      robot.lastSeen = 'Live'
      robot.waypoints = createWaypoints(robot, robot.path)
      return
    }

    if (robot.runState === 'paused' || robot.runState === 'blocked' || robot.runState === 'rerouting') {
      robot.speed = 0
      robot.signal = Math.round(clamp(94 + wave(this.sequence, 0.06) * 1.5, 90, 98))
      robot.temperature = round(clamp(robot.temperature + 0.04 + wave(this.sequence, 0.2) * 0.25, 31, 48), 1)
      robot.battery = round(clamp(robot.battery - elapsedSeconds * 0.004, 0, 100), 3)
      robot.lastSeen = 'Live'
      robot.waypoints = createWaypoints(robot, robot.path)
      return
    }

    const routeProgress = this.routeProgress.get(robot.id) ?? 0
    robot.speed = navigationCruiseSpeedMetersPerSecond
    robot.signal = Math.round(clamp(95 + wave(this.sequence, 0.055) * 1.5, 91, 99))
    robot.temperature = round(clamp(robot.temperature + wave(this.sequence, 0.21) * 0.35, 30, 46), 1)
    robot.battery = round(clamp(robot.battery - elapsedSeconds * 0.02, 0, 100), 3)
    const sample = samplePath(robot.path, routeProgress, robot.heading)
    robot.position = sample.position
    robot.heading = sample.heading
    updateObstacleDistances(robot)
    robot.waypoints = createWaypoints(robot, robot.path)
    robot.lastSeen = 'Live'
    robot.updatedAt = at
  }

  private findRobot(robotId: string) {
    return this.robots.find((robot) => robot.id === robotId)
  }
}

export function estimatePathDistance(path: Vector3Tuple[]) {
  return pathDistance(path)
}

export function estimateRemainingPathDistance(path: Vector3Tuple[], position: Vector3Tuple) {
  return remainingPathDistance(path, position)
}
