<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import {
  LoaderCircleIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
} from '@lucide/vue'
import UserConnections from '@/components/UserConnections.vue'
import UserFormDialog from '@/components/UserFormDialog.vue'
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
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuth } from '@/composables/useAuth'
import { errorMessage } from '@/lib/errors'
import { accountLabel } from '@/lib/account'
import { formatPhone } from '@/lib/phone'
import { usersApi, type ManagedUser } from '@/lib/users'
import { initials } from '@/lib/utils'

const { t, locale } = useI18n()
const { user: currentUser } = useAuth()

const users = ref<ManagedUser[]>([])
const loading = ref(true)
const loadError = ref<string | null>(null)
const search = ref('')

const formOpen = ref(false)
const editing = ref<ManagedUser | null>(null)

const deleteOpen = ref(false)
const deleting = ref<ManagedUser | null>(null)
const removing = ref(false)

const dateLocale = computed(() => (locale.value === 'pt' ? 'pt-BR' : 'en'))
const dateFormat = computed(() => new Intl.DateTimeFormat(dateLocale.value, { dateStyle: 'short' }))

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return users.value
  const digits = term.replace(/\D/g, '')
  return users.value.filter((user) => {
    const phone = user.phone?.replace(/\D/g, '') ?? ''
    return (
      user.name.toLowerCase().includes(term) ||
      (user.username?.includes(term) ?? false) ||
      (user.telegramUsername?.toLowerCase().includes(term.replace(/^@/, '')) ?? false) ||
      (digits.length > 0 && phone.includes(digits))
    )
  })
})

async function load() {
  loading.value = true
  loadError.value = null
  try {
    users.value = await usersApi.list()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editing.value = null
  formOpen.value = true
}

function openEdit(user: ManagedUser) {
  editing.value = user
  formOpen.value = true
}

function onSaved(saved: ManagedUser) {
  const index = users.value.findIndex((user) => user.id === saved.id)
  if (index === -1) {
    users.value = [...users.value, saved].sort((a, b) => a.name.localeCompare(b.name, dateLocale.value))
    toast.success(t('users.created'))
  } else {
    users.value[index] = saved
    toast.success(t('users.updated'))
  }
  if (currentUser.value?.id === saved.id) {
    const { createdAt: _, connections: __, ...user } = saved
    currentUser.value = user
  }
}

function askDelete(user: ManagedUser) {
  deleting.value = user
  deleteOpen.value = true
}

async function confirmDelete() {
  if (!deleting.value) return
  removing.value = true
  try {
    await usersApi.remove(deleting.value.id)
    const id = deleting.value.id
    users.value = users.value.filter((user) => user.id !== id)
    toast.success(t('users.deleted'))
    deleteOpen.value = false
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    removing.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ t('users.title') }}</h1>
        <p class="text-muted-foreground text-sm">{{ t('users.description') }}</p>
      </div>
      <Button size="lg" class="w-full sm:w-auto" @click="openCreate">
        <PlusIcon />
        {{ t('users.new') }}
      </Button>
    </div>

    <div class="relative sm:max-w-xs">
      <SearchIcon class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
      <Input v-model="search" type="search" :placeholder="t('users.search')" class="pl-8" />
    </div>

    <div v-if="loading" class="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
      <LoaderCircleIcon class="size-4 animate-spin" />
      {{ t('users.loading') }}
    </div>

    <Card v-else-if="loadError">
      <CardContent class="flex flex-col items-center gap-3 py-6 text-center">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" @click="load">
          <RefreshCwIcon />
          {{ t('common.retry') }}
        </Button>
      </CardContent>
    </Card>

    <template v-else>
      <p v-if="filtered.length === 0" class="text-muted-foreground py-16 text-center text-sm">
        {{ search ? t('users.emptySearch') : t('users.empty') }}
      </p>

      <template v-else>
        <Card class="hidden py-0 md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="pl-4">{{ t('common.name') }}</TableHead>
                <TableHead>{{ t('common.username') }}</TableHead>
                <TableHead>{{ t('users.phone') }}</TableHead>
                <TableHead>{{ t('users.role') }}</TableHead>
                <TableHead>{{ t('users.connections') }}</TableHead>
                <TableHead>{{ t('users.createdAt') }}</TableHead>
                <TableHead class="pr-4 text-right">{{ t('users.actions') }}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="user in filtered" :key="user.id">
                <TableCell class="pl-4">
                  <div class="flex items-center gap-3">
                    <Avatar class="size-8">
                      <AvatarFallback class="text-xs">{{ initials(user.name) }}</AvatarFallback>
                    </Avatar>
                    <span class="font-medium">{{ user.name }}</span>
                    <Badge v-if="user.id === currentUser?.id" variant="outline">{{ t('users.you') }}</Badge>
                  </div>
                </TableCell>
                <TableCell class="text-muted-foreground">{{ accountLabel(user) }}</TableCell>
                <TableCell class="text-muted-foreground">{{ user.phone ? formatPhone(user.phone.replace(/\D/g, '')) : '—' }}</TableCell>
                <TableCell>
                  <Badge :variant="user.role === 'admin' ? 'default' : 'secondary'">{{ user.role === 'admin' ? t('users.roleAdmin') : t('users.roleUser') }}</Badge>
                </TableCell>
                <TableCell>
                  <UserConnections :connections="user.connections" />
                </TableCell>
                <TableCell class="text-muted-foreground">{{ dateFormat.format(new Date(user.createdAt)) }}</TableCell>
                <TableCell class="pr-4 text-right">
                  <div class="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      class="cursor-pointer hover:bg-primary/12!"
                      :aria-label="t('users.edit', { name: user.name })"
                      @click="openEdit(user)"
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      class="text-destructive cursor-pointer hover:bg-destructive/12! hover:text-destructive"
                      :aria-label="t('users.remove', { name: user.name })"
                      :disabled="user.id === currentUser?.id"
                      @click="askDelete(user)"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>

        <ul class="flex flex-col gap-3 md:hidden">
          <li v-for="user in filtered" :key="user.id">
            <Card class="py-4">
              <CardContent class="flex items-center gap-3 px-4">
                <Avatar class="size-10">
                  <AvatarFallback>{{ initials(user.name) }}</AvatarFallback>
                </Avatar>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="truncate font-medium">{{ user.name }}</span>
                    <Badge v-if="user.id === currentUser?.id" variant="outline">{{ t('users.you') }}</Badge>
                  </div>
                  <p class="text-muted-foreground truncate text-sm">{{ accountLabel(user) }}</p>
                  <p v-if="user.phone" class="text-muted-foreground truncate text-sm">{{ formatPhone(user.phone.replace(/\D/g, '')) }}</p>
                  <div class="mt-1.5 flex items-center gap-2">
                    <Badge :variant="user.role === 'admin' ? 'default' : 'secondary'">{{ user.role === 'admin' ? t('users.roleAdmin') : t('users.roleUser') }}</Badge>
                    <span class="text-muted-foreground text-xs">{{ t('users.since', { date: dateFormat.format(new Date(user.createdAt)) }) }}</span>
                  </div>
                  <UserConnections :connections="user.connections" class="mt-1.5" />
                </div>
                <div class="flex flex-col gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    class="cursor-pointer hover:bg-primary/12!"
                    :aria-label="t('users.edit', { name: user.name })"
                    @click="openEdit(user)"
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    class="text-destructive cursor-pointer hover:bg-destructive/12! hover:text-destructive"
                    :aria-label="t('users.remove', { name: user.name })"
                    :disabled="user.id === currentUser?.id"
                    @click="askDelete(user)"
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </li>
        </ul>
      </template>
    </template>

    <UserFormDialog
      v-model:open="formOpen"
      :user="editing"
      :current-user-id="currentUser?.id"
      @saved="onSaved"
    />

    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('users.deleteTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>
            <i18n-t keypath="users.deleteBody" scope="global">
              <template #name>
                <strong class="text-foreground">{{ deleting?.name }}</strong>
              </template>
              <template #username>{{ deleting ? accountLabel(deleting) : '' }}</template>
            </i18n-t>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="removing">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="removing" @click="confirmDelete">
            <LoaderCircleIcon v-if="removing" class="animate-spin" />
            {{ t('users.delete') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
