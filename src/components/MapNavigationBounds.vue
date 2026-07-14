<script setup lang="ts">
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineLoop,
} from 'three'
import { markRaw, onBeforeUnmount } from 'vue'
import { navigableMapBounds } from '../data/mapLayout'

const geometry = markRaw(new BufferGeometry())
geometry.setAttribute('position', new Float32BufferAttribute([
  navigableMapBounds.minX, 0.035, navigableMapBounds.minZ,
  navigableMapBounds.maxX, 0.035, navigableMapBounds.minZ,
  navigableMapBounds.maxX, 0.035, navigableMapBounds.maxZ,
  navigableMapBounds.minX, 0.035, navigableMapBounds.maxZ,
], 3))

const material = markRaw(new LineBasicMaterial({
  color: '#38bdf8',
  transparent: true,
  opacity: 0.88,
  depthWrite: false,
}))
const boundary = markRaw(new LineLoop(geometry, material))
boundary.name = 'navigable-map-boundary'
boundary.renderOrder = 20

onBeforeUnmount(() => {
  geometry.dispose()
  material.dispose()
})
</script>

<template>
  <primitive :object="boundary" />
</template>
