<script setup lang="ts">
import { ChevronRightIcon, SendIcon, UsersIcon } from '@lucide/vue'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'

const { user } = useAuth()
</script>

<template>
  <div class="flex flex-col gap-6">
    <Card>
      <CardHeader>
        <CardTitle class="text-xl sm:text-2xl">Olá, {{ user?.name }}!</CardTitle>
        <CardDescription class="break-all">Você está autenticado como {{ user?.email }}.</CardDescription>
      </CardHeader>
    </Card>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <RouterLink :to="{ name: 'telegram' }" class="group">
        <Card class="group-hover:ring-foreground/20 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <SendIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>Telegram</CardTitle>
                <CardDescription>Escolha grupos e palavras para receber alertas de promoção</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>

      <RouterLink v-if="user?.role === 'admin'" :to="{ name: 'users' }" class="group">
        <Card class="group-hover:ring-foreground/20 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <UsersIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>Usuários</CardTitle>
                <CardDescription>Cadastre e gerencie quem acessa o sistema</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>
    </div>
  </div>
</template>
