<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { LoaderCircleIcon, PlusIcon, RefreshCwIcon, XIcon } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { telegramApi, type Keyword } from '@/lib/telegram'

const { t, locale } = useI18n()
const keywords = ref<Keyword[]>([])
const loading = ref(true)
const loadError = ref<string | null>(null)
const draft = ref('')
const adding = ref(false)
const addError = ref<string | null>(null)
const removing = ref(new Set<number>())

async function load() {
  loading.value = true
  loadError.value = null
  try {
    keywords.value = await telegramApi.keywords()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

async function add() {
  if (!draft.value.trim()) return
  adding.value = true
  addError.value = null
  try {
    const created = await telegramApi.addKeyword(draft.value)
    const language = locale.value === 'pt' ? 'pt-BR' : 'en'
    keywords.value = [...keywords.value, created].sort((a, b) => a.keyword.localeCompare(b.keyword, language))
    draft.value = ''
  } catch (error) {
    addError.value = errorMessage(error)
  } finally {
    adding.value = false
  }
}

async function remove(keyword: Keyword) {
  removing.value.add(keyword.id)
  try {
    await telegramApi.removeKeyword(keyword.id)
    keywords.value = keywords.value.filter(({ id }) => id !== keyword.id)
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    removing.value.delete(keyword.id)
  }
}

onMounted(load)
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ t('telegram.keywordsTitle') }}</CardTitle>
      <CardDescription>{{ t('telegram.keywordsDescription') }}</CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <form class="flex gap-2" @submit.prevent="add">
        <Input
          v-model="draft"
          :placeholder="t('telegram.keywordPlaceholder')"
          maxlength="100"
          :aria-label="t('telegram.newKeyword')"
          :aria-invalid="!!addError"
          @input="addError = null"
        />
        <Button type="submit" :disabled="adding || !draft.trim()">
          <LoaderCircleIcon v-if="adding" class="animate-spin" />
          <PlusIcon v-else />
          {{ t('telegram.add') }}
        </Button>
      </form>
      <p v-if="addError" class="text-destructive -mt-2 text-sm" role="alert">{{ addError }}</p>

      <div v-if="loading" class="text-muted-foreground flex items-center gap-2 py-4 text-sm">
        <LoaderCircleIcon class="size-4 animate-spin" />
        {{ t('common.loading') }}
      </div>
      <div v-else-if="loadError" class="flex items-center gap-3 py-2">
        <p class="text-destructive text-sm">{{ loadError }}</p>
        <Button variant="outline" size="sm" @click="load">
          <RefreshCwIcon />
          {{ t('common.retry') }}
        </Button>
      </div>
      <p v-else-if="keywords.length === 0" class="text-muted-foreground py-4 text-sm">
        {{ t('telegram.keywordsEmpty') }} <em>ps5</em>, <em>air fryer</em>, <em>cupom</em>…
      </p>
      <ul v-else class="flex flex-wrap gap-2" :aria-label="t('telegram.keywordsList')">
        <li v-for="keyword in keywords" :key="keyword.id">
          <Badge variant="secondary" class="h-7 gap-1 pr-1 pl-3 text-sm">
            {{ keyword.keyword }}
            <button
              type="button"
              class="hover:bg-foreground/10 flex size-5 items-center justify-center rounded-full transition-colors disabled:opacity-50"
              :aria-label="t('telegram.removeKeyword', { keyword: keyword.keyword })"
              :disabled="removing.has(keyword.id)"
              @click="remove(keyword)"
            >
              <LoaderCircleIcon v-if="removing.has(keyword.id)" class="size-3.5 animate-spin" />
              <XIcon v-else class="size-3.5" />
            </button>
          </Badge>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
