import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

import petalVert from './shaders/petal.vert.glsl?raw'
import petalFrag from './shaders/petal.frag.glsl?raw'
import stemVert from './shaders/stem.vert.glsl?raw'
import stemFrag from './shaders/stem.frag.glsl?raw'

export interface MeshSpec {
  _vertexCount: number
  _index: { count: number; offset: number; byteLength: number }
  [attr: string]: any
}

export interface RoseBake {
  petal: MeshSpec
  stem: MeshSpec
  petalBin: ArrayBuffer
  stemBin: ArrayBuffer
  scene: any
}

/** 从着色器源码里解析 uniform 类型表：uniform vec3 a,b; -> {a:'vec3', b:'vec3'} */
function parseUniformTypes(src: string): Record<string, string> {
  const out: Record<string, string> = {}
  const re = /uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+([^;]+);/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const type = m[1]
    if (type === 'struct') continue
    for (const raw of m[2].split(',')) {
      const name = raw.trim().split(/[\s[]/)[0]
      if (name) out[name] = type
    }
  }
  return out
}

function makeAttribute(spec: MeshSpec, bin: ArrayBuffer, name: string): THREE.BufferAttribute | null {
  const a = spec[name]
  if (!a) return null
  const arr = new Float32Array(bin, a.offset, a.count * a.size)
  return new THREE.BufferAttribute(arr.slice(), a.size)
}

export function buildGeometry(spec: MeshSpec, bin: ArrayBuffer, names: string[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  for (const n of names) {
    const attr = makeAttribute(spec, bin, n)
    if (attr) g.setAttribute(n === 'uv' ? 'uv' : n, attr)
  }
  const idx = new Uint16Array(bin, spec._index.offset, spec._index.count)
  g.setIndex(new THREE.BufferAttribute(idx.slice(), 1))
  return g
}

export interface EngineOptions {
  canvasHost: HTMLElement
  onReady?: () => void
}

const RY_MODE = !new URLSearchParams(location.search).has('nory')

export class RoseEngine {
  renderer: THREE.WebGLRenderer
  camera: THREE.PerspectiveCamera
  bgCamera: THREE.OrthographicCamera
  bgScene: THREE.Scene
  roseScene: THREE.Scene
  composer: EffectComposer
  bloom: UnrealBloomPass
  gradePass!: ShaderPass
  bgRT: THREE.WebGLRenderTarget
  plateRT!: THREE.WebGLRenderTarget
  roseGroup: THREE.Group
  petalMeshes: THREE.Mesh[] = []
  stemMeshes: THREE.Mesh[] = []
  petalMaterials: THREE.RawShaderMaterial[] = []
  stemMaterials: THREE.RawShaderMaterial[] = []
  uniforms: Record<string, THREE.IUniform> = {}
  petalTypes: Record<string, string> = {}
  stemTypes: Record<string, string> = {}
  direct = new URLSearchParams(location.search).has('direct')
  open0 = Number(new URLSearchParams(location.search).get('open') || 0.62)
  clock = new THREE.Clock()
  timeBase = 0
  open = this.open0
  targetOpen = this.open0
  pointer = new THREE.Vector3(0.5, 0.5, 0)
  plateTex!: THREE.Texture
  mineralTex!: THREE.Texture
  private dragging = false
  private lastX = 0
  private rotY = 0
  private rotX = 0
  private targetRotY = 0
  private targetRotX = 0

  constructor(private opts: EngineOptions) {}

  async load(): Promise<void> {
    const [petalSpec, stemSpec, scene] = await Promise.all([
      fetch('bake/petal.json').then((r) => r.json()),
      fetch('bake/stem_plant.json').then((r) => r.json()),
      fetch('bake/scene.json').then((r) => r.json()),
    ])
    const [petalBin, stemBin] = await Promise.all([
      fetch('bake/petal.bin').then((r) => r.arrayBuffer()),
      fetch('bake/stem_plant.bin').then((r) => r.arrayBuffer()),
    ])
    this.bake = { petal: petalSpec, stem: stemSpec, petalBin, stemBin, scene }
  }

  bake!: RoseBake

  build(): void {
    const host = this.opts.canvasHost
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight)
    // 原站着色器直接输出"显示值"（linearToOutputTexel 为恒等），
    // 若让 three 再做 sRGB 编码 + ACES，会把深红洗成粉白。这里全程恒等色彩管线。
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.toneMappingExposure = 1.0
    host.appendChild(renderer.domElement)
    this.renderer = renderer

    const sceneData = this.bake.scene
    const proj: number[] = sceneData.projection
    const view: number[] = sceneData.view
    const fov = (2 * Math.atan(1 / proj[5]) * 180) / Math.PI
    const near = proj[14] / (proj[10] - 1)
    const far = proj[14] / (proj[10] + 1)

    const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, Math.abs(near), Math.abs(far))
    const viewInv = new THREE.Matrix4().fromArray(view).invert()
    // 按花瓣世界坐标自动取景
    const petals = sceneData.petals as any[]
    const c = new THREE.Vector3()
    for (const p of petals) { const m = p.m; c.x += m[12]; c.y += m[13]; c.z += m[14] }
    c.multiplyScalar(1 / Math.max(1, petals.length))
    const lastCol = new THREE.Vector3(viewInv.elements[8], viewInv.elements[9], viewInv.elements[10]).normalize()
    const dist = Number(new URLSearchParams(location.search).get('dist') || 0)
    camera.updateProjectionMatrix()
    camera.matrixAutoUpdate = false
    this.camera = camera
    const cyUp = Number(new URLSearchParams(location.search).get('cy') || 0.85)
    c.y += cyUp
    this.camCenter = c.clone()
    this.camDir = lastCol.clone()
    this.camDist = dist > 0 ? dist : 6
    this.applyCamera()

    this.bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.bgScene = new THREE.Scene()
    this.roseScene = new THREE.Scene()

    // ---- 背景板 ----
    const loader = new THREE.TextureLoader()
    this.plateTex = loader.load('bg_plate_lit.png')
    const q0 = new URLSearchParams(location.search)
    this.plateTex.colorSpace = THREE.SRGBColorSpace
    const mcol = q0.get('mineral')
    if (mcol) {
      this.mineralTex = this.flatTex(mcol.split(',').map(Number))
    } else if (q0.has('flatmineral')) {
      this.mineralTex = this.flatTex([128, 200, 140])
    } else if (q0.has('fakemineral')) {
      this.mineralTex = this.makeMineral()
    } else {
      // 原站 Lv() 生成的 1536² 程序化矿脉贴图（已离线烘焙为 PNG，种子固定 → 像素级一致）
      const mt = loader.load('bake/mineral.png')
      const wrap = new URLSearchParams(location.search).has('mirror') ? THREE.MirroredRepeatWrapping : THREE.ClampToEdgeWrapping
      mt.wrapS = mt.wrapT = wrap
      mt.colorSpace = THREE.NoColorSpace
      mt.anisotropy = 4
      this.mineralTex = mt
    }

    const bgMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: this.plateTex }, uAspect: { value: 1 }, uImgAspect: { value: 780 / 1688 }, uTime: { value: 0 }, uBright: { value: 1.15 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv; uniform sampler2D uTex; uniform float uAspect, uImgAspect, uTime, uBright;
        void main(){
          vec2 uv = vUv;
          float s = max(uAspect/uImgAspect, 1.0);
          vec2 c = (uv - 0.5) / s + 0.5;
          vec3 col = texture2D(uTex, c).rgb * uBright;
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthWrite: false,
      depthTest: false,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat)
    quad.frustumCulled = false
    this.bgScene.add(quad)
    this.bgMat = bgMat

    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    const depthTexture = new THREE.DepthTexture(size.x, size.y)
    depthTexture.type = THREE.UnsignedIntType
    this.bgRT = new THREE.WebGLRenderTarget(size.x, size.y, {
      depthBuffer: true,
      depthTexture,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    })

    // 「背板」：原站做法 —— 把整场景（背景 + 全部花瓣，但不做背景折射）渲一张，
    // 主 pass 再拿它做折射，从而产生「透过花瓣看到后面花瓣」的水晶层次。
    const plateDepth = new THREE.DepthTexture(size.x, size.y)
    plateDepth.type = THREE.UnsignedIntType
    this.plateRT = new THREE.WebGLRenderTarget(size.x, size.y, {
      depthBuffer: true,
      depthTexture: plateDepth,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    })

    // 背景合成到玫瑰场景（depthTest 关，最底层）
    const bgQuadMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: this.bgRT.texture } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D uTex;
        void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }`,
      depthTest: false,
      depthWrite: false,
    })
    const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgQuadMat)
    bgQuad.frustumCulled = false
    bgQuad.renderOrder = -10
    this.roseScene.add(bgQuad)

    // ---- 玫瑰 ----
    this.roseGroup = new THREE.Group()
    this.roseScene.add(this.roseGroup)

    this.petalTypes = { ...parseUniformTypes(petalVert), ...parseUniformTypes(petalFrag) }
    this.stemTypes = { ...parseUniformTypes(stemVert), ...parseUniformTypes(stemFrag) }
    const g = sceneData.globals

    const common = (types: Record<string, string>, extra: Record<string, any>) => {
      const u: Record<string, THREE.IUniform> = {}
      for (const [name, type] of Object.entries(types)) {
        if (name in extra) { u[name] = { value: extra[name] }; continue }
        if (type === 'sampler2D') { u[name] = { value: null }; continue }
        const v = g[name]
        u[name] = { value: convert(type, v) }
      }
      return u
    }

    const petalGeo = buildGeometry(this.bake.petal, this.bake.petalBin, ['position', 'normal', 'uv', 'bud', 'budN', 'sideCode'])
    const stemGeo = buildGeometry(this.bake.stem, this.bake.stemBin, ['position', 'normal', 'uv', 'spine', 'pivot'])

    for (const p of sceneData.petals) {
      const uniforms = common(this.petalTypes, {
        backplate: this.plateRT.texture,
        behindDepth: this.plateRT.depthTexture,
        mineral: this.mineralTex,
        uNoRefract: 0,
        frontId: this.whiteTex(),
        capture: false,
        maskPass: false,
        clipPlanes: new THREE.Vector2(this.camera.near, this.camera.far),
        blade: p.blade,
        petalId: p.petalId,
        resolution: new THREE.Vector2(size.x, size.y),
        projectionMatrix: camera.projectionMatrix,
      })
      const mat = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: petalVert,
        fragmentShader: petalFrag,
        uniforms,
        side: THREE.DoubleSide,
        transparent: false,
        depthWrite: true,
      })
      const mesh = new THREE.Mesh(petalGeo, mat)
      mesh.matrixAutoUpdate = false
      mesh.matrix.fromArray(p.m)
      if (RY_MODE) {
        // 试验：每片绕 Y 轴按 blade.y*PI 分布（原站 blade.y 取值范围 [-1,1]）
        const s0 = 0.6
        const spin = (p.blade?.[1] ?? 0) * Math.PI
        const lvl = p.blade?.[0] ?? 0
        const tiltDeg = Number(new URLSearchParams(location.search).get('tilt') || 40)
        const tilt = (-(1 - lvl) * tiltDeg) * Math.PI / 180
        mesh.matrix.makeRotationY(spin)
        mesh.matrix.multiply(new THREE.Matrix4().makeRotationX(tilt))
        const wide = Number(new URLSearchParams(location.search).get('wide') || 1.6)
        const short = Number(new URLSearchParams(location.search).get('short') || 1)
        mesh.matrix.scale(new THREE.Vector3(s0 * wide, s0 * 0.95 * short, s0))
        mesh.matrix.setPosition(0.01, 0.95, 0.09)
      }
      mesh.matrixWorld.copy(mesh.matrix)
      mesh.frustumCulled = false
      this.roseGroup.add(mesh)
      this.petalMeshes.push(mesh)
      this.petalMaterials.push(mat)
    }

    for (const s of sceneData.stems) {
      const uniforms = common(this.stemTypes, {
        backplate: this.plateRT.texture,
        mineral: this.mineralTex,
        uNoRefract: 0,
        capture: false,
        clipPlanes: new THREE.Vector2(this.camera.near, this.camera.far),
        resolution: new THREE.Vector2(size.x, size.y),
        stemProgress: s.stemProgress ?? 1,
        birth: s.birth ?? 0,
        budScale: s.budScale ?? 1,
        projectionMatrix: camera.projectionMatrix,
      })
      const mat = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: stemVert,
        fragmentShader: stemFrag,
        uniforms,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(stemGeo, mat)
      mesh.matrixAutoUpdate = false
      mesh.matrix.fromArray(s.m)
      mesh.matrixWorld.copy(mesh.matrix)
      mesh.frustumCulled = false
      this.roseGroup.add(mesh)
      this.stemMeshes.push(mesh)
      this.stemMaterials.push(mat)
    }

    // ---- 后期 ----
    const composer = new EffectComposer(renderer)
    composer.setSize(size.x / renderer.getPixelRatio(), size.y / renderer.getPixelRatio())
    composer.addPass(new RenderPass(this.roseScene, camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.52, 0.70, 0.46)
    if (new URLSearchParams(location.search).has('nobloom')) this.bloom.enabled = false
    composer.addPass(this.bloom)
    const grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uExposure: { value: 1.0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        precision highp float; varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uExposure;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          // 原站合成 pass 的曝光压缩：高光软压缩，暗部不动
          float v = max(c.r, max(c.g, c.b));
          c *= uExposure / (1.0 + max(0.0, uExposure - 1.0) * v);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    this.gradePass = grade
    composer.addPass(grade)
    composer.addPass(new OutputPass())
    this.composer = composer

    const q = new URLSearchParams(location.search)
    if (q.has('dbg')) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3355, wireframe: q.get('dbg') === 'wire', side: THREE.DoubleSide })
      this.petalMeshes.forEach((m, i) => { if (i % 5 !== 0) m.visible = false })
      this.petalMeshes.forEach((m) => (m.material = mat))
      this.stemMeshes.forEach((m) => (m.material = new THREE.MeshBasicMaterial({ color: 0x33ff88, wireframe: q.get('dbg') === 'wire' })))
    }
    if (q.has('onlypetal')) { this.stemMeshes.forEach((m) => (m.visible = false)) }
    const qo = new URLSearchParams(location.search)
    if (qo.get('re')) this.setUniform('uRampExp', Number(qo.get('re')))
    if (qo.get('rg')) this.setUniform('uRampGamma', Number(qo.get('rg')))
    if (qo.get('flow')) this.setUniform('uFlow', Number(qo.get('flow')))
    if (qo.get('tm') === 'none') { renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1 }
    if (qo.get('exp')) renderer.toneMappingExposure = Number(qo.get('exp'))
    if (qo.get('bloom')) this.bloom.strength = Number(qo.get('bloom'))
    if (qo.get('col')) {
      for (const pair of qo.get('col')!.split(',')) {
        const [k, v] = pair.split(':')
        for (const mat of [...this.petalMaterials, ...this.stemMaterials]) {
          const u = mat.uniforms[k]
          if (!u) continue
          if (typeof u.value === 'number') u.value = Number(v)
          else if ((u.value as any).isColor) (u.value as any).set(v)
          else if ((u.value as any).isVector3) { const c = new THREE.Color(v); u.value.set(c.r, c.g, c.b) }
        }
      }
    }
    if (qo.get('u')) {
      for (const pair of qo.get('u')!.split(',')) {
        const [k, v] = pair.split(':')
        for (const mat of [...this.petalMaterials, ...this.stemMaterials]) {
          const u = mat.uniforms[k]
          if (!u) continue
          if (typeof u.value === 'number') u.value = Number(v)
          else if ((u.value as any).isVector3) (u.value as any).setScalar(Number(v))
        }
      }
    }
    this.fitFraming()
    console.log('[rose] open=', this.open, 'dist=', this.camDist.toFixed(2), 'petals', this.petalMeshes.length, 'stems', this.stemMeshes.length,
      'petalUniforms', Object.keys(this.petalMaterials[0]?.uniforms || {}).length,
      'missing', ['time','open','pointer','resolution','blade','petalId'].filter(k => !(k in (this.petalMaterials[0]?.uniforms || {}))))
    this.bindEvents()
  }

  bgMat!: THREE.ShaderMaterial
  private white?: THREE.DataTexture

  flatTex(rgb: number[] = [128, 200, 140]): THREE.Texture {
    const d = new THREE.DataTexture(new Uint8Array([rgb[0], rgb[1], rgb[2], 255]), 1, 1)
    d.wrapS = d.wrapT = THREE.RepeatWrapping
    d.needsUpdate = true
    return d
  }

  whiteTex(): THREE.Texture {
    if (!this.white) {
      this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
      this.white.needsUpdate = true
    }
    return this.white
  }

  /** 生成矿脉噪声贴图（替代原站程序化 mineral 贴图） */
  makeMineral(): THREE.Texture {
    const S = 512
    const c = document.createElement('canvas')
    c.width = c.height = S
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(S, S)
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S
        const v = y / S
        const n =
          0.5 +
          0.26 * Math.sin(23.0 * u + 2.1 * Math.sin(9.0 * v + 3.0 * u)) +
          0.18 * Math.sin(61.0 * v - 7.0 * u) +
          0.1 * Math.sin(149.0 * u + 31.0 * v)
        const m = 0.5 + 0.5 * Math.sin(37.0 * u - 43.0 * v + 5.0 * Math.sin(11.0 * (u + v)))
        const i = (y * S + x) * 4
        img.data[i] = Math.max(0, Math.min(255, 0.34 * n * 255))
        img.data[i + 1] = Math.max(0, Math.min(255, (0.13 + 0.55 * n) * 255))
        img.data[i + 2] = Math.max(0, Math.min(255, (0.22 + 0.6 * m) * 255))
        img.data[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    const tex = new THREE.CanvasTexture(c)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = THREE.NoColorSpace
    return tex
  }

  private bindEvents(): void {
    const el = this.renderer.domElement
    const onDown = (e: PointerEvent) => {
      this.dragging = true
      this.lastX = e.clientX
    }
    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      this.pointer.x = (e.clientX - rect.left) / rect.width
      this.pointer.y = 1 - (e.clientY - rect.top) / rect.height
      this.pointer.z = 0.85
      if (this.dragging) {
        this.targetRotY += (e.clientX - this.lastX) * 0.006
        this.lastX = e.clientX
      }
    }
    const onUp = () => { this.dragging = false; this.pointer.z = 0 }
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    el.addEventListener('pointerleave', () => { this.pointer.z = 0 })

    window.addEventListener('resize', () => this.resize())
  }

  resize(): void {
    const w = window.innerWidth
    const h = window.innerHeight
    this.renderer.setSize(w, h)
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.bgRT.setSize(size.x, size.y)
    this.plateRT.setSize(size.x, size.y)
    this.composer.setSize(w, h)
    this.bgMat.uniforms.uAspect.value = w / h
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      if (m.uniforms.resolution) m.uniforms.resolution.value.set(size.x, size.y)
    }
    if (this.petalMeshes.length) this.fitFraming()
  }

  /** 把相机放到 camCenter 沿 camDir 距 camDist 处 */
  applyCamera(): void {
    const cam = this.camera
    const pos = this.camCenter.clone().add(this.camDir.clone().multiplyScalar(this.camDist))
    const m = new THREE.Matrix4().lookAt(pos, this.camCenter, new THREE.Vector3(0, 1, 0))
    m.setPosition(pos)
    cam.matrix.copy(m)
    cam.matrixWorld.copy(m)
    cam.matrixWorldInverse.copy(m).invert()
  }

  /** 用"全开状态"的花瓣顶点做自动构图：占屏 margin，并平移使包围盒居中 */
  fitFraming(margin = Number(new URLSearchParams(location.search).get('margin') || 0.55)): void {
    const geo = this.petalMeshes[0]?.geometry
    const pos = geo?.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!pos) return
    const step = Math.max(1, Math.floor(pos.count / 320))
    const pts: THREE.Vector3[] = []
    const v = new THREE.Vector3()
    for (const mesh of this.petalMeshes) {
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix)
        pts.push(v.clone())
      }
    }
    const cam = this.camera
    const up = new THREE.Vector3(0, 1, 0)
    const right = new THREE.Vector3().crossVectors(up, this.camDir).normalize()
    const trueUp = new THREE.Vector3().crossVectors(this.camDir, right).normalize()
    const ndc = (p: THREE.Vector3, view: THREE.Matrix4) => p.clone().applyMatrix4(view)
    let bbox = { minx: 9, maxx: -9, miny: 9, maxy: -9 }
    for (let round = 0; round < 3; round++) {
      let dist = this.camDist
      for (let it = 0; it < 8; it++) {
        const camPos = this.camCenter.clone().add(this.camDir.clone().multiplyScalar(dist))
        const world = new THREE.Matrix4().lookAt(camPos, this.camCenter, up).setPosition(camPos)
        const view = world.clone().invert()
        const pv = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, view)
        bbox = { minx: 9, maxx: -9, miny: 9, maxy: -9 }
        for (const p of pts) {
          const q = ndc(p, pv)
          bbox.minx = Math.min(bbox.minx, q.x); bbox.maxx = Math.max(bbox.maxx, q.x)
          bbox.miny = Math.min(bbox.miny, q.y); bbox.maxy = Math.max(bbox.maxy, q.y)
        }
        const need = Math.max(-bbox.minx, bbox.maxx, -bbox.miny, bbox.maxy)
        if (Math.abs(need - margin) < 0.006) break
        dist *= need / margin
      }
      this.camDist = dist
      // 平移镜头中心，让包围盒在屏幕上居中
      const cx = (bbox.minx + bbox.maxx) / 2
      const cy = (bbox.miny + bbox.maxy) / 2
      if (Math.abs(cx) < 0.01 && Math.abs(cy) < 0.01) break
      const halfH = dist * Math.tan((cam.fov * Math.PI) / 360)
      const halfW = halfH * cam.aspect
      this.camCenter.addScaledVector(right, cx * halfW).addScaledVector(trueUp, cy * halfH)
    }
    this.applyCamera()
  }

  bloomOpen(): void { this.targetOpen = 0.92 }

  /** 应用主题调色板（十六进制按 sRGB 原值传入，避免色彩管理转换） */
  applyPalette(p: { petal: string; refraction: string; edge: string; grade: number; light: number; gold: number; clarity: number; bloom: number; exposure: number; ramp?: string[]; rampOn?: number; rampExp?: number; rampGamma?: number; flow?: number }): void {
    const rgb = (hex: string) => {
      const h = hex.replace('#', '')
      return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
    }
    const set = (name: string, v: number[]) => {
      for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
        const u = m.uniforms[name]
        if (u && (u.value as any).isVector3) (u.value as any).set(v[0], v[1], v[2])
      }
    }
    if (p.ramp) p.ramp.forEach((hex, i) => set('uR_' + i, rgb(hex)))
    if (p.rampOn !== undefined) this.setUniform('uRampOn', p.rampOn)
    this.setUniform('uRampExp', p.rampExp ?? 0.58)
    this.setUniform('uRampGamma', p.rampGamma ?? 1.2)
    this.setUniform('uFlow', p.flow ?? 0.34)
    set('petalTint', rgb(p.petal))
    set('refractionTint', rgb(p.refraction))
    set('edgeTint', rgb(p.edge))
    this.setUniform('grade', p.grade)
    this.setUniform('light', p.light)
    this.setUniform('goldStrength', p.gold)
    this.setUniform('clarity', p.clarity)
    if (this.bloom) this.bloom.strength = p.bloom
    this.renderer.toneMappingExposure = p.exposure
    this.baseExposure = p.exposure
  }

  camCenter = new THREE.Vector3()
  camDir = new THREE.Vector3(0, 0, 1)
  camDist = 6

  baseExposure = 0.52
  bgBright = 1.15

  setBgBright(v: number): void {
    this.bgBright = v
  }

  setTint(hex: string, kind: 'petal' | 'refraction' | 'edge'): void {
    const c = new THREE.Color(hex)
    const name = kind === 'petal' ? 'petalTint' : kind === 'refraction' ? 'refractionTint' : 'edgeTint'
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      if (m.uniforms[name]) (m.uniforms[name].value as THREE.Color).copy(c)
    }
  }

  setUniform(name: string, value: any): void {
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      if (m.uniforms[name]) m.uniforms[name].value = value
    }
  }

  scaleUniform(name: string, scale: number): void {
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      const u = m.uniforms[name]
      if (!u) continue
      if (typeof u.value === 'number') u.value = (u.value as number) * scale
    }
  }

  frame(): void {
    const dt = this.clock.getDelta()
    const t = this.bake.scene.time + dt * 1.0
    this.timeBase = t
    this.open += (this.targetOpen - this.open) * Math.min(1, dt * 0.9)

    // 背景：先渲染到 RT
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.bgMat.uniforms.uAspect.value = window.innerWidth / window.innerHeight
    this.bgMat.uniforms.uTime.value = t
    this.bgMat.uniforms.uBright.value = this.bgBright
    this.renderer.setRenderTarget(this.bgRT)
    this.renderer.clear()
    this.renderer.render(this.bgScene, this.bgCamera)
    this.renderer.setRenderTarget(null)

    this.rotY += (this.targetRotY - this.rotY) * Math.min(1, dt * 6)
    this.roseGroup.rotation.y = this.rotY

    for (const m of this.petalMaterials) {
      if (m.uniforms.time) m.uniforms.time.value = t
      if (m.uniforms.open) m.uniforms.open.value = this.open
      if (m.uniforms.breath) {
        const b = 0.5 + 0.5 * Math.sin(t * 0.62)
        ;(m.uniforms.breath.value as THREE.Vector4).set(b, b * 0.28, b * 0.2, b * 0.14)
      }
      if (m.uniforms.pointer) m.uniforms.pointer.value = this.pointer
      if (m.uniforms.resolution) (m.uniforms.resolution.value as THREE.Vector2).set(size.x, size.y)
    }
    for (const m of this.stemMaterials) {
      if (m.uniforms.time) m.uniforms.time.value = t
      if (m.uniforms.resolution) (m.uniforms.resolution.value as THREE.Vector2).set(size.x, size.y)
    }

    this.roseGroup.updateMatrixWorld(true)

    // pass1：渲染「背景 + 花瓣/枝叶（不做背景折射）」到 plateRT，作为主 pass 的背板
    const noRef = new URLSearchParams(location.search).has('noref')
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      if (m.uniforms.uNoRefract) m.uniforms.uNoRefract.value = noRef ? 1 : 1
    }
    if (!noRef) {
      this.renderer.setRenderTarget(this.plateRT)
      this.renderer.clear()
      this.renderer.render(this.roseScene, this.camera)
      this.renderer.setRenderTarget(null)
    }
    for (const m of [...this.petalMaterials, ...this.stemMaterials]) {
      if (m.uniforms.uNoRefract) m.uniforms.uNoRefract.value = noRef ? 1 : 0
    }

    if (this.direct) {
      this.renderer.setRenderTarget(null)
      this.renderer.render(this.roseScene, this.camera)
    } else {
      this.composer.render()
    }
  }
}

function convert(type: string, v: any): any {
  if (v === undefined || v === null) {
    if (type === 'float' || type === 'int') return 0
    if (type === 'bool') return false
    if (type === 'vec2') return new THREE.Vector2()
    if (type === 'vec3') return new THREE.Vector3()
    if (type === 'vec4') return new THREE.Vector4()
    if (type === 'mat4') return new THREE.Matrix4()
    if (type === 'mat3') return new THREE.Matrix3()
    return null
  }
  if (type === 'float' || type === 'int') return v
  if (type === 'bool') return !!v
  if (type === 'vec2') return new THREE.Vector2(v[0], v[1])
  if (type === 'vec3') return new THREE.Vector3(v[0], v[1], v[2])
  if (type === 'vec4') return new THREE.Vector4(v[0], v[1], v[2], v[3])
  if (type === 'mat4') return new THREE.Matrix4().fromArray(v)
  if (type === 'mat3') return new THREE.Matrix3().fromArray(v)
  return v
}
