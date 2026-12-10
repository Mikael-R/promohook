<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth, type TelegramAuthPayload } from '@/composables/useAuth'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { formatPhone } from '@/lib/phone'
import { telegramApi, type LoginStep } from '@/lib/telegram'
import { LoaderCircleIcon, SendIcon } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

defineProps<{ intent: 'login' | 'register' }>()

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const { user, signInWithTelegram } = useAuth()

const enabled = ref(false)
const botId = ref<string | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const step = ref<'button' | 'code' | 'password'>('button')
const code = ref('')
const password = ref('')
const hint = ref<string | null>(null)
const codePhone = ref('')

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

async function enter() {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  await router.replace(redirect.startsWith('/') && redirect !== '/' ? redirect : { name: 'home' })
}

/** Starts the user-client login with the number the Telegram session already stored. */
async function connectSavedPhone(): Promise<boolean> {
  const saved = user.value?.phone
  if (!saved) return false
  const status = await telegramApi.status()
  if (!status.configured || status.account) return false
  if (status.login) {
    showLoginStep(status.login)
    return true
  }
  showLoginStep(await telegramApi.sendCode(saved))
  return true
}

function showLoginStep(login: LoginStep) {
  codePhone.value = login.phone
  if (login.step === 'password') {
    hint.value = login.hint
    password.value = ''
    step.value = 'password'
    return
  }
  code.value = ''
  step.value = 'code'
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
    const signedIn = await signInWithTelegram(result)
    await finishSignIn(signedIn.telegramConnected)
  } catch (cause) {
    error.value = cause instanceof Error && cause.message === 'widget' ? t('auth.telegramWidgetFailed') : errorMessage(cause)
  } finally {
    busy.value = false
  }
}

async function finishSignIn(connected: boolean) {
  if (!connected) {
    try {
      if (await connectSavedPhone()) return
    } catch {
      // The account is already signed in. Connecting the client can wait.
    }
  }
  await enter()
}

const verifyCode = () =>
  run(async () => {
    const { next } = await telegramApi.verifyCode(code.value)
    if (!next) return enter()
    showLoginStep(next)
  })

const verifyPassword = () =>
  run(async () => {
    await telegramApi.verifyPassword(password.value)
    await enter()
  })

async function run(action: () => Promise<void>) {
  if (busy.value) return
  error.value = null
  busy.value = true
  try {
    await action()
  } catch (cause) {
    error.value = errorMessage(cause)
  } finally {
    busy.value = false
  }
}

</script>

<template>
  <div v-if="enabled" class="flex flex-col gap-4">
    <div class="flex items-center gap-3">
      <span class="bg-border h-px flex-1" />
      <span class="text-muted-foreground text-xs tracking-wide uppercase">{{ t('auth.or') }}</span>
      <span class="bg-border h-px flex-1" />
    </div>
    <Button
      v-if="step === 'button'"
      type="button"
      size="lg"
      class="w-full cursor-pointer bg-[#2AABEE]! text-white! transition-transform duration-200 hover:-translate-y-1 hover:bg-[#229ED9]! hover:shadow-md active:translate-y-0"
      :disabled="busy"
      @click="onClick"
    >
      <LoaderCircleIcon v-if="busy" class="animate-spin" />
      <SendIcon v-else />
      {{ intent === 'login' ? t('auth.loginWithTelegram') : t('auth.registerWithTelegram') }}
    </Button>

    <form v-else-if="step === 'code'" class="flex flex-col gap-4" @submit.prevent="verifyCode">
      <div class="grid gap-2">
        <Label for="telegram-auth-code">{{ t('telegram.code') }}</Label>
        <Input
          id="telegram-auth-code"
          v-model="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          placeholder="12345"
          maxlength="8"
          required
          :aria-invalid="!!error"
        />
        <i18n-t keypath="telegram.codeSent" tag="p" class="text-muted-foreground text-xs" scope="global">
          <template #phone>
            <strong class="text-foreground">{{ formatPhone(codePhone.replace(/\D/g, '')) }}</strong>
          </template>
        </i18n-t>
      </div>
      <Button type="submit" size="lg" class="w-full" :disabled="busy">
        <LoaderCircleIcon v-if="busy" class="animate-spin" />
        {{ t('telegram.confirm') }}
      </Button>
    </form>

    <form v-else class="flex flex-col gap-4" @submit.prevent="verifyPassword">
      <div class="grid gap-2">
        <Label for="telegram-auth-password">{{ t('telegram.twoFactor') }}</Label>
        <Input
          id="telegram-auth-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          :aria-invalid="!!error"
        />
        <p v-if="hint" class="text-muted-foreground text-xs">{{ t('telegram.hint', { hint }) }}</p>
      </div>
      <Button type="submit" size="lg" class="w-full" :disabled="busy">
        <LoaderCircleIcon v-if="busy" class="animate-spin" />
        {{ t('auth.login') }}
      </Button>
    </form>

    <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
  </div>
</template>
