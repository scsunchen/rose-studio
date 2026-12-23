import type { Palette } from './palette'

export interface Swatch {
  id: string
  label: string
  petal: string
  refraction: string
  edge: string
  grade: number
  ramp: [string, string, string, string, string]
}

const SWATCHES: Swatch[] = [
  { id: 'crimson', label: '赤焰', petal: '#CF123D', refraction: '#FF667B', edge: '#FFBD79', grade: 1,
    ramp: ['#12020a', '#3c0413', '#8c0d2b', '#d8203f', '#ffcf9a'] },
  { id: 'ice', label: '冰蓝', petal: '#2853DA', refraction: '#57CEFF', edge: '#FFD296', grade: 0,
    ramp: ['#03050d', '#062338', '#0a5f8f', '#49c8ef', '#e6fbff'] },
  { id: 'rose', label: '玫瑰', petal: '#D8557F', refraction: '#FFC6D9', edge: '#FFE6C4', grade: 1,
    ramp: ['#14020a', '#4a0a20', '#9c2c50', '#e0729a', '#ffe6d2'] },
  { id: 'ember', label: '赤金', petal: '#B8471A', refraction: '#FF9A57', edge: '#FFD9A0', grade: 1,
    ramp: ['#0e0503', '#3a1206', '#8a3310', '#e07a2a', '#ffe0a8'] },
]

export interface DockHandlers {
  onPalette: (s: Swatch) => void
  onSlider: (key: string, value: number) => void
  onSound: (on: boolean) => void
  onReset: () => void
  onFullscreen: () => void
  onCopy: () => void
}

const ICONS: Record<string, string> = {
  color: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  sound: '<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 9a4.2 4.2 0 0 1 0 6"/><path d="M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>',
  reset: '<path d="M4.6 9.2a7.6 7.6 0 1 1-.6 4"/><path d="M3.4 4.4v5h5"/>',
  full: '<path d="M4 9V4h5"/><path d="M20 15v5h-5"/><path d="M15 4h5v5"/><path d="M9 20H4v-5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M6 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v1"/>',
}

export class Dock {
  root: HTMLDivElement
  panel: HTMLDivElement
  private soundOn = false
  petal: string
  refraction: string
  edge: string
  private sliders: { key: string; el: HTMLInputElement; out: HTMLElement }[] = []

  constructor(private p: Palette, private h: DockHandlers) {
    this.petal = p.petal
    this.refraction = p.refraction
    this.edge = p.edge
    this.root = document.createElement('div')
    this.root.className = 'dock'
    this.root.innerHTML = `
      <button class="dock-btn" data-act="color" aria-label="颜色">
        <svg viewBox="0 0 24 24">${ICONS.color}</svg>
      </button>
      <button class="dock-btn" data-act="sound" aria-label="音效">
        <svg viewBox="0 0 24 24">${ICONS.sound}</svg>
      </button>
      <button class="dock-btn" data-act="reset" aria-label="复位">
        <svg viewBox="0 0 24 24">${ICONS.reset}</svg>
      </button>
      <button class="dock-btn" data-act="full" aria-label="全屏">
        <svg viewBox="0 0 24 24">${ICONS.full}</svg>
      </button>
      <button class="dock-btn" data-act="copy" aria-label="复制链接">
        <svg viewBox="0 0 24 24">${ICONS.copy}</svg>
      </button>`

    this.panel = document.createElement('div')
    this.panel.className = 'panel'
    this.panel.innerHTML = `
      <div class="panel-title">光影调色台</div>
      <div class="panel-swatches">
        ${SWATCHES.map(
          (s) => `<button class="swatch${s.id === p.id ? ' on' : ''}" data-swatch="${s.id}"
            style="--a:${s.petal};--b:${s.refraction};--c:${s.edge}">
            <span></span><em>${s.label}</em>
          </button>`,
        ).join('')}
      </div>
      <div class="panel-sliders">
        ${[
          ['goldStrength', '金边', 0, 1.6],
          ['clarity', '透度', 0.3, 1.2],
          ['glowLevel', '内光', 0, 1],
          ['exposureLevel', '曝光', 0.2, 1],
          ['mistLevel', '雾气', 0, 1],
          ['floorLevel', '水光', 0, 1],
          ['galaxyLevel', '星河', 0, 1],
        ]
          .map(
            ([key, label, min, max]) => `
          <label class="slider"><span>${label}</span>
            <input type="range" data-key="${key}" min="${min}" max="${max}" step="0.01" value="${(
              { goldStrength: p.gold, clarity: p.clarity, glowLevel: p.bloom / 0.8, exposureLevel: p.exposure, mistLevel: 0.58, floorLevel: 0.66, galaxyLevel: 0.62 } as any
            )[key]}">
            <b></b>
          </label>`,
          )
          .join('')}
      </div>`

    this.bind()
  }

  mount(parent: HTMLElement) {
    parent.appendChild(this.panel)
    parent.appendChild(this.root)
  }

  private bind() {
    this.root.querySelectorAll<HTMLButtonElement>('.dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act!
        if (act === 'color') { this.panel.classList.toggle('open'); return }
        if (act === 'sound') {
          this.soundOn = !this.soundOn
          btn.classList.toggle('on', this.soundOn)
          this.h.onSound(this.soundOn)
          return
        }
        if (act === 'reset') this.h.onReset()
        if (act === 'full') this.h.onFullscreen()
        if (act === 'copy') { this.h.onCopy(); this.flash(btn) }
      })
    })

    this.panel.querySelectorAll<HTMLButtonElement>('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.panel.querySelectorAll('.swatch').forEach((b) => b.classList.remove('on'))
        btn.classList.add('on')
        const s = SWATCHES.find((x) => x.id === btn.dataset.swatch)!
        this.petal = s.petal; this.refraction = s.refraction; this.edge = s.edge
        this.h.onPalette(s)
      })
    })

    this.panel.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((el) => {
      const out = el.parentElement!.querySelector('b') as HTMLElement
      const sync = () => { out.textContent = Number(el.value).toFixed(2) }
      sync()
      el.addEventListener('input', () => { sync(); this.h.onSlider(el.dataset.key!, Number(el.value)) })
    })
  }

  private flash(btn: HTMLElement) {
    btn.classList.add('ok')
    setTimeout(() => btn.classList.remove('ok'), 900)
  }

  setFullscreenState(on: boolean) {
    this.root.querySelector('[data-act="full"]')?.classList.toggle('on', on)
  }
}
