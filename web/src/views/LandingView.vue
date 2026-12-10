<script setup lang="ts">
import LocaleToggle from '@/components/LocaleToggle.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/composables/useAuth'
import {
  BellRingIcon,
  LinkIcon,
  ShieldCheckIcon,
  VolumeXIcon,
  WebhookIcon,
} from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

const { t } = useI18n()
const { user } = useAuth()

const steps = [
  { n: '01', title: 'landing.step1Title', body: 'landing.step1Body' },
  { n: '02', title: 'landing.step2Title', body: 'landing.step2Body' },
  { n: '03', title: 'landing.step3Title', body: 'landing.step3Body' },
] as const

const features = [
  { icon: VolumeXIcon, title: 'landing.feature1Title', body: 'landing.feature1Body' },
  { icon: LinkIcon, title: 'landing.feature2Title', body: 'landing.feature2Body' },
  { icon: ShieldCheckIcon, title: 'landing.feature3Title', body: 'landing.feature3Body' },
  { icon: BellRingIcon, title: 'landing.feature4Title', body: 'landing.feature4Body' },
] as const
</script>

<template>
  <div class="bg-background text-foreground min-h-svh">
    <header class="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <RouterLink :to="{ name: 'landing' }" class="flex items-center gap-2 font-medium">
          <span class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
            <WebhookIcon class="size-4" />
          </span>
          PromoHook
        </RouterLink>

        <nav class="ml-4 hidden items-center gap-1 md:flex" :aria-label="t('nav.main')">
          <a href="#como" class="text-muted-foreground hover:text-foreground rounded-md px-2.5 py-1.5 text-sm">
            {{ t('landing.navHow') }}
          </a>
          <a href="#match" class="text-muted-foreground hover:text-foreground rounded-md px-2.5 py-1.5 text-sm">
            {{ t('landing.navMatch') }}
          </a>
          <a href="#porque" class="text-muted-foreground hover:text-foreground rounded-md px-2.5 py-1.5 text-sm">
            {{ t('landing.navWhy') }}
          </a>
        </nav>

        <div class="ml-auto flex items-center gap-1">
          <LocaleToggle />
          <ThemeToggle />
          <Button v-if="user" as-child variant="default" class="ml-1">
            <RouterLink :to="{ name: 'home' }">{{ t('landing.openApp') }}</RouterLink>
          </Button>
          <template v-else>
            <Button as-child variant="ghost" class="ml-1">
              <RouterLink :to="{ name: 'login' }">{{ t('auth.login') }}</RouterLink>
            </Button>
            <Button as-child class="hidden sm:inline-flex">
              <RouterLink :to="{ name: 'register' }">{{ t('landing.start') }}</RouterLink>
            </Button>
          </template>
        </div>
      </div>
    </header>

    <main>
      <section class="relative overflow-hidden">
        <div
          class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_55%)]"
          aria-hidden="true"
        />
        <div class="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div class="flex flex-col gap-6">
            <p class="text-primary text-sm font-medium tracking-wide">{{ t('landing.eyebrow') }}</p>
            <h1 class="max-w-xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              {{ t('landing.title') }}
            </h1>
            <p class="text-muted-foreground max-w-xl text-lg text-pretty">{{ t('landing.subtitle') }}</p>
            <div class="flex flex-wrap items-center gap-3">
              <Button v-if="user" as-child size="lg" class="h-10 px-4">
                <RouterLink :to="{ name: 'home' }">{{ t('landing.openApp') }}</RouterLink>
              </Button>
              <template v-else>
                <Button as-child size="lg" class="h-10 px-4">
                  <RouterLink :to="{ name: 'register' }">{{ t('landing.start') }}</RouterLink>
                </Button>
                <Button as-child size="lg" variant="outline" class="h-10 px-4">
                  <RouterLink :to="{ name: 'login' }">{{ t('auth.login') }}</RouterLink>
                </Button>
              </template>
            </div>
          </div>

          <div class="relative mx-auto w-full max-w-md" aria-hidden="true">
            <div class="bg-primary/15 absolute inset-x-8 top-8 -bottom-2 rounded-3xl" />
            <article class="bg-card relative rounded-3xl border p-5 shadow-lg">
              <header class="flex items-center gap-3">
                <span class="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-full">
                  <WebhookIcon class="size-5" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium">PromoHook</p>
                  <p class="text-muted-foreground text-xs">{{ t('landing.previewNow') }}</p>
                </div>
                <span class="bg-primary/12 text-primary rounded-full px-2.5 py-1 text-xs font-medium">
                  {{ t('landing.previewWords') }}
                </span>
              </header>
              <p class="text-muted-foreground mt-4 text-xs font-medium tracking-wide uppercase">
                {{ t('landing.previewChat') }}
              </p>
              <p class="mt-1 text-base leading-relaxed">
                <mark class="bg-primary/20 text-foreground rounded px-0.5">PS5</mark>
                {{ ' ' + t('landing.previewRest') }}
              </p>
              <p class="text-primary mt-4 text-sm font-medium">{{ t('landing.previewOpen') }} →</p>
            </article>
          </div>
        </div>
      </section>

      <section id="como" class="scroll-mt-20 border-t">
        <div class="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div class="max-w-2xl">
            <h2 class="text-3xl font-semibold tracking-tight">{{ t('landing.howTitle') }}</h2>
            <p class="text-muted-foreground mt-3 text-lg">{{ t('landing.howSubtitle') }}</p>
          </div>
          <ol class="mt-10 grid gap-4 md:grid-cols-3">
            <li v-for="step in steps" :key="step.n" class="bg-card rounded-2xl border p-5">
              <p class="text-primary font-mono text-sm">{{ step.n }}</p>
              <h3 class="mt-3 text-lg font-medium">{{ t(step.title) }}</h3>
              <p class="text-muted-foreground mt-2 text-sm leading-relaxed">{{ t(step.body) }}</p>
            </li>
          </ol>
        </div>
      </section>

      <section id="match" class="scroll-mt-20 border-t">
        <div class="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div class="max-w-2xl">
            <h2 class="text-3xl font-semibold tracking-tight">{{ t('landing.matchTitle') }}</h2>
            <p class="text-muted-foreground mt-3 text-lg">{{ t('landing.matchSubtitle') }}</p>
          </div>
          <div class="mt-10 grid gap-4 lg:grid-cols-2">
            <article class="bg-card rounded-2xl border p-5">
              <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">{{ t('landing.keyword') }}</p>
              <p class="mt-1 font-mono text-2xl">ps5</p>
              <div class="mt-5 flex flex-col gap-3 text-sm">
                <p class="flex items-center justify-between gap-3">
                  <span><mark class="bg-primary/20 rounded px-1">PS5</mark> Slim</span>
                  <span class="text-primary font-medium">{{ t('landing.matches') }}</span>
                </p>
                <p class="flex items-center justify-between gap-3">
                  <span>#<mark class="bg-primary/20 rounded px-1">ps5</mark></span>
                  <span class="text-primary font-medium">{{ t('landing.matches') }}</span>
                </p>
                <p class="text-muted-foreground flex items-center justify-between gap-3">
                  <span class="line-through decoration-current/40">ps50</span>
                  <span>{{ t('landing.misses') }}</span>
                </p>
              </div>
            </article>
            <article class="bg-card rounded-2xl border p-5">
              <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">{{ t('landing.keyword') }}</p>
              <p class="mt-1 font-mono text-2xl">cafe</p>
              <div class="mt-5 flex flex-col gap-3 text-sm">
                <p class="flex items-center justify-between gap-3">
                  <span><mark class="bg-primary/20 rounded px-1">Café</mark> 500g</span>
                  <span class="text-primary font-medium">{{ t('landing.matches') }}</span>
                </p>
                <p class="text-muted-foreground flex items-center justify-between gap-3">
                  <span class="line-through decoration-current/40">cafeteria</span>
                  <span>{{ t('landing.misses') }}</span>
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section id="porque" class="scroll-mt-20 border-t">
        <div class="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 class="max-w-2xl text-3xl font-semibold tracking-tight">{{ t('landing.whyTitle') }}</h2>
          <div class="mt-10 grid gap-4 sm:grid-cols-2">
            <article v-for="feature in features" :key="feature.title" class="flex gap-4 rounded-2xl border p-5">
              <span class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
                <component :is="feature.icon" class="size-4" />
              </span>
              <div>
                <h3 class="font-medium">{{ t(feature.title) }}</h3>
                <p class="text-muted-foreground mt-1 text-sm leading-relaxed">{{ t(feature.body) }}</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section class="border-t">
        <div class="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 sm:py-20">
          <h2 class="max-w-xl text-3xl font-semibold tracking-tight">{{ t('landing.ctaTitle') }}</h2>
          <p class="text-muted-foreground max-w-xl text-lg">{{ t('landing.ctaBody') }}</p>
          <Button v-if="user" as-child size="lg" class="h-10 px-4">
            <RouterLink :to="{ name: 'home' }">{{ t('landing.openApp') }}</RouterLink>
          </Button>
          <Button v-else as-child size="lg" class="h-10 px-4">
            <RouterLink :to="{ name: 'register' }">{{ t('landing.start') }}</RouterLink>
          </Button>
        </div>
      </section>
    </main>

    <footer class="border-t">
      <div class="text-muted-foreground mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p class="flex items-center gap-2 font-medium text-foreground">
          <WebhookIcon class="text-primary size-4" />
          PromoHook
        </p>
        <p>{{ t('landing.footer') }}</p>
      </div>
    </footer>
  </div>
</template>
