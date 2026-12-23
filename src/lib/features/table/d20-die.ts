// The physical d20 from the table mockup (Questroom-Full-Project/site): Three.js renders it, cannon-es drops it
// on an invisible tabletop, and the result is the face turned most directly to the viewer once it has settled.
import * as THREE from 'three'
import * as CANNON from 'cannon-es'

// Each roll is failed visibly rather than locking the button forever if the die never touches the table.
const NO_CONTACT_LIMIT_MS = 14_000
const SLOW_DOWN_AFTER_MS = 7_000
const PHYSICS_STEP = 1 / 60
const MAX_PHYSICS_STEPS_PER_FRAME = 2
const DIE_SCALE = 1.08
// A known result is shown with a short fall: longer ones are thrown again, unseen. Four falls of five fit into 5 s,
// so eight attempts practically never fail; only a third fits into 4 s
const REPLAY_MAX_STEPS = 5 / PHYSICS_STEP
const REPLAY_ATTEMPTS = 8

const BASE_EMISSIVE = 0x260306
// Multiplied by the texture: the numeral itself glows. Without it the metal facing the viewer was plain red
const HIGHLIGHT_EMISSIVE = 0xffffff

const PHI = (1 + Math.sqrt(5)) / 2
const VERTICES = [
  [-1, PHI, 0],
  [1, PHI, 0],
  [-1, -PHI, 0],
  [1, -PHI, 0],
  [0, -1, PHI],
  [0, 1, PHI],
  [0, -1, -PHI],
  [0, 1, -PHI],
  [PHI, 0, -1],
  [PHI, 0, 1],
  [-PHI, 0, -1],
  [-PHI, 0, 1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize())

const FACES = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
]

// Index i belongs to FACES[i] in both Three.js and cannon-es; opposite faces add up to 21, as on a real d20
const FACE_NUMBERS = [1, 19, 3, 17, 5, 15, 7, 13, 9, 11, 4, 18, 2, 20, 16, 12, 10, 6, 14, 8]

// How long the die lies still before it counts as settled
const SETTLE_SECONDS = 0.65

type Pose = Pick<CANNON.Body, 'position' | 'quaternion'>

export class DieRollError extends Error {}

function createFaceMaterial(faceNumber: number): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')!
  context.fillStyle = '#a91620'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.shadowColor = '#ff343c'
  context.shadowBlur = 12
  // Face 1 carries a skull instead of the numeral
  context.font = faceNumber === 1 ? 'bold 100px Georgia' : 'bold 88px Georgia'
  context.fillText(faceNumber === 1 ? '☠' : String(faceNumber), 128, 171)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({
    color: 0x777777,
    metalness: 0.88,
    roughness: 0.24,
    map: texture,
    emissive: BASE_EMISSIVE,
    emissiveIntensity: 0.42,
    side: THREE.DoubleSide,
  })
}

function createDieGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  FACES.forEach((face, index) => {
    // Each triangular face gets its own material group and a full-face UV map, apex at the top
    face.forEach((vertex) => positions.push(...VERTICES[vertex].toArray()))
    uvs.push(0.5, 1, 0, 0, 1, 0)
    geometry.addGroup(index * 3, 3, index)
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

function random(spread: number): number {
  return (Math.random() - 0.5) * spread
}

export class D20Die {
  private readonly host: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly materials: THREE.MeshStandardMaterial[]
  private readonly geometry: THREE.BufferGeometry
  private readonly dieMesh: THREE.Mesh
  private readonly edges: THREE.LineSegments
  private readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) })
  private readonly floor: CANNON.Body
  private readonly dieMaterial = new CANNON.Material('die')
  private readonly shape: CANNON.ConvexPolyhedron
  private readonly resizeObserver: ResizeObserver

  private body: CANNON.Body | null = null
  private rollStart = 0
  private settleTime = 0
  private accumulator = 0
  private lastFrame = 0
  private frame = 0
  private slowDownTimer = 0
  private highlight: THREE.Object3D[] = []
  private highlightedFace = -1
  private settle: { resolve: (value: number) => void; reject: (error: Error) => void } | null = null

  constructor(host: HTMLElement) {
    this.host = host
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
    this.camera.position.set(0, 5.2, 10.5)
    this.camera.lookAt(0, 0.7, 0)

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(width, height)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(this.renderer.domElement)

    this.scene.add(new THREE.HemisphereLight(0x9bb4c8, 0x100b09, 2.0))
    const keyLight = new THREE.DirectionalLight(0xffd7a0, 3.0)
    keyLight.position.set(-3, 8, 5)
    keyLight.castShadow = true
    this.scene.add(keyLight)
    const redLight = new THREE.PointLight(0xb51d24, 14, 8)
    redLight.position.set(2, 2, 1)
    this.scene.add(redLight)

    this.materials = FACE_NUMBERS.map(createFaceMaterial)
    this.geometry = createDieGeometry()
    this.dieMesh = new THREE.Mesh(this.geometry, this.materials)
    this.dieMesh.scale.setScalar(DIE_SCALE)
    this.dieMesh.castShadow = true
    this.dieMesh.receiveShadow = true
    this.dieMesh.visible = false
    this.scene.add(this.dieMesh)
    // Dark metallic edges sit over the solid faces, not instead of them
    this.edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(this.geometry),
      new THREE.LineBasicMaterial({ color: 0x594044, transparent: true, opacity: 0.95 }),
    )
    this.edges.scale.copy(this.dieMesh.scale)
    this.edges.visible = false
    this.scene.add(this.edges)

    this.world.broadphase = new CANNON.SAPBroadphase(this.world)
    ;(this.world.solver as CANNON.GSSolver).iterations = 12
    const floorMaterial = new CANNON.Material('floor')
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.dieMaterial, floorMaterial, { friction: 0.48, restitution: 0.22 }),
    )
    // A finite box is a more reliable tabletop than an infinitely thin plane; its top is at y = -0.08
    this.floor = new CANNON.Body({
      mass: 0,
      material: floorMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(12, 0.12, 12)),
    })
    this.floor.position.set(0, -0.2, 0)
    this.world.addBody(this.floor)
    this.shape = new CANNON.ConvexPolyhedron({
      vertices: VERTICES.map(
        (vertex) => new CANNON.Vec3(vertex.x * DIE_SCALE, vertex.y * DIE_SCALE, vertex.z * DIE_SCALE),
      ),
      faces: FACES.map((face) => face.slice()),
    })

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
  }

  // Drops the die and resolves with the face it shows once it lies still on the table
  roll(): Promise<number> {
    if (this.settle) return Promise.reject(new DieRollError('A roll is already in progress'))
    this.clearHighlight()
    const body = this.dropBody()
    this.body = body
    this.dieMesh.visible = true
    this.edges.visible = true
    this.settleTime = 0
    this.accumulator = 0
    this.rollStart = performance.now()
    this.lastFrame = this.rollStart
    // Never finish by timeout: a long roll is only damped and stays in the simulation
    this.slowDownTimer = window.setTimeout(() => {
      if (this.body !== body) return
      body.linearDamping = 0.72
      body.angularDamping = 0.78
    }, SLOW_DOWN_AFTER_MS)
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.animate(now))
    return new Promise((resolve, reject) => {
      this.settle = { resolve, reject }
    })
  }

  // Drops the die so that it lands on a result that is already known. The fall is computed in advance, then the number
  // goes on the face that will end up on top, and the recorded fall is played.
  replay(value: number): Promise<void> {
    if (this.settle) return Promise.reject(new DieRollError('A roll is already in progress'))
    const fall = this.simulateFall()
    if (!fall) return Promise.reject(new DieRollError('No short fall found'))
    const knownFace = FACE_NUMBERS.indexOf(value)
    const { materials } = this
    ;[materials[fall.face], materials[knownFace]] = [materials[knownFace], materials[fall.face]]
    this.dieMesh.visible = true
    this.edges.visible = true
    const start = performance.now()
    return new Promise((resolve, reject) => {
      this.settle = { resolve: () => resolve(), reject }
      const play = (now: number) => {
        const step = Math.min(Math.floor(Math.max(0, now - start) / 1000 / PHYSICS_STEP), fall.poses.length - 1)
        this.place(fall.poses[step])
        const landed = step === fall.poses.length - 1
        if (landed) this.highlightFace(fall.face)
        this.renderer.render(this.scene, this.camera)
        this.frame = landed ? 0 : requestAnimationFrame(play)
        if (!landed) return
        this.settle?.resolve(value)
        this.settle = null
      }
      this.frame = requestAnimationFrame(play)
    })
  }

  private simulateFall(): { poses: Pose[]; face: number } | null {
    for (let attempt = 0; attempt < REPLAY_ATTEMPTS; attempt += 1) {
      const body = this.dropBody()
      const poses: Pose[] = []
      let stillSteps = 0
      while (poses.length < REPLAY_MAX_STEPS && stillSteps * PHYSICS_STEP < SETTLE_SECONDS) {
        this.world.step(PHYSICS_STEP)
        poses.push({ position: body.position.clone(), quaternion: body.quaternion.clone() })
        stillSteps = this.isLyingStill(body) ? stillSteps + 1 : 0
      }
      const face = this.topFace(body)
      this.world.removeBody(body)
      if (stillSteps * PHYSICS_STEP >= SETTLE_SECONDS) return { poses, face }
    }
    return null
  }

  private dropBody(): CANNON.Body {
    const body = new CANNON.Body({
      mass: 1.35,
      material: this.dieMaterial,
      shape: this.shape,
      linearDamping: 0.18,
      angularDamping: 0.24,
      // A sleeping body loses its contacts with the static tabletop in cannon-es, and the settle check needs them
      allowSleep: false,
    })
    body.position.set(random(1.3), 3.8, random(1.0))
    body.quaternion.setFromEuler(Math.random() * 2, Math.random() * 2, Math.random() * 2)
    body.velocity.set(random(2.4), -0.5, random(2.4))
    body.angularVelocity.set(random(12), random(12), random(12))
    this.world.addBody(body)
    return body
  }

  private place({ position, quaternion }: Pose) {
    this.dieMesh.position.set(position.x, position.y, position.z)
    this.dieMesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w)
    this.edges.position.copy(this.dieMesh.position)
    this.edges.quaternion.copy(this.dieMesh.quaternion)
  }

  private isTouchingTable(body: CANNON.Body): boolean {
    return this.world.contacts.some(
      (contact) =>
        (contact.bi === body && contact.bj === this.floor) || (contact.bj === body && contact.bi === this.floor),
    )
  }

  // Only in contact with the tabletop, so an airborne pause is not mistaken for rest
  private isLyingStill(body: CANNON.Body): boolean {
    return (
      this.isTouchingTable(body) &&
      body.position.y < 1.55 &&
      body.velocity.length() < 0.24 &&
      body.angularVelocity.length() < 0.38
    )
  }

  hide() {
    this.clearHighlight()
    this.dieMesh.visible = false
    this.edges.visible = false
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    clearTimeout(this.slowDownTimer)
    this.resizeObserver.disconnect()
    this.settle?.reject(new DieRollError('The die was removed before it settled'))
    this.settle = null
    this.clearHighlight()
    this.geometry.dispose()
    this.edges.geometry.dispose()
    ;(this.edges.material as THREE.Material).dispose()
    for (const material of this.materials) {
      material.map?.dispose()
      material.dispose()
    }
    // dispose() leaves the WebGL context alive until GC, and a die is created per roll: browsers cap live contexts
    this.renderer.forceContextLoss()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
    if (!this.frame) this.renderer.render(this.scene, this.camera)
  }

  private animate(now: number) {
    const body = this.body
    if (!body) {
      this.frame = 0
      this.renderer.render(this.scene, this.camera)
      return
    }
    this.frame = requestAnimationFrame((next) => this.animate(next))
    const delta = Math.min((now - this.lastFrame) / 1000, 0.05)
    this.lastFrame = now
    this.accumulator = Math.min(this.accumulator + delta, PHYSICS_STEP * MAX_PHYSICS_STEPS_PER_FRAME)
    let physicsSteps = 0
    while (this.accumulator >= PHYSICS_STEP && physicsSteps < MAX_PHYSICS_STEPS_PER_FRAME) {
      this.world.step(PHYSICS_STEP)
      this.accumulator -= PHYSICS_STEP
      physicsSteps += 1
    }
    this.place(body)

    const touchingTable = this.isTouchingTable(body)
    if (this.isLyingStill(body) && now - this.rollStart > 1100) this.settleTime += delta
    else this.settleTime = 0

    if (this.settleTime > SETTLE_SECONDS && touchingTable) this.finish(body)
    else if (now - this.rollStart > NO_CONTACT_LIMIT_MS && !touchingTable) this.fail(body)
    this.renderer.render(this.scene, this.camera)
  }

  private stop(body: CANNON.Body) {
    clearTimeout(this.slowDownTimer)
    this.world.removeBody(body)
    this.body = null
  }

  private fail(body: CANNON.Body) {
    this.stop(body)
    this.hide()
    this.settle?.reject(new DieRollError('The die never touched the table'))
    this.settle = null
  }

  private finish(body: CANNON.Body) {
    // The result is the face already turned most directly to the viewer; the die is never rotated to fit
    const faceIndex = this.topFace(body)
    this.stop(body)
    this.highlightFace(faceIndex)
    this.settle?.resolve(FACE_NUMBERS[faceIndex])
    this.settle = null
  }

  private topFace(body: CANNON.Body): number {
    const settled = new THREE.Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w)
    const viewerDirection = new THREE.Vector3()
      .subVectors(this.camera.position, new THREE.Vector3(body.position.x, body.position.y, body.position.z))
      .normalize()
    let best = -Infinity
    let faceIndex = 0
    FACES.forEach(([a, b, c], index) => {
      const center = VERTICES[a]
        .clone()
        .add(VERTICES[b])
        .add(VERTICES[c])
        .multiplyScalar(1 / 3)
      const normal = new THREE.Vector3()
        .subVectors(VERTICES[b], VERTICES[a])
        .cross(new THREE.Vector3().subVectors(VERTICES[c], VERTICES[a]))
        .normalize()
      if (normal.dot(center) < 0) normal.negate()
      const score = normal.applyQuaternion(settled).dot(viewerDirection)
      if (score > best) {
        best = score
        faceIndex = index
      }
    })
    return faceIndex
  }

  private highlightFace(faceIndex: number) {
    this.highlightedFace = faceIndex
    const material = this.materials[faceIndex]
    material.emissive.setHex(HIGHLIGHT_EMISSIVE)
    material.emissiveMap = material.map
    material.emissiveIntensity = 2.4
    material.needsUpdate = true
    material.roughness = 0.22

    // A translucent red wash plus a bright outline, keeping the numeral and the metal visible
    const face = FACES[faceIndex]
    const overlayGeometry = new THREE.BufferGeometry()
    overlayGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        face.flatMap((vertex) => VERTICES[vertex].clone().multiplyScalar(1.085).toArray()),
        3,
      ),
    )
    overlayGeometry.setIndex([0, 1, 2])
    overlayGeometry.computeVertexNormals()
    const overlay = new THREE.Mesh(
      overlayGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xe00018,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    )
    overlay.renderOrder = 3

    const outlinePoints = face.map((vertex) => VERTICES[vertex].clone().multiplyScalar(1.092))
    outlinePoints.push(outlinePoints[0].clone())
    const outline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(outlinePoints),
      new THREE.LineBasicMaterial({ color: 0xff2636, transparent: true, opacity: 0.98 }),
    )
    outline.renderOrder = 4
    this.highlight = [overlay, outline]
    this.dieMesh.add(overlay, outline)
  }

  private clearHighlight() {
    for (const object of this.highlight) {
      this.dieMesh.remove(object)
      const shape = object as THREE.Mesh | THREE.Line
      shape.geometry.dispose()
      ;(shape.material as THREE.Material).dispose()
    }
    this.highlight = []
    if (this.highlightedFace >= 0) {
      const material = this.materials[this.highlightedFace]
      material.emissive.setHex(BASE_EMISSIVE)
      material.emissiveMap = null
      material.emissiveIntensity = 0.42
      material.needsUpdate = true
      material.roughness = 0.24
    }
    this.highlightedFace = -1
  }
}
