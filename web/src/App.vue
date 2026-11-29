<script setup lang="ts">
import ThemeToggle from '@/components/ThemeToggle.vue'
</script>

<template>
  <div class="fixed top-3 right-4 z-50">
    <ThemeToggle />
  </div>
  <RouterView />
</template>
