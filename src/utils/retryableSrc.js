import { computed, onBeforeUnmount, ref, unref, watch } from 'vue'

const DEFAULT_MAX_RETRIES = 12
const DEFAULT_BASE_DELAY_MS = 600
const DEFAULT_MAX_DELAY_MS = 5000

function normalizeSrc(src) {
  if (typeof src !== 'string') return ''
  return src.trim()
}

function toPositiveNumber(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function clearTimer(timerId) {
  if (!timerId) return
  globalThis.clearTimeout(timerId)
}

function getRetryDelay(attempt, baseDelayMs, maxDelayMs) {
  const delay = Math.min(maxDelayMs, baseDelayMs * Math.pow(1.7, Math.max(0, attempt - 1)))
  const jitter = delay * 0.18 * Math.random()
  return Math.round(delay + jitter)
}

export function isRetryableUploadSrc(src) {
  const value = normalizeSrc(src)
  if (!value || /^(data|blob):/i.test(value)) return false

  try {
    const url = new URL(value, globalThis.location?.href || 'http://localhost/')
    return url.pathname.includes('/api/uploads/') || url.pathname.includes('/uploads/')
  } catch {
    return value.startsWith('/api/uploads/') || value.startsWith('/uploads/')
  }
}

export function useRetryableSrc(source, options = {}) {
  const maxRetries = toPositiveNumber(options.maxRetries ?? options.retryCount, DEFAULT_MAX_RETRIES)
  const baseDelayMs = toPositiveNumber(options.baseDelayMs, DEFAULT_BASE_DELAY_MS)
  const maxDelayMs = toPositiveNumber(options.maxDelayMs, DEFAULT_MAX_DELAY_MS)
  const retryKey = ref(0)
  const retryAttempt = ref(0)
  const isRetrying = ref(false)
  const retryExhausted = ref(false)
  let retryTimer = 0

  const originalSrc = computed(() => normalizeSrc(unref(source)))
  const canRetry = computed(() => isRetryableUploadSrc(originalSrc.value))
  const currentSrc = computed(() => originalSrc.value)

  const clearRetryTimer = () => {
    clearTimer(retryTimer)
    retryTimer = 0
  }

  const resetRetry = () => {
    clearRetryTimer()
    retryKey.value = 0
    retryAttempt.value = 0
    isRetrying.value = false
    retryExhausted.value = false
  }

  const scheduleRetry = () => {
    if (!canRetry.value || maxRetries <= 0 || retryAttempt.value >= maxRetries) {
      clearRetryTimer()
      isRetrying.value = false
      retryExhausted.value = canRetry.value
      return false
    }

    const nextAttempt = retryAttempt.value + 1
    retryAttempt.value = nextAttempt
    isRetrying.value = true
    retryExhausted.value = false
    clearRetryTimer()

    retryTimer = globalThis.setTimeout(() => {
      retryTimer = 0
      retryKey.value += 1
    }, getRetryDelay(nextAttempt, baseDelayMs, maxDelayMs))

    return true
  }

  const handleLoad = () => {
    clearRetryTimer()
    isRetrying.value = false
    retryExhausted.value = false
  }

  watch(originalSrc, resetRetry)
  onBeforeUnmount(clearRetryTimer)

  return {
    currentSrc,
    originalSrc,
    canRetry,
    retryKey,
    retryAttempt,
    isRetrying,
    retryExhausted,
    scheduleRetry,
    handleError: scheduleRetry,
    handleLoad,
    resetRetry,
  }
}
