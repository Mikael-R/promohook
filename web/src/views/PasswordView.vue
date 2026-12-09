<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { LoaderCircleIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { accountApi } from '@/lib/account'
import { errorMessage } from '@/lib/errors'

const { t } = useI18n()

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref<string | null>(null)

async function onSubmit() {
  error.value = null
  if (newPassword.value !== confirmPassword.value) {
    error.value = t('auth.passwordMismatch')
    return
  }
  loading.value = true
  try {
    await accountApi.changePassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
      confirmPassword: confirmPassword.value,
    })
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    toast.success(t('account.passwordChanged'), { description: t('account.passwordChangedDescription') })
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t('account.passwordTitle') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('account.passwordDescription') }}</p>
    </div>

    <Card class="max-w-md">
      <CardContent>
        <form class="flex flex-col gap-4" @submit.prevent="onSubmit">
          <div class="grid gap-2">
            <Label for="current-password">{{ t('account.currentPassword') }}</Label>
            <Input
              id="current-password"
              v-model="currentPassword"
              type="password"
              autocomplete="current-password"
              required
              :aria-invalid="!!error"
            />
          </div>
          <div class="grid gap-2">
            <Label for="new-password">{{ t('account.newPassword') }}</Label>
            <Input
              id="new-password"
              v-model="newPassword"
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
            {{ t('account.savePassword') }}
          </Button>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
