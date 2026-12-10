<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { LoaderCircleIcon, SendIcon } from '@lucide/vue'
import PhoneInput from '@/components/PhoneInput.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { formatPhone } from '@/lib/phone'
import { telegramApi, type LoginStep } from '@/lib/telegram'

const { t } = useI18n()
const props = defineProps<{ login: LoginStep | null; presetPhone?: string | null }>()
const emit = defineEmits<{ connected: [] }>()

const presetDigits = props.presetPhone?.replace(/\D/g, '') ?? ''
const step = ref<'phone' | LoginStep['step']>(props.login?.step ?? 'phone')
/** Digits only, with the country code; starts with Brazil's, or the number already saved. */
const phone = ref(props.login?.phone.replace(/\D/g, '') || presetDigits || '55')
const numberLocked = ref(Boolean(presetDigits) && step.value === 'phone')
const hint = ref(props.login?.step === 'password' ? props.login.hint : null)
const code = ref('')
const password = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

async function run(action: () => Promise<void>) {
  error.value = null
  loading.value = true
  try {
    await action()
  } catch (e) {
    error.value = errorMessage(e)
    if (e instanceof ApiError && e.status === 409) step.value = 'phone'
  } finally {
    loading.value = false
  }
}

const sendCode = () =>
  run(async () => {
    await telegramApi.sendCode(`+${phone.value}`)
    code.value = ''
    step.value = 'code'
  })

const verifyCode = () =>
  run(async () => {
    const { next } = await telegramApi.verifyCode(code.value)
    if (!next) return emit('connected')
    hint.value = next.step === 'password' ? next.hint : null
    password.value = ''
    step.value = 'password'
  })

const verifyPassword = () =>
  run(async () => {
    await telegramApi.verifyPassword(password.value)
    emit('connected')
  })

async function restart() {
  error.value = null
  step.value = 'phone'
  if (presetDigits) phone.value = presetDigits
  numberLocked.value = Boolean(presetDigits)
  await telegramApi.cancelLogin().catch(() => undefined)
}
</script>

<template>
  <Card class="mx-auto w-full max-w-md">
    <CardHeader>
      <div class="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-md">
        <SendIcon class="size-5" />
      </div>
      <CardTitle class="text-xl">{{ t('telegram.connectTitle') }}</CardTitle>
      <CardDescription>{{ t('telegram.connectDescription') }}</CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <form v-if="step === 'phone'" class="flex flex-col gap-4" @submit.prevent="sendCode">
        <div v-if="numberLocked" class="grid gap-2">
          <Label>{{ t('telegram.phone') }}</Label>
          <i18n-t keypath="telegram.savedPhone" tag="p" class="text-sm" scope="global">
            <template #phone>
              <strong>{{ formatPhone(phone) }}</strong>
            </template>
          </i18n-t>
        </div>
        <div v-else class="grid gap-2">
          <Label for="telegram-phone">{{ t('telegram.phone') }}</Label>
          <PhoneInput
            id="telegram-phone"
            v-model="phone"
            :placeholder="t('telegram.phonePlaceholder')"
            required
            :aria-invalid="!!error"
          />
          <p class="text-muted-foreground text-xs">{{ t('telegram.phoneHint') }}</p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          {{ t('telegram.sendCode') }}
        </Button>
        <Button v-if="numberLocked" type="button" variant="ghost" :disabled="loading" @click="numberLocked = false">
          {{ t('telegram.otherNumber') }}
        </Button>
      </form>

      <form v-else-if="step === 'code'" class="flex flex-col gap-4" @submit.prevent="verifyCode">
        <div class="grid gap-2">
          <Label for="telegram-code">{{ t('telegram.code') }}</Label>
          <Input
            id="telegram-code"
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
              <strong class="text-foreground">{{ formatPhone(phone) }}</strong>
            </template>
          </i18n-t>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          {{ t('telegram.confirm') }}
        </Button>
        <Button type="button" variant="ghost" :disabled="loading" @click="restart">{{ t('telegram.otherNumber') }}</Button>
      </form>

      <form v-else class="flex flex-col gap-4" @submit.prevent="verifyPassword">
        <div class="grid gap-2">
          <Label for="telegram-password">{{ t('telegram.twoFactor') }}</Label>
          <Input
            id="telegram-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            :aria-invalid="!!error"
          />
          <p v-if="hint" class="text-muted-foreground text-xs">{{ t('telegram.hint', { hint }) }}</p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          {{ t('auth.login') }}
        </Button>
        <Button type="button" variant="ghost" :disabled="loading" @click="restart">{{ t('telegram.restart') }}</Button>
      </form>

      <p class="text-muted-foreground border-t pt-4 text-xs">{{ t('telegram.sessionNote') }}</p>
    </CardContent>
  </Card>
</template>
