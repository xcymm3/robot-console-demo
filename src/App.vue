<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Activity,
  AlertTriangle,
  Battery,
  CarFront,
  CheckCircle2,
  CircleDot,
  CircleStop,
  ClipboardList,
  Gauge,
  Home,
  Languages,
  MapPin,
  MoreHorizontal,
  Navigation,
  Pause,
  PackageCheck,
  Play,
  Radio,
  Radar,
  RotateCcw,
  Route,
  Signal,
  Thermometer,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-vue-next'
import {
  RobotModelViewer,
  RobotViewport,
  SensorField,
  type RobotPartStatus,
  type Vector3Tuple,
} from '@xcymm3/tres-insight'
import {
  createRobotModelConfig,
  createRobotSceneConfig,
  createSensorFieldConfig,
  getRobotLidarPartStatus,
} from './adapters/tresInsightScene'
import MapTargetMarkers from './components/MapTargetMarkers.vue'
import MapTargetPicker from './components/MapTargetPicker.vue'
import {
  isPointWithinMapBounds,
  obstacleSafetyRadius,
  patrolTargets,
  robotSafetyRadius,
} from './data/mapLayout'
import { getStaticObstacleWithinRadius } from './data/staticObstacles'
import {
  getVehicleProfile,
  vehicleProfiles,
  type VehicleProfileId,
} from './data/vehicleProfiles'
import { useConsoleI18n } from './i18n/consoleI18n'
import { useRobotFleetStore } from './stores/robotFleet'
import type {
  AlertLevel,
  ObstacleSource,
  RobotObstacleAlert,
  RobotTaskPriority,
  RobotTaskType,
} from './types/robot'

interface RobotPartClickPayload {
  partId: string
  status: RobotPartStatus
  nativeEvent: unknown
}

interface ObstacleClickPayload {
  obstacle: {
    id: string
  }
  nativeEvent: unknown
}

interface PartMetadata {
  label: string
  subsystem: string
  description: string
}

interface VisualRobotPose {
  robotId: string
  position: Vector3Tuple
  heading: number
}

interface PoseAnimation {
  startedAt: number
  duration: number
  fromPosition: Vector3Tuple
  toPosition: Vector3Tuple
  fromHeading: number
  toHeading: number
}

interface MapTargetSelection {
  position: Vector3Tuple
  label: string
  distanceMeters: number
  etaSeconds: number
}

interface TaskPreset {
  id: string
  type: RobotTaskType
  title: string
  target: string
  defaultPriority: RobotTaskPriority
  description: string
}

type CommandFeedbackState = 'idle' | 'success' | 'error'

interface CommandFeedback {
  state: CommandFeedbackState
  message: string
}

const taskPresets: TaskPreset[] = [
  {
    id: 'point-a',
    type: 'move',
    title: 'Go to Point A',
    target: 'Point A',
    defaultPriority: 'normal',
    description: 'Dispatch AMR to inspection point A',
  },
  {
    id: 'point-b',
    type: 'move',
    title: 'Go to Point B',
    target: 'Point B',
    defaultPriority: 'normal',
    description: 'Dispatch AMR to inspection point B',
  },
  {
    id: 'start-point',
    type: 'return',
    title: 'Return to Start',
    target: 'Start point',
    defaultPriority: 'normal',
    description: 'Dispatch AMR back to start point',
  },
]

const partMetadata: Record<string, PartMetadata> = {
  base: {
    label: 'Base chassis',
    subsystem: 'Mobility',
    description: 'Primary load-bearing chassis and drive controller bay.',
  },
  body: {
    label: 'Compute body',
    subsystem: 'Control',
    description: 'Main compute enclosure, power routing, and control electronics.',
  },
  head: {
    label: 'Sensor head',
    subsystem: 'Perception',
    description: 'Forward perception mount and orientation reference.',
  },
  lidar: {
    label: 'Front LiDAR',
    subsystem: 'Perception',
    description: 'Long range scan source used for obstacle detection and local mapping.',
  },
  mast: {
    label: 'Sensor mast',
    subsystem: 'Structure',
    description: 'Rigid mount for elevated perception components.',
  },
  bumper: {
    label: 'Front bumper',
    subsystem: 'Mobility',
    description: 'Low front collision buffer and short-range contact guard.',
  },
  pelvis: {
    label: 'Pelvis module',
    subsystem: 'Mobility',
    description: 'Central hip module linking the torso and wheel legs.',
  },
  chest: {
    label: 'Chest sensor plate',
    subsystem: 'Perception',
    description: 'Forward sensor plate for chest-mounted perception modules.',
  },
  'left-wheel': {
    label: 'Left drive wheel',
    subsystem: 'Mobility',
    description: 'Left-side drive wheel and encoder feedback point.',
  },
  'right-wheel': {
    label: 'Right drive wheel',
    subsystem: 'Mobility',
    description: 'Right-side drive wheel and encoder feedback point.',
  },
  'rear-left-wheel': {
    label: 'Rear left drive wheel',
    subsystem: 'Mobility',
    description: 'Rear-left drive wheel and odometry feedback point.',
  },
  'rear-right-wheel': {
    label: 'Rear right drive wheel',
    subsystem: 'Mobility',
    description: 'Rear-right drive wheel and odometry feedback point.',
  },
  'left-arm': {
    label: 'Left arm',
    subsystem: 'Payload',
    description: 'Left upper arm used for gesture and payload assistance.',
  },
  'right-arm': {
    label: 'Right arm',
    subsystem: 'Payload',
    description: 'Right upper arm used for gesture and payload assistance.',
  },
  'left-forearm': {
    label: 'Left forearm',
    subsystem: 'Payload',
    description: 'Left lower arm for close-range payload interaction.',
  },
  'right-forearm': {
    label: 'Right forearm',
    subsystem: 'Payload',
    description: 'Right lower arm for close-range payload interaction.',
  },
  'left-leg': {
    label: 'Left wheel leg',
    subsystem: 'Mobility',
    description: 'Left support leg ending in a drive wheel.',
  },
  'right-leg': {
    label: 'Right wheel leg',
    subsystem: 'Mobility',
    description: 'Right support leg ending in a drive wheel.',
  },
  'front-left-leg': {
    label: 'Front left wheel leg',
    subsystem: 'Mobility',
    description: 'Front-left quadruped support leg ending in a wheel.',
  },
  'front-right-leg': {
    label: 'Front right wheel leg',
    subsystem: 'Mobility',
    description: 'Front-right quadruped support leg ending in a wheel.',
  },
  'rear-left-leg': {
    label: 'Rear left wheel leg',
    subsystem: 'Mobility',
    description: 'Rear-left quadruped support leg ending in a wheel.',
  },
  'rear-right-leg': {
    label: 'Rear right wheel leg',
    subsystem: 'Mobility',
    description: 'Rear-right quadruped support leg ending in a wheel.',
  },
  tail: {
    label: 'Rear antenna',
    subsystem: 'Perception',
    description: 'Rear mounted antenna and orientation marker.',
  },
  model: {
    label: 'Robot model',
    subsystem: 'Asset',
    description: 'Imported or procedural robot model root.',
  },
  'patrol-mast-base': {
    label: 'Patrol sensor mast',
    subsystem: 'Perception',
    description: 'Elevated sensor mast for patrol mapping and long-range scanning.',
  },
  'patrol-mast-mast': {
    label: 'Patrol sensor mast',
    subsystem: 'Perception',
    description: 'Elevated sensor mast for patrol mapping and long-range scanning.',
  },
  'work-arm-base': {
    label: 'Manipulator base',
    subsystem: 'Payload',
    description: 'Rotary base for the mobile manipulator payload.',
  },
  'work-arm-upper-arm': {
    label: 'Manipulator upper arm',
    subsystem: 'Payload',
    description: 'Primary lifting link for inspection and light handling tasks.',
  },
  'work-arm-forearm': {
    label: 'Manipulator forearm',
    subsystem: 'Payload',
    description: 'Secondary arm link for local reach adjustment.',
  },
  'work-arm-gripper': {
    label: 'Manipulator gripper',
    subsystem: 'Payload',
    description: 'End effector for light handling and close-range inspection.',
  },
  'work-beacon-beacon': {
    label: 'Work safety beacon',
    subsystem: 'Safety',
    description: 'Visible status indicator while the manipulator platform is active.',
  },
  'cargo-module-box': {
    label: 'Cargo module',
    subsystem: 'Payload',
    description: 'Enclosed cargo volume for small material transfers.',
  },
  'cargo-beacon-beacon': {
    label: 'Cargo safety beacon',
    subsystem: 'Safety',
    description: 'Visible status indicator for the cargo carrier.',
  },
}

const fleet = useRobotFleetStore()
const {
  selectedRobot,
  selectedRobotInitials,
  selectedRobotSensors: sensorStatuses,
  selectedRobotCommandLog,
  selectedRobotObstacles: obstacleAlerts,
  taskSteps,
  pathPlan,
  connectionState,
  connectTelemetry,
  disconnectTelemetry,
  dispatchTask,
  pauseTask,
  resumeTask,
  returnToDock,
  resetTask,
  confirmSafetyHold,
  reroutePath,
} = fleet
const {
  languageButtonLabel,
  t,
  text,
  toggleLocale,
} = useConsoleI18n()

const selectedPartId = ref('')
const selectedPartStatus = ref<RobotPartStatus>('normal')
const selectedObstacleId = ref('')
const selectedVehicleProfileId = ref<VehicleProfileId>('patrol')
const selectedTaskPresetId = ref(taskPresets[0].id)
const pendingMapTarget = ref<Vector3Tuple>()
const targetConfirmationOpen = ref(false)
const commandMenuOpen = ref(false)
const visualRobotPose = ref<VisualRobotPose>({
  robotId: '',
  position: [0, 0, 0],
  heading: 0,
})
const commandFeedback = ref<CommandFeedback>({
  state: 'idle',
  message: '',
})
const alertFeedback = ref<CommandFeedback>({
  state: 'idle',
  message: '',
})
const obstacleDecisionOpen = ref(false)
const dismissedObstacleDecisionKey = ref('')

let visualPoseAnimation: PoseAnimation | undefined
let visualPoseAnimationFrame: number | undefined

onMounted(() => {
  syncVisualRobotPose(true)
  connectTelemetry()
})

onBeforeUnmount(() => {
  if (visualPoseAnimationFrame !== undefined) {
    window.cancelAnimationFrame(visualPoseAnimationFrame)
  }

  disconnectTelemetry()
})

watch(
  () => selectedRobot.value.id,
  () => {
    selectedPartId.value = ''
    selectedPartStatus.value = 'normal'
    selectedObstacleId.value = ''
    commandFeedback.value = { state: 'idle', message: '' }
    alertFeedback.value = { state: 'idle', message: '' }
    obstacleDecisionOpen.value = false
    dismissedObstacleDecisionKey.value = ''
    pendingMapTarget.value = undefined
    targetConfirmationOpen.value = false
    commandMenuOpen.value = false
  },
)

watch(
  () => {
    const robot = selectedRobot.value

    return [robot.id, ...robot.position, robot.heading] as const
  },
  () => syncVisualRobotPose(),
  { immediate: true },
)

watch(
  () => obstacleAlerts.value.map((alert) => alert.id).join('|'),
  () => {
    if (selectedObstacleId.value && !obstacleAlerts.value.some((alert) => alert.id === selectedObstacleId.value)) {
      selectedObstacleId.value = ''
    }
  },
)

const taskProgress = computed(() => selectedRobot.value.taskProgress)

const selectedVehicleProfile = computed(() => getVehicleProfile(selectedVehicleProfileId.value))

const selectedTaskPreset = computed(() => (
  taskPresets.find((preset) => preset.id === selectedTaskPresetId.value) ?? taskPresets[0]
))

const selectedMapTarget = computed<MapTargetSelection | undefined>(() => {
  const position = pendingMapTarget.value
  if (!position) return undefined

  const distanceMeters = distanceBetweenPositions(selectedRobot.value.position, position) * 10

  return {
    position,
    label: formatMapTargetLabel(position),
    distanceMeters,
    etaSeconds: Math.max(Math.ceil(distanceMeters / 0.86), 1),
  }
})

const mapTargetMarkerPosition = computed(() => (
  pendingMapTarget.value ?? selectedRobot.value.currentTask?.targetPosition
))

const displayedPath = computed(() => (
  pendingMapTarget.value
    ? [selectedRobot.value.position, pendingMapTarget.value]
    : selectedRobot.value.path
))

const latestCommandLabel = computed(() => selectedRobotCommandLog.value[0]?.label ?? 'No command yet')

const canControlSelectedRobot = computed(() => (
  connectionState.value === 'live' && selectedRobot.value.status !== 'offline'
))

const canDispatchTask = computed(() => (
  canControlSelectedRobot.value && ['idle', 'arrived'].includes(selectedRobot.value.runState)
))

const canPauseTask = computed(() => (
  canControlSelectedRobot.value
  && ['moving', 'rerouting'].includes(selectedRobot.value.runState)
))

const canResumeTask = computed(() => (
  canControlSelectedRobot.value && selectedRobot.value.runState === 'paused'
))

const canRerouteSelectedRobot = computed(() => (
  canControlSelectedRobot.value
  && selectedRobot.value.runState === 'blocked'
  && activeAlertCount.value > 0
))

const commandLogItems = computed(() => selectedRobotCommandLog.value.slice(0, 3))

const activeAlertCount = computed(() => (
  obstacleAlerts.value.filter((alert) => alert.level === 'warning' || alert.level === 'danger').length
))

const activeObstacleDecision = computed<RobotObstacleAlert | undefined>(() => (
  selectedRobot.value.runState === 'blocked'
    ? obstacleAlerts.value.find(isRerouteAlert)
    : undefined
))

const obstacleDecisionKey = computed(() => {
  const alert = activeObstacleDecision.value

  return alert ? `${selectedRobot.value.id}:${alert.id}` : ''
})

watch(
  obstacleDecisionKey,
  (key) => {
    if (!key) {
      obstacleDecisionOpen.value = false
      dismissedObstacleDecisionKey.value = ''
      return
    }

    if (dismissedObstacleDecisionKey.value !== key) {
      selectedObstacleId.value = activeObstacleDecision.value?.id ?? ''
      obstacleDecisionOpen.value = true
    }
  },
  { immediate: true },
)

const activeWaypointIndex = computed(() => {
  const nextIndex = pathPlan.value.waypoints.findIndex((waypoint) => !waypoint.reached)

  return nextIndex === -1 ? Math.max(pathPlan.value.waypoints.length - 1, 0) : nextIndex
})

const selectedPartDetail = computed(() => {
  if (!selectedPartId.value) return undefined

  const metadata = getPartMetadata(selectedPartId.value)

  return {
    ...metadata,
    id: selectedPartId.value,
    status: selectedPartStatus.value,
    telemetry: getPartTelemetry(selectedPartId.value),
  }
})

const selectedObstacleDetail = computed<RobotObstacleAlert | undefined>(() => {
  if (!selectedObstacleId.value) return undefined

  return obstacleAlerts.value.find((alert) => alert.id === selectedObstacleId.value)
})

const sceneConfig = computed(() => createRobotSceneConfig())

const visualRobot = computed(() => {
  const robot = selectedRobot.value
  const pose = visualRobotPose.value

  if (pose.robotId !== robot.id) return robot

  return {
    ...robot,
    position: pose.position,
    heading: pose.heading,
  }
})

const lidarPartStatus = computed<RobotPartStatus | undefined>(() => getRobotLidarPartStatus(selectedRobot.value))

const robotConfig = computed(() => createRobotModelConfig({
  robot: visualRobot.value,
  vehicleProfile: selectedVehicleProfile.value,
  selectedPartId: selectedPartId.value,
  lidarPartStatus: lidarPartStatus.value,
}))

const sensorFieldConfig = computed(() => createSensorFieldConfig({
  robot: visualRobot.value,
  vehicleProfile: selectedVehicleProfile.value,
  sensors: sensorStatuses.value,
  obstacles: obstacleAlerts.value,
  path: displayedPath.value,
}))

const activeTargetName = computed(() => selectedRobot.value.currentTask?.target ?? 'Start point')

function copyPosition(position: Vector3Tuple): Vector3Tuple {
  return [position[0], position[1], position[2]]
}

function distanceBetweenPositions(a: Vector3Tuple, b: Vector3Tuple) {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  const dz = a[2] - b[2]

  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function formatMapTargetLabel(position: Vector3Tuple) {
  return `Map target X ${position[0].toFixed(1)} / Z ${position[2].toFixed(1)}`
}

function formatTargetEta(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

function handleMapTargetSelect(position: Vector3Tuple) {
  if (!canDispatchTask.value) {
    applyCommandResult({ ok: false, reason: 'AMR is already executing a task' }, 'Task dispatched')
    return
  }

  if (!isPointWithinMapBounds(position)) {
    applyCommandResult({ ok: false, reason: 'Target outside navigable map' }, 'Task dispatched')
    return
  }

  const obstacle = getStaticObstacleWithinRadius(
    position,
    robotSafetyRadius + obstacleSafetyRadius + 0.08,
  )
  if (obstacle) {
    applyCommandResult({ ok: false, reason: 'Target is inside obstacle safety envelope' }, 'Task dispatched')
    return
  }

  pendingMapTarget.value = position
  selectedPartId.value = ''
  selectedPartStatus.value = 'normal'
  selectedObstacleId.value = ''
  targetConfirmationOpen.value = true
}

function cancelMapTargetSelection() {
  pendingMapTarget.value = undefined
  targetConfirmationOpen.value = false
}

function confirmMapTargetSelection() {
  const target = selectedMapTarget.value
  if (!target) return

  const result = dispatchTask({
    type: 'move',
    title: 'Navigate to map target',
    target: target.label,
    targetPosition: target.position,
    priority: 'normal',
  })

  applyCommandResult(result, 'Task dispatched')

  if (result.ok) {
    pendingMapTarget.value = undefined
    targetConfirmationOpen.value = false
  }
}

function handleReturnToStart() {
  commandMenuOpen.value = false
  cancelMapTargetSelection()
  applyCommandResult(returnToDock(), 'Return command accepted')
}

function handleResetTask() {
  commandMenuOpen.value = false
  cancelMapTargetSelection()
  applyCommandResult(resetTask(), 'Task reset')
}

function interpolateHeading(from: number, to: number, progress: number) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from))

  return from + delta * progress
}

function animateVisualRobotPose(now: number) {
  const animation = visualPoseAnimation

  if (!animation) {
    visualPoseAnimationFrame = undefined
    return
  }

  const progress = Math.min(Math.max((now - animation.startedAt) / animation.duration, 0), 1)
  const position: Vector3Tuple = [
    animation.fromPosition[0] + (animation.toPosition[0] - animation.fromPosition[0]) * progress,
    animation.fromPosition[1] + (animation.toPosition[1] - animation.fromPosition[1]) * progress,
    animation.fromPosition[2] + (animation.toPosition[2] - animation.fromPosition[2]) * progress,
  ]

  visualRobotPose.value = {
    robotId: selectedRobot.value.id,
    position,
    heading: interpolateHeading(animation.fromHeading, animation.toHeading, progress),
  }

  if (progress < 1) {
    visualPoseAnimationFrame = window.requestAnimationFrame(animateVisualRobotPose)
    return
  }

  visualPoseAnimation = undefined
  visualPoseAnimationFrame = undefined
}

function syncVisualRobotPose(immediate = false) {
  const robot = selectedRobot.value
  const targetPosition = copyPosition(robot.position)
  const targetHeading = robot.heading
  const pose = visualRobotPose.value
  const shouldSnap = immediate || pose.robotId !== robot.id

  if (shouldSnap) {
    if (visualPoseAnimationFrame !== undefined) {
      window.cancelAnimationFrame(visualPoseAnimationFrame)
    }

    visualPoseAnimation = undefined
    visualPoseAnimationFrame = undefined
    visualRobotPose.value = {
      robotId: robot.id,
      position: targetPosition,
      heading: targetHeading,
    }
    return
  }

  const now = performance.now()
  const distance = distanceBetweenPositions(pose.position, targetPosition)
  const duration = distance < 0.002 ? 180 : 860

  visualPoseAnimation = {
    startedAt: now,
    duration,
    fromPosition: copyPosition(pose.position),
    toPosition: targetPosition,
    fromHeading: pose.heading,
    toHeading: targetHeading,
  }

  if (visualPoseAnimationFrame === undefined) {
    visualPoseAnimationFrame = window.requestAnimationFrame(animateVisualRobotPose)
  }
}

function getPartMetadata(partId: string): PartMetadata {
  return partMetadata[partId] ?? getAttachmentPartMetadata(partId) ?? {
    label: 'Robot component',
    subsystem: 'Robot component',
    description: 'Runtime-selected component from the 3D robot model.',
  }
}

function getAttachmentPartMetadata(partId: string): PartMetadata | undefined {
  const attachment = selectedVehicleProfile.value.appearance.attachments.find((candidate) => (
    partId === candidate.id || partId.startsWith(`${candidate.id}-`)
  ))

  if (!attachment) return undefined

  const segment = partId.slice(attachment.id.length + 1)

  if (attachment.type === 'sensor-mast') {
    if (segment === 'sensor') {
      return {
        label: 'Mast sensor head',
        subsystem: 'Perception',
        description: 'Elevated scanning head mounted on the patrol sensor mast.',
      }
    }

    return {
      label: 'Sensor mast',
      subsystem: segment === 'base' ? 'Structure' : 'Perception',
      description: 'Elevated mount for the patrol sensor suite.',
    }
  }

  if (attachment.type === 'robotic-arm') {
    const armPart = segment === 'gripper'
      ? 'Manipulator gripper'
      : segment === 'forearm'
        ? 'Manipulator forearm'
        : segment === 'upper-arm'
          ? 'Manipulator upper arm'
          : segment === 'base'
            ? 'Manipulator base'
            : 'Manipulator joint'

    return {
      label: armPart,
      subsystem: 'Payload',
      description: 'Configurable mobile manipulator payload component.',
    }
  }

  if (attachment.type === 'cargo-box') {
    return {
      label: 'Cargo module',
      subsystem: 'Payload',
      description: 'Enclosed cargo volume for small material transfers.',
    }
  }

  return {
    label: segment === 'light' ? 'Safety beacon light' : 'Safety beacon',
    subsystem: 'Safety',
    description: 'Visible status indicator mounted on the vehicle platform.',
  }
}

function getBatteryClass(value: number) {
  if (value <= 25) return 'is-critical'
  if (value <= 50) return 'is-warning'
  return 'is-good'
}

function toPercent(value: number, max: number) {
  return `${Math.min(Math.round((value / max) * 100), 100)}%`
}

function statusText(status: string) {
  const labels: Record<string, string> = {
    online: 'Online',
    warning: 'Warning',
    offline: 'Offline',
    normal: 'Normal',
    error: 'Error',
  }

  return text(labels[status] ?? status)
}

function runStateText(state: string) {
  const labels: Record<string, string> = {
    idle: 'Idle',
    planning: 'Planning',
    moving: 'Moving',
    executing: 'Executing',
    paused: 'Paused',
    blocked: 'Blocked',
    rerouting: 'Rerouting',
    arrived: 'Arrived',
    returning: 'Returning',
    charging: 'Charging',
    offline: 'Offline',
  }

  return text(labels[state] ?? state)
}

function handleDispatchTask(presetId = selectedTaskPresetId.value) {
  selectedTaskPresetId.value = presetId
  const preset = taskPresets.find((item) => item.id === presetId) ?? selectedTaskPreset.value

  if (preset.target === 'Start point') {
    applyCommandResult(returnToDock(), 'Return command accepted')
    return
  }

  const result = dispatchTask({
    type: preset.type,
    title: preset.title,
    target: preset.target,
    priority: preset.defaultPriority,
  })

  applyCommandResult(result, 'Task dispatched')
}

function selectVehicleProfile(profileId: VehicleProfileId) {
  selectedVehicleProfileId.value = profileId
  selectedPartId.value = ''
  selectedPartStatus.value = 'normal'
}

function canUseTaskPreset(preset: TaskPreset) {
  return canDispatchTask.value && selectedRobot.value.location !== preset.target
}

function handlePauseTask() {
  applyCommandResult(pauseTask(), 'Task paused')
}

function handleResumeTask() {
  applyCommandResult(resumeTask(), 'Task resumed')
}

function applyCommandResult(result: { ok: boolean, reason?: string }, successMessage: string) {
  commandFeedback.value = result.ok
    ? { state: 'success', message: successMessage }
    : { state: 'error', message: result.reason ?? 'Command rejected' }
}

function handleAlertReroute() {
  if (!canRerouteSelectedRobot.value) {
    alertFeedback.value = { state: 'error', message: 'No blocked route to reroute' }
    return false
  }

  const result = reroutePath()

  applyCommandResult(result, 'Reroute plan generated')
  alertFeedback.value = result.ok
    ? { state: 'success', message: 'Reroute plan generated' }
    : { state: 'error', message: result.reason ?? 'Command rejected' }

  return result.ok
}

function closeObstacleDecision() {
  dismissedObstacleDecisionKey.value = obstacleDecisionKey.value
  obstacleDecisionOpen.value = false
}

function handleSafetyHoldConfirmation() {
  const result = confirmSafetyHold()

  applyCommandResult(result, 'Safety stop confirmed')
  alertFeedback.value = result.ok
    ? { state: 'success', message: 'Safety stop confirmed' }
    : { state: 'error', message: result.reason ?? 'Command rejected' }

  if (result.ok) {
    closeObstacleDecision()
  }
}

function handleObstacleDecisionReroute() {
  if (handleAlertReroute()) {
    closeObstacleDecision()
  }
}

function formatCommandTime(at: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(at))
}

function selectObstacle(alertId: string) {
  selectedObstacleId.value = alertId
  selectedPartId.value = ''
  selectedPartStatus.value = 'normal'

  if (activeObstacleDecision.value?.id === alertId) {
    dismissedObstacleDecisionKey.value = ''
    obstacleDecisionOpen.value = true
  }
}

function handleObstacleClick(event: ObstacleClickPayload) {
  selectObstacle(event.obstacle.id)
}

function handleRobotPartClick(event: RobotPartClickPayload) {
  selectedObstacleId.value = ''
  selectedPartId.value = event.partId
  selectedPartStatus.value = event.status
}

function alertLevelText(level: AlertLevel) {
  const labels: Record<AlertLevel, string> = {
    normal: 'Normal',
    warning: 'Warning',
    danger: 'Danger',
  }

  return text(labels[level])
}

function isRerouteAlert(alert: RobotObstacleAlert) {
  return alert.level === 'warning' || alert.level === 'danger'
}

function obstacleSourceText(source: ObstacleSource) {
  const labels: Record<ObstacleSource, string> = {
    mockTelemetry: 'Mock telemetry',
    safetySystem: 'Safety system',
    operator: 'Operator input',
  }

  return text(labels[source])
}

function formatObstaclePosition(alert: RobotObstacleAlert) {
  if (!alert.position) return '--'

  return `X ${alert.position[0].toFixed(2)} / Z ${alert.position[2].toFixed(2)}`
}

function getPartTelemetry(partId: string) {
  if (partId === 'lidar') {
    const lidar = sensorStatuses.value.find((sensor) => sensor.id === 'front-lidar')

    return lidar ? `${text(lidar.value)} · ${statusText(lidar.health)}` : text('No sensor telemetry')
  }

  if (partId === 'head') {
    const camera = sensorStatuses.value.find((sensor) => sensor.id === 'front-camera')

    return camera ? `${text(camera.value)} · ${statusText(camera.health)}` : text('No camera telemetry')
  }

  if (
    partId === 'left-wheel'
    || partId === 'right-wheel'
    || partId === 'rear-left-wheel'
    || partId === 'rear-right-wheel'
    || partId === 'left-leg'
    || partId === 'right-leg'
    || partId === 'front-left-leg'
    || partId === 'front-right-leg'
    || partId === 'rear-left-leg'
    || partId === 'rear-right-leg'
    || partId === 'base'
  ) {
    return `${selectedRobot.value.speed.toFixed(2)} ${t('speedUnit')} · ${text(selectedRobot.value.mode)}`
  }

  if (partId === 'body' || partId === 'chest' || partId === 'pelvis') {
    return `${selectedRobot.value.temperature} C · ${selectedRobot.value.battery}% ${t('battery')}`
  }

  return `${statusText(selectedRobot.value.status)} · ${text(selectedRobot.value.lastSeen)}`
}
</script>

<template>
  <main class="console-shell">
    <header class="console-header">
      <div class="console-header__identity">
        <div class="robot-avatar console-header__avatar">{{ selectedRobotInitials }}</div>
        <div>
          <h1>{{ selectedRobot.name }}</h1>
          <p>{{ runStateText(selectedRobot.runState) }}</p>
        </div>
      </div>
      <div class="header-actions">
        <div class="header-command-menu">
          <button
            class="icon-button"
            type="button"
            :title="t('robotCommand')"
            :aria-label="t('robotCommand')"
            @click="commandMenuOpen = !commandMenuOpen"
          >
            <MoreHorizontal :size="19" />
          </button>
          <div v-if="commandMenuOpen" class="header-command-menu__popover">
            <button
              type="button"
              :disabled="!canControlSelectedRobot"
              @click="handleReturnToStart"
            >
              <Home :size="16" />
              <span>{{ t('returnToDockAction') }}</span>
            </button>
            <button
              type="button"
              :disabled="!canControlSelectedRobot"
              @click="handleResetTask"
            >
              <RotateCcw :size="16" />
              <span>{{ t('resetTaskAction') }}</span>
            </button>
          </div>
        </div>
        <button
          class="language-toggle"
          type="button"
          :title="t('switchLanguage')"
          :aria-label="t('switchLanguage')"
          @click="toggleLocale"
        >
          <Languages :size="16" />
          <span>{{ languageButtonLabel }}</span>
        </button>
        <span :class="['status-chip', 'stream-chip', `is-${connectionState}`]">
          <Radio :size="15" />
          {{ statusText(selectedRobot.status) }}
        </span>
      </div>
    </header>

    <section class="workspace-grid">
      <section class="scene-panel" :aria-label="t('scene')">
        <div class="scene-toolbar">
          <div>
            <span class="section-kicker">{{ t('scene') }}</span>
            <h2>{{ selectedRobot.name }}</h2>
          </div>
          <div class="scene-meta">
            <span>{{ text(selectedVehicleProfile.name) }}</span>
            <span>{{ text(selectedRobot.location) }}</span>
            <span>{{ text(selectedRobot.mode) }}</span>
          </div>
        </div>

        <div class="viewport-panel">
          <RobotViewport :config="sceneConfig">
            <RobotModelViewer :config="robotConfig" @partclick="handleRobotPartClick" />
            <SensorField :config="sensorFieldConfig" @obstacleclick="handleObstacleClick" />
            <MapTargetMarkers :targets="patrolTargets" :active-target="activeTargetName" />
            <MapTargetPicker
              :preview-position="mapTargetMarkerPosition"
              :disabled="!canDispatchTask"
              @select="handleMapTargetSelect"
            />

            <template #overlay>
              <div v-if="selectedPartDetail" class="part-overlay" data-testid="part-detail-overlay">
                <span class="section-kicker">{{ t('selectedPart') }}</span>
                <strong>{{ text(selectedPartDetail.label) }}</strong>
                <span>{{ text(selectedPartDetail.subsystem) }}</span>
              </div>
              <div
                v-if="selectedObstacleDetail"
                class="part-overlay obstacle-overlay"
                data-testid="obstacle-detail-overlay"
              >
                <span class="section-kicker">{{ t('selectedObstacle') }}</span>
                <strong>{{ text(selectedObstacleDetail.label) }}</strong>
                <span>
                  {{ obstacleSourceText(selectedObstacleDetail.source) }} · {{ text(selectedObstacleDetail.detectedBy) }}
                </span>
              </div>
            </template>
          </RobotViewport>
        </div>
      </section>

      <section class="mobile-command-rail" :aria-label="t('robotCommand')">
        <div class="mobile-command-rail__models" :aria-label="t('vehicleProfile')">
          <button
            v-for="profile in vehicleProfiles"
            :key="profile.id"
            type="button"
            :class="{ 'is-active': selectedVehicleProfileId === profile.id }"
            :aria-pressed="selectedVehicleProfileId === profile.id"
            :title="text(profile.name)"
            @click="selectVehicleProfile(profile.id)"
          >
            <CarFront v-if="profile.id === 'patrol'" :size="18" />
            <Wrench v-else-if="profile.id === 'manipulator'" :size="18" />
            <PackageCheck v-else :size="18" />
          </button>
        </div>
        <div class="mobile-command-rail__controls">
          <button
            type="button"
            :disabled="!canPauseTask"
            :title="t('pauseTask')"
            :aria-label="t('pauseTask')"
            @click="handlePauseTask"
          >
            <Pause :size="19" />
          </button>
          <button
            type="button"
            :disabled="!canResumeTask"
            :title="t('resumeTask')"
            :aria-label="t('resumeTask')"
            @click="handleResumeTask"
          >
            <Play :size="19" />
          </button>
        </div>
      </section>

      <aside class="status-panel" :aria-label="t('status')">
        <div class="panel-heading">
          <div>
            <span class="section-kicker">{{ t('selectedUnit') }}</span>
            <h2>{{ t('status') }}</h2>
          </div>
          <span :class="['state-badge', `is-${selectedRobot.status}`]">
            {{ statusText(selectedRobot.status) }}
          </span>
        </div>

        <div class="robot-identity">
          <div class="robot-avatar">{{ selectedRobotInitials }}</div>
          <div>
            <h3>{{ selectedRobot.name }}</h3>
            <p>{{ text(selectedVehicleProfile.model) }}</p>
          </div>
        </div>

        <section class="vehicle-profile-panel" :aria-label="t('vehicleProfile')">
          <div class="vehicle-profile-panel__heading">
            <span class="section-kicker">{{ t('vehicleProfile') }}</span>
            <strong>{{ text(selectedVehicleProfile.name) }}</strong>
          </div>
          <div class="vehicle-profile-selector">
            <button
              v-for="profile in vehicleProfiles"
              :key="profile.id"
              type="button"
              :class="{ 'is-active': selectedVehicleProfileId === profile.id }"
              :aria-pressed="selectedVehicleProfileId === profile.id"
              :title="text(profile.description)"
              @click="selectVehicleProfile(profile.id)"
            >
              <CarFront v-if="profile.id === 'patrol'" :size="16" />
              <Wrench v-else-if="profile.id === 'manipulator'" :size="16" />
              <PackageCheck v-else :size="16" />
              <span>{{ text(profile.name) }}</span>
            </button>
          </div>
          <p>{{ text(selectedVehicleProfile.description) }}</p>
        </section>

        <section class="command-panel" :aria-label="t('robotCommand')">
          <div class="command-panel__heading">
            <div>
              <span class="section-kicker">{{ t('command') }}</span>
              <h3>{{ t('taskDispatch') }}</h3>
            </div>
            <span :class="['run-state-pill', `is-${selectedRobot.runState}`]">
              {{ runStateText(selectedRobot.runState) }}
            </span>
          </div>

          <div class="destination-grid" :aria-label="t('target')">
            <button
              v-for="preset in taskPresets"
              :key="preset.id"
              type="button"
              :class="{ 'is-active': selectedTaskPresetId === preset.id }"
              :aria-pressed="selectedTaskPresetId === preset.id"
              :disabled="!canUseTaskPreset(preset)"
              @click="handleDispatchTask(preset.id)"
            >
              <MapPin :size="15" />
              <span>{{ text(preset.title) }}</span>
            </button>
          </div>

          <div class="task-preset-meta">
            <span>{{ t('target') }} · {{ text(selectedTaskPreset.target) }}</span>
            <small>{{ text(selectedTaskPreset.description) }}</small>
          </div>

          <div class="quick-control-grid">
            <button
              type="button"
              data-testid="pause-task-button"
              :disabled="!canPauseTask"
              @click="handlePauseTask"
            >
              <Pause :size="15" />
              <span>{{ t('pauseTask') }}</span>
            </button>
            <button
              type="button"
              data-testid="resume-task-button"
              :disabled="!canResumeTask"
              @click="handleResumeTask"
            >
              <Play :size="15" />
              <span>{{ t('resumeTask') }}</span>
            </button>
          </div>

          <div class="last-command-line">
            <ClipboardList :size="14" />
            <span>{{ t('lastCommand') }}</span>
            <strong>{{ text(latestCommandLabel) }}</strong>
          </div>

          <div class="event-strip" :aria-label="t('commandLog')">
            <div
              v-for="entry in commandLogItems"
              :key="entry.id"
              :class="['event-strip-row', `is-${entry.level}`]"
            >
              <span>{{ formatCommandTime(entry.at) }}</span>
              <strong>{{ text(entry.label) }}</strong>
            </div>
          </div>

          <p
            v-if="commandFeedback.message"
            :class="['command-feedback', `is-${commandFeedback.state}`]"
          >
            {{ text(commandFeedback.message) }}
          </p>
        </section>

        <div class="metric-stack">
          <section class="metric-row">
            <div class="metric-label">
              <Battery :size="16" />
              {{ t('battery') }}
            </div>
            <strong :class="getBatteryClass(selectedRobot.battery)">
              {{ selectedRobot.battery }}%
            </strong>
            <div class="meter">
              <span :style="{ width: `${selectedRobot.battery}%` }" />
            </div>
          </section>

          <section class="metric-row">
            <div class="metric-label">
              <Gauge :size="16" />
              {{ t('speed') }}
            </div>
            <strong>{{ selectedRobot.speed.toFixed(2) }} {{ t('speedUnit') }}</strong>
            <div class="meter">
              <span :style="{ width: toPercent(selectedRobot.speed, 2) }" />
            </div>
          </section>

          <section class="metric-row">
            <div class="metric-label">
              <Signal :size="16" />
              {{ t('signal') }}
            </div>
            <strong>{{ selectedRobot.signal }}%</strong>
            <div class="meter">
              <span :style="{ width: `${selectedRobot.signal}%` }" />
            </div>
          </section>
        </div>

        <dl class="status-list">
          <div>
            <dt><CircleDot :size="15" /> {{ t('runState') }}</dt>
            <dd>{{ runStateText(selectedRobot.runState) }}</dd>
          </div>
          <div>
            <dt><Activity :size="15" /> {{ t('currentTask') }}</dt>
            <dd>{{ text(selectedRobot.task) }}</dd>
          </div>
          <div>
            <dt><Zap :size="15" /> {{ t('driveMode') }}</dt>
            <dd>{{ text(selectedRobot.mode) }}</dd>
          </div>
          <div>
            <dt><MapPin :size="15" /> {{ t('location') }}</dt>
            <dd>{{ text(selectedRobot.location) }}</dd>
          </div>
          <div>
            <dt><Thermometer :size="15" /> {{ t('controllerTemp') }}</dt>
            <dd>{{ selectedRobot.temperature }} C</dd>
          </div>
          <div>
            <dt><Wifi :size="15" /> {{ t('lastUpdate') }}</dt>
            <dd>{{ text(selectedRobot.lastSeen) }}</dd>
          </div>
        </dl>

        <section v-if="selectedPartDetail" class="part-detail-panel" data-testid="part-detail-panel">
          <div class="part-detail-panel__header">
            <div>
              <span class="section-kicker">{{ t('component3d') }}</span>
              <h3>{{ text(selectedPartDetail.label) }}</h3>
            </div>
            <span :class="['state-badge', `is-${selectedPartDetail.status}`]">
              {{ statusText(selectedPartDetail.status) }}
            </span>
          </div>
          <p>{{ text(selectedPartDetail.description) }}</p>
          <dl>
            <div>
              <dt>{{ t('partId') }}</dt>
              <dd>{{ selectedPartDetail.id }}</dd>
            </div>
            <div>
              <dt>{{ t('telemetry') }}</dt>
              <dd>{{ selectedPartDetail.telemetry }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="selectedObstacleDetail" class="part-detail-panel obstacle-detail-panel" data-testid="obstacle-detail-panel">
          <div class="part-detail-panel__header">
            <div>
              <span class="section-kicker">{{ t('selectedObstacle') }}</span>
              <h3>{{ text(selectedObstacleDetail.label) }}</h3>
            </div>
            <span :class="['state-badge', `is-${selectedObstacleDetail.level}`]">
              {{ alertLevelText(selectedObstacleDetail.level) }}
            </span>
          </div>
          <dl>
            <div>
              <dt>{{ t('obstacleSource') }}</dt>
              <dd>{{ obstacleSourceText(selectedObstacleDetail.source) }}</dd>
            </div>
            <div>
              <dt>{{ t('detectedBy') }}</dt>
              <dd>{{ text(selectedObstacleDetail.detectedBy) }}</dd>
            </div>
            <div>
              <dt>{{ t('distance') }}</dt>
              <dd>{{ selectedObstacleDetail.distance }}</dd>
            </div>
            <div>
              <dt>{{ t('position') }}</dt>
              <dd>{{ formatObstaclePosition(selectedObstacleDetail) }}</dd>
            </div>
            <div>
              <dt>ID</dt>
              <dd>{{ selectedObstacleDetail.id }}</dd>
            </div>
          </dl>
        </section>
      </aside>
    </section>

    <section class="operations-grid" :aria-label="t('taskProgress')">
      <article class="ops-panel task-panel">
        <div class="ops-heading">
          <div>
            <span class="section-kicker">{{ t('mission') }}</span>
            <h2>{{ t('taskProgress') }}</h2>
          </div>
          <span class="ops-value">{{ taskProgress }}%</span>
        </div>
        <div class="task-meter">
          <span :style="{ width: `${taskProgress}%` }" />
        </div>
        <ol class="step-list">
          <li
            v-for="step in taskSteps"
            :key="step.label"
            :class="`is-${step.state}`"
          >
            <CheckCircle2 v-if="step.state === 'done'" :size="15" />
            <CircleDot v-else :size="15" />
            <span>{{ text(step.label) }}</span>
          </li>
        </ol>
      </article>

      <article class="ops-panel path-panel">
        <div class="ops-heading">
          <div>
            <span class="section-kicker">{{ t('navigation') }}</span>
            <h2>{{ t('pathPlanning') }}</h2>
          </div>
          <Route :size="20" />
        </div>
        <div class="path-summary">
          <span>
            <Navigation :size="15" />
            {{ pathPlan.distance }}
          </span>
          <span>{{ t('eta') }} {{ pathPlan.eta }}</span>
          <span>{{ text(pathPlan.mode) }}</span>
        </div>
        <ul class="waypoint-list">
          <li
            v-for="(waypoint, index) in pathPlan.waypoints"
            :key="waypoint.name"
            :class="{ 'is-reached': waypoint.reached, 'is-active': index === activeWaypointIndex }"
          >
            <span class="waypoint-marker" />
            <div>
              <strong>{{ text(waypoint.name) }}</strong>
              <small>{{ text(waypoint.zone) }}</small>
            </div>
          </li>
        </ul>

      </article>

      <article class="ops-panel alert-panel">
        <div class="ops-heading">
          <div>
            <span class="section-kicker">{{ t('safety') }}</span>
            <h2>{{ t('obstacleAlerts') }}</h2>
          </div>
          <span :class="['alert-count', { 'has-alerts': activeAlertCount > 0 }]">
            <AlertTriangle :size="16" />
            {{ activeAlertCount }}
          </span>
        </div>
        <div class="alert-list">
          <div
            v-for="alert in obstacleAlerts"
            :key="alert.id"
            :class="['alert-row', `is-${alert.level}`, { 'is-active': selectedObstacleId === alert.id }]"
            data-testid="alert-row"
          >
            <button
              class="alert-summary"
              type="button"
              :aria-pressed="selectedObstacleId === alert.id"
              @click="selectObstacle(alert.id)"
            >
              <span class="alert-icon">
                <AlertTriangle :size="15" />
              </span>
              <div>
                <strong>{{ text(alert.label) }}</strong>
                <small>{{ alert.distance }} · {{ obstacleSourceText(alert.source) }}</small>
              </div>
            </button>
          </div>
        </div>
        <p
          v-if="alertFeedback.message"
          :class="['command-feedback', `is-${alertFeedback.state}`]"
          data-testid="alert-reroute-feedback"
        >
          {{ text(alertFeedback.message) }}
        </p>
      </article>

      <article class="ops-panel sensor-panel">
        <div class="ops-heading">
          <div>
            <span class="section-kicker">{{ t('perception') }}</span>
            <h2>{{ t('sensorStatus') }}</h2>
          </div>
          <Radar :size="20" />
        </div>
        <div class="sensor-grid">
          <section
            v-for="sensor in sensorStatuses"
            :key="sensor.id"
            :class="['sensor-tile', `is-${sensor.health}`]"
          >
            <span class="sensor-health" />
            <div>
              <strong>{{ text(sensor.name) }}</strong>
              <small>{{ text(sensor.type) }}</small>
            </div>
            <span>{{ text(sensor.value) }}</span>
          </section>
        </div>
      </article>
    </section>
  </main>

  <Teleport to="body">
    <div
      v-if="targetConfirmationOpen && selectedMapTarget"
      class="target-confirmation-backdrop"
      data-testid="target-confirmation-dialog"
    >
      <section
        class="target-confirmation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="target-confirmation-title"
      >
        <header>
          <div>
            <span class="section-kicker">{{ t('target') }}</span>
            <h2 id="target-confirmation-title">{{ t('confirmDestination') }}</h2>
          </div>
          <button
            class="icon-button"
            type="button"
            :title="t('closeDialog')"
            :aria-label="t('closeDialog')"
            @click="cancelMapTargetSelection"
          >
            <X :size="18" />
          </button>
        </header>

        <div class="target-confirmation-dialog__target">
          <MapPin :size="18" />
          <strong>{{ text(selectedMapTarget.label) }}</strong>
        </div>

        <dl>
          <div>
            <dt>{{ t('position') }}</dt>
            <dd>X {{ selectedMapTarget.position[0].toFixed(2) }} / Z {{ selectedMapTarget.position[2].toFixed(2) }}</dd>
          </div>
          <div>
            <dt>{{ t('distance') }}</dt>
            <dd>{{ selectedMapTarget.distanceMeters.toFixed(1) }} m</dd>
          </div>
          <div>
            <dt>{{ t('eta') }}</dt>
            <dd>{{ formatTargetEta(selectedMapTarget.etaSeconds) }}</dd>
          </div>
        </dl>

        <div class="target-confirmation-dialog__actions">
          <button type="button" @click="cancelMapTargetSelection">
            {{ t('cancelTarget') }}
          </button>
          <button type="button" data-testid="confirm-map-target-button" @click="confirmMapTargetSelection">
            <Navigation :size="17" />
            <span>{{ t('navigateToTarget') }}</span>
          </button>
        </div>
      </section>
    </div>
  </Teleport>

  <Teleport to="body">
    <div
      v-if="obstacleDecisionOpen && activeObstacleDecision"
      class="safety-decision-backdrop"
      data-testid="obstacle-decision-dialog"
    >
      <section
        class="safety-decision-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="safety-decision-title"
        aria-describedby="safety-decision-description"
      >
        <header class="safety-decision-dialog__header">
          <div class="safety-decision-dialog__title">
            <span class="safety-decision-dialog__icon">
              <AlertTriangle :size="20" />
            </span>
            <div>
              <span class="section-kicker">{{ t('safety') }}</span>
              <h2 id="safety-decision-title">{{ t('safetyDecision') }}</h2>
            </div>
          </div>
          <button
            class="icon-button safety-decision-dialog__close"
            type="button"
            :title="t('closeDialog')"
            :aria-label="t('closeDialog')"
            @click="closeObstacleDecision"
          >
            <X :size="18" />
          </button>
        </header>

        <p id="safety-decision-description" class="safety-decision-dialog__message">
          {{ t('safetyDecisionMessage') }}
        </p>

        <dl class="safety-decision-dialog__details">
          <div>
            <dt>{{ t('selectedObstacle') }}</dt>
            <dd>{{ text(activeObstacleDecision.label) }}</dd>
          </div>
          <div>
            <dt>{{ t('distance') }}</dt>
            <dd>{{ activeObstacleDecision.distance }}</dd>
          </div>
          <div>
            <dt>{{ t('detectedBy') }}</dt>
            <dd>{{ text(activeObstacleDecision.detectedBy) }}</dd>
          </div>
        </dl>

        <div class="safety-decision-dialog__actions">
          <button
            class="safety-decision-dialog__hold"
            type="button"
            data-testid="safety-hold-button"
            :disabled="!canControlSelectedRobot"
            @click="handleSafetyHoldConfirmation"
          >
            <CircleStop :size="17" />
            <span>{{ t('holdSafetyStop') }}</span>
          </button>
          <button
            class="safety-decision-dialog__reroute"
            type="button"
            data-testid="safety-reroute-button"
            :disabled="!canRerouteSelectedRobot"
            @click="handleObstacleDecisionReroute"
          >
            <Route :size="17" />
            <span>{{ t('generateReroute') }}</span>
          </button>
        </div>
        <button
          class="safety-decision-dialog__later"
          type="button"
          @click="closeObstacleDecision"
        >
          {{ t('decideLater') }}
        </button>
      </section>
    </div>
  </Teleport>
</template>
