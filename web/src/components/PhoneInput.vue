<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { cn } from '@/lib/utils'
import { formatPhone, maxPhoneDigits } from '@/lib/phone'

/** The phone as digits only (DDI included); the field shows it formatted. */
const digits = defineModel<string>({ required: true })

const formatted = computed(() => formatPhone(digits.value))

const countDigits = (text: string) => text.replace(/\D/g, '').length

function caretAfterDigits(text: string, count: number) {
  if (count === 0) return text.startsWith('+') ? 1 : 0
  let seen = 0
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i]!) && ++seen === count) return i + 1
  }
  return text.length
}

async function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  const raw = input.value
  let next = raw.replace(/\D/g, '')
  let caretDigits = countDigits(raw.slice(0, input.selectionStart ?? raw.length))

  // Deleting a separator ("-", ")", " ") removes the digit next to it, as users expect.
  const { inputType } = event as InputEvent
  if (next === digits.value && inputType === 'deleteContentBackward' && caretDigits > 0) {
    next = next.slice(0, caretDigits - 1) + next.slice(caretDigits)
    caretDigits--
  } else if (next === digits.value && inputType === 'deleteContentForward') {
    next = next.slice(0, caretDigits) + next.slice(caretDigits + 1)
  }

  next = next.slice(0, maxPhoneDigits(next))
  digits.value = next
  await nextTick()
  const text = formatPhone(next)
  input.value = text
  const caret = caretAfterDigits(text, Math.min(caretDigits, next.length))
  input.setSelectionRange(caret, caret)
}
</script>

<template>
  <input
    :value="formatted"
    type="tel"
    inputmode="numeric"
    autocomplete="tel"
    data-slot="input"
    :class="
      cn(
        'dark:bg-input/30 border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 placeholder:text-muted-foreground h-8 w-full min-w-0 rounded-lg border bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 md:text-sm',
      )
    "
    @input="onInput"
  />
</template>
