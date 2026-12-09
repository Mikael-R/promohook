<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { KeyRoundIcon, LoaderCircleIcon, LogOutIcon, RefreshCwIcon } from '@lucide/vue'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'
import { accountApi, deviceLabel, type AccountAccess, type LoginRecord } from '@/lib/account'
import { errorMessage } from '@/lib/errors'

const { t, locale } = useI18n()
const router = useRouter()
const { clearSession } = useAuth()

const access = ref<AccountAccess | null>(null)
const loading = ref(true)
const loadError = ref<string | null>(null)
const disconnectOpen = ref(false)
const disconnecting = ref(false)

const when = computed(
  () => new Intl.DateTimeFormat(locale.value === 'pt' ? 'pt-BR' : 'en', { dateStyle: 'short', timeStyle: 'short' }),
)

const sections = computed(() => [
  {
    key: 'sessions',
    title: t('account.sessions'),
    hint: t('account.sessionsHint'),
    empty: t('account.emptySessions'),
    items: access.value?.sessions ?? [],
    showStatus: false,
  },
  {
    key: 'logins',
    title: t('account.logins'),
    hint: t('account.loginsHint'),
    empty: t('account.emptyLogins'),
    items: access.value?.logins ?? [],
    showStatus: true,
  },
])

function formatWhen(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : when.value.format(date)
}

function nameOf(record: LoginRecord) {
  return deviceLabel(record.userAgent) ?? t('account.unknownDevice')
}

async function load() {
  loading.value = true
  loadError.value = null
  try {
    access.value = await accountApi.access()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

async function disconnectAll() {
  disconnecting.value = true
  try {
    await accountApi.revokeAll()
    clearSession()
    disconnectOpen.value = false
    toast.success(t('account.disconnected'))
    await router.replace({ name: 'login' })
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    disconnecting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ t('account.sessionsTitle') }}</h1>
        <p class="text-muted-foreground text-sm">{{ t('account.sessionsDescription') }}</p>
      </div>
      <div class="flex flex-col gap-2 sm:flex-row">
        <Button variant="outline" class="w-full sm:w-auto" @click="router.push({ name: 'password' })">
          <KeyRoundIcon />
          {{ t('nav.password') }}
        </Button>
        <Button
          variant="destructive"
          class="w-full sm:w-auto"
          :disabled="loading || !access?.sessions.length"
          @click="disconnectOpen = true"
        >
          <LogOutIcon />
          {{ t('account.disconnectAll') }}
        </Button>
      </div>
    </div>

    <div v-if="loading" class="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
      <LoaderCircleIcon class="size-4 animate-spin" />
      {{ t('account.loading') }}
    </div>

    <Card v-else-if="loadError">
      <CardContent class="flex flex-col items-center gap-3 py-6 text-center">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" @click="load">
          <RefreshCwIcon />
          {{ t('common.retry') }}
        </Button>
      </CardContent>
    </Card>

    <template v-else>
      <Card v-for="section in sections" :key="section.key">
        <CardHeader>
          <CardTitle>{{ section.title }}</CardTitle>
          <CardDescription>{{ section.hint }}</CardDescription>
        </CardHeader>
        <CardContent>
          <p v-if="section.items.length === 0" class="text-muted-foreground text-sm">{{ section.empty }}</p>
          <ul v-else class="flex flex-col gap-2">
            <li
              v-for="(item, index) in section.items"
              :key="`${section.key}-${item.createdAt}-${index}`"
              class="flex flex-col gap-1 rounded-lg border px-3 py-3"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium" :title="item.userAgent ?? undefined">{{ nameOf(item) }}</span>
                <Badge v-if="item.current">{{ t('account.current') }}</Badge>
                <Badge v-if="section.showStatus" :variant="item.active ? 'secondary' : 'outline'">
                  {{ item.active ? t('account.active') : t('account.ended') }}
                </Badge>
              </div>
              <p class="text-muted-foreground text-sm">
                {{ t('account.signedInAt', { date: formatWhen(item.createdAt) }) }}
                · {{ t('account.lastSeen', { date: formatWhen(item.lastSeenAt) }) }}
              </p>
              <p v-if="item.ip" class="text-muted-foreground text-xs">{{ item.ip }}</p>
            </li>
          </ul>
        </CardContent>
      </Card>
    </template>

    <AlertDialog v-model:open="disconnectOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('account.disconnectTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ t('account.disconnectBody') }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="disconnecting">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="disconnecting" @click="disconnectAll">
            <LoaderCircleIcon v-if="disconnecting" class="animate-spin" />
            {{ t('account.disconnectAll') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
