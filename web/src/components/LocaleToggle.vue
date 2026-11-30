<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { setLocale } from '@/i18n'

const { t, locale } = useI18n()
const portuguese = computed(() => locale.value === 'pt')

function toggle() {
  setLocale(portuguese.value ? 'en' : 'pt')
}
</script>

<template>
  <Button
    variant="ghost"
    size="icon"
    class="cursor-pointer hover:bg-primary/12!"
    :aria-label="portuguese ? t('locale.toEnglish') : t('locale.toPortuguese')"
    :title="portuguese ? t('locale.portuguese') : t('locale.english')"
    @click="toggle"
  >
    <svg v-if="portuguese" viewBox="0 0 20 14" class="h-3.5 w-5 overflow-hidden rounded-[3px] shadow-sm ring-1 ring-foreground/20" aria-hidden="true">
      <rect width="20" height="14" fill="#009B3A" />
      <polygon points="10,1.15 18.7,7 10,12.85 1.3,7" fill="#FEDD00" />
      <circle cx="10" cy="7" r="2.55" fill="#002776" />
    </svg>
    <svg v-else viewBox="0 0 60 30" class="h-3.5 w-5 overflow-hidden rounded-[3px] shadow-sm ring-1 ring-foreground/20" aria-hidden="true">
      <defs>
        <clipPath id="locale-uk">
          <path d="M30,15 h30 v15 z v-15 h-30 z h-30 v15 z v-15 h30 z" />
        </clipPath>
      </defs>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" stroke-width="4" clip-path="url(#locale-uk)" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6" />
    </svg>
  </Button>
</template>
