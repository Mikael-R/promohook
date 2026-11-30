<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ApiError } from '@/lib/api'
import { telegramApi, type TelegramStatus } from '@/lib/telegram'
import { initials } from '@/lib/utils'

const status = ref<TelegramStatus | null>(null)
const loading = ref(true)
const loadError = ref<string | null>(null)
const testing = ref(false)
const disconnectOpen = ref(false)
const disconnecting = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | undefined

function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Não foi possível conectar ao servidor'
}

async function load() {
  clearTimeout(pollTimer)
  loadError.value = null
  try {
    status.value = await telegramApi.status()
    if (status.value.account && !status.value.account.online) pollTimer = setTimeout(load, 5000)
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

async function onConnected() {
  toast.success('Telegram conectado')
  await load()
}

async function sendTest() {
  testing.value = true
  try {
    await telegramApi.sendTest()
    toast.success('Teste enviado', { description: `Confira a conversa com @${status.value?.bot}.` })
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    testing.value = false
  }
}

async function disconnect() {
  disconnecting.value = true
  try {
    await telegramApi.disconnect()
    disconnectOpen.value = false
    toast.success('Telegram desconectado')
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    disconnecting.value = false
  }
}

onMounted(load)
onUnmounted(() => clearTimeout(pollTimer))
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">Telegram</h1>
      <p class="text-muted-foreground text-sm">
        Receba no celular só as promoções que interessam, mesmo com os grupos silenciados.
      </p>
    </div>

    <div v-if="loading" class="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
      <LoaderCircleIcon class="size-4 animate-spin" />
      Carregando…
    </div>

    <Card v-else-if="loadError">
      <CardContent class="flex flex-col items-center gap-3 py-6 text-center">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" @click="load">
          <RefreshCwIcon />
          Tentar novamente
        </Button>
      </CardContent>
    </Card>

    <Card v-else-if="status && !status.configured">
      <CardContent class="flex flex-col gap-2 py-2 text-sm">
        <p class="font-medium">O Telegram ainda não está configurado no servidor.</p>
        <p class="text-muted-foreground">
          Crie um app em <a href="https://my.telegram.org/apps" target="_blank" rel="noopener" class="underline">my.telegram.org</a>
          e um bot com o <a href="https://t.me/BotFather" target="_blank" rel="noopener" class="underline">@BotFather</a>, e
          defina <code>TELEGRAM_API_ID</code>, <code>TELEGRAM_API_HASH</code> e <code>TELEGRAM_BOT_TOKEN</code> no
          <code>.env</code>.
        </p>
      </CardContent>
    </Card>

    <TelegramConnectCard v-else-if="status && !status.account" :login="status.login" @connected="onConnected" />

    <template v-else-if="status?.account">
      <Card class="py-4">
        <CardContent class="flex flex-col gap-4 px-4 sm:flex-row sm:items-center">
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <Avatar class="size-10">
              <AvatarFallback>{{ initials(status.account.name) }}</AvatarFallback>
            </Avatar>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="truncate font-medium">{{ status.account.name }}</span>
                <Badge v-if="status.account.online">
                  <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
                  Monitorando
                </Badge>
                <Badge v-else variant="secondary">
                  <LoaderCircleIcon class="animate-spin" />
                  Conectando
                </Badge>
              </div>
              <p class="text-muted-foreground truncate text-sm">
                {{ [status.account.username && `@${status.account.username}`, status.account.phone && `+${status.account.phone}`].filter(Boolean).join(' · ') }}
              </p>
            </div>
          </div>
          <div class="flex gap-2">
            <Button variant="outline" class="flex-1 sm:flex-none" :disabled="testing" @click="sendTest">
              <LoaderCircleIcon v-if="testing" class="animate-spin" />
              <BellRingIcon v-else />
              Enviar teste
            </Button>
            <Button variant="ghost" class="text-destructive hover:text-destructive flex-1 sm:flex-none" @click="disconnectOpen = true">
              <LogOutIcon />
              Desconectar
            </Button>
          </div>
        </CardContent>
      </Card>

      <p class="text-muted-foreground -mt-2 text-sm">
        Os alertas chegam na hora pelo bot
        <a :href="`https://t.me/${status.bot}`" target="_blank" rel="noopener" class="text-foreground font-medium underline"
          >@{{ status.bot }}</a
        >. Não silencie a conversa com ele.
      </p>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <TelegramKeywordsCard />
        <TelegramChatsCard />
      </div>
    </template>

    <AlertDialog v-model:open="disconnectOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desconectar o Telegram?</AlertDialogTitle>
          <AlertDialogDescription>
            A sessão do PromoHook é encerrada no Telegram e os alertas param. Suas palavras e grupos ficam salvos para
            quando você conectar de novo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="disconnecting">Cancelar</AlertDialogCancel>
          <Button variant="destructive" :disabled="disconnecting" @click="disconnect">
            <LoaderCircleIcon v-if="disconnecting" class="animate-spin" />
            Desconectar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
