<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { LoaderCircleIcon, RefreshCwIcon } from '@lucide/vue'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { formatPhone } from '@/lib/phone'
import { initials } from '@/lib/utils'

const { t } = useI18n()
const { user, refresh } = useAuth()

const loading = ref(true)
const loadError = ref<string | null>(null)

const phone = computed(() => {
  const value = user.value?.phone
  if (!value) return ''
  return formatPhone(value.replace(/\D/g, ''))
})

const rows = computed(() => {
  const current = user.value
  if (!current) return []
  return [
    { label: t('common.name'), value: current.name },
    { label: t('common.username'), value: current.username || t('account.notSet') },
    { label: t('users.phone'), value: phone.value || t('account.notSet') },
    {
      label: t('account.telegram'),
      value: current.telegramUsername ? `@${current.telegramUsername}` : t('account.notSet'),
    },
    {
      label: t('users.role'),
      value: current.role === 'admin' ? t('users.roleAdmin') : t('users.roleUser'),
    },
    {
      label: t('account.signIn'),
      value: current.hasPassword ? t('account.withPassword') : t('account.withTelegram'),
    },
  ]
})

async function load() {
  loading.value = true
  loadError.value = null
  try {
    await refresh()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t('account.profileTitle') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('account.profileDescription') }}</p>
    </div>

    <div v-if="loading && !user" class="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
      <LoaderCircleIcon class="size-4 animate-spin" />
      {{ t('common.loading') }}
    </div>

    <Card v-else-if="loadError && !user" class="max-w-lg">
      <CardContent class="flex flex-col items-center gap-3 py-6 text-center">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" @click="load">
          <RefreshCwIcon />
          {{ t('common.retry') }}
        </Button>
      </CardContent>
    </Card>

    <Card v-else-if="user" class="max-w-lg">
      <CardContent class="flex flex-col gap-6">
        <div class="flex items-center gap-4">
          <Avatar class="size-14">
            <AvatarFallback class="text-base">{{ initials(user.name) }}</AvatarFallback>
          </Avatar>
          <div class="min-w-0">
            <p class="truncate text-lg font-medium">{{ user.name }}</p>
            <Badge :variant="user.role === 'admin' ? 'default' : 'secondary'" class="mt-1">
              {{ user.role === 'admin' ? t('users.roleAdmin') : t('users.roleUser') }}
            </Badge>
          </div>
        </div>

        <dl class="divide-y">
          <div v-for="row in rows" :key="row.label" class="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
            <dt class="text-muted-foreground text-xs">{{ row.label }}</dt>
            <dd class="text-sm font-medium break-all">{{ row.value }}</dd>
          </div>
        </dl>

        <p v-if="loadError" class="text-destructive text-sm" role="alert">{{ loadError }}</p>
      </CardContent>
    </Card>
  </div>
</template>
