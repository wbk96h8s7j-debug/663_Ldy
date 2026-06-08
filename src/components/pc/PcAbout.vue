<template>
  <PcSectionPanel section-id="about" :title="aboutTitle">
    <div class="video-shell">
      <template v-if="images.about_video_pc">
        <video
          ref="videoRef"
          class="video-card about-media"
          autoplay
          :muted="isMuted"
          preload="metadata"
          playsinline
          @loadedmetadata="handleVideoLoad"
          @canplay="handleVideoLoad"
          @play="isPlaying = true"
          @pause="isPlaying = false"
          @error="handleVideoError"
          @click="toggleVideo"
        >
          <source v-if="retryVideoSrc" :src="retryVideoSrc" @error="handleVideoError" />
        </video>
        <DynamicImage
          v-if="images.about_cover_pc && !isPlaying"
          class="video-poster-cover"
          :remote-src="images.about_cover_pc"
          alt=""
          img-class="video-poster-cover-img"
          height="100%"
          border-radius="16px"
          @click="playVideo"
        />
      </template>
      <DynamicImage
        v-else
        :remote-src="images.about_cover_pc"
        alt="关于站点展示图"
        img-class="video-card about-image"
        label="关于站点图片 (待上传)"
        aspect-ratio="2 / 1"
        border-radius="20px"
      />
      <button
        v-if="images.about_video_pc && !isPlaying"
        class="play-button"
        type="button"
        aria-label="播放关于合兴视频"
        @click="playVideo"
      >
        <span class="play-triangle"></span>
      </button>
    </div>
  </PcSectionPanel>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import DynamicImage from '@/components/common/DynamicImage.vue'
import PcSectionPanel from '@/components/pc/PcSectionPanel.vue'
import { images, remoteSiteMeta } from '@/stores/siteConfig.js'
import { useRetryableSrc } from '@/utils/retryableSrc.js'

const aboutTitle = computed(() => {
  const siteName = (remoteSiteMeta.value?.name || '').trim()
  const brand = Array.from(siteName).slice(0, 2).join('') || '合兴'
  return `关于${brand}`
})

const videoRef = ref(null)
const isPlaying = ref(false)
const isMuted = ref(true)
const aboutVideoSrc = computed(() => (images.about_video_pc || '').trim())
const videoRetry = useRetryableSrc(aboutVideoSrc)
const retryVideoSrc = videoRetry.currentSrc
const videoRetryKey = videoRetry.retryKey
let lastVideoErrorSrc = ''

function playVideo() {
  const video = videoRef.value
  if (!video) return

  enableSound(video)
  video.play()
}

function toggleVideo() {
  const video = videoRef.value
  if (!video) return

  if (isMuted.value || video.muted) {
    enableSound(video)
    if (video.paused) video.play()
    return
  }

  if (video.paused) {
    video.play()
  } else {
    video.pause()
  }
}

function enableSound(video) {
  isMuted.value = false
  video.muted = false
  if (video.volume === 0) video.volume = 1
}

function handleVideoLoad() {
  lastVideoErrorSrc = ''
  videoRetry.handleLoad()
}

function handleVideoError() {
  const src = retryVideoSrc.value
  if (src && lastVideoErrorSrc === src) return
  lastVideoErrorSrc = src

  if (videoRetry.handleError()) return
  isPlaying.value = false
}

watch(
  () => [retryVideoSrc.value, videoRetryKey.value],
  async ([videoSrc]) => {
    if (!videoSrc) {
      isPlaying.value = false
      isMuted.value = true
      lastVideoErrorSrc = ''
      return
    }

    await nextTick()

    const video = videoRef.value
    if (!video) return

    isMuted.value = true
    video.muted = true
    lastVideoErrorSrc = ''
    video.load()
    await video.play().catch(() => {
      isPlaying.value = false
    })
  },
  { immediate: true }
)
</script>

<style scoped lang="scss">
.video-shell {
  position: relative;
  width: min(100%, 1140px);
  margin: 0 auto;
  border: 4px solid #A9713F;
  border-radius: 20px;
  background: #EEF4FF;
  box-shadow: 0 8px 16px rgba(163, 191, 222, 0.24);
  overflow: hidden;
}

.video-card {
  width: 100%;
  aspect-ratio: 2 / 1;
  border: 0;
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(250, 252, 255, 0.96) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
}

:deep(.about-media),
:deep(.about-image) {
  display: block;
  object-fit: cover;
}

.about-media {
  display: block;
  object-fit: cover;
}

.video-poster-cover {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 16px;
  object-fit: cover;
  cursor: pointer;
}

:deep(.video-poster-cover-img) {
  object-fit: cover;
}

:deep(.video-poster-cover .image-placeholder) {
  border: 0;
  background: #060606;
}

.play-button {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  width: 80px;
  height: 80px;
  border: none;
  border-radius: 50%;
  background: #44413C;
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background 0.2s, transform 0.2s;
}

.play-button:hover {
  background: #44413C;
  transform: translate(-50%, -50%) scale(1.04);
}

.play-triangle {
  width: 0;
  height: 0;
  margin-left: 6px;
  border-top: 17px solid transparent;
  border-bottom: 17px solid transparent;
  border-left: 25px solid #FFFFFF;
}

:deep(.image-placeholder) {
  width: 100%;
  border: 0;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(250, 252, 255, 0.96) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
}
</style>
