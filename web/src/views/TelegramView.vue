<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { BellRingIcon, LoaderCircleIcon, LogOutIcon, RefreshCwIcon } from '@lucide/vue'
import TelegramChatsCard from '@/components/telegram/TelegramChatsCard.vue'
import TelegramConnectCard from '@/components/telegram/TelegramConnectCard.vue'
import TelegramKeywordsCard from '@/components/telegram/TelegramKeywordsCard.vue'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { formatPhone } from '@/lib/phone'
import { telegramApi, type TelegramAccount, type TelegramStatus } from '@/lib/telegram'
import { initials } from '@/lib/utils'

const { t } = useI18n()
const { user } = useAuth()
const status = ref<TelegramStatus | null>(null)
const loading = ref(true)
const loadError = ref<string | null>(null)
const testing = ref(false)
const disconnectOpen = ref(false)
const disconnecting = ref(false)
const photoUrl = ref<string | null>(null)
let photoFor: string | null = null
let photoMissing = false
let photoLoading = false
let pollTimer: ReturnType<typeof setTimeout> | undefined

const accountLine = computed(() => {
  const account = status.value?.account
  if (!account) return ''
  const phone = account.phone ? formatPhone(account.phone.replace(/\D/g, '')) : null
  return [account.username && `@${account.username}`, phone].filter(Boolean).join(' · ')
})

function clearPhoto() {
  if (photoUrl.value) URL.revokeObjectURL(photoUrl.value)
  photoUrl.value = null
  photoFor = null
  photoMissing = false
  photoLoading = false
}

async function loadPhoto(account: TelegramAccount) {
  if (photoFor === account.telegramUserId && (photoUrl.value || photoMissing || photoLoading)) return
  if (photoUrl.value) URL.revokeObjectURL(photoUrl.value)
  photoUrl.value = null
  photoMissing = false
  const userId = account.telegramUserId
  photoFor = userId
  photoLoading = true
  let failed = false
  try {
    const blob = await telegramApi.accountPhoto()
    if (photoFor !== userId) return
    if (!blob) {
      photoMissing = true
      return
    }
    photoUrl.value = URL.createObjectURL(blob)
  } catch {
    failed = true
  } finally {
    if (photoFor === userId) {
      photoLoading = false
      if (failed) photoFor = null
    }
  }
}

async function load() {
  clearTimeout(pollTimer)
  loadError.value = null
  try {
    status.value = await telegramApi.status()
    if (status.value.account) {
      void loadPhoto(status.value.account)
      if (!status.value.account.online) pollTimer = setTimeout(load, 5000)
    } else clearPhoto()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

async function onConnected() {
  toast.success(t('telegram.connected'))
  await load()
}

async function sendTest() {
  testing.value = true
  try {
    await telegramApi.sendTest()
    toast.success(t('telegram.testSent'), { description: t('telegram.testSentDescription', { bot: status.value?.bot }) })
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    testing.value = false
  }
}

async function onDisconnected(message: string) {
  toast.error(message)
  await load()
}

async function disconnect() {
  disconnecting.value = true
  try {
    await telegramApi.disconnect()
    disconnectOpen.value = false
    toast.success(t('telegram.disconnected'))
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    disconnecting.value = false
  }
}

onMounted(load)
onUnmounted(() => {
  clearTimeout(pollTimer)
  clearPhoto()
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t('telegram.title') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('telegram.description') }}</p>
    </div>

    <div v-if="loading" class="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
      <LoaderCircleIcon class="size-4 animate-spin" />
      {{ t('common.loading') }}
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

    <Card v-else-if="status && !status.configured">
      <CardContent class="flex flex-col gap-2 py-2 text-sm">
        <p class="font-medium">{{ t('telegram.notConfiguredTitle') }}</p>
        <i18n-t keypath="telegram.notConfiguredBody" tag="p" class="text-muted-foreground" scope="global">
          <template #apps>
            <a href="https://my.telegram.org/apps" target="_blank" rel="noopener" class="underline">my.telegram.org</a>
          </template>
          <template #bot>
            <a href="https://t.me/BotFather" target="_blank" rel="noopener" class="underline">@BotFather</a>
          </template>
          <template #apiId><code>TELEGRAM_API_ID</code></template>
          <template #apiHash><code>TELEGRAM_API_HASH</code></template>
          <template #botToken><code>TELEGRAM_BOT_TOKEN</code></template>
          <template #env><code>.env</code></template>
        </i18n-t>
      </CardContent>
    </Card>

    <TelegramConnectCard
      v-else-if="status && !status.account"
      :login="status.login"
      :preset-phone="user?.phone"
      @connected="onConnected"
    />

    <template v-else-if="status?.account">
      <Card class="py-4">
        <CardContent class="flex flex-col gap-4 px-4 sm:flex-row sm:items-center">
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <Avatar class="size-10">
              <AvatarImage v-if="photoUrl" :src="photoUrl" :alt="status.account.name" />
              <AvatarFallback>{{ initials(status.account.name) }}</AvatarFallback>
            </Avatar>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="truncate font-medium">{{ status.account.name }}</span>
                <Badge v-if="status.account.online">
                  <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
                  {{ t('telegram.monitoring') }}
                </Badge>
                <Badge v-else variant="secondary">
                  <LoaderCircleIcon class="animate-spin" />
                  {{ t('telegram.connecting') }}
                </Badge>
              </div>
              <p v-if="accountLine" class="text-muted-foreground truncate text-sm">{{ accountLine }}</p>
            </div>
          </div>
          <div class="flex gap-2">
            <Button variant="outline" class="flex-1 sm:flex-none" :disabled="testing" @click="sendTest">
              <LoaderCircleIcon v-if="testing" class="animate-spin" />
              <BellRingIcon v-else />
              {{ t('telegram.sendTest') }}
            </Button>
            <Button variant="ghost" class="text-destructive hover:text-destructive flex-1 sm:flex-none" @click="disconnectOpen = true">
              <LogOutIcon />
              {{ t('telegram.disconnect') }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <i18n-t keypath="telegram.alerts" tag="p" class="text-muted-foreground -mt-2 text-sm" scope="global">
        <template #bot>
          <a :href="`https://t.me/${status.bot}`" target="_blank" rel="noopener" class="text-foreground font-medium underline"
            >@{{ status.bot }}</a
          >
        </template>
      </i18n-t>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <TelegramKeywordsCard />
        <TelegramChatsCard @disconnected="onDisconnected" />
      </div>
    </template>

    <AlertDialog v-model:open="disconnectOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('telegram.disconnectTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ t('telegram.disconnectBody') }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="disconnecting">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="disconnecting" @click="disconnect">
            <LoaderCircleIcon v-if="disconnecting" class="animate-spin" />
            {{ t('telegram.disconnect') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
