<script setup lang="ts">
import LocaleToggle from '@/components/LocaleToggle.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import TelegramAuthButton from '@/components/TelegramAuthButton.vue'
import { useAuth } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { LoaderCircleIcon, WebhookIcon } from '@lucide/vue'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const { register } = useAuth()

const name = ref('')
const username = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

async function onSubmit() {
  error.value = null
  if (password.value !== confirmPassword.value) {
    error.value = t('auth.passwordMismatch')
    return
  }
  loading.value = true
  try {
    await register(name.value, username.value, password.value)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    await router.replace(redirect.startsWith('/') && redirect !== '/' ? redirect : { name: 'home' })
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="fixed top-3 right-4 z-50 flex items-center gap-1">
    <LocaleToggle />
    <ThemeToggle />
  </div>
  <main class="bg-muted flex min-h-svh items-center justify-center p-6">
    <div class="flex w-full max-w-sm flex-col gap-6">
      <div class="flex items-center justify-center gap-2 font-medium">
        <div class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
          <WebhookIcon class="size-4" />
        </div>
        PromoHook
      </div>

      <Card>
        <CardHeader class="text-center">
          <CardTitle class="text-xl">{{ t('auth.registerTitle') }}</CardTitle>
          <CardDescription>{{ t('auth.registerDescription') }}</CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4">
          <form class="flex flex-col gap-4" @submit.prevent="onSubmit">
            <div class="grid gap-2">
              <Label for="name">{{ t('common.name') }}</Label>
              <Input
                id="name"
                v-model="name"
                autocomplete="name"
                required
                maxlength="100"
                :aria-invalid="!!error"
              />
            </div>
            <div class="grid gap-2">
              <Label for="username">{{ t('common.username') }}</Label>
              <Input
                id="username"
                v-model="username"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                required
                minlength="3"
                maxlength="32"
                :placeholder="t('auth.usernameHint')"
                :aria-invalid="!!error"
              />
            </div>
            <div class="grid gap-2">
              <Label for="password">{{ t('common.password') }}</Label>
              <Input
                id="password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                required
                minlength="8"
                :placeholder="t('auth.passwordHint')"
                :aria-invalid="!!error"
              />
            </div>
            <div class="grid gap-2">
              <Label for="confirm-password">{{ t('auth.confirmPassword') }}</Label>
              <Input
                id="confirm-password"
                v-model="confirmPassword"
                type="password"
                autocomplete="new-password"
                required
                minlength="8"
                :aria-invalid="!!error"
              />
            </div>
            <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
            <Button type="submit" size="lg" class="w-full" :disabled="loading">
              <LoaderCircleIcon v-if="loading" class="animate-spin" />
              {{ t('auth.createAccount') }}
            </Button>
          </form>
          <TelegramAuthButton intent="register" />
          <p class="text-muted-foreground text-center text-sm">
            {{ t('auth.hasAccount') }}
            <RouterLink
              :to="{ name: 'login', query: route.query }"
              class="text-primary font-medium underline-offset-4 hover:underline"
            >
              {{ t('auth.login') }}
            </RouterLink>
          </p>
        </CardContent>
      </Card>
    </div>
  </main>
</template>
