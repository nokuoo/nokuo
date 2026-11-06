<template>
  <node-view-wrapper class="draw-canvas-wrapper">
    <div class="draw-controls">
      <input type="color" v-model="color" />
      <input type="range" v-model="size" min="1" max="10" />
      <button @click="clearCanvas">{{ $t('editor.paper.clear') }}</button>
      <button @click="deleteNode">{{ $t('editor.paper.delete') }}</button>
    </div>
    <svg
      ref="svgRef"
      class="draw-canvas"
      @pointerdown="startDrawing"
      @pointermove="draw"
      @pointerup="stopDrawing"
      @pointerleave="stopDrawing"
    >
      <path
        v-for="(path, index) in paths"
        :key="index"
        :d="path.d"
        :stroke="path.color"
        :stroke-width="path.size"
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <!-- Current drawing path -->
      <path
        v-if="currentPath"
        :d="currentPath.d"
        :stroke="color"
        :stroke-width="size"
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { useI18n } from 'vue-i18n'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

const color = ref('#000000')
const size = ref(3)
const svgRef = ref<SVGSVGElement | null>(null)
const isDrawing = ref(false)
const currentPath = ref<{ d: string, points: [number, number][] } | null>(null)

// Paths stored in node attributes
const paths = ref<{ d: string; color: string; size: number }[]>(props.node.attrs.lines || [])

const startDrawing = (event: PointerEvent) => {
  if (!svgRef.value) return
  
  // Capture pointer to track movement outside the element if needed
  // (Optional, but good for drawing)
  (event.target as Element).setPointerCapture(event.pointerId)
  
  isDrawing.value = true
  
  const { x, y } = getRelativeCoordinates(event)
  currentPath.value = {
    d: `M ${x} ${y}`,
    points: [[x, y]]
  }
}

const draw = (event: PointerEvent) => {
  if (!isDrawing.value || !currentPath.value || !svgRef.value) return

  const { x, y } = getRelativeCoordinates(event)
  currentPath.value.points.push([x, y])
  currentPath.value.d += ` L ${x} ${y}`
}

const stopDrawing = (event: PointerEvent) => {
  if (!isDrawing.value || !currentPath.value) return
  
  (event.target as Element).releasePointerCapture(event.pointerId)
  
  isDrawing.value = false
  
  // Add to paths
  const newPath = {
    d: currentPath.value.d,
    color: color.value,
    size: size.value
  }
  
  paths.value.push(newPath)
  currentPath.value = null
  
  // Update node attributes
  props.updateAttributes({
    lines: paths.value
  })
}

const getRelativeCoordinates = (event: PointerEvent) => {
  if (!svgRef.value) return { x: 0, y: 0 }
  
  const point = svgRef.value.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  
  const ctm = svgRef.value.getScreenCTM()
  if (ctm) {
    const svgPoint = point.matrixTransform(ctm.inverse())
    return { x: svgPoint.x, y: svgPoint.y }
  }
  
  const rect = svgRef.value.getBoundingClientRect()
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  }
}

const clearCanvas = () => {
  paths.value = []
  props.updateAttributes({
    lines: []
  })
}

const deleteNode = () => {
  props.deleteNode()
}
</script>

<style scoped>
.draw-canvas-wrapper {
  background-color: #f9f9f9;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 8px;
  margin: 1rem 0;
}

.draw-controls {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
  align-items: center;
}

.draw-canvas {
  width: 100%;
  height: 250px;
  background-color: white;
  border: 1px dashed #ccc;
  cursor: crosshair;
  touch-action: none;
}
</style>
