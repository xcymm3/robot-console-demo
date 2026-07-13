<script setup lang="ts">
import { DoubleSide } from 'three'
import type { Vector3Tuple } from '@xcymm3/tres-insight'
import { mapCenter, mapSize } from '../data/mapLayout'

interface MapPointerEvent {
  point: {
    x: number
    z: number
  }
  stopPropagation: () => void
}

const props = defineProps<{
  previewPosition?: Vector3Tuple
  disabled?: boolean
}>()

const emit = defineEmits<{
  select: [position: Vector3Tuple]
}>()

const groundPosition = [mapCenter[0], 0.01, mapCenter[2]] as any
const previewRotation = [-Math.PI / 2, 0, 0] as any
const previewPolePosition = [0, 0.12, 0] as any
const previewConePosition = [0, 0.34, 0] as any

function getPreviewPosition(position: Vector3Tuple) {
  return [position[0], 0.05, position[2]] as any
}

function handleGroundClick(event: MapPointerEvent) {
  if (props.disabled) return

  event.stopPropagation()
  emit('select', [
    Number(event.point.x.toFixed(2)),
    0,
    Number(event.point.z.toFixed(2)),
  ])
}
</script>

<template>
  <TresGroup name="map-target-picker">
    <TresMesh
      name="map-target-picker-surface"
      :position="groundPosition"
      :rotation="previewRotation"
      @click="handleGroundClick"
    >
      <TresPlaneGeometry :args="mapSize" />
      <TresMeshBasicMaterial
        color="#0a1014"
        :transparent="true"
        :opacity="0"
        :side="DoubleSide"
        :depth-write="false"
      />
    </TresMesh>

    <TresGroup
      v-if="previewPosition"
      name="map-target-preview"
      :position="getPreviewPosition(previewPosition)"
    >
      <TresMesh :rotation="previewRotation">
        <TresRingGeometry :args="[0.32, 0.48, 56]" />
        <TresMeshBasicMaterial
          color="#facc15"
          :transparent="true"
          :opacity="0.96"
          :side="DoubleSide"
          :depth-write="false"
        />
      </TresMesh>
      <TresMesh :position="previewPolePosition">
        <TresCylinderGeometry :args="[0.1, 0.1, 0.22, 24]" />
        <TresMeshStandardMaterial color="#facc15" emissive="#3f2b05" :roughness="0.36" />
      </TresMesh>
      <TresMesh :position="previewConePosition">
        <TresConeGeometry :args="[0.18, 0.28, 24]" />
        <TresMeshStandardMaterial color="#facc15" emissive="#3f2b05" :roughness="0.32" />
      </TresMesh>
    </TresGroup>
  </TresGroup>
</template>
