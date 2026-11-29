<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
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
import { ApiError } from '@/lib/api'
import { usersApi, type ManagedUser } from '@/lib/users'

const props = defineProps<{
  /** The user to edit; null creates a new one. */
  user: ManagedUser | null
  currentUserId?: number
}>()
const emit = defineEmits<{ saved: [user: ManagedUser] }>()
const open = defineModel<boolean>('open', { required: true })

const form = reactive({ name: '', email: '', password: '', role: 'user' as User['role'] })
const saving = ref(false)
const error = ref<string | null>(null)

const isEdit = computed(() => props.user !== null)
const isSelf = computed(() => props.user !== null && props.user.id === props.currentUserId)

watch(open, (isOpen) => {
  if (!isOpen) return
  form.name = props.user?.name ?? ''
  form.email = props.user?.email ?? ''
  form.password = ''
  form.role = props.user?.role ?? 'user'
  error.value = null
})

async function onSubmit() {
  error.value = null
  saving.value = true
  try {
    const { password, ...data } = form
    const saved = props.user
      ? await usersApi.update(props.user.id, password ? { ...data, password } : data)
      : await usersApi.create({ ...data, password })
    emit('saved', saved)
    open.value = false
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Não foi possível conectar ao servidor'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ isEdit ? 'Editar usuário' : 'Novo usuário' }}</DialogTitle>
        <DialogDescription>
          {{ isEdit ? 'Altere os dados e salve.' : 'Preencha os dados para criar o acesso.' }}
        </DialogDescription>
      </DialogHeader>

      <form id="user-form" class="flex flex-col gap-4" @submit.prevent="onSubmit">
        <div class="grid gap-2">
          <Label for="user-name">Nome</Label>
          <Input id="user-name" v-model="form.name" autocomplete="off" required maxlength="100" />
        </div>
        <div class="grid gap-2">
          <Label for="user-email">E-mail</Label>
          <Input id="user-email" v-model="form.email" type="email" autocomplete="off" required />
        </div>
        <div class="grid gap-2">
          <Label for="user-password">Senha</Label>
          <Input
            id="user-password"
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            minlength="8"
            :required="!isEdit"
            :placeholder="isEdit ? 'Deixe em branco para manter a atual' : 'Mínimo de 8 caracteres'"
          />
        </div>
        <div class="grid gap-2">
          <Label for="user-role">Perfil</Label>
          <Select v-model="form.role" :disabled="isSelf">
            <SelectTrigger id="user-role" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="user">Usuário</SelectItem>
              <SelectItem value="admin">Administrador</SelectItem>
            </SelectContent>
          </Select>
          <p v-if="isSelf" class="text-muted-foreground text-xs">
            Você não pode alterar o seu próprio perfil.
          </p>
        </div>
        <p v-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
      </form>

      <DialogFooter>
        <Button type="button" variant="outline" @click="open = false">Cancelar</Button>
        <Button type="submit" form="user-form" :disabled="saving">
          <LoaderCircleIcon v-if="saving" class="animate-spin" />
          {{ isEdit ? 'Salvar' : 'Criar usuário' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
