<script setup lang="ts">
import {
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three'
import { markRaw, onBeforeUnmount, shallowRef, watch } from 'vue'
import type { PatrolTargetMarker } from '../data/mapLayout'
import type { Vector3Tuple } from '@xcymm3/tres-insight'

const props = defineProps<{
  targets: PatrolTargetMarker[]
  activeTarget?: string
}>()

const flatRotation = [-Math.PI / 2, 0, 0] as any
const polePosition = [0, 0.1, 0] as any
const conePosition = [0, 0.28, 0] as any
const labelSprites = shallowRef<Record<string, Sprite>>({})
let labelResources: Array<{ sprite: Sprite, material: SpriteMaterial, texture: CanvasTexture }> = []

function isActiveTarget(target: PatrolTargetMarker) {
  return props.activeTarget === target.name
}

function getGroundPosition(position: Vector3Tuple) {
  return [position[0], 0.045, position[2]] as any
}

function createLabelTexture(target: PatrolTargetMarker) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128

  const context = canvas.getContext('2d')
  if (!context) {
    return new CanvasTexture(canvas)
  }

  const active = isActiveTarget(target)
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = active ? target.color : '#26323a'
  context.strokeStyle = active ? '#f8fafc' : '#94a3b8'
  context.lineWidth = 8
  context.beginPath()
  context.roundRect(22, 24, 212, 80, 28)
  context.fill()
  context.stroke()

  context.fillStyle = active ? '#07111f' : '#e2e8f0'
  context.font = 'bold 58px Inter, Arial, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(target.label, 128, 66)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter

  return texture
}

function createLabelSprite(target: PatrolTargetMarker) {
  const texture = createLabelTexture(target)
  const material = new SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  })
  const sprite = markRaw(new Sprite(material))

  sprite.name = `${target.id}-label`
  sprite.position.set(target.position[0], 0.88, target.position[2])
  sprite.scale.set(0.72, 0.36, 1)
  sprite.renderOrder = 30

  return { sprite, material, texture }
}

function disposeLabels() {
  labelResources.forEach(({ material, texture }) => {
    material.dispose()
    texture.dispose()
  })
  labelResources = []
  labelSprites.value = {}
}

function rebuildLabels() {
  disposeLabels()

  const sprites: Record<string, Sprite> = {}
  labelResources = props.targets.map((target) => {
    const resource = createLabelSprite(target)
    sprites[target.id] = resource.sprite

    return resource
  })
  labelSprites.value = sprites
}

watch(
  () => [
    props.activeTarget,
    props.targets.map((target) => `${target.id}:${target.position.join(',')}:${target.color}`).join('|'),
  ],
  rebuildLabels,
  { immediate: true },
)

onBeforeUnmount(disposeLabels)
</script>

<template>
  <TresGroup name="map-target-markers">
    <TresGroup
      v-for="target in targets"
      :key="target.id"
      :name="target.id"
      :position="getGroundPosition(target.position)"
    >
      <TresMesh :rotation="flatRotation">
        <TresRingGeometry :args="[0.34, 0.48, 56]" />
        <TresMeshBasicMaterial
          :color="isActiveTarget(target) ? target.color : '#475569'"
          :transparent="true"
          :opacity="isActiveTarget(target) ? 0.92 : 0.68"
          :side="DoubleSide"
          :depth-write="false"
        />
      </TresMesh>

      <TresMesh :position="polePosition">
        <TresCylinderGeometry :args="[0.12, 0.12, 0.2, 28]" />
        <TresMeshStandardMaterial
          :color="isActiveTarget(target) ? target.color : '#64748b'"
          emissive="#0f172a"
          :roughness="0.42"
        />
      </TresMesh>

      <TresMesh :position="conePosition">
        <TresConeGeometry :args="[0.18, 0.24, 28]" />
        <TresMeshStandardMaterial
          :color="isActiveTarget(target) ? target.color : '#94a3b8'"
          emissive="#0f172a"
          :roughness="0.38"
        />
      </TresMesh>
    </TresGroup>

    <primitive
      v-for="target in targets"
      :key="`${target.id}-label`"
      :object="labelSprites[target.id]"
    />
  </TresGroup>
</template>
