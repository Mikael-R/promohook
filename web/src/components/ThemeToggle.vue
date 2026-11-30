<script setup lang="ts">
import { computed } from 'vue'
import { useColorMode } from '@vueuse/core'
import { LightbulbIcon, MoonIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'

const mode = useColorMode({ storageKey: 'promohook.theme' })
const isDark = computed(() => mode.state.value === 'dark')

function toggle() {
  mode.value = isDark.value ? 'light' : 'dark'
}
</script>

<template>
  <Button
    variant="ghost"
    size="icon"
    class="cursor-pointer hover:bg-primary/12! aria-expanded:bg-primary/12!"
    :aria-label="isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'"
    :title="isDark ? 'Tema escuro' : 'Tema claro'"
    @click="toggle"
  >
    <MoonIcon v-if="isDark" />
    <LightbulbIcon v-else />
  </Button>
</template>
