<script setup lang="ts">
import ThemeToggle from '@/components/ThemeToggle.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/composables/useAuth'
import { ApiError } from '@/lib/api'
import { LoaderCircleIcon, WebhookIcon } from '@lucide/vue'
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

const router = useRouter()
const route = useRoute()
const { register } = useAuth()

const name = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

async function onSubmit() {
  error.value = null
  if (password.value !== confirmPassword.value) {
    error.value = 'As senhas não coincidem'
    return
  }
  loading.value = true
  try {
    await register(name.value, email.value, password.value)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect.startsWith('/') ? redirect : '/')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Não foi possível conectar ao servidor'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="fixed top-3 right-4 z-50">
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
          <CardTitle class="text-xl">Criar conta</CardTitle>
          <CardDescription>Preencha seus dados para começar</CardDescription>
        </CardHeader>
        <CardContent>
          <form class="flex flex-col gap-4" @submit.prevent="onSubmit">
            <div class="grid gap-2">
              <Label for="name">Nome</Label>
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
              <Label for="email">E-mail</Label>
              <Input
                id="email"
                v-model="email"
                type="email"
                autocomplete="email"
                required
                :aria-invalid="!!error"
              />
            </div>
            <div class="grid gap-2">
              <Label for="password">Senha</Label>
              <Input
                id="password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                required
                minlength="8"
                placeholder="Mínimo de 8 caracteres"
                :aria-invalid="!!error"
              />
            </div>
            <div class="grid gap-2">
              <Label for="confirm-password">Confirmar senha</Label>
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
              Criar conta
            </Button>
            <p class="text-muted-foreground text-center text-sm">
              Já tem uma conta?
              <RouterLink
                :to="{ name: 'login', query: route.query }"
                class="text-primary font-medium underline-offset-4 hover:underline"
              >
                Entrar
              </RouterLink>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  </main>
</template>
