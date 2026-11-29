<script setup lang="ts">
import { useRouter } from 'vue-router'
import { LogOutIcon, WebhookIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'

const router = useRouter()
const { user, logout } = useAuth()

async function onLogout() {
  logout()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="bg-muted min-h-svh">
    <header class="bg-background border-b">
      <div class="flex h-14 items-center justify-between pr-16 pl-6">
        <div class="flex items-center gap-2 font-medium">
          <div class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
            <WebhookIcon class="size-4" />
          </div>
          PromoHook
        </div>
        <Button variant="ghost" @click="onLogout">
          <LogOutIcon />
          Sair
        </Button>
      </div>
    </header>

    <main class="mx-auto max-w-5xl p-6">
      <Card>
        <CardHeader>
          <CardTitle class="text-2xl">Olá, {{ user?.name }}!</CardTitle>
          <CardDescription>Você está autenticado como {{ user?.email }}.</CardDescription>
        </CardHeader>
      </Card>
    </main>
  </div>
</template>
