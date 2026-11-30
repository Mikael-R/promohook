<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useColorMode } from '@vueuse/core'
import { LightbulbIcon, MoonIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'

const { t } = useI18n()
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
    :aria-label="isDark ? t('theme.toLight') : t('theme.toDark')"
    :title="isDark ? t('theme.dark') : t('theme.light')"
    @click="toggle"
  >
    <MoonIcon v-if="isDark" />
    <LightbulbIcon v-else />
  </Button>
</template>
