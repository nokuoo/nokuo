<template>
  <div class="page-header group relative">
    <!-- Cover Image -->
    <div 
      class="cover-image h-48 w-full bg-gray-100 relative overflow-hidden group-hover:bg-gray-200 transition-colors"
      :style="coverStyle"
    >
      <div v-if="!coverUrl" class="absolute inset-0 flex items-center justify-center text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity">
        <button @click="changeCover" class="bg-white/80 hover:bg-white px-3 py-1 rounded text-sm shadow-sm backdrop-blur-sm transition-all">
          {{ $t('pageHeader.addCover') }}
        </button>
      </div>
      
      <div v-else class="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
        <button @click="changeCover" class="bg-white/80 hover:bg-white px-2 py-1 rounded text-xs shadow-sm backdrop-blur-sm">{{ $t('pageHeader.changeCover') }}</button>
        <button @click="removeCover" class="bg-white/80 hover:bg-white px-2 py-1 rounded text-xs shadow-sm backdrop-blur-sm">{{ $t('pageHeader.removeCover') }}</button>
      </div>
    </div>

    <!-- Page Icon & Title Area -->
    <div class="max-w-3xl mx-auto px-12 relative">
      <!-- Icon -->
      <div class="page-icon -mt-10 mb-4 relative w-20 h-20 group/icon">
        <div 
          class="w-full h-full text-6xl flex items-center justify-center cursor-pointer select-none transition-transform hover:scale-105"
          @click="changeIcon"
        >
          {{ icon || '📄' }}
        </div>
        
        <!-- Icon Actions (only visible on hover if icon is present) -->
        <div class="absolute -right-6 top-0 opacity-0 group-hover/icon:opacity-100 transition-opacity">
           <!-- Could add remove/random buttons here -->
        </div>
      </div>

      <!-- Title (This is usually the H1 in the editor, but here we provide a separate metadata title input if needed, 
           or we rely on the first H1 of the document. For Notion-like, the title is separate from the body.) -->
      <!-- In this architecture, the editor content starts below. -->
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  coverUrl?: string
  icon?: string
}>()

const emit = defineEmits<{
  (e: 'update:cover', url: string | null): void
  (e: 'update:icon', icon: string | null): void
}>()

const coverStyle = computed(() => {
  if (!props.coverUrl) return {}
  return {
    backgroundImage: `url(${props.coverUrl})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  }
})

const changeCover = () => {
  // Demo: cycle random covers
  const covers = [
    'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=80',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1600&q=80',
    'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1600&q=80'
  ]
  const random = covers[Math.floor(Math.random() * covers.length)]
  emit('update:cover', random)
}

const removeCover = () => {
  emit('update:cover', null)
}

const changeIcon = () => {
  // Demo: cycle random icons
  const icons = ['🚀', '🎨', '📝', '✨', '💡', '📚']
  const random = icons[Math.floor(Math.random() * icons.length)]
  emit('update:icon', random)
}
</script>

<style scoped>
.page-header {
  margin-bottom: 2rem;
}

.cover-image {
  height: 200px;
  width: 100%;
  background-color: #f3f4f6;
  position: relative;
  overflow: hidden;
}

.page-icon {
  margin-top: -40px;
  margin-bottom: 8px;
  position: relative;
  width: 80px;
  height: 80px;
  z-index: 10;
}
</style>
