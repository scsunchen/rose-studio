import './ui/style.css'
import { RoseEngine } from './engine/RoseEngine'
import { PALETTES } from './ui/palette'
import type { Palette } from './ui/palette'
import { Dock } from './ui/Dock'

const host = document.getElementById('host') as HTMLElement
const loader = document.getElementById('loader') as HTMLElement
const hint = document.querySelector('.hint') as HTMLElement | null
const pageId = document.body.dataset.palette || 'crimson'
const palette: Palette = PALETTES[pageId] || PALETTES.crimson

async function boot() {
  const qp = new URLSearchParams(location.search)
  for (const k of ['gold', 'light', 'bloom', 'clarity', 'grade', 'exposure'] as const) {
    if (qp.has(k)) (palette as any)[k] = Number(qp.get(k))
  }
  const engine = new RoseEngine({ canvasHost: host })
  await engine.load()
  engine.build()
  engine.applyPalette(palette)
  const qOpen = new URLSearchParams(location.search).get('open')
  engine.open = qOpen ? Number(qOpen) : 0.06
  engine.targetOpen = engine.open
  ;(window as any).__rose = engine

  // 音频：用户手势内同步播放
  const audio = new Audio('bgm.m4a')
  audio.loop = true
  audio.preload = 'auto'
  audio.volume = 0
  let audioWanted = false
  const fadeTo = (v: number) => {
    const from = audio.volume
    const t0 = performance.now()
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 700)
      audio.volume = from + (v - from) * k
      if (k < 1) requestAnimationFrame(step)
    }
    step()
  }

  const dock = new Dock(palette, {
    onPalette: (s) =>
      engine.applyPalette({ ...palette, petal: s.petal, refraction: s.refraction, edge: s.edge, grade: s.grade, ramp: s.ramp }),
    onSlider: (key, value) => {
      if (key === 'goldStrength') engine.setUniform('goldStrength', value)
      else if (key === 'clarity') engine.setUniform('clarity', value)
      else if (key === 'glowLevel') engine.bloom.strength = value * 0.8
      else if (key === 'exposureLevel') engine.gradePass.uniforms.uExposure.value = 0.55 + value * 0.9
      else if (key === 'mistLevel' || key === 'floorLevel' || key === 'galaxyLevel') engine.setBgBright(0.72 + value * 0.55)
    },
    onSound: (on) => {
      audioWanted = on
      if (on) audio.play().then(() => fadeTo(0.45)).catch(() => {})
      else {
        fadeTo(0)
        setTimeout(() => { if (!audioWanted) audio.pause() }, 720)
      }
    },
    onReset: () => {
      engine.applyPalette(palette)
      engine.targetOpen = 0.06
      engine.open = 0.06
      setTimeout(() => engine.bloomOpen(), 80)
    },
    onFullscreen: () => {
      if (document.fullscreenElement) document.exitFullscreen()
      else document.documentElement.requestFullscreen?.().catch(() => {})
      setTimeout(() => dock.setFullscreenState(!!document.fullscreenElement), 120)
    },
    onCopy: async () => {
      const url = location.href
      try {
        await navigator.clipboard.writeText(url)
      } catch {
        const ta = document.createElement('textarea')
        ta.value = url
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
    },
  })
  const qs = new URLSearchParams(location.search)
  if (qs.get('ui') === '0') document.body.classList.add('no-ui')
  dock.mount(document.body)

  let opened = false
  const trigger = () => {
    if (opened) return
    opened = true
    engine.bloomOpen()
    hint?.classList.add('gone')
    if (audioWanted) audio.play().then(() => fadeTo(0.45)).catch(() => {})
  }
  window.addEventListener('pointerdown', trigger, { once: true })
  setTimeout(trigger, 1600)

  let first = true
  const loop = () => {
    engine.frame()
    if (first) { first = false; loader.classList.add('gone') }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

boot().catch((e) => {
  console.error(e)
  if (loader) loader.innerHTML = '<div style="color:#d99">加载失败：' + (e?.message || e) + '</div>'
})
