import type {
  RobotPartStatus,
  Vector3Tuple,
} from '@xcymm3/tres-insight'

export type VehicleProfileId = 'patrol' | 'manipulator' | 'cargo'

type CartProfile = 'low' | 'standard' | 'tall'
type WheelLayout = 'four-wheel' | 'six-wheel'
type AttachmentType = 'robotic-arm' | 'sensor-mast' | 'cargo-box' | 'beacon'

export interface VehicleAttachment {
  id: string
  type: AttachmentType
  position?: Vector3Tuple
  rotation?: Vector3Tuple
  scale?: number | Vector3Tuple
  size?: Vector3Tuple
  color?: string
  status?: RobotPartStatus
  jointIds?: {
    base?: string
    shoulder?: string
    elbow?: string
  }
}

export interface VehicleCartAppearance {
  chassis: {
    width: number
    length: number
    height: number
    profile: CartProfile
    color: string
    bodyColor: string
  }
  wheels: {
    radius: number
    width: number
    layout: WheelLayout
    color: string
  }
  attachments: VehicleAttachment[]
}

export interface VehicleProfile {
  id: VehicleProfileId
  name: string
  model: string
  description: string
  appearance: VehicleCartAppearance
  sensorMounts: Partial<Record<string, Vector3Tuple>>
}

export const vehicleProfiles: VehicleProfile[] = [
  {
    id: 'patrol',
    name: 'Patrol scout',
    model: 'AMR-P1 patrol cart',
    description: 'Compact four-wheel AMR for indoor patrol and obstacle inspection.',
    appearance: {
      chassis: {
        width: 1.02,
        length: 1.76,
        height: 0.3,
        profile: 'low',
        color: '#53616d',
        bodyColor: '#22b8a9',
      },
      wheels: {
        radius: 0.2,
        width: 0.16,
        layout: 'four-wheel',
        color: '#101820',
      },
      attachments: [
        {
          id: 'patrol-mast',
          type: 'sensor-mast',
          position: [0, 0.53, -0.12],
          color: '#38bdf8',
        },
      ],
    },
    sensorMounts: {
      'front-lidar': [0, 0.9, 0.5],
      'front-camera': [0, 0.74, 0.76],
      'ultrasonic-ring': [0, 0.4, 0.92],
    },
  },
  {
    id: 'manipulator',
    name: 'Manipulator cart',
    model: 'AMR-M2 mobile manipulator',
    description: 'Six-wheel AMR with a stowed arm for inspection and light handling.',
    appearance: {
      chassis: {
        width: 1.08,
        length: 1.86,
        height: 0.34,
        profile: 'standard',
        color: '#475569',
        bodyColor: '#2563eb',
      },
      wheels: {
        radius: 0.21,
        width: 0.16,
        layout: 'six-wheel',
        color: '#111827',
      },
      attachments: [
        {
          id: 'work-arm',
          type: 'robotic-arm',
          position: [0, 0.58, -0.12],
          rotation: [-1.18, 0, 0],
          color: '#f59e0b',
          jointIds: {
            base: 'work-arm-base-joint',
            shoulder: 'work-arm-shoulder-joint',
            elbow: 'work-arm-elbow-joint',
          },
        },
        {
          id: 'work-beacon',
          type: 'beacon',
          position: [0, 0.96, -0.62],
          color: '#22c55e',
        },
      ],
    },
    sensorMounts: {
      'front-lidar': [0, 1.02, 0.54],
      'front-camera': [0, 0.84, 0.82],
      'ultrasonic-ring': [0, 0.43, 0.97],
    },
  },
  {
    id: 'cargo',
    name: 'Cargo hauler',
    model: 'AMR-C3 cargo carrier',
    description: 'Low six-wheel carrier with enclosed cargo volume and a safety beacon.',
    appearance: {
      chassis: {
        width: 1.12,
        length: 1.94,
        height: 0.34,
        profile: 'low',
        color: '#4b5563',
        bodyColor: '#0f766e',
      },
      wheels: {
        radius: 0.22,
        width: 0.17,
        layout: 'six-wheel',
        color: '#121a22',
      },
      attachments: [
        {
          id: 'cargo-module',
          type: 'cargo-box',
          position: [0, 0.5, -0.26],
          size: [0.7, 0.38, 0.72],
          color: '#d5bf62',
        },
        {
          id: 'cargo-beacon',
          type: 'beacon',
          position: [0, 0.96, -0.54],
          color: '#fb7185',
        },
      ],
    },
    sensorMounts: {
      'front-lidar': [0, 0.92, 0.58],
      'front-camera': [0, 0.75, 0.87],
      'ultrasonic-ring': [0, 0.42, 1],
    },
  },
]

export function getVehicleProfile(id: VehicleProfileId) {
  return vehicleProfiles.find((profile) => profile.id === id) ?? vehicleProfiles[0]
}
