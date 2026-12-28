import './style.css'
import { GameWorld } from './game/world'

const app = document.querySelector<HTMLDivElement>('#app')!

// Main menu
app.innerHTML = `
  <main class="game-menu">

    <header class="top-bar">
      <div class="logo">ATA <span>CAMPUS</span></div>
      <div class="version">
        <span class="status-dot"></span>
        VERSION 0.2 | CAMPUS EDITION
      </div>
    </header>

    <section class="hero-content">

      <p class="subtitle">
        A 3D CAMPUS EXPLORATION EXPERIENCE
      </p>

      <h1>
        ATA CAMPUS<br>
        <span>EXPLORER</span>
      </h1>

      <p class="description">
        Discover the campus. Explore every corner.
        Experience ATA in a new way.
      </p>

      <div class="menu-buttons">
        <button id="start-button">
          START EXPLORING <span>→</span>
        </button>

        <button id="settings-button">
          SETTINGS
        </button>

        <button id="about-button">
          ABOUT
        </button>
      </div>

    </section>

    <footer class="bottom-bar">
      <div>W A S D <span>MOVE</span></div>
      <div>MOUSE <span>LOOK AROUND</span></div>
      <div>ESC <span>PAUSE</span></div>
    </footer>

    <div id="modal-container"></div>

  </main>
`

// Start game
document.querySelector('#start-button')!.addEventListener('click', () => {
    app.innerHTML = `
      <div id="loading-screen">
        <h1>ATA CAMPUS EXPLORER</h1>
        <div class="loading-bar">
          <div class="loading-progress"></div>
        </div>
        <p>LOADING CAMPUS...</p>
      </div>
    `

    setTimeout(() => {
      app.innerHTML = `<div id="game-container"></div>`
      const container = document.querySelector<HTMLDivElement>('#game-container')!
      new GameWorld(container)
    }, 1500)
  })

// Settings panel
document.querySelector('#settings-button')!
  .addEventListener('click', () => {

    showModal(`
      <h2>SETTINGS</h2>

      <div class="setting-item">
        <label for="volume">MASTER VOLUME</label>
        <input id="volume" type="range" min="0" max="100" value="70">
      </div>

      <div class="setting-item">
        <label for="graphics">GRAPHICS QUALITY</label>
        <select id="graphics">
          <option>Low</option>
          <option selected>Medium</option>
          <option>High</option>
        </select>
      </div>
    `)
  })

// About panel
document.querySelector('#about-button')!
  .addEventListener('click', () => {

    showModal(`
      <h2>ABOUT THE GAME</h2>

      <p>
        ATA Campus Explorer is a 3D exploration game
        focused on discovering the Akademia building
        and its surroundings in Warsaw.
      </p>

      <p class="about-version">
        VERSION 0.1 — PRE-ALPHA
      </p>
    `)
  })

// Modal helper
function showModal(content: string) {

  const modal = document.querySelector<HTMLDivElement>(
    '#modal-container'
  )!

  modal.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal">
        <button id="close-modal" class="close-button">×</button>
        ${content}
      </div>
    </div>
  `

  document.querySelector('#close-modal')!
    .addEventListener('click', () => {
      modal.innerHTML = ''
    })
}
