export interface Palette {
  id: string
  name: string
  sub: string
  petal: string
  refraction: string
  edge: string
  grade: number
  light: number
  gold: number
  clarity: number
  bloom: number
  exposure: number
  /** 亮度渐变映射：暗部→中间调→高光（金边） */
  ramp: [string, string, string, string, string]
  rampOn: number
  page: string
}

export const PALETTES: Record<string, Palette> = {
  crimson: {
    id: 'crimson',
    name: '赤焰玫瑰',
    sub: '熔金花瓣 · 内部流光',
    petal: '#CF123D',
    refraction: '#FF667B',
    edge: '#FFBD79',
    grade: 1,
    light: 0.87,
    gold: 0.92,
    clarity: 1,
    bloom: 0.34,
    exposure: 0.52,
    ramp: ['#12020a', '#3c0413', '#8c0d2b', '#d8203f', '#ffcf9a'],
    rampOn: 0,
  page: 'index.html',
  },
  ephemeral: {
    id: 'ephemeral',
    name: '昙花一现',
    sub: '琉璃花瓣 · 长按绽放',
    petal: '#1F76C8',
    refraction: '#7FE4FF',
    edge: '#FFE1AE',
    grade: 0,
    light: 0.9,
    gold: 0.7,
    clarity: 0.92,
    bloom: 0.4,
    exposure: 0.55,
    ramp: ['#03050d', '#062338', '#0a5f8f', '#49c8ef', '#e6fbff'],
    rampOn: 0,
  page: 'ephemeral.html',
  },
  pink: {
    id: 'pink',
    name: '粉雪圣诞树',
    sub: '相册环绕 · 浪漫信笺',
    petal: '#D8557F',
    refraction: '#FFC6D9',
    edge: '#FFE6C4',
    grade: 1,
    light: 0.88,
    gold: 0.72,
    clarity: 0.95,
    bloom: 0.38,
    exposure: 0.54,
    ramp: ['#14020a', '#4a0a20', '#9c2c50', '#e0729a', '#ffe6d2'],
    rampOn: 0,
  page: 'pink.html',
  },
  starlit: {
    id: 'starlit',
    name: '星光圣诞树',
    sub: '雪光倒影 · 璀璨烟花',
    petal: '#3C6BD8',
    refraction: '#9FD8FF',
    edge: '#FFF0C9',
    grade: 0,
    light: 0.92,
    gold: 0.76,
    clarity: 1,
    bloom: 0.44,
    exposure: 0.56,
    ramp: ['#02040f', '#0a1638', '#1b3f8c', '#4e8ee6', '#e9f4ff'],
    rampOn: 0,
  page: 'starlit.html',
  },
}
