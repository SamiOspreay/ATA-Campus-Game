import * as THREE from 'three'

export class GameWorld {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer

  private infoElement: HTMLDivElement | null = null
  private canInteract = false
  private isInfoOpen = false
  private interactionTarget: 'main' | 'secondary' | null = null
  private locationElement: HTMLDivElement | null = null

  private minimapElement: HTMLCanvasElement | null = null
  private minimapContext: CanvasRenderingContext2D | null = null

  private keys: Record<string, boolean> = {}
  private clock = new THREE.Clock()

  private yaw = 0
  private pitch = 0

  private moveSpeed = 8
  private runSpeed = 14
  private stamina = 100
  private maxStamina = 100
  private staminaDrain = 30
  private staminaRecovery = 20
  private isRunning = false
  private staminaElement: HTMLDivElement | null = null

  private obstacles: THREE.Box3[] = []
  private worldLimit = 65

  private animationFrameId = 0

  constructor(container: HTMLElement) {
    // Create scene
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x9bb9c9)
    this.scene.fog = new THREE.Fog(0x9bb9c9, 30, 120)

    // Create camera
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    )

    this.camera.position.set(0, 2, 12)
    this.camera.rotation.order = 'YXZ'

    // Create renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true
    })

    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 2)
    )

    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    container.appendChild(this.renderer.domElement)

    // Initialize world
    this.createLighting()
    this.createGround()
    this.createBuildings()
    this.createBuildingDetails()
    this.createTrees()
    this.createCampusProps()
    this.createInfoPanel()
    this.createStaminaBar()
    this.createMinimap()
    this.createControlsOverlay()
    this.createLocationDisplay()

    // Initialize controls
    this.setupControls()

    // Start animation
    this.animate()

    // Responsive screen
    window.addEventListener('resize', this.handleResize)
  }

  private setupControls() {
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)

    window.addEventListener('blur', this.handleBlur)

    this.renderer.domElement.addEventListener('click', () => {
      this.renderer.domElement.requestPointerLock()
    })

    document.addEventListener('mousemove', this.handleMouseMove)
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    this.keys[event.code] = true

    if (event.code === 'KeyE' && this.canInteract) {
      this.isInfoOpen = !this.isInfoOpen
    }
  }

  private handleKeyUp = (event: KeyboardEvent) => {
    this.keys[event.code] = false
  }

  private handleBlur = () => {
    this.keys = {}
  }

  private handleMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== this.renderer.domElement) {
      return
    }

    const sensitivity = 0.002

    this.yaw -= event.movementX * sensitivity
    this.pitch -= event.movementY * sensitivity

    this.pitch = THREE.MathUtils.clamp(
      this.pitch,
      -Math.PI / 2 + 0.1,
      Math.PI / 2 - 0.1
    )

    this.camera.rotation.set(
      this.pitch,
      this.yaw,
      0,
      'YXZ'
    )
  }

  private updateMovement(delta: number) {
      const direction = new THREE.Vector3()

    const forward = new THREE.Vector3(
      -Math.sin(this.yaw),
      0,
      -Math.cos(this.yaw)
    )

    const right = new THREE.Vector3(
      Math.cos(this.yaw),
      0,
      -Math.sin(this.yaw)
    )

    if (this.keys['KeyW']) direction.add(forward)
    if (this.keys['KeyS']) direction.sub(forward)
    if (this.keys['KeyD']) direction.add(right)
    if (this.keys['KeyA']) direction.sub(right)

    if (direction.lengthSq() > 0) {
      direction.normalize()

      this.isRunning =
        (this.keys['ShiftLeft'] || this.keys['ShiftRight']) &&
        this.stamina > 0 &&
        direction.lengthSq() > 0

      if (this.isRunning) {
        this.stamina = Math.max(
          0,
          this.stamina - this.staminaDrain * delta
        )
      } else {
        this.stamina = Math.min(
          this.maxStamina,
          this.stamina + this.staminaRecovery * delta
        )
      }

      const speed = this.isRunning ? this.runSpeed : this.moveSpeed
      const staminaFill = document.querySelector<HTMLDivElement>('#stamina-fill')

      if (staminaFill) {
        const percentage = (this.stamina / this.maxStamina) * 100

        staminaFill.style.width = `${percentage}%`

        if (percentage > 50) {
          staminaFill.style.background = '#35c9c3'
        } else if (percentage > 20) {
          staminaFill.style.background = '#f0b44d'
        } else {
          staminaFill.style.background = '#e05252'
        }
      }

      const movement = direction.multiplyScalar(speed * delta)

      const nextPosition = this.camera.position.clone()
      nextPosition.add(movement)

      // Check world boundaries
      const insideWorld =
        Math.abs(nextPosition.x) < this.worldLimit &&
        Math.abs(nextPosition.z) < this.worldLimit

      // Check player collisions
      const playerBox = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(nextPosition.x, 1, nextPosition.z),
        new THREE.Vector3(0.8, 2, 0.8)
      )

      const collides = this.obstacles.some(obstacle =>
        playerBox.intersectsBox(obstacle)
      )

      if (insideWorld && !collides) {
        this.camera.position.copy(nextPosition)
      }
    }

    this.camera.position.y = 2
    if (this.locationElement) {
      const x = this.camera.position.x
      const z = this.camera.position.z

      let location = 'MAIN CAMPUS'

      if (Math.hypot(x, z + 12) < 12) {
        location = 'MAIN BUILDING AREA'
      } else if (Math.hypot(x + 12, z + 5) < 10) {
        location = 'SECONDARY BUILDING AREA'
      } else if (Math.hypot(x - 5, z - 4) < 12) {
        location = 'CAMPUS GARDEN'
      } else if (Math.abs(x) < 8 && z > -5 && z < 25) {
        location = 'CAMPUS PATH'
      }

  this.locationElement.textContent = location
}

    const distanceToBuilding = Math.sqrt(
    Math.pow(this.camera.position.x, 2) +
    Math.pow(this.camera.position.z + 12, 2)
    )

    const distanceToMain = Math.sqrt(
      Math.pow(this.camera.position.x, 2) +
      Math.pow(this.camera.position.z + 12, 2)
    )

    const distanceToSecondary = Math.sqrt(
      Math.pow(this.camera.position.x + 12, 2) +
      Math.pow(this.camera.position.z + 5, 2)
    )

    if (distanceToMain < 8) {
      this.interactionTarget = 'main'
    } else if (distanceToSecondary < 8) {
      this.interactionTarget = 'secondary'
    } else {
      this.interactionTarget = null
    }

    this.canInteract = this.interactionTarget !== null

    if (this.infoElement) {
      if (this.canInteract && !this.isInfoOpen) {
        this.infoElement.innerHTML = `
          <strong><kbd>E</kbd> TO INTERACT</strong>
          <p>Discover this campus location.</p>
        `
        this.infoElement.style.display = 'block'
      } else if (this.isInfoOpen && this.interactionTarget === 'main') {
        this.infoElement.innerHTML = `
          <strong>ATA MAIN BUILDING</strong>
          <p>Welcome to the ATA campus! Discover the main building and explore its surroundings.</p>
          <p>Press E to close.</p>
        `
        this.infoElement.style.display = 'block'
      } else if (this.isInfoOpen && this.interactionTarget === 'secondary') {
        this.infoElement.innerHTML = `
          <strong>SECONDARY BUILDING</strong>
          <p>Explore another part of the ATA campus.</p>
          <p>Press E to close.</p>
        `
        this.infoElement.style.display = 'block'
      } else {
        this.isInfoOpen = false
        this.infoElement.style.display = 'none'
      }
    }

    
  }

  
  private createLighting() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.5)
    this.scene.add(ambientLight)

    const sunlight = new THREE.DirectionalLight(0xffffff, 2)
    sunlight.position.set(15, 25, 10)
    sunlight.castShadow = true

    this.scene.add(sunlight)
  }

  private createGround() {
  // Main grass ground
    const geometry = new THREE.PlaneGeometry(150, 150)

    const material = new THREE.MeshStandardMaterial({
      color: 0x526b54
    })

    const ground = new THREE.Mesh(geometry, material)

    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true

    this.scene.add(ground)

    // Walking path helper
    const createPath = (
      x: number,
      z: number,
      width: number,
      length: number
    ) => {
      const path = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length),
        new THREE.MeshStandardMaterial({
          color: 0x999999,
          roughness: 0.9
        })
      )

      path.rotation.x = -Math.PI / 2
      path.position.set(x, 0.03, z)
      path.receiveShadow = true

      this.scene.add(path)
    }

    // Main campus paths
    createPath(0, 5, 5, 35)
    createPath(-6, -8, 18, 3)
    createPath(6, -15, 3, 25)

    // Sidewalk helper
    const createSidewalk = (
      x: number,
      z: number,
      width: number,
      length: number
    ) => {
      const sidewalk = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.15, length),
        new THREE.MeshStandardMaterial({
          color: 0xb8b8b0,
          roughness: 0.85
        })
      )

      sidewalk.position.set(x, 0.08, z)
      sidewalk.receiveShadow = true

      this.scene.add(sidewalk)
    }

    // Sidewalks
    createSidewalk(-3, 5, 0.3, 35)
    createSidewalk(3, 5, 0.3, 35)

    createSidewalk(-6, -6.2, 18, 0.3)
    createSidewalk(-6, -9.8, 18, 0.3)
  }

  private createBuilding(
    x: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: number
  ) {
    const geometry = new THREE.BoxGeometry(
      width,
      height,
      depth
    )

    const material = new THREE.MeshStandardMaterial({
      color
    })

    const building = new THREE.Mesh(geometry, material)

    building.position.set(x, height / 2, z)
    building.castShadow = true
    building.receiveShadow = true

    this.scene.add(building)

    const box = new THREE.Box3().setFromObject(building)
    this.obstacles.push(box)
  }

    

  private createBuildings() {
    this.createBuilding(0, -12, 12, 8, 6, 0xd5d0c4)
    this.createBuilding(-12, -5, 7, 6, 8, 0xb9c2c5)
    this.createBuilding(13, -8, 8, 10, 7, 0xc8c1b4)
  }

  private createBuildingDetails() {
    // Main building windows
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x75b9d1,
      metalness: 0.3,
      roughness: 0.2
    })

    // Main entrance door
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.5, 0.15),
      new THREE.MeshStandardMaterial({
        color: 0x493326
      })
    )

    door.position.set(0, 1.25, -8.92)
    this.scene.add(door)

    // Front windows
    for (let x = -4; x <= 4; x += 2) {
      for (let y = 2; y <= 6; y += 3) {
        const windowMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.5, 0.12),
          windowMaterial
        )

        windowMesh.position.set(x, y, -8.92)
        this.scene.add(windowMesh)
      }
    }
  }

  private createTree(x: number, z: number) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.3, 2),
      new THREE.MeshStandardMaterial({
        color: 0x654321
      })
    )

    trunk.position.set(x, 1, z)
    trunk.castShadow = true

    this.scene.add(trunk)

    const leaves = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0x286b3a
      })
    )

    leaves.position.set(x, 2.7, z)
    leaves.castShadow = true

    this.scene.add(leaves)

    const treeBox = new THREE.Box3(
    new THREE.Vector3(x - 0.8, 0, z - 0.8),
    new THREE.Vector3(x + 0.8, 4, z + 0.8)
)

this.obstacles.push(treeBox)
  }

  private createTrees() {
    this.createTree(-5, 3)
    this.createTree(5, 4)
    this.createTree(-17, -10)
    this.createTree(18, 5)
  }

  private createCampusProps() {
    // Benches
    const benchMaterial = new THREE.MeshStandardMaterial({ color: 0x70452a })

    for (let i = 0; i < 3; i++) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(3, 0.3, 1),
        benchMaterial
      )

      bench.position.set(-7 + i * 7, 0.8, 8)
      this.scene.add(bench)
    }

    // Street lamps
    const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 })
    const lightMaterial = new THREE.MeshStandardMaterial({
      color: 0xffe6a3,
      emissive: 0xffcc66,
      emissiveIntensity: 0.5
    })

    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 5),
        lampMaterial
      )

      lamp.position.set(5, 2.5, i * 10)

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.3),
        lightMaterial
      )

      bulb.position.set(5, 5.1, i * 10)

      this.scene.add(lamp, bulb)
    }

    // Trash bins
    const binMaterial = new THREE.MeshStandardMaterial({ color: 0x263b45 })

    for (let i = 0; i < 2; i++) {
      const bin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.35, 1.2, 12),
        binMaterial
      )

      bin.position.set(-5 + i * 10, 0.6, 12)
      this.scene.add(bin)
    }
  }

  private createInfoPanel() {
    this.infoElement = document.createElement('div')
    this.infoElement.id = 'interaction-info'
    this.infoElement.innerHTML = `
      <strong>ATA MAIN BUILDING</strong>
      <p>You are exploring the main campus building.</p>
    `

    this.infoElement.style.display = 'none'
    document.body.appendChild(this.infoElement)
  }

  private createStaminaBar() {
    this.staminaElement = document.createElement('div')
    this.staminaElement.id = 'stamina-container'

    this.staminaElement.innerHTML = `
      <div class="stamina-label">STAMINA</div>
      <div class="stamina-background">
        <div id="stamina-fill"></div>
      </div>
    `

    document.body.appendChild(this.staminaElement)
  }

  private createMinimap() {
    this.minimapElement = document.createElement('canvas')
    this.minimapElement.id = 'minimap'
    this.minimapElement.width = 180
    this.minimapElement.height = 180

    this.minimapContext = this.minimapElement.getContext('2d')

    document.body.appendChild(this.minimapElement)
  }

  private createControlsOverlay() {
    const controls = document.createElement('div')
    controls.id = 'controls-overlay'

    controls.innerHTML = `
      <h3>GAME CONTROLS</h3>
      <div><kbd>W A S D</kbd> Move</div>
      <div><kbd>SHIFT</kbd> Run</div>
      <div><kbd>MOUSE</kbd> Look Around</div>
      <div><kbd>E</kbd> Interact</div>
      <div><kbd>ESC</kbd> Pause</div>
    `

    document.body.appendChild(controls)
  }

  private createLocationDisplay() {
    this.locationElement = document.createElement('div')
    this.locationElement.id = 'location-display'
    this.locationElement.textContent = 'MAIN CAMPUS'

    document.body.appendChild(this.locationElement)
  }

  private updateMinimap() {
    if (!this.minimapContext || !this.minimapElement) return

    const ctx = this.minimapContext
    const size = this.minimapElement.width
    const center = size / 2
    const scale = size / 130

    // Background
    ctx.clearRect(0, 0, size, size)
    ctx.fillStyle = '#526b54'
    ctx.fillRect(0, 0, size, size)

    // Campus paths
    ctx.fillStyle = '#999999'

    ctx.fillRect(center - 2.5 * scale, center - 35 * scale, 5 * scale, 35 * scale)
    ctx.fillRect(center - 15 * scale, center + 5 * scale, 18 * scale, 3 * scale)

    // Buildings
    ctx.fillStyle = '#d5d0c4'
    ctx.fillRect(
      center - 6 * scale,
      center - 15 * scale,
      12 * scale,
      6 * scale
    )

    ctx.fillStyle = '#b9c2c5'
    ctx.fillRect(
      center - 15.5 * scale,
      center - 9 * scale,
      7 * scale,
      8 * scale
    )

    ctx.fillStyle = '#c8c1b4'
    ctx.fillRect(
      center + 9 * scale,
      center - 11.5 * scale,
      8 * scale,
      7 * scale
    )

    // Player position
    const playerX = center + this.camera.position.x * scale
    const playerY = center + this.camera.position.z * scale

    ctx.fillStyle = '#35c9c3'
    ctx.beginPath()
    ctx.arc(playerX, playerY, 5, 0, Math.PI * 2)
    ctx.fill()
  }

  private animate = () => {
    this.animationFrameId = requestAnimationFrame(this.animate)

    const delta = Math.min(this.clock.getDelta(), 0.05)

    this.updateMovement(delta)

    this.updateMinimap()
    this.renderer.render(this.scene, this.camera)
  }

  private handleResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()

    this.renderer.setSize(
      window.innerWidth,
      window.innerHeight
    )
  }

  dispose() {
    cancelAnimationFrame(this.animationFrameId)

    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)

    document.removeEventListener('mousemove', this.handleMouseMove)

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock()
    }

    this.renderer.dispose()
  }
}