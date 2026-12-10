<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { HomeIcon, KeyRoundIcon, LogOutIcon, MenuIcon, MonitorSmartphoneIcon, SendIcon, UserRoundIcon, UsersIcon, WebhookIcon } from '@lucide/vue'
import LocaleToggle from '@/components/LocaleToggle.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useAuth } from '@/composables/useAuth'
import { accountLabel } from '@/lib/account'
import { initials } from '@/lib/utils'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { user, logout } = useAuth()

const menuOpen = ref(false)

const links = computed(() => [
  { name: 'home', label: t('nav.home'), icon: HomeIcon },
  { name: 'telegram', label: 'Telegram', icon: SendIcon },
  ...(user.value?.role === 'admin' ? [{ name: 'users', label: t('nav.users'), icon: UsersIcon }] : []),
])

function go(name: 'profile' | 'sessions' | 'password') {
  void router.push({ name })
}

async function onLogout() {
  await logout()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <header class="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
      <Sheet v-model:open="menuOpen">
        <SheetTrigger as-child>
          <Button variant="ghost" size="icon" class="-ml-2 md:hidden" :aria-label="t('nav.openMenu')">
            <MenuIcon />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" class="w-72 gap-0 p-0">
          <SheetHeader class="border-b p-4">
            <SheetTitle class="flex items-center gap-2">
              <span class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
                <WebhookIcon class="size-4" />
              </span>
              PromoHook
            </SheetTitle>
            <SheetDescription class="sr-only">{{ t('nav.main') }}</SheetDescription>
          </SheetHeader>
          <nav class="flex flex-col gap-1 p-2" :aria-label="t('nav.main')">
            <RouterLink
              v-for="link in links"
              :key="link.name"
              :to="{ name: link.name }"
              class="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors"
              :class="
                route.name === link.name
                  ? 'bg-primary/12 text-primary'
                  : 'text-muted-foreground hover:bg-primary/8 hover:text-foreground'
              "
              @click="menuOpen = false"
            >
              <component :is="link.icon" class="size-4" />
              {{ link.label }}
            </RouterLink>
          </nav>
        </SheetContent>
      </Sheet>

      <RouterLink :to="{ name: 'home' }" class="flex items-center gap-2 font-medium">
        <span class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
          <WebhookIcon class="size-4" />
        </span>
        PromoHook
      </RouterLink>

      <nav class="ml-6 hidden items-center gap-1 md:flex" :aria-label="t('nav.main')">
        <RouterLink
          v-for="link in links"
          :key="link.name"
          :to="{ name: link.name }"
          class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
          :class="
            route.name === link.name
              ? 'bg-primary/12 text-primary'
              : 'text-muted-foreground hover:bg-primary/8 hover:text-foreground'
          "
        >
          <component :is="link.icon" class="size-4" />
          {{ link.label }}
        </RouterLink>
      </nav>

      <div class="ml-auto flex items-center gap-1">
        <LocaleToggle />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              class="h-9 cursor-pointer gap-2 px-1.5 hover:bg-primary/12! aria-expanded:bg-primary/12! sm:px-2"
              :aria-label="t('nav.account')"
            >
              <Avatar class="size-7">
                <AvatarFallback class="text-xs">{{ initials(user?.name ?? '') }}</AvatarFallback>
              </Avatar>
              <span class="hidden max-w-40 truncate sm:inline">{{ user?.name }}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuLabel class="flex flex-col gap-0.5">
              <span class="text-foreground truncate font-medium">{{ user?.name }}</span>
              <span class="text-muted-foreground truncate text-xs font-normal">{{ user ? accountLabel(user) : '' }}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="go('profile')">
              <UserRoundIcon />
              {{ t('nav.profile') }}
            </DropdownMenuItem>
            <DropdownMenuItem @select="go('sessions')">
              <MonitorSmartphoneIcon />
              {{ t('nav.sessions') }}
            </DropdownMenuItem>
            <DropdownMenuItem v-if="user?.hasPassword" @select="go('password')">
              <KeyRoundIcon />
              {{ t('nav.password') }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" @select="onLogout">
              <LogOutIcon />
              {{ t('nav.logout') }}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  </header>
</template>
