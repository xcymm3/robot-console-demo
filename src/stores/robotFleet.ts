import { computed, reactive } from 'vue'
import type { Vector3Tuple } from '@xcymm3/tres-insight'
import { createInitialFleet } from '../data/initialFleet'
import { mapMetersPerSceneUnit } from '../data/mapLayout'
import {
  estimatePathDistance,
  estimateRemainingPathDistance,
  MockRobotRuntime,
  type DispatchTaskInput,
} from '../mocks/mockRobotRuntime'
import type {
  ConnectionState,
  ConsoleRobot,
  ConsoleRobotStatus,
  RobotObstacleAlert,
  RobotTelemetryFrame,
  StepState,
} from '../types/robot'

const statusLabel: Record<ConsoleRobotStatus, string> = {
  online: 'Online',
  warning: 'Warning',
  offline: 'Offline',
}

const connectionLabel: Record<ConnectionState, string> = {
  connecting: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
}

const state = reactive({
  robots: createInitialFleet(),
  selectedRobotId: 'rb-01',
  connectionState: 'connecting' as ConnectionState,
  messageCount: 0,
  lastFrameAt: 0,
})

let telemetryRuntime: MockRobotRuntime | undefined

const robots = computed(() => state.robots)
const selectedRobot = computed(() => (
  state.robots.find((robot) => robot.id === state.selectedRobotId) ?? state.robots[0]
))
const selectedRobotInitials = computed(() => selectedRobot.value.name.slice(0, 2).toUpperCase())
const selectedRobotSensors = computed(() => selectedRobot.value.sensors)
const selectedRobotCommandLog = computed(() => selectedRobot.value.commandLog)
const selectedRobotObstacles = computed<RobotObstacleAlert[]>(() => {
  if (selectedRobot.value.status === 'offline') {
    return [
      {
        id: 'obs-offline',
        label: 'No live obstacle feed',
        distance: '--',
        level: 'normal',
        source: 'mockTelemetry',
        detectedBy: 'No feed',
      },
    ]
  }

  if (selectedRobot.value.obstacles.length === 0) {
    return [
      {
        id: 'obs-clear',
        label: 'Path clear',
        distance: '--',
        level: 'normal',
        source: 'mockTelemetry',
        detectedBy: 'Front LiDAR',
      },
    ]
  }

  return selectedRobot.value.obstacles
})

const taskSteps = computed<Array<{ label: string, state: StepState }>>(() => {
  const robot = selectedRobot.value
  const offline = robot.status === 'offline'
  const blocked = robot.runState === 'blocked'
  const moving = robot.runState === 'moving'
  const rerouting = robot.runState === 'rerouting'
  const arrived = robot.runState === 'arrived'

  return [
    {
      label: 'Dispatch accepted',
      state: offline ? 'pending' : robot.taskProgress > 0 || arrived || blocked ? 'done' : 'active',
    },
    {
      label: 'Move to target',
      state: offline
        ? 'pending'
        : arrived || blocked || rerouting || robot.taskProgress >= 42
          ? 'done'
          : moving
            ? 'active'
            : 'pending',
    },
    {
      label: 'Obstacle check',
      state: offline
        ? 'pending'
        : blocked
          ? 'active'
          : rerouting || robot.taskProgress >= 55 || arrived
            ? 'done'
            : 'pending',
    },
    {
      label: 'Target reached',
      state: offline ? 'pending' : arrived ? 'done' : rerouting || moving ? 'active' : 'pending',
    },
  ]
})

const pathPlan = computed(() => {
  const robot = selectedRobot.value
  const totalDistanceMeters = estimatePathDistance(robot.path) * mapMetersPerSceneUnit
  const remainingDistanceMeters = estimateRemainingPathDistance(robot.path, robot.position) * mapMetersPerSceneUnit
  const etaSeconds = robot.speed > 0.05 ? Math.ceil(remainingDistanceMeters / robot.speed) : 0

  return {
    distance: robot.path.length > 1 ? `${remainingDistanceMeters.toFixed(1)} m / ${totalDistanceMeters.toFixed(1)} m` : '0.0 m',
    eta: etaSeconds > 0 ? formatEta(etaSeconds) : '--',
    mode: getPathPlanMode(robot),
    waypoints: robot.waypoints,
  }
})

const connectionState = computed(() => state.connectionState)
const readableConnectionState = computed(() => connectionLabel[state.connectionState])
const messageCount = computed(() => state.messageCount)
const lastFrameAt = computed(() => state.lastFrameAt)

function selectRobot(robotId: string) {
  if (state.robots.some((robot) => robot.id === robotId)) {
    state.selectedRobotId = robotId
  }
}

function connectTelemetry() {
  if (telemetryRuntime) return

  state.connectionState = 'connecting'
  telemetryRuntime = new MockRobotRuntime()
  telemetryRuntime.onopen = () => {
    state.connectionState = 'live'
  }
  telemetryRuntime.onmessage = (event) => {
    applyTelemetryFrame(JSON.parse(event.data) as RobotTelemetryFrame)
  }
  telemetryRuntime.onclose = () => {
    state.connectionState = 'reconnecting'
  }
  telemetryRuntime.start()
}

function disconnectTelemetry() {
  telemetryRuntime?.close()
  telemetryRuntime = undefined
}

function applyTelemetryFrame(frame: RobotTelemetryFrame) {
  const robot = state.robots.find((item) => item.id === frame.robotId)
  if (!robot) return

  assignIfPresent(robot, 'status', frame.status)
  assignIfPresent(robot, 'battery', frame.battery)
  assignIfPresent(robot, 'speed', frame.speed)
  assignIfPresent(robot, 'signal', frame.signal)
  assignIfPresent(robot, 'temperature', frame.temperature)
  assignIfPresent(robot, 'runState', frame.runState)
  assignIfPresent(robot, 'task', frame.task)
  assignIfPresent(robot, 'taskProgress', frame.taskProgress)
  assignIfPresent(robot, 'currentTask', frame.currentTask)
  assignIfPresent(robot, 'mode', frame.mode)
  assignIfPresent(robot, 'location', frame.location)
  assignIfPresent(robot, 'position', frame.position)
  assignIfPresent(robot, 'heading', frame.heading)
  assignIfPresent(robot, 'path', frame.path)
  assignIfPresent(robot, 'waypoints', frame.waypoints)
  assignIfPresent(robot, 'obstacles', frame.obstacles)
  assignIfPresent(robot, 'sensors', frame.sensors)
  assignIfPresent(robot, 'commandLog', frame.commandLog)
  assignIfPresent(robot, 'lastSeen', frame.lastSeen)

  robot.updatedAt = frame.at
  state.lastFrameAt = frame.at
  state.messageCount += 1
}

function dispatchTask(input: DispatchTaskInput, robotId = state.selectedRobotId) {
  return telemetryRuntime?.dispatchTask(robotId, input) ?? createRuntimeDisconnectedResult()
}

function pauseTask(robotId = state.selectedRobotId) {
  return telemetryRuntime?.pauseTask(robotId) ?? createRuntimeDisconnectedResult()
}

function resumeTask(robotId = state.selectedRobotId) {
  return telemetryRuntime?.resumeTask(robotId) ?? createRuntimeDisconnectedResult()
}

function returnToDock(robotId = state.selectedRobotId) {
  return telemetryRuntime?.returnToDock(robotId) ?? createRuntimeDisconnectedResult()
}

function emergencyStop(robotId = state.selectedRobotId) {
  return telemetryRuntime?.emergencyStop(robotId) ?? createRuntimeDisconnectedResult()
}

function confirmSafetyHold(robotId = state.selectedRobotId) {
  return telemetryRuntime?.confirmSafetyHold(robotId) ?? createRuntimeDisconnectedResult()
}

function resetTask(robotId = state.selectedRobotId) {
  return telemetryRuntime?.resetTask(robotId) ?? createRuntimeDisconnectedResult()
}

function reroutePath(path?: Vector3Tuple[], robotId = state.selectedRobotId) {
  return telemetryRuntime?.reroutePath(robotId, path) ?? createRuntimeDisconnectedResult()
}

function assignIfPresent<Key extends keyof ConsoleRobot>(
  robot: ConsoleRobot,
  key: Key,
  value: ConsoleRobot[Key] | undefined,
) {
  if (value !== undefined) {
    robot[key] = value
  }
}

function formatEta(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

function getPathPlanMode(robot: ConsoleRobot) {
  if (robot.status === 'offline') return 'Awaiting telemetry'
  if (robot.runState === 'blocked') return 'Blocked'
  if (robot.runState === 'paused') return 'Paused'
  if (robot.runState === 'planning') return 'Planning'
  if (robot.runState === 'moving') return 'Moving'
  if (robot.runState === 'rerouting') return 'Rerouting'
  if (robot.runState === 'arrived') return 'Arrived'
  if (robot.runState === 'returning') return 'Returning'
  if (robot.runState === 'charging') return 'Charging'
  if (robot.status === 'warning') return 'Reroute pending'

  return 'Optimized'
}

function createRuntimeDisconnectedResult() {
  return {
    ok: false,
    reason: 'Telemetry runtime is not connected',
  }
}

export function useRobotFleetStore() {
  return {
    robots,
    selectedRobot,
    selectedRobotInitials,
    selectedRobotSensors,
    selectedRobotCommandLog,
    selectedRobotObstacles,
    taskSteps,
    pathPlan,
    connectionState,
    readableConnectionState,
    messageCount,
    lastFrameAt,
    statusLabel,
    selectRobot,
    connectTelemetry,
    disconnectTelemetry,
    dispatchTask,
    pauseTask,
    resumeTask,
    returnToDock,
    emergencyStop,
    confirmSafetyHold,
    resetTask,
    reroutePath,
  }
}
