<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { Toaster } from '@/components/ui/sonner'
import { applyDocumentTitle } from '@/router'

const route = useRoute()
const { locale } = useI18n()
watch(locale, () => applyDocumentTitle(route))
</script>

<template>
  <RouterView />
  <Toaster position="bottom-right" />
</template>
