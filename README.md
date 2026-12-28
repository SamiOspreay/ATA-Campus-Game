# ATA Campus Explorer

ATA Campus Explorer is a first-person 3D campus exploration game built with Three.js, TypeScript, and Vite. Walk between campus buildings, explore their interiors, meet students, and follow a guided tour through the library and courtyard.

## Game overview

The campus includes three enterable buildings: the main building with a classroom, the north wing with a reception area, and a library with bookshelves and a reading table. A paved path leads from the main campus to a north courtyard with a fountain and benches.

Three student characters move around the grounds. Approach one and press **E** to talk. Mina can start a guided tour that takes you to the library, the courtyard, and three hidden ATA keepsakes. Return to Mina and press **E** to complete the tour.

The game also includes a minimap, location and time displays, a task journal, sprint stamina, collision detection, and a pause screen. The lighting, sky, and outdoor lamps change through a four-minute day and night cycle.

## Controls

| Input | Action |
| --- | --- |
| **W A S D** | Move |
| **Mouse** | Look around after clicking the game view |
| **Shift** | Sprint while moving |
| **E** | Interact with a nearby building or talk to a student |
| **Esc** | Pause or resume |

## Run locally

Install Node.js and npm, then open a terminal in the project folder. Install the project dependencies once:

```powershell
npm install
```

Start the Vite development server:

```powershell
npm run dev
```

If PowerShell reports that `npm.ps1` cannot run because script execution is disabled, use the Windows command shim:

```powershell
npm.cmd run dev
```

Open the local address printed in the terminal. Stop the server with **Ctrl+C**.

## Build and preview

Create a production build:

```powershell
npm run build
```

To serve the production build locally:

```powershell
npm run preview
```

PowerShell users can use `npm.cmd run build` or `npm.cmd run preview` if the `npm` command is blocked by the script execution policy.

## Development workflow

1. Make a focused change within the existing Three.js and TypeScript architecture.
2. Run `npm run dev` and check the affected area or game system.
3. Run `npm run build` to check TypeScript and create the production bundle.
4. Review the working tree with `git diff --check` and `git status`.
5. Stage and commit the reviewed change with a message that describes the work.

## Project structure

```text
src/
  game/
    world.ts     Three.js scene, campus buildings, interiors, movement, NPCs, tasks, and atmosphere
  main.ts        Main menu, loading screen, and game startup
  style.css      Menu, HUD, dialogue panels, and responsive layouts
public/          Static files served by Vite
index.html       Application entry page
package.json     Scripts and project dependencies
```

## Technology

- Three.js for the 3D scene, materials, lighting, and camera
- TypeScript for game logic
- Vite for local development and production builds

The campus environment and props are created in code, so the project does not require external 3D asset packages.
