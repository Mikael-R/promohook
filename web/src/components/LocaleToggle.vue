<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { setLocale } from '@/i18n'

const { t, locale } = useI18n()
const portuguese = computed(() => locale.value === 'pt')

function starPoints(cx: number, cy: number) {
  const outer = 1.35
  const inner = 0.55
  return Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    return `${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
}

const usStars = [
  ...[2, 6, 10, 14].map((x) => starPoints(x, 3)),
  ...[4, 8, 12].map((x) => starPoints(x, 7)),
  ...[2, 6, 10, 14].map((x) => starPoints(x, 11)),
]

function toggle() {
  setLocale(portuguese.value ? 'en' : 'pt')
}
</script>

<template>
  <Button
    variant="ghost"
    class="h-5 w-8 shrink-0 cursor-pointer overflow-hidden rounded-[2px] border-0 p-0 shadow-none hover:bg-transparent active:translate-y-0"
    :aria-label="portuguese ? t('locale.toEnglish') : t('locale.toPortuguese')"
    :title="portuguese ? t('locale.portuguese') : t('locale.english')"
    @click="toggle"
  >
    <svg v-if="portuguese" viewBox="0 0 40 26" class="block size-full" aria-hidden="true">
      <rect width="40" height="26" fill="#009B3A" shape-rendering="crispEdges" />
      <polygon points="20,2 37,13 20,24 3,13" fill="#FEDD00" />
      <circle cx="20" cy="13" r="5" fill="#002776" />
    </svg>
    <svg v-else viewBox="0 0 40 26" class="block size-full" aria-hidden="true">
      <rect width="40" height="26" fill="#B22234" shape-rendering="crispEdges" />
      <g fill="#fff" shape-rendering="crispEdges">
        <rect y="2" width="40" height="2" />
        <rect y="6" width="40" height="2" />
        <rect y="10" width="40" height="2" />
        <rect y="14" width="40" height="2" />
        <rect y="18" width="40" height="2" />
        <rect y="22" width="40" height="2" />
      </g>
      <rect width="16" height="14" fill="#3C3B6E" shape-rendering="crispEdges" />
      <g fill="#fff">
        <polygon v-for="star in usStars" :key="star" :points="star" />
      </g>
    </svg>
  </Button>
</template>
