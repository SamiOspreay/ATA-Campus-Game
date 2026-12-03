import './style.css'

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="game-menu">
    <div class="overlay"></div>

    <header class="top-bar">
      <div class="logo">ATA <span>CAMPUS</span></div>
      <div class="version">PRE-ALPHA 0.1</div>
    </header>

    <section class="hero-content">
      <p class="subtitle">A 3D CAMPUS EXPLORATION EXPERIENCE</p>

      <h1>ATA CAMPUS<br><span>EXPLORER</span></h1>

      <p class="description">
        Discover the campus. Explore every corner.
        Experience ATA in a new way.
      </p>

      <button id="start-button">
        START EXPLORING <span>→</span>
      </button>
    </section>

    <footer class="bottom-bar">
      <div>W A S D <span>MOVE</span></div>
      <div>MOUSE <span>LOOK AROUND</span></div>
      <div>ESC <span>MENU</span></div>
    </footer>
  </main>
`

document.querySelector<HTMLButtonElement>('#start-button')!
  .addEventListener('click', () => {
    alert('Welcome to ATA Campus Explorer!')
  })