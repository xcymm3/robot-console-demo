import type { ConsoleRobot } from '../types/robot'
import { startPoint } from './mapLayout'
import { createStaticObstacleAlerts } from './staticObstacles'

export function createInitialFleet(): ConsoleRobot[] {
  const now = Date.now()

  return [
    {
      id: 'rb-01',
      name: 'AMR-01',
      model: 'AMR patrol cart',
      variant: 'cart',
      status: 'online',
      battery: 86,
      speed: 0,
      signal: 98,
      temperature: 36,
      runState: 'idle',
      task: 'Waiting for dispatch',
      taskProgress: 0,
      currentTask: null,
      mode: 'Manual hold',
      location: 'Start point',
      position: startPoint,
      heading: 0,
      path: [],
      waypoints: [
        {
          id: 'start-point',
          name: 'Start point',
          zone: 'Patrol staging area',
          position: startPoint,
          reached: true,
        },
      ],
      obstacles: createStaticObstacleAlerts(startPoint),
      sensors: [
        {
          id: 'front-lidar',
          name: 'Front LiDAR',
          type: '270 deg scan',
          fieldType: 'lidar',
          health: 'normal',
          value: '32 fps',
          position: [0, 0.92, 0.52],
          range: 3.2,
        },
        {
          id: 'front-camera',
          name: 'RGB Camera',
          type: 'Forward vision',
          fieldType: 'camera',
          health: 'normal',
          value: '1080p',
          position: [0, 0.78, 0.78],
          direction: 0,
          range: 4,
          fov: 70,
        },
        {
          id: 'ultrasonic-ring',
          name: 'Ultrasonic Ring',
          type: 'Short range',
          fieldType: 'ultrasonic',
          health: 'normal',
          value: '8 nodes',
          position: [0, 0.42, 0.96],
          direction: 0,
          range: 1.4,
          fov: 50,
        },
      ],
      commandLog: [
        {
          id: 'log-amr-ready',
          at: now,
          robotId: 'rb-01',
          command: 'resetTask',
          label: 'AMR ready for dispatch',
          level: 'info',
        },
      ],
      lastSeen: 'Live',
      updatedAt: now,
    },
  ]
}
