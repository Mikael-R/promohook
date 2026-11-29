export const MAX_PHONE_DIGITS = 15

/** Digits only, as typed so far: Brazilian numbers as +55 (11) 91234-5678, others as +<digits>. */
export function formatPhone(digits: string) {
  if (!digits) return ''
  if (!digits.startsWith('55') || digits.length <= 2) return `+${digits}`
  const area = digits.slice(2, 4)
  const local = digits.slice(4, 13)
  if (!local) return `+55 (${area}`
  const split = local.length > 8 ? 5 : 4
  const number = local.length > split ? `${local.slice(0, split)}-${local.slice(split)}` : local
  return `+55 (${area}) ${number}`
}

export function maxPhoneDigits(digits: string) {
  return digits.startsWith('55') ? 13 : MAX_PHONE_DIGITS
}
