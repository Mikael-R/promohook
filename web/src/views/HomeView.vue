<script setup lang="ts">
import { ChevronRightIcon, KeyRoundIcon, MonitorSmartphoneIcon, SendIcon, UserRoundIcon, UsersIcon } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'
import { accountLabel } from '@/lib/account'

const { t } = useI18n()
const { user } = useAuth()
</script>

<template>
  <div class="flex flex-col gap-6">
    <Card>
      <CardHeader>
        <CardTitle class="text-xl sm:text-2xl">{{ t('home.hello', { name: user?.name }) }}</CardTitle>
        <CardDescription class="break-all">{{ t('home.signedInAs', { account: user ? accountLabel(user) : '' }) }}</CardDescription>
      </CardHeader>
    </Card>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <RouterLink :to="{ name: 'profile' }" class="group">
        <Card class="group-hover:ring-primary/30 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <UserRoundIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>{{ t('nav.profile') }}</CardTitle>
                <CardDescription>{{ t('home.profileDescription') }}</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>

      <RouterLink :to="{ name: 'telegram' }" class="group">
        <Card class="group-hover:ring-primary/30 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <SendIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>Telegram</CardTitle>
                <CardDescription>{{ t('home.telegramDescription') }}</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>

      <RouterLink :to="{ name: 'sessions' }" class="group">
        <Card class="group-hover:ring-primary/30 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <MonitorSmartphoneIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>{{ t('nav.sessions') }}</CardTitle>
                <CardDescription>{{ t('home.sessionsDescription') }}</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>

      <RouterLink v-if="user?.hasPassword" :to="{ name: 'password' }" class="group">
        <Card class="group-hover:ring-primary/30 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <KeyRoundIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>{{ t('nav.password') }}</CardTitle>
                <CardDescription>{{ t('home.passwordDescription') }}</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>

      <RouterLink v-if="user?.role === 'admin'" :to="{ name: 'users' }" class="group">
        <Card class="group-hover:ring-primary/30 h-full transition-shadow">
          <CardHeader>
            <div class="flex items-center gap-3">
              <div class="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
                <UsersIcon class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <CardTitle>{{ t('nav.users') }}</CardTitle>
                <CardDescription>{{ t('home.usersDescription') }}</CardDescription>
              </div>
              <ChevronRightIcon class="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </CardHeader>
        </Card>
      </RouterLink>
    </div>
  </div>
</template>
