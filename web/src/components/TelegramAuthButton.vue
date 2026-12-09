<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { useAuth, type TelegramAuthPayload } from '@/composables/useAuth'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { LoaderCircleIcon, SendIcon } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps<{ intent: 'login' | 'register' }>()

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const { loginWithTelegram, registerWithTelegram } = useAuth()

const enabled = ref(false)
const botId = ref<string | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)

let widget: Promise<void> | null = null

interface TelegramLoginApi {
  auth: (
    options: { bot_id: string; request_access?: string; lang?: string },
    callback: (data: TelegramAuthPayload | false) => void,
  ) => void
}

declare global {
  interface Window {
    Telegram?: { Login?: TelegramLoginApi }
  }
}

onMounted(async () => {
  try {
    const config = await api<{ enabled: boolean; botId: string | null }>('/auth/telegram')
    enabled.value = config.enabled
    botId.value = config.botId
  } catch {
    enabled.value = false
  }
})

function loadWidget() {
  if (window.Telegram?.Login) return Promise.resolve()
  widget ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      widget = null
      reject(new Error('widget'))
    }
    document.head.appendChild(script)
  })
  return widget
}

function openPopup(id: string, lang: string) {
  const login = window.Telegram?.Login
  if (!login) return Promise.reject(new Error('widget'))
  return new Promise<TelegramAuthPayload | 'cancelled' | 'blocked'>((resolve, reject) => {
    const originalOpen = window.open.bind(window)
    let popup: Window | null | undefined
    window.open = ((...args: Parameters<typeof window.open>) => {
      popup = originalOpen(...args)
      return popup
    }) as typeof window.open
    try {
      login.auth({ bot_id: id, request_access: 'write', lang }, (data) => {
        resolve(data === false ? 'cancelled' : data)
      })
    } catch (cause) {
      reject(cause)
      return
    } finally {
      window.open = originalOpen
    }
    if (!popup) resolve('blocked')
  })
}

async function onClick() {
  const id = botId.value
  if (!id || busy.value) return
  error.value = null
  busy.value = true
  try {
    await loadWidget()
    const result = await openPopup(id, locale.value === 'en' ? 'en' : 'pt')
    if (result === 'blocked') {
      error.value = t('auth.telegramPopupBlocked')
      return
    }
    if (result === 'cancelled') return
    if (props.intent === 'login') await loginWithTelegram(result)
    else await registerWithTelegram(result)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect.startsWith('/') ? redirect : '/')
  } catch (cause) {
    error.value = cause instanceof Error && cause.message === 'widget' ? t('auth.telegramWidgetFailed') : errorMessage(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="enabled" class="flex flex-col gap-4">
    <Button type="button" variant="outline" size="lg" class="w-full" :disabled="busy" @click="onClick">
      <LoaderCircleIcon v-if="busy" class="animate-spin" />
      <SendIcon v-else />
      {{ intent === 'login' ? t('auth.loginWithTelegram') : t('auth.registerWithTelegram') }}
    </Button>
    <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
    <div class="flex items-center gap-3">
      <span class="bg-border h-px flex-1" />
      <span class="text-muted-foreground text-xs tracking-wide uppercase">{{ t('auth.or') }}</span>
      <span class="bg-border h-px flex-1" />
    </div>
  </div>
</template>
