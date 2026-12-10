<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { LoaderCircleIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { User } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { usersApi, type ManagedUser } from '@/lib/users'

const { t } = useI18n()
const props = defineProps<{
  /** The user to edit; null creates a new one. */
  user: ManagedUser | null
  currentUserId?: number
}>()
const emit = defineEmits<{ saved: [user: ManagedUser] }>()
const open = defineModel<boolean>('open', { required: true })

const form = reactive({ name: '', username: '', password: '', role: 'user' as User['role'] })
const saving = ref(false)
const error = ref<string | null>(null)

const isEdit = computed(() => props.user !== null)
const isSelf = computed(() => props.user !== null && props.user.id === props.currentUserId)

watch(open, (isOpen) => {
  if (!isOpen) return
  form.name = props.user?.name ?? ''
  form.username = props.user?.username ?? ''
  form.password = ''
  form.role = props.user?.role ?? 'user'
  error.value = null
})

async function onSubmit() {
  error.value = null
  saving.value = true
  try {
    const { password, username, ...data } = form
    const body = { ...data, ...(username.trim() ? { username: username.trim() } : {}) }
    const saved = props.user
      ? await usersApi.update(props.user.id, password ? { ...body, password } : body)
      : await usersApi.create({ ...body, username: username.trim(), password })
    emit('saved', saved)
    open.value = false
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ isEdit ? t('users.editTitle') : t('users.createTitle') }}</DialogTitle>
        <DialogDescription>
          {{ isEdit ? t('users.editDescription') : t('users.createDescription') }}
        </DialogDescription>
      </DialogHeader>

      <form id="user-form" class="flex flex-col gap-4" @submit.prevent="onSubmit">
        <div class="grid gap-2">
          <Label for="user-name">{{ t('common.name') }}</Label>
          <Input id="user-name" v-model="form.name" autocomplete="off" required maxlength="100" />
        </div>
        <div class="grid gap-2">
          <Label for="user-username">{{ t('common.username') }}</Label>
          <Input
            id="user-username"
            v-model="form.username"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            minlength="3"
            maxlength="32"
            :required="!isEdit || !!props.user?.hasPassword"
            :placeholder="t('auth.usernameHint')"
          />
        </div>
        <div class="grid gap-2">
          <Label for="user-password">{{ t('common.password') }}</Label>
          <Input
            id="user-password"
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            minlength="8"
            :required="!isEdit"
            :placeholder="isEdit ? t('users.passwordKeep') : t('auth.passwordHint')"
          />
        </div>
        <div class="grid gap-2">
          <Label for="user-role">{{ t('users.role') }}</Label>
          <Select v-model="form.role" :disabled="isSelf">
            <SelectTrigger id="user-role" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="user">{{ t('users.roleUser') }}</SelectItem>
              <SelectItem value="admin">{{ t('users.roleAdmin') }}</SelectItem>
            </SelectContent>
          </Select>
          <p v-if="isSelf" class="text-muted-foreground text-xs">
            {{ t('users.roleSelf') }}
          </p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
      </form>

      <DialogFooter>
        <Button type="button" variant="outline" @click="open = false">{{ t('common.cancel') }}</Button>
        <Button type="submit" form="user-form" :disabled="saving">
          <LoaderCircleIcon v-if="saving" class="animate-spin" />
          {{ isEdit ? t('users.save') : t('users.create') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
