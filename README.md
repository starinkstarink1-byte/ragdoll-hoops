# Ragdoll Hoops

A chaotic 2-player physics basketball game inspired by Basket Random. Runs directly in Chrome on desktop and mobile.

## Play

Open `index.html` in a browser, or use the live preview:

https://htmlpreview.github.io/?https://raw.githubusercontent.com/starinkstarink1-byte/ragdoll-hoops/feature/hoop-physics-scoring/index.html

## Controls

### Desktop
- Blue: `A` / `D` to move, `W` to jump.
- Red: `←` / `→` to move, `↑` to jump.

### Mobile
Each player has left, right, and jump buttons. Press and hold left/right to move.

## Match rules

- First player to 5 points wins.
- The match clock is 60 seconds and pauses briefly between baskets.
- If time expires while tied, a 60-second sudden-death overtime begins; the next basket wins.
- Blue starts on the left and attacks the right hoop. Red starts on the right and attacks the left hoop.

## Development

No build step or external dependencies are required.

Run the headless regression tests with Node.js 22 or newer:

```sh
node --test tests/scoring.test.mjs
```

GitHub Actions runs the same suite on pull requests and pushes to `main` and feature branches.

## Project coordination

See the [project hub](https://github.com/starinkstarink1-byte/my-projects-hub/tree/main/projects/ragdoll-hoops) for the development handoff, milestones, and ChatGPT/Claude collaboration rules.
