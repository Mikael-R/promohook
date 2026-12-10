<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { ExternalLinkIcon, LoaderCircleIcon, MegaphoneIcon, RefreshCwIcon, SearchIcon, UsersIcon } from '@lucide/vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { telegramApi, type TelegramChat } from '@/lib/telegram'

const emit = defineEmits<{ disconnected: [message: string] }>()
const { t, locale } = useI18n()
const chats = ref<TelegramChat[]>([])
const loading = ref(true)
const refreshing = ref(false)
const loadError = ref<string | null>(null)
const search = ref('')
const onlyMonitored = ref(false)
const saving = ref(new Set<string>())
const photos = ref<Record<string, string>>({})
const photosLoading = new Set<string>()
let alive = true

const monitoredCount = computed(() => chats.value.filter((chat) => chat.monitored).length)

const visible = computed(() => {
  const language = locale.value === 'pt' ? 'pt-BR' : 'en'
  const term = search.value.trim().toLocaleLowerCase(language)
  return chats.value.filter(
    (chat) =>
      (!onlyMonitored.value || chat.monitored) && (!term || chat.title.toLocaleLowerCase(language).includes(term)),
  )
})

/** Picked chats first, the rest in Telegram's order (most recent activity). Only on load, so rows don't jump. */
function sortForDisplay(list: TelegramChat[]) {
  return [...list.filter((chat) => chat.monitored), ...list.filter((chat) => !chat.monitored)]
}

async function load(refresh = false) {
  if (refresh) refreshing.value = true
  else loading.value = true
  loadError.value = null
  try {
    chats.value = sortForDisplay(await telegramApi.chats(refresh))
  } catch (error) {
    const message = errorMessage(error)
    if (error instanceof ApiError && error.status === 409) emit('disconnected', message)
    else if (refresh) toast.error(message)
    else loadError.value = message
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function toggle(chat: TelegramChat, monitored: boolean) {
  saving.value.add(chat.chatId)
  chat.monitored = monitored
  try {
    await (monitored ? telegramApi.monitor(chat.chatId) : telegramApi.unmonitor(chat.chatId))
    if (!monitored && !chat.available) chats.value = chats.value.filter(({ chatId }) => chatId !== chat.chatId)
  } catch (error) {
    chat.monitored = !monitored
    const message = errorMessage(error)
    if (error instanceof ApiError && error.status === 409) emit('disconnected', message)
    else toast.error(message)
  } finally {
    saving.value.delete(chat.chatId)
  }
}

function forgetPhotos(keep: Set<string>) {
  const next: Record<string, string> = {}
  let changed = false
  for (const [chatId, url] of Object.entries(photos.value)) {
    if (keep.has(chatId)) next[chatId] = url
    else {
      URL.revokeObjectURL(url)
      changed = true
    }
  }
  if (changed) photos.value = next
}

async function loadPhotos(list: TelegramChat[]) {
  forgetPhotos(new Set(chats.value.map((chat) => chat.chatId)))
  await Promise.all(
    list
      .filter((chat) => chat.hasPhoto && !photos.value[chat.chatId] && !photosLoading.has(chat.chatId))
      .map(async (chat) => {
        photosLoading.add(chat.chatId)
        try {
          const blob = await telegramApi.chatPhoto(chat.chatId)
          if (!alive || !blob) return
          photos.value = { ...photos.value, [chat.chatId]: URL.createObjectURL(blob) }
        } catch (error) {
          if (!alive) return
          if (error instanceof ApiError && error.status === 409) emit('disconnected', errorMessage(error))
        } finally {
          photosLoading.delete(chat.chatId)
        }
      }),
  )
}

watch(visible, (list) => void loadPhotos(list))

onMounted(() => load())
onUnmounted(() => {
  alive = false
  for (const url of Object.values(photos.value)) URL.revokeObjectURL(url)
})
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ t('telegram.chatsTitle') }}</CardTitle>
      <CardDescription>
        {{ monitoredCount === 1 ? t('telegram.monitoredOne') : t('telegram.monitoredMany', { count: monitoredCount }) }}.
        {{ t('telegram.monitoredHint') }}
      </CardDescription>
      <CardAction>
        <Button
          variant="ghost"
          size="icon"
          :aria-label="t('telegram.refresh')"
          :disabled="loading || refreshing"
          @click="load(true)"
        >
          <RefreshCwIcon :class="{ 'animate-spin': refreshing }" />
        </Button>
      </CardAction>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <div class="flex flex-col gap-2 sm:flex-row">
        <div class="relative flex-1">
          <SearchIcon
            class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          />
          <Input v-model="search" type="search" :placeholder="t('telegram.searchChats')" class="pl-8" />
        </div>
        <div class="bg-muted flex rounded-lg p-0.5" role="group" :aria-label="t('telegram.filter')">
          <Button
            size="sm"
            :variant="onlyMonitored ? 'ghost' : 'outline'"
            class="flex-1"
            :aria-pressed="!onlyMonitored"
            @click="onlyMonitored = false"
          >
            {{ t('telegram.all') }}
          </Button>
          <Button
            size="sm"
            :variant="onlyMonitored ? 'outline' : 'ghost'"
            class="flex-1"
            :aria-pressed="onlyMonitored"
            @click="onlyMonitored = true"
          >
            {{ t('telegram.monitored') }}
          </Button>
        </div>
      </div>

      <div v-if="loading" class="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
        <LoaderCircleIcon class="size-4 animate-spin" />
        {{ t('telegram.loadingChats') }}
      </div>
      <div v-else-if="loadError" class="flex flex-col items-center gap-3 py-8 text-center">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" @click="load()">
          <RefreshCwIcon />
          {{ t('common.retry') }}
        </Button>
      </div>
      <p v-else-if="visible.length === 0" class="text-muted-foreground py-12 text-center text-sm">
        {{
          search ? t('telegram.noSearch') : onlyMonitored ? t('telegram.noMonitored') : t('telegram.noChats')
        }}
      </p>
      <ul v-else class="scrollbar-thin -mx-2 max-h-[32rem] min-w-0 divide-y overflow-x-auto overflow-y-auto">
        <li v-for="chat in visible" :key="chat.chatId">
          <div class="hover:bg-muted/60 flex min-w-0 items-center gap-3 rounded-md py-1.5 pr-4 pl-2">
            <label class="contents cursor-pointer">
              <Avatar class="order-1 size-9" aria-hidden="true">
                <AvatarImage v-if="photos[chat.chatId]" :src="photos[chat.chatId] ?? ''" alt="" />
                <AvatarFallback>
                  <MegaphoneIcon v-if="chat.kind === 'channel'" class="size-4" />
                  <UsersIcon v-else class="size-4" />
                </AvatarFallback>
              </Avatar>
              <span class="order-2 flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 py-1">
                <span class="truncate text-sm font-medium">{{ chat.title }}</span>
                <span class="flex flex-wrap gap-1">
                  <Badge v-if="chat.kind === 'channel'" variant="outline">{{ t('telegram.channel') }}</Badge>
                  <Badge v-if="chat.archived" variant="outline">{{ t('telegram.archived') }}</Badge>
                  <Badge v-if="!chat.available" variant="destructive">{{ t('telegram.left') }}</Badge>
                </span>
              </span>
              <Switch
                class="order-4"
                :model-value="chat.monitored"
                :disabled="saving.has(chat.chatId)"
                :aria-label="t('telegram.monitor', { title: chat.title })"
                @update:model-value="toggle(chat, $event)"
              />
            </label>
            <Button v-if="chat.link" variant="ghost" size="icon-sm" class="order-3" as-child>
              <a
                :href="chat.link"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="t('telegram.openChat', { title: chat.title })"
              >
                <ExternalLinkIcon />
              </a>
            </Button>
          </div>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
