<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three'
import {
  AlertTriangle,
  Battery,
  CarFront,
  ClipboardList,
  Gauge,
  Home,
  Info,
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
  Wrench,
  X,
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
  isPointWithinNavigableMap,
  navigationCruiseSpeedMetersPerSecond,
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

interface RobotViewportHandle {
  camera: Camera
}

interface MapTargetSelection {
  position: Vector3Tuple
  label: string
  distanceMeters: number
  etaSeconds: number
  viaPoints?: Vector3Tuple[]
}

type CommandFeedbackState = 'idle' | 'success' | 'error'
type ActiveSheet = 'info' | 'part' | 'obstacle' | null
type InfoTab = 'device' | 'mission'

interface CommandFeedback {
  state: CommandFeedbackState
  message: string
}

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
  pathPlan,
  connectionState,
  connectTelemetry,
  disconnectTelemetry,
  dispatchTask,
  pauseTask,
  resumeTask,
  returnToDock,
  resetTask,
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
const robotViewportRef = ref<RobotViewportHandle>()
const pendingMapTarget = ref<Vector3Tuple>()
const targetConfirmationOpen = ref(false)
const commandMenuOpen = ref(false)
const activeSheet = ref<ActiveSheet>(null)
const infoTab = ref<InfoTab>('device')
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
const mapGroundPlane = new Plane(new Vector3(0, 1, 0), 0)
const mapGroundPoint = new Vector3()
const mapPointer = new Vector2()
const mapRaycaster = new Raycaster()

let visualPoseAnimation: PoseAnimation | undefined
let visualPoseAnimationFrame: number | undefined
let suppressMapTargetClick = false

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
    activeSheet.value = null
    infoTab.value = 'device'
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
      if (activeSheet.value === 'obstacle') {
        activeSheet.value = null
      }
    }
  },
)

const taskProgress = computed(() => selectedRobot.value.taskProgress)

const selectedVehicleProfile = computed(() => getVehicleProfile(selectedVehicleProfileId.value))

const selectedMapTarget = computed<MapTargetSelection | undefined>(() => {
  const position = pendingMapTarget.value
  if (!position) return undefined

  const patrolTarget = findPatrolTarget(position)
  const viaPoints = patrolTarget?.viaPoints
  const distanceMeters = getPathDistance(
    createTargetPath(selectedRobot.value.position, position, viaPoints),
  ) * 10

  return {
    position,
    label: patrolTarget?.name ?? formatMapTargetLabel(position),
    distanceMeters,
    etaSeconds: Math.max(Math.ceil(distanceMeters / navigationCruiseSpeedMetersPerSecond), 1),
    viaPoints,
  }
})

const mapTargetMarkerPosition = computed(() => (
  pendingMapTarget.value ?? selectedRobot.value.currentTask?.targetPosition
))

const displayedPath = computed(() => (
  selectedMapTarget.value
    ? createTargetPath(
      selectedRobot.value.position,
      selectedMapTarget.value.position,
      selectedMapTarget.value.viaPoints,
    )
    : selectedRobot.value.path
))

const canControlSelectedRobot = computed(() => (
  connectionState.value === 'live' && selectedRobot.value.status !== 'offline'
))

const canDispatchTask = computed(() => (
  canControlSelectedRobot.value && selectedRobot.value.runState !== 'blocked'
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

const activeAlerts = computed(() => (
  obstacleAlerts.value.filter((alert) => alert.level === 'warning' || alert.level === 'danger')
))

const activeAlertCount = computed(() => activeAlerts.value.length)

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

function createTargetPath(
  start: Vector3Tuple,
  target: Vector3Tuple,
  viaPoints: Vector3Tuple[] = [],
) {
  return [
    copyPosition(start),
    ...viaPoints.map(copyPosition),
    copyPosition(target),
  ]
}

function getPathDistance(path: Vector3Tuple[]) {
  return path.slice(1).reduce((distance, point, index) => (
    distance + distanceBetweenPositions(path[index], point)
  ), 0)
}

function formatMapTargetLabel(position: Vector3Tuple) {
  return `Map target X ${position[0].toFixed(1)} / Z ${position[2].toFixed(1)}`
}

function findPatrolTarget(position: Vector3Tuple) {
  return patrolTargets.find((target) => (
    distanceBetweenPositions(position, target.position) <= 0.72
  ))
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

  const patrolTarget = findPatrolTarget(position)
  const targetPosition = patrolTarget?.position ?? position
  if (!isPointWithinNavigableMap(targetPosition)) {
    applyCommandResult({ ok: false, reason: 'Target outside navigable map' }, 'Task dispatched')
    return
  }

  const obstacle = getStaticObstacleWithinRadius(
    targetPosition,
    robotSafetyRadius + obstacleSafetyRadius + 0.08,
  )
  if (obstacle) {
    applyCommandResult({ ok: false, reason: 'Target is inside obstacle safety envelope' }, 'Task dispatched')
    return
  }

  pendingMapTarget.value = targetPosition
  selectedPartId.value = ''
  selectedPartStatus.value = 'normal'
  selectedObstacleId.value = ''
  targetConfirmationOpen.value = true
}

function handleViewportMapClick(event: MouseEvent) {
  if (event.button !== 0 || suppressMapTargetClick || targetConfirmationOpen.value) return

  const root = event.currentTarget
  const camera = robotViewportRef.value?.camera
  if (!(root instanceof HTMLElement) || !camera) return

  const bounds = root.getBoundingClientRect()
  if (bounds.width === 0 || bounds.height === 0) return

  mapPointer.set(
    ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
  )
  mapRaycaster.setFromCamera(mapPointer, camera)

  const point = mapRaycaster.ray.intersectPlane(mapGroundPlane, mapGroundPoint)
  if (!point) return

  handleMapTargetSelect([
    Number(point.x.toFixed(2)),
    0,
    Number(point.z.toFixed(2)),
  ])
}

function suppressMapTargetSelection() {
  suppressMapTargetClick = true
  queueMicrotask(() => {
    suppressMapTargetClick = false
  })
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
    path: target.viaPoints
      ? createTargetPath(selectedRobot.value.position, target.position, target.viaPoints)
      : undefined,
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

function selectVehicleProfile(profileId: VehicleProfileId) {
  selectedVehicleProfileId.value = profileId
  selectedPartId.value = ''
  selectedPartStatus.value = 'normal'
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
  activeSheet.value = 'obstacle'

  if (activeObstacleDecision.value?.id === alertId) {
    dismissedObstacleDecisionKey.value = ''
    obstacleDecisionOpen.value = true
  }
}

function handleObstacleClick(event: ObstacleClickPayload) {
  suppressMapTargetSelection()
  selectObstacle(event.obstacle.id)
}

function handleRobotPartClick(event: RobotPartClickPayload) {
  suppressMapTargetSelection()
  selectedObstacleId.value = ''
  selectedPartId.value = event.partId
  selectedPartStatus.value = event.status
  activeSheet.value = 'part'
}

function openInfoSheet(tab: InfoTab = 'device') {
  infoTab.value = tab
  activeSheet.value = 'info'
}

function closeActiveSheet() {
  activeSheet.value = null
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
        <button
          class="icon-button information-button"
          type="button"
          :title="t('deviceStatus')"
          :aria-label="t('deviceStatus')"
          data-testid="information-button"
          @click="openInfoSheet()"
        >
          <Info :size="18" />
          <span v-if="activeAlertCount" class="information-button__badge">{{ activeAlertCount }}</span>
        </button>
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
            <button type="button" :disabled="!canControlSelectedRobot" @click="handleReturnToStart">
              <Home :size="16" />
              <span>{{ t('returnToDockAction') }}</span>
            </button>
            <button type="button" :disabled="!canControlSelectedRobot" @click="handleResetTask">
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

    <section class="control-workspace" :aria-label="t('scene')">
      <section class="scene-panel">
        <div class="scene-toolbar">
          <div>
            <span class="section-kicker">{{ t('scene') }}</span>
            <h2>{{ selectedRobot.currentTask ? text(selectedRobot.currentTask.target) : text(selectedRobot.task) }}</h2>
          </div>
          <div class="scene-meta">
            <span>{{ text(selectedVehicleProfile.name) }}</span>
            <span :class="['run-state-pill', `is-${selectedRobot.runState}`]">
              {{ runStateText(selectedRobot.runState) }}
            </span>
          </div>
        </div>

        <div class="viewport-panel">
          <RobotViewport ref="robotViewportRef" :config="sceneConfig" @click="handleViewportMapClick">
            <RobotModelViewer :config="robotConfig" @partclick="handleRobotPartClick" />
            <SensorField :config="sensorFieldConfig" @obstacleclick="handleObstacleClick" />
            <MapTargetMarkers :targets="patrolTargets" :active-target="activeTargetName" />
            <MapTargetPicker
              :preview-position="mapTargetMarkerPosition"
            />

            <template #overlay>
              <p
                v-if="commandFeedback.message"
                :class="['scene-command-feedback', `is-${commandFeedback.state}`]"
              >
                {{ text(commandFeedback.message) }}
              </p>
            </template>
          </RobotViewport>
        </div>
      </section>

      <section class="control-command-rail" :aria-label="t('robotCommand')">
        <div class="control-command-rail__models" :aria-label="t('vehicleProfile')">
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

        <div class="control-command-rail__controls">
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
    </section>
  </main>

  <Teleport to="body">
    <div
      v-if="targetConfirmationOpen && selectedMapTarget"
      class="target-confirmation-backdrop"
      data-testid="target-confirmation-dialog"
    >
      <section class="target-confirmation-dialog" role="dialog" aria-modal="true">
        <header>
          <div>
            <span class="section-kicker">{{ t('target') }}</span>
            <h2>{{ t('confirmDestination') }}</h2>
          </div>
          <button class="icon-button" type="button" :title="t('closeDialog')" @click="cancelMapTargetSelection">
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
          <button type="button" @click="cancelMapTargetSelection">{{ t('cancelTarget') }}</button>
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
      v-if="activeSheet"
      class="console-sheet-backdrop"
      data-testid="console-sheet"
      @click.self="closeActiveSheet"
    >
      <section :class="['console-sheet', `is-${activeSheet}`]" role="dialog" aria-modal="true">
        <template v-if="activeSheet === 'info'">
          <header class="console-sheet__header">
            <div>
              <span class="section-kicker">{{ t('selectedUnit') }}</span>
              <h2>{{ selectedRobot.name }}</h2>
            </div>
            <button class="icon-button" type="button" :title="t('closeDialog')" @click="closeActiveSheet">
              <X :size="18" />
            </button>
          </header>

          <div class="console-sheet__tabs" role="tablist">
            <button
              type="button"
              :class="{ 'is-active': infoTab === 'device' }"
              :aria-selected="infoTab === 'device'"
              @click="infoTab = 'device'"
            >
              {{ t('deviceStatus') }}
            </button>
            <button
              type="button"
              :class="{ 'is-active': infoTab === 'mission' }"
              :aria-selected="infoTab === 'mission'"
              @click="infoTab = 'mission'"
            >
              {{ t('taskSafety') }}
            </button>
          </div>

          <div v-if="infoTab === 'device'" class="console-sheet__content">
            <div class="sheet-metric-grid">
              <div>
                <Battery :size="16" />
                <span>{{ t('battery') }}</span>
                <strong :class="getBatteryClass(selectedRobot.battery)">{{ selectedRobot.battery }}%</strong>
              </div>
              <div>
                <Gauge :size="16" />
                <span>{{ t('speed') }}</span>
                <strong>{{ selectedRobot.speed.toFixed(2) }} {{ t('speedUnit') }}</strong>
              </div>
              <div>
                <Signal :size="16" />
                <span>{{ t('signal') }}</span>
                <strong>{{ selectedRobot.signal }}%</strong>
              </div>
            </div>

            <dl class="sheet-detail-list">
              <div>
                <dt>{{ t('vehicleProfile') }}</dt>
                <dd>{{ text(selectedVehicleProfile.model) }}</dd>
              </div>
              <div>
                <dt>{{ t('runState') }}</dt>
                <dd>{{ runStateText(selectedRobot.runState) }}</dd>
              </div>
              <div>
                <dt>{{ t('currentTask') }}</dt>
                <dd>{{ text(selectedRobot.task) }}</dd>
              </div>
            </dl>

            <section class="sheet-sensor-list" :aria-label="t('sensorStatus')">
              <div class="sheet-section-heading">
                <Radar :size="16" />
                <h3>{{ t('sensorStatus') }}</h3>
              </div>
              <div v-for="sensor in sensorStatuses" :key="sensor.id" :class="['sheet-sensor-row', `is-${sensor.health}`]">
                <span class="sensor-health" />
                <strong>{{ text(sensor.name) }}</strong>
                <span>{{ text(sensor.value) }}</span>
              </div>
            </section>
          </div>

          <div v-else class="console-sheet__content">
            <section class="sheet-progress">
              <div class="sheet-section-heading">
                <h3>{{ t('taskProgress') }}</h3>
                <strong>{{ taskProgress }}%</strong>
              </div>
              <div class="task-meter"><span :style="{ width: `${taskProgress}%` }" /></div>
            </section>

            <div class="sheet-route-summary">
              <span><Navigation :size="15" /> {{ pathPlan.distance }}</span>
              <span>{{ t('eta') }} {{ pathPlan.eta }}</span>
              <span>{{ text(pathPlan.mode) }}</span>
            </div>

            <ol class="sheet-waypoint-list">
              <li v-for="waypoint in pathPlan.waypoints" :key="waypoint.id" :class="{ 'is-reached': waypoint.reached }">
                <span />
                <strong>{{ text(waypoint.name) }}</strong>
                <small>{{ text(waypoint.zone) }}</small>
              </li>
            </ol>

            <section class="sheet-alert-section" :aria-label="t('obstacleAlerts')">
              <div class="sheet-section-heading">
                <AlertTriangle :size="16" />
                <h3>{{ t('obstacleAlerts') }}</h3>
              </div>
              <p v-if="activeAlertCount === 0" class="sheet-empty-state">{{ text('Path clear') }}</p>
              <button
                v-for="alert in activeAlerts"
                :key="alert.id"
                type="button"
                class="sheet-alert-row"
                @click="selectObstacle(alert.id)"
              >
                <AlertTriangle :size="15" />
                <span>{{ text(alert.label) }}</span>
                <strong>{{ alert.distance }}</strong>
              </button>
              <button
                v-if="canRerouteSelectedRobot"
                type="button"
                class="sheet-reroute-button"
                @click="handleAlertReroute"
              >
                <Route :size="16" />
                <span>{{ t('generateReroute') }}</span>
              </button>
              <p v-if="alertFeedback.message" :class="['sheet-feedback', `is-${alertFeedback.state}`]">
                {{ text(alertFeedback.message) }}
              </p>
            </section>

            <section class="sheet-command-log" :aria-label="t('commandLog')">
              <div class="sheet-section-heading">
                <ClipboardList :size="16" />
                <h3>{{ t('commandLog') }}</h3>
              </div>
              <div v-for="entry in commandLogItems" :key="entry.id" class="sheet-command-log__row">
                <span>{{ formatCommandTime(entry.at) }}</span>
                <strong>{{ text(entry.label) }}</strong>
              </div>
            </section>
          </div>
        </template>

        <template v-else-if="activeSheet === 'part' && selectedPartDetail">
          <header class="console-sheet__header">
            <div>
              <span class="section-kicker">{{ t('component3d') }}</span>
              <h2>{{ text(selectedPartDetail.label) }}</h2>
            </div>
            <button class="icon-button" type="button" :title="t('closeDialog')" @click="closeActiveSheet">
              <X :size="18" />
            </button>
          </header>
          <div class="console-sheet__content sheet-detail-content">
            <span :class="['state-badge', `is-${selectedPartDetail.status}`]">{{ statusText(selectedPartDetail.status) }}</span>
            <p>{{ text(selectedPartDetail.description) }}</p>
            <dl class="sheet-detail-list">
              <div><dt>{{ t('partId') }}</dt><dd>{{ selectedPartDetail.id }}</dd></div>
              <div><dt>{{ t('telemetry') }}</dt><dd>{{ selectedPartDetail.telemetry }}</dd></div>
            </dl>
          </div>
        </template>

        <template v-else-if="activeSheet === 'obstacle' && selectedObstacleDetail">
          <header class="console-sheet__header">
            <div>
              <span class="section-kicker">{{ t('selectedObstacle') }}</span>
              <h2>{{ text(selectedObstacleDetail.label) }}</h2>
            </div>
            <button class="icon-button" type="button" :title="t('closeDialog')" @click="closeActiveSheet">
              <X :size="18" />
            </button>
          </header>
          <div class="console-sheet__content sheet-detail-content">
            <span :class="['state-badge', `is-${selectedObstacleDetail.level}`]">{{ alertLevelText(selectedObstacleDetail.level) }}</span>
            <dl class="sheet-detail-list">
              <div><dt>{{ t('obstacleSource') }}</dt><dd>{{ obstacleSourceText(selectedObstacleDetail.source) }}</dd></div>
              <div><dt>{{ t('detectedBy') }}</dt><dd>{{ text(selectedObstacleDetail.detectedBy) }}</dd></div>
              <div><dt>{{ t('distance') }}</dt><dd>{{ selectedObstacleDetail.distance }}</dd></div>
              <div><dt>{{ t('position') }}</dt><dd>{{ formatObstaclePosition(selectedObstacleDetail) }}</dd></div>
            </dl>
          </div>
        </template>
      </section>
    </div>
  </Teleport>

  <Teleport to="body">
    <div v-if="obstacleDecisionOpen && activeObstacleDecision" class="safety-decision-backdrop" data-testid="obstacle-decision-dialog">
      <section class="safety-decision-dialog" role="alertdialog" aria-modal="true">
        <header class="safety-decision-dialog__header">
          <div class="safety-decision-dialog__title">
            <span class="safety-decision-dialog__icon"><AlertTriangle :size="20" /></span>
            <div>
              <span class="section-kicker">{{ t('safety') }}</span>
              <h2>{{ t('safetyDecision') }}</h2>
            </div>
          </div>
          <button class="icon-button safety-decision-dialog__close" type="button" :title="t('closeDialog')" @click="closeObstacleDecision">
            <X :size="18" />
          </button>
        </header>
        <p class="safety-decision-dialog__message">{{ t('safetyDecisionMessage') }}</p>
        <dl class="safety-decision-dialog__details">
          <div><dt>{{ t('selectedObstacle') }}</dt><dd>{{ text(activeObstacleDecision.label) }}</dd></div>
          <div><dt>{{ t('distance') }}</dt><dd>{{ activeObstacleDecision.distance }}</dd></div>
          <div><dt>{{ t('detectedBy') }}</dt><dd>{{ text(activeObstacleDecision.detectedBy) }}</dd></div>
        </dl>
        <div class="safety-decision-dialog__actions">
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
        <button class="safety-decision-dialog__later" type="button" @click="closeObstacleDecision">
          {{ t('decideLater') }}
        </button>
      </section>
    </div>
  </Teleport>

</template>
