import * as THREE from 'three'

export class GameWorld {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer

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

    this.camera.position.set(0, 5, 12)
    this.camera.lookAt(0, 0, 0)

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
    this.createTrees()

    // Start animation
    this.animate()

    // Responsive screen
    window.addEventListener('resize', this.handleResize)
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
    const geometry = new THREE.PlaneGeometry(150, 150)

    const material = new THREE.MeshStandardMaterial({
      color: 0x526b54
    })

    const ground = new THREE.Mesh(geometry, material)

    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true

    this.scene.add(ground)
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
  }

  private createBuildings() {
    this.createBuilding(0, -12, 12, 8, 6, 0xd5d0c4)
    this.createBuilding(-12, -5, 7, 6, 8, 0xb9c2c5)
    this.createBuilding(13, -8, 8, 10, 7, 0xc8c1b4)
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
  }

  private createTrees() {
    this.createTree(-5, 3)
    this.createTree(5, 4)
    this.createTree(-17, -10)
    this.createTree(18, 5)
  }

  private animate = () => {
    requestAnimationFrame(this.animate)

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
    window.removeEventListener('resize', this.handleResize)
    this.renderer.dispose()
  }
}