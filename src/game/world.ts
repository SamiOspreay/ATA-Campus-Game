import * as THREE from 'three'

type CampusNpc = {
  group: THREE.Group
  torso: THREE.Mesh
  limbs: THREE.Mesh[]
  name: string
  dialogue: string
  start: THREE.Vector3
  end: THREE.Vector3
  phase: number
  pace: number
}

type CampusCollectible = {
  title: string
  group: THREE.Group
  gem: THREE.Mesh
  phase: number
  collected: boolean
}

export class GameWorld {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer

  private infoElement: HTMLDivElement | null = null
  private canInteract = false
  private isInfoOpen = false
  private interactionTarget: 'main' | 'secondary' | 'library' | 'npc' | null = null
  private nearbyNpc: CampusNpc | null = null
  private locationElement: HTMLDivElement | null = null
  private timeElement: HTMLDivElement | null = null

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
  private taskPanelElement: HTMLDivElement | null = null
  private taskToastTimeout = 0
  private pauseOverlay: HTMLDivElement | null = null
  private isPaused = false
  private controlsElement: HTMLDivElement | null = null
  private sunlight: THREE.DirectionalLight | null = null
  private skyLight: THREE.HemisphereLight | null = null
  private nightLights: THREE.PointLight[] = []
  private dayPhase = 0.25
  private readonly dayCycleSeconds = 240
  private readonly sunsetSunColor = new THREE.Color(0xe58c63)
  private readonly middaySunColor = new THREE.Color(0xffedcf)
  private readonly nightSkyColor = new THREE.Color(0x263e58)
  private readonly daySkyColor = new THREE.Color(0xe4f2ff)
  private readonly nightGroundColor = new THREE.Color(0x101b22)
  private readonly dayGroundColor = new THREE.Color(0x53634a)
  private readonly nightBackgroundColor = new THREE.Color(0x172b3b)
  private readonly dayBackgroundColor = new THREE.Color(0x9bb9c9)
  private readonly currentSkyColor = new THREE.Color()
  private guidedTourStage: 'notStarted' | 'library' | 'courtyard' | 'keepsakes' | 'returnToMina' | 'complete' = 'notStarted'
  private explorationTasks = [
    { id: 'classroom', label: 'Visit the main classroom', complete: false },
    { id: 'reception', label: 'Find the north wing reception', complete: false },
    { id: 'library', label: 'Explore the campus library', complete: false },
    { id: 'courtyard', label: 'Reach the north courtyard', complete: false },
    { id: 'keepsakes', label: 'Find all 3 hidden ATA keepsakes', complete: false }
  ]
  private campusNpcs: CampusNpc[] = []
  private collectibles: CampusCollectible[] = []
  private collectiblesFound = 0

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
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    container.appendChild(this.renderer.domElement)

    // Initialize world
    this.createLighting()
    this.createGround()
    this.createBuildings()
    this.createBuildingDetails()
    this.createMainBuildingInterior()
    this.createNorthWingInterior()
    this.createLibraryInterior()
    this.createTrees()
    this.createCampusProps()
    this.createCourtyard()
    this.createCampusNpcs()
    this.createHiddenKeepsakes()
    this.createInfoPanel()
    this.createStaminaBar()
    this.createMinimap()
    this.createControlsOverlay()
    this.createLocationDisplay()
    this.createTimeDisplay()
    this.createTaskPanel()
    this.createPauseOverlay()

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

    this.renderer.domElement.addEventListener('click', this.handleCanvasClick)

    document.addEventListener('mousemove', this.handleMouseMove)
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'Escape') {
      event.preventDefault()
      if (this.isPaused) this.resumeGame()
      else this.pauseGame()
      return
    }
    if (this.isPaused) return

    this.keys[event.code] = true

    if (event.code === 'KeyE' && this.canInteract) {
      if (this.nearbyNpc?.name === 'Mina') this.advanceGuidedTour()
      this.isInfoOpen = !this.isInfoOpen
    }
  }

  private handleCanvasClick = () => {
    if (!this.isPaused) this.renderer.domElement.requestPointerLock()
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

    const hasMovement = direction.lengthSq() > 0
    this.isRunning =
      hasMovement &&
      (this.keys['ShiftLeft'] || this.keys['ShiftRight']) &&
      this.stamina > 0

    if (this.isRunning) {
      this.stamina = Math.max(0, this.stamina - this.staminaDrain * delta)
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + this.staminaRecovery * delta)
    }

    const percentage = (this.stamina / this.maxStamina) * 100
    const staminaFill = this.staminaElement?.querySelector<HTMLDivElement>('#stamina-fill')
    if (staminaFill) {
      staminaFill.style.width = `${percentage}%`
      staminaFill.style.background = percentage > 50
        ? '#35c9c3'
        : percentage > 20 ? '#f0b44d' : '#e05252'
    }

    if (hasMovement) {
      const speed = this.isRunning ? this.runSpeed : this.moveSpeed
      direction.normalize().multiplyScalar(speed * delta)
      const nextX = this.camera.position.x + direction.x
      if (this.isPositionBlocked(nextX, this.camera.position.z) === false) {
        this.camera.position.x = nextX
      }
      const nextZ = this.camera.position.z + direction.z
      if (this.isPositionBlocked(this.camera.position.x, nextZ) === false) {
        this.camera.position.z = nextZ
      }
    }

    this.camera.position.y = 2
    if (this.locationElement) {
      const x = this.camera.position.x
      const z = this.camera.position.z

      let location = 'MAIN CAMPUS'

      if (Math.abs(x - 13) < 3.4 && z < -4.9 && z > -11.1) {
        location = 'ATA CAMPUS LIBRARY'
      } else if (Math.abs(x) < 5.3 && z < -9.35 && z > -14.7) {
        location = 'MAIN BUILDING · ENTRY HALL'
      } else if (Math.abs(x + 12) < 2.9 && z < -1.25 && z > -8.7) {
        location = 'NORTH WING · ENTRY HALL'
      } else if (Math.hypot(x, z - 38) < 11) {
        location = 'NORTH COURTYARD'
      } else if (Math.hypot(x, z + 12) < 12) {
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

    const distanceToMain = Math.sqrt(
      Math.pow(this.camera.position.x, 2) +
      Math.pow(this.camera.position.z + 12, 2)
    )

    const distanceToSecondary = Math.sqrt(
      Math.pow(this.camera.position.x + 12, 2) +
      Math.pow(this.camera.position.z + 5, 2)
    )
    const distanceToLibrary = Math.hypot(
      this.camera.position.x - 13,
      this.camera.position.z + 8
    )

    if (distanceToMain < 8) {
      this.interactionTarget = 'main'
    } else if (distanceToSecondary < 8) {
      this.interactionTarget = 'secondary'
    } else if (distanceToLibrary < 8) {
      this.interactionTarget = 'library'
    } else {
      this.interactionTarget = null
    }

    this.nearbyNpc = null
    let nearestNpcDistance = 3.2
    for (const npc of this.campusNpcs) {
      const distance = Math.hypot(
        this.camera.position.x - npc.group.position.x,
        this.camera.position.z - npc.group.position.z
      )
      if (distance < nearestNpcDistance) {
        nearestNpcDistance = distance
        this.nearbyNpc = npc
      }
    }
    if (this.nearbyNpc) this.interactionTarget = 'npc'

    this.canInteract = this.interactionTarget !== null

    if (this.infoElement) {
      if (this.canInteract && !this.isInfoOpen) {
        this.infoElement.innerHTML = `
          <strong><kbd>E</kbd> TO INTERACT</strong>
          <p>${this.interactionTarget === 'npc' && this.nearbyNpc
            ? `Say hello to ${this.nearbyNpc.name}.`
            : 'Discover this campus location.'}</p>
        `
        this.infoElement.style.display = 'block'
      } else if (this.isInfoOpen && this.interactionTarget === 'npc' && this.nearbyNpc) {
        this.infoElement.innerHTML = `
          <strong>${this.nearbyNpc.name}</strong>
          <p>${this.nearbyNpc.name === 'Mina' ? this.getMinaDialogue() : this.nearbyNpc.dialogue}</p>
          <p>Press E to close.</p>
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
      } else if (this.isInfoOpen && this.interactionTarget === 'library') {
        this.infoElement.innerHTML = `
          <strong>ATA CAMPUS LIBRARY</strong>
          <p>A quiet place to read, study, and find the campus journal.</p>
          <p>Press E to close.</p>
        `
        this.infoElement.style.display = 'block'
      } else {
        this.isInfoOpen = false
        this.infoElement.style.display = 'none'
      }
    }

    this.updateExplorationTasks()
  }

  private isPositionBlocked(x: number, z: number) {
    if (Math.abs(x) >= this.worldLimit || Math.abs(z) >= this.worldLimit) return true
    const playerBox = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(x, 1, z),
      new THREE.Vector3(0.8, 2, 0.8)
    )
    return this.obstacles.some(obstacle => playerBox.intersectsBox(obstacle))
  }

  private pauseGame() {
    this.isPaused = true
    this.keys = {}
    if (this.pauseOverlay) this.pauseOverlay.style.display = 'grid'
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock()
  }

  private resumeGame() {
    this.isPaused = false
    if (this.pauseOverlay) this.pauseOverlay.style.display = 'none'
    this.renderer.domElement.requestPointerLock()
  }

  private updateExplorationTasks() {
    const x = this.camera.position.x
    const z = this.camera.position.z
    const classroomReached = Math.abs(x) < 2.2 && z > -13.1 && z < -10.15
    const receptionReached = Math.abs(x + 12) < 1.5 && z > -6.9 && z < -5.7
    const libraryReached = Math.abs(x - 13) < 3.4 && z < -4.9 && z > -11.1
    const courtyardReached = Math.hypot(x, z - 38) < 9

    for (const keepsake of this.collectibles) {
      if (keepsake.collected) continue
      const distance = Math.hypot(
        x - keepsake.group.position.x,
        z - keepsake.group.position.z
      )
      if (distance < 1.65) {
        keepsake.collected = true
        this.collectiblesFound++
        this.scene.remove(keepsake.group)
        this.showTaskToast(`${keepsake.title} · ${this.collectiblesFound}/${this.collectibles.length}`, 'KEEPSAKE FOUND')
      }
    }

    const previousTourStage = this.guidedTourStage
    if (this.guidedTourStage === 'library' && libraryReached) {
      this.guidedTourStage = 'courtyard'
    } else if (this.guidedTourStage === 'courtyard' && courtyardReached) {
      this.guidedTourStage = 'keepsakes'
    } else if (this.guidedTourStage === 'keepsakes' && this.collectiblesFound === this.collectibles.length) {
      this.guidedTourStage = 'returnToMina'
    }
    if (previousTourStage !== this.guidedTourStage) {
      this.showTaskToast(this.getGuidedTourObjective(), 'GUIDED TOUR')
      this.renderTasks()
    }

    for (const task of this.explorationTasks) {
      const reached = task.id === 'classroom'
        ? classroomReached
        : task.id === 'reception'
          ? receptionReached
            : task.id === 'library'
              ? libraryReached
              : task.id === 'courtyard'
                ? courtyardReached
                : this.collectiblesFound === this.collectibles.length
      if (reached && !task.complete) {
        task.complete = true
        this.showTaskToast(task.label)
        this.renderTasks()
      }
    }
  }

  private renderTasks() {
    if (!this.taskPanelElement) return
    this.taskPanelElement.innerHTML = `
      <div class="mission-card">
        <span>GUIDED CAMPUS TOUR</span>
        <p>${this.getGuidedTourObjective()}</p>
      </div>
      <div class="task-panel-heading">
        <span class="task-eyebrow">CAMPUS JOURNAL</span>
        <span class="task-progress">${this.explorationTasks.filter(task => task.complete).length}/${this.explorationTasks.length}</span>
      </div>
      <h2>Explore the campus</h2>
      <ul>
        ${this.explorationTasks.map(task => `
          <li class="${task.complete ? 'is-complete' : ''}">
            <span class="task-check" aria-hidden="true">${task.complete ? '✓' : ''}</span>
            <span>${task.label}${task.id === 'keepsakes' ? ` (${this.collectiblesFound}/${this.collectibles.length})` : ''}</span>
          </li>
        `).join('')}
      </ul>
    `
  }

  private getGuidedTourObjective() {
    switch (this.guidedTourStage) {
      case 'notStarted': return 'Meet Mina on the campus path to begin.'
      case 'library': return 'Visit the campus library.'
      case 'courtyard': return 'Continue on to the north courtyard.'
      case 'keepsakes': return 'Find all three hidden ATA keepsakes.'
      case 'returnToMina': return 'Return to Mina and press E to finish the tour.'
      case 'complete': return 'Tour complete. Thanks for exploring ATA!'
    }
  }

  private getMinaDialogue() {
    switch (this.guidedTourStage) {
      case 'notStarted': return 'Hi! I’m Mina. Press E again and I’ll show you a few favorite campus spots.'
      case 'library': return 'First stop: the campus library. It is just east of the main path.'
      case 'courtyard': return 'Nice work. Continue north to the courtyard fountain.'
      case 'keepsakes': return 'There are three ATA keepsakes hidden around campus. See if you can find them all.'
      case 'returnToMina': return 'You found them! Come back and press E to wrap up our tour.'
      case 'complete': return 'Thanks for taking the tour. Enjoy exploring the campus!'
    }
  }

  private advanceGuidedTour() {
    if (this.guidedTourStage === 'notStarted') {
      this.guidedTourStage = 'library'
      this.showTaskToast('Mina started your guided tour', 'TOUR STARTED')
      this.renderTasks()
    } else if (this.guidedTourStage === 'returnToMina') {
      this.guidedTourStage = 'complete'
      this.showTaskToast('You completed Mina’s campus tour', 'TOUR COMPLETE')
      this.renderTasks()
    }
  }

  private showTaskToast(label: string, heading = 'OBJECTIVE COMPLETE') {
    let toast = document.querySelector<HTMLDivElement>('#task-toast')
    if (!toast) {
      toast = document.createElement('div')
      toast.id = 'task-toast'
      toast.setAttribute('role', 'status')
      toast.setAttribute('aria-live', 'polite')
      document.body.appendChild(toast)
    }
    toast.innerHTML = `<span>${heading}</span><strong>${label}</strong>`
    toast.classList.remove('task-toast-visible')
    requestAnimationFrame(() => toast?.classList.add('task-toast-visible'))
    window.clearTimeout(this.taskToastTimeout)
    this.taskToastTimeout = window.setTimeout(() => toast?.classList.remove('task-toast-visible'), 2800)
  }

  
  private createLighting() {
    const ambientLight = new THREE.HemisphereLight(0xe4f2ff, 0x53634a, 1.45)
    this.skyLight = ambientLight
    this.scene.add(ambientLight)

    const sunlight = new THREE.DirectionalLight(0xffedcf, 2.2)
    this.sunlight = sunlight
    sunlight.position.set(-18, 30, 14)
    sunlight.castShadow = true
    sunlight.shadow.mapSize.set(2048, 2048)
    sunlight.shadow.camera.left = -45
    sunlight.shadow.camera.right = 45
    sunlight.shadow.camera.top = 45
    sunlight.shadow.camera.bottom = -45
    sunlight.shadow.bias = -0.0002

    this.scene.add(sunlight)
  }

  private updateAtmosphere(delta: number) {
    this.dayPhase = (this.dayPhase + delta / this.dayCycleSeconds) % 1
    const angle = this.dayPhase * Math.PI * 2
    const sunHeight = Math.sin(angle)
    const daylight = THREE.MathUtils.clamp(sunHeight * 1.35 + 0.12, 0, 1)
    const nightAmount = 1 - daylight

    if (this.sunlight) {
      this.sunlight.position.set(Math.cos(angle) * 32, 4 + Math.max(0, sunHeight) * 30, Math.sin(angle) * 32)
      this.sunlight.intensity = 0.08 + daylight * 2.15
      this.sunlight.color.copy(this.sunsetSunColor).lerp(this.middaySunColor, daylight)
    }
    if (this.skyLight) {
      this.skyLight.intensity = 0.35 + daylight * 1.1
      this.skyLight.color.copy(this.nightSkyColor).lerp(this.daySkyColor, daylight)
      this.skyLight.groundColor.copy(this.nightGroundColor).lerp(this.dayGroundColor, daylight)
    }

    this.currentSkyColor.copy(this.nightBackgroundColor).lerp(this.dayBackgroundColor, daylight)
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.currentSkyColor)
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.copy(this.currentSkyColor)
    this.renderer.toneMappingExposure = 0.72 + daylight * 0.36
    for (const light of this.nightLights) light.intensity = 0.08 + nightAmount * 3.2

    if (this.timeElement) {
      const minutes = Math.floor((360 + this.dayPhase * 1440) % 1440)
      const hours = Math.floor(minutes / 60).toString().padStart(2, '0')
      const minutePart = (minutes % 60).toString().padStart(2, '0')
      const period = daylight > 0.62 ? 'DAY' : daylight > 0.12 ? 'DUSK' : 'NIGHT'
      this.timeElement.textContent = `${hours}:${minutePart} · ${period}`
    }
  }

  private createGround() {
    // Generate a subtle grass texture locally so the scene does not depend on
    // downloaded image assets.
    const textureCanvas = document.createElement('canvas')
    textureCanvas.width = 256
    textureCanvas.height = 256
    const textureContext = textureCanvas.getContext('2d')!
    textureContext.fillStyle = '#60765d'
    textureContext.fillRect(0, 0, 256, 256)
    let seed = 9137
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    for (let i = 0; i < 2600; i++) {
      const shade = random() > 0.5 ? 1 : -1
      textureContext.fillStyle = shade > 0
        ? 'rgba(177, 194, 139, 0.13)'
        : 'rgba(27, 55, 39, 0.14)'
      textureContext.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1)
    }
    const grassTexture = new THREE.CanvasTexture(textureCanvas)
    grassTexture.wrapS = THREE.RepeatWrapping
    grassTexture.wrapT = THREE.RepeatWrapping
    grassTexture.repeat.set(18, 18)
    grassTexture.colorSpace = THREE.SRGBColorSpace
    grassTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())

    const geometry = new THREE.PlaneGeometry(150, 150)

    const material = new THREE.MeshStandardMaterial({
      map: grassTexture,
      color: 0xffffff,
      roughness: 1
    })

    const ground = new THREE.Mesh(geometry, material)

    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true

    this.scene.add(ground)

    const pathMaterial = new THREE.MeshStandardMaterial({
      color: 0xaaa99f,
      roughness: 0.92
    })
    const edgingMaterial = new THREE.MeshStandardMaterial({
      color: 0xd1cbbb,
      roughness: 0.85
    })

    // Walking paths have a low stone curb and a warmer, less uniform surface.
    const createPath = (
      x: number,
      z: number,
      width: number,
      length: number
    ) => {
      const path = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length),
        pathMaterial
      )

      path.rotation.x = -Math.PI / 2
      path.position.set(x, 0.03, z)
      path.receiveShadow = true

      this.scene.add(path)

      const curbWidth = 0.16
      const curbHeight = 0.12
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(width > length ? width : curbWidth, curbHeight, width > length ? curbWidth : length),
          edgingMaterial
        )
        curb.position.set(
          x + (width > length ? 0 : side * (width / 2 + curbWidth / 2)),
          curbHeight / 2,
          z + (width > length ? side * (length / 2 + curbWidth / 2) : 0)
        )
        curb.receiveShadow = true
        this.scene.add(curb)
      }
    }

    // Main campus paths
    createPath(0, 5, 5, 35)
    createPath(0, 29, 4.2, 20)
    createPath(8, -6, 16, 3.8)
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

  private createEnterableBuilding(
    x: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: number,
    entranceWidth = 2.6
  ) {
    const wallMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.88 })
    const interiorMaterial = new THREE.MeshStandardMaterial({ color: 0xd7d5ca, roughness: 0.95 })
    const halfWidth = width / 2
    const halfDepth = depth / 2
    const frontZ = z + halfDepth

    const addWall = (wallWidth: number, wallHeight: number, wallDepth: number, px: number, py: number, pz: number) => {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(wallWidth, wallHeight, wallDepth),
        wallMaterial
      )
      wall.position.set(px, py, pz)
      wall.castShadow = true
      wall.receiveShadow = true
      this.scene.add(wall)
      this.obstacles.push(new THREE.Box3().setFromObject(wall))
    }

    // Leave a centered gap in the front wall for a walkable entrance.
    const sideSpan = (width - entranceWidth) / 2
    addWall(sideSpan, height, 0.28, x - (entranceWidth + sideSpan) / 2, height / 2, frontZ)
    addWall(sideSpan, height, 0.28, x + (entranceWidth + sideSpan) / 2, height / 2, frontZ)
    addWall(width, height, 0.28, x, height / 2, z - halfDepth)
    addWall(0.28, height, depth, x - halfWidth, height / 2, z)
    addWall(0.28, height, depth, x + halfWidth, height / 2, z)

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.4, 0.12, depth - 0.4),
      interiorMaterial
    )
    floor.position.set(x, 0.02, z)
    floor.receiveShadow = true
    this.scene.add(floor)

    // A restrained entry hall establishes the route through the building;
    // detailed rooms and furnishings are reserved for later stages.
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(1.7, width - 1), 0.035, depth - 1.2),
      new THREE.MeshStandardMaterial({ color: 0x547b79, roughness: 0.92 })
    )
    runner.position.set(x, 0.1, z)
    runner.receiveShadow = true
    this.scene.add(runner)

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.3, 0.2, depth - 0.3),
      new THREE.MeshStandardMaterial({ color: 0xe7e4d8, roughness: 0.9 })
    )
    ceiling.position.set(x, height - 0.12, z)
    this.scene.add(ceiling)

    const light = new THREE.PointLight(0xffe6bd, 18, Math.max(width, depth) * 1.7, 2)
    light.position.set(x, height - 0.55, z)
    this.scene.add(light)
    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.08, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xe8c987, emissive: 0xffd791, emissiveIntensity: 0.45 })
    )
    fixture.position.set(x, height - 0.28, z)
    this.scene.add(fixture)

    // Side piers and a header make the entrance easy to read from outside.
    const pierMaterial = new THREE.MeshStandardMaterial({ color: 0xe3dfd2, roughness: 0.84 })
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.15, 0.34), pierMaterial)
      pier.position.set(x + side * (entranceWidth / 2 + 0.11), 1.575, frontZ + 0.01)
      pier.castShadow = true
      this.scene.add(pier)
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(entranceWidth + 0.44, 0.24, 0.34), pierMaterial)
    header.position.set(x, 3.16, frontZ + 0.01)
    this.scene.add(header)
  }

    

  private createBuildings() {
    this.createEnterableBuilding(0, -12, 12, 8, 6, 0xd5d0c4)
    this.createEnterableBuilding(-12, -5, 7, 6, 8, 0xb9c2c5, 2.4)
    this.createEnterableBuilding(13, -8, 8, 10, 7, 0xc8c1b4, 2.6)
  }

  private createMainBuildingInterior() {
    const deskMaterial = new THREE.MeshStandardMaterial({ color: 0x806044, roughness: 0.72 })
    const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x4b3930, roughness: 0.68 })
    const chairMaterial = new THREE.MeshStandardMaterial({ color: 0x315e61, roughness: 0.8 })
    const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x203b3d, roughness: 0.7 })
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xd0c7b5, roughness: 0.85 })

    const addSolid = (size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
      const object = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
      object.position.set(...position)
      object.castShadow = true
      object.receiveShadow = true
      this.scene.add(object)
      this.obstacles.push(new THREE.Box3().setFromObject(object))
      return object
    }

    // Classroom desks sit on both sides of the entry route, leaving a clear
    // central aisle for walking through the building.
    for (const x of [-3.65, 3.65]) {
      for (const z of [-11.15, -13.2]) {
        addSolid([1.62, 0.14, 0.82], [x, 0.86, z], deskMaterial)
        for (const legX of [-0.67, 0.67]) {
          for (const legZ of [-0.29, 0.29]) {
            addSolid([0.09, 0.78, 0.09], [x + legX, 0.43, z + legZ], edgeMaterial)
          }
        }

        const chairZ = z + 0.9
        addSolid([0.66, 0.12, 0.62], [x, 0.48, chairZ], chairMaterial)
        addSolid([0.66, 0.62, 0.1], [x, 0.83, chairZ + 0.26], chairMaterial)
        for (const legX of [-0.24, 0.24]) {
          for (const legZ of [-0.2, 0.2]) {
            addSolid([0.06, 0.46, 0.06], [x + legX, 0.23, chairZ + legZ], edgeMaterial)
          }
        }
      }
    }

    // Instructor station and a large teaching board anchor the back wall.
    addSolid([1.8, 0.95, 0.72], [0, 0.48, -14.05], deskMaterial)
    addSolid([4.3, 1.65, 0.12], [0, 2.8, -14.78], boardMaterial)
    addSolid([4.5, 0.12, 0.16], [0, 1.92, -14.7], trimMaterial)
    addSolid([4.5, 0.12, 0.16], [0, 3.68, -14.7], trimMaterial)

    // Bulletin boards and slim wall trims add classroom detail without
    // narrowing the player path.
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 2.5), boardMaterial)
      board.position.set(side * 5.72, 2.8, -12)
      board.castShadow = true
      this.scene.add(board)

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 5.2), trimMaterial)
      trim.position.set(side * 5.72, 1.25, -12)
      this.scene.add(trim)
    }

    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0eee4, roughness: 0.65 })
    )
    clockFace.rotation.x = Math.PI / 2
    clockFace.position.set(0, 4.1, -14.72)
    this.scene.add(clockFace)
    const clockHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.22, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x26373a })
    )
    clockHand.position.set(0, 4.1, -14.65)
    this.scene.add(clockHand)

    const panelMaterial = new THREE.MeshStandardMaterial({ color: 0xc8bfae, roughness: 0.9 })
    for (const x of [-4.6, -2.35, 2.35, 4.6]) {
      const ceilingPanel = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.65), panelMaterial)
      ceilingPanel.position.set(x, 7.72, -12)
      this.scene.add(ceilingPanel)
      const light = new THREE.PointLight(0xffe6c6, 5, 4, 2)
      light.position.set(x, 7.2, -12)
      this.scene.add(light)
    }
  }

  private createNorthWingInterior() {
    const deskMaterial = new THREE.MeshStandardMaterial({ color: 0x59483c, roughness: 0.72 })
    const tealMaterial = new THREE.MeshStandardMaterial({ color: 0x386f70, roughness: 0.82 })
    const upholsteryMaterial = new THREE.MeshStandardMaterial({ color: 0x547b79, roughness: 0.88 })
    const wallPanelMaterial = new THREE.MeshStandardMaterial({ color: 0xeee9dc, roughness: 0.9 })

    const addSolid = (size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
      const object = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
      object.position.set(...position)
      object.castShadow = true
      object.receiveShadow = true
      this.scene.add(object)
      this.obstacles.push(new THREE.Box3().setFromObject(object))
      return object
    }

    // Compact reception desk near the back wall, with a clear approach from
    // the entrance and room to pass around either side.
    addSolid([2.35, 0.92, 0.78], [-12, 0.5, -7.55], deskMaterial)
    addSolid([2.55, 0.13, 0.9], [-12, 1.02, -7.55], tealMaterial)
    addSolid([1.25, 0.52, 0.09], [-12, 1.42, -7.1], wallPanelMaterial)
    addSolid([0.72, 0.42, 0.06], [-12, 1.7, -7.05], tealMaterial)

    // Waiting seats line the side walls and leave a broad route down the room.
    for (const side of [-1, 1]) {
      const x = -12 + side * 2.25
      addSolid([1.65, 0.2, 0.7], [x, 0.52, -4.2], upholsteryMaterial)
      addSolid([1.65, 0.72, 0.16], [x, 0.9, -4.48], upholsteryMaterial)
      for (const legX of [-0.62, 0.62]) {
        addSolid([0.08, 0.42, 0.08], [x + legX, 0.22, -4.2], deskMaterial)
      }

      const sideBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 1.25, 1.7),
        side === -1 ? tealMaterial : wallPanelMaterial
      )
      sideBoard.position.set(-12 + side * 3.32, 2.8, -6.2)
      this.scene.add(sideBoard)
    }

    // A low planter softens the room and helps it read as a shared campus
    // reception area rather than another classroom.
    addSolid([1.25, 0.34, 0.72], [-14.45, 0.24, -2.45], deskMaterial)
    for (const [offsetX, offsetZ] of [[-0.35, 0], [0, 0.12], [0.35, -0.08]]) {
      const plant = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x668453, roughness: 1 })
      )
      plant.position.set(-14.45 + offsetX, 0.72, -2.45 + offsetZ)
      plant.castShadow = true
      this.scene.add(plant)
    }

    // Warm ceiling lights and a simple campus map panel finish the room.
    const mapPanel = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.35, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xbed0c4, roughness: 0.86 })
    )
    mapPanel.position.set(-12, 3.1, -8.78)
    this.scene.add(mapPanel)
    for (const x of [-13.7, -10.3]) {
      const fixture = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.08, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xe7d5ab, emissive: 0xffd791, emissiveIntensity: 0.38 })
      )
      fixture.position.set(x, 5.65, -5)
      this.scene.add(fixture)
      const light = new THREE.PointLight(0xffe8c9, 6, 5.5, 2)
      light.position.set(x, 5.35, -5)
      this.scene.add(light)
    }
  }

  private createLibraryInterior() {
    const shelfMaterial = new THREE.MeshStandardMaterial({ color: 0x604733, roughness: 0.78 })
    const shelfEdgeMaterial = new THREE.MeshStandardMaterial({ color: 0x382a23, roughness: 0.72 })
    const bookColors = [0x476d70, 0x8c5a48, 0x566981, 0x97783f, 0x466653]

    for (const side of [-1, 1]) {
      const shelfX = 13 + side * 3.1
      const bookcase = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 2.55, 4.65),
        shelfMaterial
      )
      bookcase.position.set(shelfX, 1.3, -8)
      bookcase.castShadow = true
      bookcase.receiveShadow = true
      this.scene.add(bookcase)
      this.obstacles.push(new THREE.Box3().setFromObject(bookcase))

      for (const y of [0.48, 1.18, 1.88, 2.56]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 4.72), shelfEdgeMaterial)
        shelf.position.set(shelfX, y, -8)
        shelf.castShadow = true
        this.scene.add(shelf)
      }

      for (let row = 0; row < 3; row++) {
        for (let book = 0; book < 8; book++) {
          const color = bookColors[(book + row + (side === 1 ? 2 : 0)) % bookColors.length]
          const bookMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.42 + (book % 3) * 0.06, 0.27),
            new THREE.MeshStandardMaterial({ color, roughness: 0.86 })
          )
          const inwardOffset = -side * 0.37
          bookMesh.position.set(shelfX + inwardOffset, 0.78 + row * 0.7, -9.75 + book * 0.5)
          bookMesh.castShadow = true
          this.scene.add(bookMesh)
        }
      }
    }

    const tableMaterial = new THREE.MeshStandardMaterial({ color: 0x856548, roughness: 0.75 })
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.05), tableMaterial)
    table.position.set(13, 0.85, -8.1)
    table.castShadow = true
    this.scene.add(table)
    this.obstacles.push(new THREE.Box3().setFromObject(table))
    for (const x of [12.1, 13.9]) {
      for (const z of [-8.45, -7.75]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.8, 0.09),
          new THREE.MeshStandardMaterial({ color: 0x47372c })
        )
        leg.position.set(x, 0.42, z)
        this.scene.add(leg)
      }
    }

    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.08, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x568b87, roughness: 0.84 })
    )
    book.position.set(13, 0.97, -8.1)
    this.scene.add(book)

    for (const x of [11, 15]) {
      const light = new THREE.PointLight(0xffe6c6, 6, 5, 2)
      light.position.set(x, 8.7, -8)
      this.scene.add(light)
      const fixture = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.08, 0.3),
        new THREE.MeshStandardMaterial({ color: 0xe7d5ab, emissive: 0xffd791, emissiveIntensity: 0.4 })
      )
      fixture.position.set(x, 9.65, -8)
      this.scene.add(fixture)
    }
  }

  private createBuildingDetails() {
    // Main building windows
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x75b9d1,
      metalness: 0.3,
      roughness: 0.2
    })

    // The main door is shown swung open so its clear opening matches the
    // collision gap in the facade.
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.5, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x493326, roughness: 0.72 })
    )
    door.position.set(1.18, 1.25, -9.55)
    door.rotation.y = Math.PI / 2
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

    // Give each campus block a readable base, roofline, and repeated facade
    // rhythm while keeping the existing building layout intact.
    const buildings = [
      { x: -12, z: -5, width: 7, height: 6, depth: 8, color: 0x8c9a9d },
      { x: 13, z: -8, width: 8, height: 10, depth: 7, color: 0xa39b8d }
    ]
    for (const building of buildings) {
      const frontZ = building.z + building.depth / 2 + 0.06
      const trim = new THREE.MeshStandardMaterial({ color: building.color, roughness: 0.82 })
      const sill = new THREE.MeshStandardMaterial({ color: 0xe0ded4, roughness: 0.78 })
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(building.width + 0.18, 0.28, building.depth + 0.18), trim
      )
      base.position.set(building.x, 0.2, building.z)
      base.castShadow = true
      this.scene.add(base)

      const roofline = new THREE.Mesh(
        new THREE.BoxGeometry(building.width + 0.4, 0.24, building.depth + 0.4), sill
      )
      roofline.position.set(building.x, building.height + 0.12, building.z)
      roofline.castShadow = true
      this.scene.add(roofline)

      const columns = building.width === 7 ? [-2, 0, 2] : [-2.7, 0, 2.7]
      const rows = building.height === 6 ? [2, 4.5] : [2, 5, 8]
      for (const column of columns) {
        for (const row of rows) {
          if ((building.width === 7 || building.width === 8) && column === 0 && row === 2) continue
          const windowMesh = new THREE.Mesh(
            new THREE.BoxGeometry(1.05, 1.35, 0.12), windowMaterial
          )
          windowMesh.position.set(building.x + column, row, frontZ)
          windowMesh.castShadow = true
          this.scene.add(windowMesh)

          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 1.5, 0.08),
            new THREE.MeshStandardMaterial({ color: 0xd5d4cb, roughness: 0.8 })
          )
          frame.position.set(building.x + column, row, frontZ - 0.07)
          this.scene.add(frame)
          // Re-add glazing in front of the shallow frame.
          windowMesh.position.z = frontZ + 0.02
        }
      }

      if (building.width === 7 || building.width === 8) {
        const doorLeaf = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 2.45, 0.12),
          new THREE.MeshStandardMaterial({ color: 0x334a4b, metalness: 0.18, roughness: 0.58 })
        )
        doorLeaf.position.set(building.x + 1.18, 1.23, frontZ - 0.61)
        doorLeaf.rotation.y = Math.PI / 2
        this.scene.add(doorLeaf)
        for (const side of [-1, 1]) {
          const pier = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 2.95, 0.28),
            new THREE.MeshStandardMaterial({ color: 0xe0ded4, roughness: 0.82 })
          )
          pier.position.set(building.x + side * 1.3, 1.475, frontZ)
          this.scene.add(pier)
        }
      }
    }

    // Stone surround makes the main entrance read clearly from the path.
    const entranceTrim = new THREE.MeshStandardMaterial({ color: 0xeee9dc, roughness: 0.82 })
    for (const x of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.1, 0.3), entranceTrim)
      pier.position.set(x, 1.55, -8.86)
      this.scene.add(pier)
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.24, 0.3), entranceTrim)
    lintel.position.set(0, 2.9, -8.86)
    this.scene.add(lintel)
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

    const foliageMaterial = new THREE.MeshStandardMaterial({
      color: 0x356b43,
      roughness: 0.92
    })
    for (const [offsetX, offsetY, offsetZ, scale] of [
      [-0.48, 2.45, 0.08, 0.9],
      [0.42, 2.55, -0.12, 1],
      [0, 3.12, 0, 0.92]
    ]) {
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15 * scale, 1),
        foliageMaterial
      )
      crown.position.set(x + offsetX, offsetY, z + offsetZ)
      crown.castShadow = true
      crown.receiveShadow = true
      this.scene.add(crown)
    }

    const treeBox = new THREE.Box3(
    new THREE.Vector3(x - 0.8, 0, z - 0.8),
    new THREE.Vector3(x + 0.8, 4, z + 0.8)
)

this.obstacles.push(treeBox)
  }

  private createTrees() {
    for (const [x, z] of [
      [-5, 3], [5, 4], [-17, -10], [18, 5],
      [-13, 9], [14, 14], [-21, 3], [22, -18], [8, 24]
    ]) this.createTree(x, z)

    // Small planted beds break up the open lawn around the main paths.
    const bedMaterial = new THREE.MeshStandardMaterial({ color: 0x465b42, roughness: 1 })
    const mulchMaterial = new THREE.MeshStandardMaterial({ color: 0x69543e, roughness: 1 })
    for (const [x, z] of [[-11, 14], [11, 14], [-19, -1], [20, 10]]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(5, 0.24, 2.2), bedMaterial)
      bed.position.set(x, 0.12, z)
      bed.receiveShadow = true
      this.scene.add(bed)
      const mulch = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.08, 1.85), mulchMaterial)
      mulch.position.set(x, 0.28, z)
      this.scene.add(mulch)
      for (let i = 0; i < 5; i++) {
        const shrub = new THREE.Mesh(
          new THREE.SphereGeometry(0.42 + (i % 2) * 0.08, 10, 8),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x527a4c : 0x688750, roughness: 1 })
        )
        shrub.position.set(x - 1.7 + i * 0.85, 0.65, z + (i % 2 ? 0.25 : -0.2))
        shrub.castShadow = true
        this.scene.add(shrub)
      }
    }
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
      lamp.castShadow = true

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.3),
        lightMaterial
      )

      bulb.position.set(5, 5.1, i * 10)

      this.scene.add(lamp, bulb)

      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.35, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x29383a, metalness: 0.55, roughness: 0.38 })
      )
      lantern.position.set(5, 5.05, i * 10)
      this.scene.add(lantern)
      const nightLight = new THREE.PointLight(0xffd69b, 0.08, 14, 2)
      nightLight.position.set(5, 4.65, i * 10)
      this.scene.add(nightLight)
      this.nightLights.push(nightLight)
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

  private createCourtyard() {
    const stone = new THREE.Mesh(
      new THREE.CircleGeometry(10.5, 48),
      new THREE.MeshStandardMaterial({ color: 0xaaa99f, roughness: 0.94 })
    )
    stone.rotation.x = -Math.PI / 2
    stone.position.set(0, 0.055, 38)
    stone.receiveShadow = true
    this.scene.add(stone)

    const border = new THREE.Mesh(
      new THREE.TorusGeometry(10.35, 0.13, 8, 64),
      new THREE.MeshStandardMaterial({ color: 0xd3cbb9, roughness: 0.82 })
    )
    border.rotation.x = Math.PI / 2
    border.position.set(0, 0.12, 38)
    border.receiveShadow = true
    this.scene.add(border)

    const fountainMaterial = new THREE.MeshStandardMaterial({ color: 0x697b7b, roughness: 0.72, metalness: 0.18 })
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.58, 0.5, 28), fountainMaterial)
    basin.position.set(0, 0.38, 38)
    basin.castShadow = true
    basin.receiveShadow = true
    this.scene.add(basin)
    this.obstacles.push(new THREE.Box3().setFromObject(basin))

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.18, 28),
      new THREE.MeshStandardMaterial({ color: 0x55aeb0, roughness: 0.24, metalness: 0.35, emissive: 0x164c51, emissiveIntensity: 0.22 })
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(0, 0.64, 38)
    this.scene.add(water)

    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 1.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xd2c7af, roughness: 0.72 })
    )
    column.position.set(0, 1.18, 38)
    column.castShadow = true
    this.scene.add(column)
    this.obstacles.push(new THREE.Box3().setFromObject(column))
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x77d2cc, emissive: 0x246e6d, emissiveIntensity: 0.42, roughness: 0.32 })
    )
    orb.position.set(0, 1.95, 38)
    this.scene.add(orb)

    const benchMaterial = new THREE.MeshStandardMaterial({ color: 0x705039, roughness: 0.78 })
    for (const z of [34, 42]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.7), benchMaterial)
      bench.position.set(0, 0.62, z)
      bench.castShadow = true
      this.scene.add(bench)
      this.obstacles.push(new THREE.Box3().setFromObject(bench))
      for (const x of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.55), fountainMaterial)
        leg.position.set(x, 0.3, z)
        this.scene.add(leg)
      }
    }

    const lampPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 3.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x2d3b3e, metalness: 0.5, roughness: 0.42 })
    )
    const lanternMaterial = new THREE.MeshStandardMaterial({ color: 0xe7d5ab, emissive: 0xffd791, emissiveIntensity: 0.45 })
    for (const x of [-8.7, 8.7]) {
      const post = lampPost.clone()
      post.position.set(x, 1.9, 38)
      post.castShadow = true
      this.scene.add(post)
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), lanternMaterial)
      lantern.position.set(x, 3.9, 38)
      this.scene.add(lantern)
      const nightLight = new THREE.PointLight(0xffd69b, 0.08, 12, 2)
      nightLight.position.set(x, 3.55, 38)
      this.scene.add(nightLight)
      this.nightLights.push(nightLight)
    }
  }

  private createCampusNpcs() {
    const characters = [
      {
        name: 'Mina',
        dialogue: 'Morning! The main classroom is just through the front doors.',
        x: -7.5, startZ: 18, endZ: 25, shirt: 0x4d8c86, hair: 0x33251f
      },
      {
        name: 'Emre',
        dialogue: 'The north wing reception is a good place to get your bearings.',
        x: 10, startZ: 2, endZ: 10, shirt: 0xc07b53, hair: 0x302a27
      },
      {
        name: 'Luca',
        dialogue: 'There are three ATA keepsakes tucked around campus. Keep your eyes open!',
        x: 25, startZ: 8, endZ: 18, shirt: 0x637da1, hair: 0x63442e
      }
    ]

    for (const [index, character] of characters.entries()) {
      const group = new THREE.Group()
      group.position.set(character.x, 0, character.startZ)

      const shirt = new THREE.MeshStandardMaterial({ color: character.shirt, roughness: 0.84 })
      const pants = new THREE.MeshStandardMaterial({ color: 0x34434a, roughness: 0.88 })
      const skin = new THREE.MeshStandardMaterial({ color: 0xc99472, roughness: 0.94 })
      const hair = new THREE.MeshStandardMaterial({ color: character.hair, roughness: 0.98 })
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.39, 0.96, 12), shirt)
      torso.position.y = 1.15
      group.add(torso)

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skin)
      head.position.y = 1.83
      group.add(head)
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hair)
      hairCap.position.y = 1.9
      group.add(hairCap)

      for (const eyeX of [-0.09, 0.09]) {
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.025, 8, 6),
          new THREE.MeshStandardMaterial({ color: 0x252525 })
        )
        eye.position.set(eyeX, 1.84, 0.244)
        group.add(eye)
      }

      const limbs: THREE.Mesh[] = []
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.62, 8), pants)
        leg.position.set(side * 0.16, 0.42, 0)
        group.add(leg)
        limbs.push(leg)

        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.68, 8), shirt)
        arm.position.set(side * 0.42, 1.16, 0)
        arm.rotation.z = side * -0.12
        group.add(arm)
        limbs.push(arm)
      }

      group.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true
          object.receiveShadow = true
        }
      })
      this.scene.add(group)
      this.campusNpcs.push({
        group,
        torso,
        limbs,
        name: character.name,
        dialogue: character.dialogue,
        start: new THREE.Vector3(character.x, 0, character.startZ),
        end: new THREE.Vector3(character.x, 0, character.endZ),
        phase: index * 0.73,
        pace: 0.075 + index * 0.008
      })
    }
  }

  private updateCampusNpcs() {
    const time = this.clock.elapsedTime
    for (const npc of this.campusNpcs) {
      const cycle = (time * npc.pace + npc.phase) % 2
      const progress = cycle <= 1 ? cycle : 2 - cycle
      npc.group.position.lerpVectors(npc.start, npc.end, progress)
      npc.group.position.y = Math.abs(Math.sin(time * 4 + npc.phase)) * 0.025
      const forward = npc.end.clone().sub(npc.start)
      if (cycle > 1) forward.negate()
      npc.group.rotation.y = Math.atan2(forward.x, forward.z)

      const stride = Math.sin(time * 7 + npc.phase * Math.PI) * 0.34
      npc.limbs.forEach((limb, index) => {
        limb.rotation.x = index % 2 === 0 ? stride : -stride
      })
      npc.torso.rotation.z = Math.sin(time * 3 + npc.phase) * 0.025
    }
  }

  private createHiddenKeepsakes() {
    const designs = [
      { title: 'ATA Crest', x: -7, z: 21, color: 0x69d7ce },
      { title: 'Old Campus Key', x: 18, z: -21, color: 0xf0bd68 },
      { title: 'Student Journal', x: 12, z: 31, color: 0x9caeff }
    ]

    for (const [index, design] of designs.entries()) {
      const group = new THREE.Group()
      group.position.set(design.x, 0, design.z)
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.46, 0.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x263e43, metalness: 0.5, roughness: 0.52 })
      )
      pedestal.position.y = 0.1
      group.add(pedestal)

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.43, 0.035, 8, 28),
        new THREE.MeshStandardMaterial({ color: design.color, emissive: design.color, emissiveIntensity: 0.32 })
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.27
      group.add(ring)

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.3, 0),
        new THREE.MeshStandardMaterial({
          color: design.color,
          emissive: design.color,
          emissiveIntensity: 0.75,
          metalness: 0.25,
          roughness: 0.3
        })
      )
      gem.position.y = 0.68
      gem.castShadow = true
      group.add(gem)
      const glow = new THREE.PointLight(design.color, 2.2, 4, 2)
      glow.position.y = 0.9
      group.add(glow)

      this.scene.add(group)
      this.collectibles.push({ title: design.title, group, gem, phase: index * 1.4, collected: false })
    }
  }

  private updateKeepsakeAnimation(delta: number) {
    const time = this.clock.elapsedTime
    for (const keepsake of this.collectibles) {
      if (keepsake.collected) continue
      keepsake.group.rotation.y += delta * 0.32
      keepsake.gem.rotation.y += delta * 0.8
      keepsake.gem.rotation.x = Math.sin(time * 1.3 + keepsake.phase) * 0.16
      keepsake.gem.position.y = 0.68 + Math.sin(time * 1.8 + keepsake.phase) * 0.08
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
    this.controlsElement = controls
  }

  private createLocationDisplay() {
    this.locationElement = document.createElement('div')
    this.locationElement.id = 'location-display'
    this.locationElement.textContent = 'MAIN CAMPUS'

    document.body.appendChild(this.locationElement)
  }

  private createTimeDisplay() {
    this.timeElement = document.createElement('div')
    this.timeElement.id = 'time-display'
    this.timeElement.textContent = '12:00 · DAY'
    this.timeElement.setAttribute('aria-label', 'Campus time of day')
    document.body.appendChild(this.timeElement)
  }

  private createTaskPanel() {
    const panel = document.createElement('div')
    panel.id = 'task-panel'
    panel.setAttribute('role', 'region')
    panel.setAttribute('aria-label', 'Campus exploration objectives')
    this.taskPanelElement = panel
    document.body.appendChild(panel)
    this.renderTasks()
  }

  private createPauseOverlay() {
    this.pauseOverlay = document.createElement('div')
    this.pauseOverlay.id = 'pause-overlay'
    this.pauseOverlay.style.display = 'none'
    this.pauseOverlay.innerHTML = `
      <div class="pause-card">
        <span class="pause-eyebrow">ATA CAMPUS EXPLORER</span>
        <h2>PAUSED</h2>
        <p>Take a moment. The campus will be here when you are ready.</p>
        <button id="resume-button" type="button">RESUME EXPLORING <span>→</span></button>
        <small>Press ESC to resume</small>
      </div>
    `
    document.body.appendChild(this.pauseOverlay)
    this.pauseOverlay.querySelector<HTMLButtonElement>('#resume-button')?.addEventListener('click', () => this.resumeGame())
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
    ctx.fillRect(center - 2.1 * scale, center + 19 * scale, 4.2 * scale, 20 * scale)
    ctx.fillRect(center, center - 7.9 * scale, 16 * scale, 3.8 * scale)

    // New north courtyard plaza
    ctx.fillStyle = '#aaa99f'
    ctx.beginPath()
    ctx.arc(center, center + 38 * scale, 10.5 * scale, 0, Math.PI * 2)
    ctx.fill()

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

    ctx.fillStyle = '#a39b8d'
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

    if (!this.isPaused) {
      this.updateMovement(delta)
      this.updateCampusNpcs()
      this.updateKeepsakeAnimation(delta)
      this.updateAtmosphere(delta)
    }

    this.updateMinimap()
    this.renderer.render(this.scene, this.camera)
  }

  private handleResize = () => {
    const width = Math.max(1, window.innerWidth)
    const height = Math.max(1, window.innerHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height)
  }

  dispose() {
    cancelAnimationFrame(this.animationFrameId)

    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)
    this.renderer.domElement.removeEventListener('click', this.handleCanvasClick)

    document.removeEventListener('mousemove', this.handleMouseMove)
    window.clearTimeout(this.taskToastTimeout)
    this.infoElement?.remove()
    this.staminaElement?.remove()
    this.minimapElement?.remove()
    this.locationElement?.remove()
    this.timeElement?.remove()
    this.controlsElement?.remove()
    this.taskPanelElement?.remove()
    this.pauseOverlay?.remove()
    document.querySelector('#task-toast')?.remove()

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock()
    }

    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) {
          if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose()
          material.dispose()
        }
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
