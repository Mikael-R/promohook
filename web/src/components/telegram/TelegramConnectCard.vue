<script setup lang="ts">
import { ref } from 'vue'
import { LoaderCircleIcon, SendIcon } from '@lucide/vue'
import PhoneInput from '@/components/PhoneInput.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { formatPhone } from '@/lib/phone'
import { telegramApi, type LoginStep } from '@/lib/telegram'

const props = defineProps<{ login: LoginStep | null }>()
const emit = defineEmits<{ connected: [] }>()

const step = ref<'phone' | LoginStep['step']>(props.login?.step ?? 'phone')
/** Digits only, with the country code; starts with Brazil's. */
const phone = ref(props.login?.phone.replace(/\D/g, '') ?? '55')
const hint = ref(props.login?.step === 'password' ? props.login.hint : null)
const code = ref('')
const password = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

function errorMessage(e: unknown) {
  return e instanceof ApiError ? e.message : 'Não foi possível conectar ao servidor'
}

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
  await telegramApi.cancelLogin().catch(() => undefined)
}
</script>

<template>
  <Card class="mx-auto w-full max-w-md">
    <CardHeader>
      <div class="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-md">
        <SendIcon class="size-5" />
      </div>
      <CardTitle class="text-xl">Conectar o Telegram</CardTitle>
      <CardDescription>
        O PromoHook entra na sua conta para ler os grupos que você escolher e te avisar, numa mensagem para você mesmo,
        quando aparecer uma das suas palavras.
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <form v-if="step === 'phone'" class="flex flex-col gap-4" @submit.prevent="sendCode">
        <div class="grid gap-2">
          <Label for="telegram-phone">Telefone da conta</Label>
          <PhoneInput
            id="telegram-phone"
            v-model="phone"
            placeholder="+55 (11) 91234-5678"
            required
            :aria-invalid="!!error"
          />
          <p class="text-muted-foreground text-xs">Com DDI (55 no Brasil) e DDD. O código chega no app do Telegram.</p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          Enviar código
        </Button>
      </form>

      <form v-else-if="step === 'code'" class="flex flex-col gap-4" @submit.prevent="verifyCode">
        <div class="grid gap-2">
          <Label for="telegram-code">Código de login</Label>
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
          <p class="text-muted-foreground text-xs">
            Enviado pelo Telegram para <strong class="text-foreground">{{ formatPhone(phone) }}</strong>.
          </p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          Confirmar
        </Button>
        <Button type="button" variant="ghost" :disabled="loading" @click="restart">Usar outro número</Button>
      </form>

      <form v-else class="flex flex-col gap-4" @submit.prevent="verifyPassword">
        <div class="grid gap-2">
          <Label for="telegram-password">Senha da verificação em duas etapas</Label>
          <Input
            id="telegram-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            :aria-invalid="!!error"
          />
          <p v-if="hint" class="text-muted-foreground text-xs">Dica: {{ hint }}</p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
        <Button type="submit" size="lg" :disabled="loading">
          <LoaderCircleIcon v-if="loading" class="animate-spin" />
          Entrar
        </Button>
        <Button type="button" variant="ghost" :disabled="loading" @click="restart">Recomeçar</Button>
      </form>

      <p class="text-muted-foreground border-t pt-4 text-xs">
        A sessão fica guardada criptografada no servidor. Você pode encerrá-la aqui ou no Telegram, em Configurações ›
        Dispositivos.
      </p>
    </CardContent>
  </Card>
</template>
