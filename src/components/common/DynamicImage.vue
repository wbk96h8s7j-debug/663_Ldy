<template>
  <div class="dynamic-image" :style="containerStyle">
    <div
      v-if="showPlaceholder"
      class="image-placeholder"
      :class="placeholderClass"
      :style="placeholderStyle"
    >
      <span v-if="isLoading" class="placeholder-spinner" aria-hidden="true"></span>
      <svg v-else class="placeholder-icon" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="10" width="36" height="28" rx="4" stroke="currentColor" stroke-width="2.5" />
        <path d="M6 32l10-10 8 8 6-6 12 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="18" cy="20" r="3" stroke="currentColor" stroke-width="2" />
      </svg>
      <span v-if="placeholderText" class="placeholder-label">{{ placeholderText }}</span>
    </div>
    <img
      v-if="resolvedSrc"
      :key="imageRetryKey"
      :src="resolvedSrc"
      :alt="alt"
      :class="['dynamic-image-img', imgClass, { 'is-loaded': imageLoaded }]"
      :style="imgStyle"
      :loading="loadingAttr"
      decoding="async"
      :fetchpriority="fetchPriorityAttr"
      @load="handleLoad"
      @error="handleError"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { configLoaded } from '@/stores/siteConfig.js'
import { useRetryableSrc } from '@/utils/retryableSrc.js'
import projectPlaceholderPc from '@/assets/images/webp/project-placeholder-pc.webp'
import projectPlaceholderH5 from '@/assets/images/webp/project-placeholder-h5.webp'

const props = defineProps({
  // 后台配置的远程图片 URL
  remoteSrc: { type: String, default: '' },
  // 本地打包的默认图片（import 的资源）
  fallbackSrc: { type: String, default: '' },
  alt: { type: String, default: '' },
  label: { type: String, default: '' },
  imgClass: { type: String, default: '' },
  imgStyle: { type: [String, Object], default: '' },
  // 占位图样式
  aspectRatio: { type: String, default: '' },
  height: { type: String, default: '' },
  borderRadius: { type: String, default: '12px' },
  loadingLabel: { type: String, default: '图片加载中...' },
  errorLabel: { type: String, default: '图片加载失败，请稍后刷新' },
  timeoutLabel: { type: String, default: '图片加载较慢，请稍候...' },
  pendingLabel: { type: String, default: '内容加载中...' },
  timeoutMs: { type: Number, default: 8000 },
  retryCount: { type: Number, default: 12 },
  retryBaseDelayMs: { type: Number, default: 600 },
  retryMaxDelayMs: { type: Number, default: 5000 },
  /** 浏览器调度优先级：high / low / auto；空则不设置（保持默认） */
  fetchPriority: { type: String, default: '' },
  loading: { type: String, default: '' },
  fallbackVariant: { type: String, default: '' },
})

const remoteFailed = ref(false)
const fallbackFailed = ref(false)
const imageLoaded = ref(false)
const isSlowLoading = ref(false)
let slowTimer = 0

const fetchPriorityAttr = computed(() => {
  const v = (props.fetchPriority || '').toLowerCase()
  if (v === 'high' || v === 'low' || v === 'auto') return v
  return undefined
})

const loadingAttr = computed(() => {
  const v = (props.loading || '').toLowerCase()
  if (v === 'eager' || v === 'lazy') return v
  return fetchPriorityAttr.value === 'high' ? 'eager' : 'lazy'
})

const remoteSrcValue = computed(() => (props.remoteSrc || '').trim())

const autoFallbackSrc = computed(() => {
  const variant = (props.fallbackVariant || '').toLowerCase()
  if (variant === 'pc') return projectPlaceholderPc
  if (variant === 'h5') return projectPlaceholderH5
  if (typeof window !== 'undefined' && window.innerWidth <= 768) return projectPlaceholderH5
  return projectPlaceholderPc
})

const fallbackSrcValue = computed(() => (props.fallbackSrc || '').trim() || autoFallbackSrc.value)

const baseResolvedSrc = computed(() => {
  const remote = remoteSrcValue.value
  const fallback = fallbackSrcValue.value
  if (remote && !remoteFailed.value) return remote
  if (remoteFailed.value && fallback && !fallbackFailed.value) return fallback
  return ''
})

const retryableImage = useRetryableSrc(baseResolvedSrc, {
  maxRetries: props.retryCount,
  baseDelayMs: props.retryBaseDelayMs,
  maxDelayMs: props.retryMaxDelayMs,
})

const resolvedSrc = retryableImage.currentSrc
const imageRetryKey = retryableImage.retryKey

const isWaitingForConfig = computed(() => !configLoaded.value && !remoteSrcValue.value && !remoteFailed.value)

const isLoading = computed(() => isWaitingForConfig.value || (Boolean(resolvedSrc.value) && !imageLoaded.value))

const showPlaceholder = computed(() => !resolvedSrc.value || isLoading.value)

const placeholderText = computed(() => {
  if (isWaitingForConfig.value) return props.pendingLabel
  if (isLoading.value) return isSlowLoading.value ? props.timeoutLabel : props.loadingLabel
  if (remoteFailed.value || fallbackFailed.value) return props.errorLabel
  return props.label
})

const placeholderClass = computed(() => ({
  'is-loading': isLoading.value,
  'is-empty': !isLoading.value && !remoteFailed.value && !fallbackFailed.value,
  'is-error': !isLoading.value && (remoteFailed.value || fallbackFailed.value),
}))

const baseBoxStyle = computed(() => ({
  aspectRatio: props.aspectRatio || undefined,
  height: props.height || (props.aspectRatio ? undefined : '120px'),
  borderRadius: props.borderRadius,
}))

const containerStyle = computed(() => ({
  ...baseBoxStyle.value,
}))

const placeholderStyle = computed(() => ({
  ...baseBoxStyle.value,
}))

const clearSlowTimer = () => {
  if (!slowTimer) return
  window.clearTimeout(slowTimer)
  slowTimer = 0
}

const startSlowTimer = () => {
  clearSlowTimer()
  isSlowLoading.value = false
  if (!props.timeoutMs || props.timeoutMs < 0) return
  slowTimer = window.setTimeout(() => {
    isSlowLoading.value = true
  }, props.timeoutMs)
}

watch(
  () => [props.remoteSrc, props.fallbackSrc],
  () => {
    remoteFailed.value = false
    fallbackFailed.value = false
  }
)

watch(
  resolvedSrc,
  (src) => {
    imageLoaded.value = false
    isSlowLoading.value = false
    if (src) {
      startSlowTimer()
    } else {
      clearSlowTimer()
    }
  },
  { immediate: true }
)

const handleLoad = () => {
  retryableImage.handleLoad()
  clearSlowTimer()
  imageLoaded.value = true
  isSlowLoading.value = false
}

const handleError = () => {
  const currentBaseSrc = baseResolvedSrc.value
  const remote = remoteSrcValue.value
  if (currentBaseSrc && currentBaseSrc === remote && retryableImage.handleError()) {
    imageLoaded.value = false
    return
  }

  if (currentBaseSrc && currentBaseSrc === remote) {
    remoteFailed.value = true
  } else {
    fallbackFailed.value = true
  }
  clearSlowTimer()
  imageLoaded.value = false
  isSlowLoading.value = false
}

onBeforeUnmount(clearSlowTimer)
</script>

<style scoped>
.dynamic-image {
  position: relative;
  display: block;
  width: 100%;
  overflow: hidden;
}

.dynamic-image-img {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  opacity: 0;
  /* object-fit: cover; */
  transition: opacity 180ms ease;
}

.dynamic-image-img.is-loaded {
  opacity: 1;
}

.image-placeholder {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: linear-gradient(135deg, #f0f4ff 0%, #e8ecf4 100%);
  border: 2px dashed #c5d0e6;
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

.image-placeholder.is-loading {
  background:
    radial-gradient(circle at 50% 45%, rgba(79, 142, 255, 0.16), rgba(79, 142, 255, 0) 34%),
    linear-gradient(135deg, rgba(8, 14, 22, 0.98) 0%, rgba(20, 30, 44, 0.96) 44%, rgba(8, 13, 20, 0.98) 100%);
  border-color: rgba(81, 143, 255, 0.2);
}

.image-placeholder.is-loading::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(110deg, transparent 0%, rgba(103, 164, 255, 0.13) 44%, rgba(255, 255, 255, 0.18) 50%, rgba(103, 164, 255, 0.13) 56%, transparent 100%),
    repeating-linear-gradient(90deg, rgba(111, 171, 255, 0.08) 0 1px, transparent 1px 82px);
  opacity: 0.85;
  transform: translateX(-100%);
  animation: image-loading-sweep 1.6s ease-in-out infinite;
}

.image-placeholder.is-loading::after {
  content: "";
  position: absolute;
  inset: auto 12% 18% 12%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(113, 174, 255, 0.55), transparent);
  opacity: 0.75;
  animation: image-loading-pulse 1.4s ease-in-out infinite;
}

.placeholder-spinner {
  position: relative;
  z-index: 1;
  width: 34px;
  height: 34px;
  border: 3px solid rgba(126, 178, 255, 0.24);
  border-top-color: rgba(126, 178, 255, 0.92);
  border-radius: 50%;
  animation: placeholder-spin 0.85s linear infinite;
}

.placeholder-icon {
  position: relative;
  z-index: 1;
  width: 48px;
  height: 48px;
  color: #a0b4d0;
  opacity: 0.6;
}

.placeholder-label {
  position: relative;
  z-index: 1;
  font-size: 12px;
  color: #8898b5;
  font-weight: 500;
  font-family: "PingFang SC", sans-serif;
}

@keyframes placeholder-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes image-loading-sweep {
  0% {
    transform: translateX(-100%);
  }

  60%,
  100% {
    transform: translateX(100%);
  }
}

@keyframes image-loading-pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scaleX(0.82);
  }

  50% {
    opacity: 0.9;
    transform: scaleX(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .dynamic-image-img,
  .placeholder-spinner,
  .image-placeholder.is-loading::before,
  .image-placeholder.is-loading::after {
    transition: none;
    animation: none;
  }
}
</style>
