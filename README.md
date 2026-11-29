# Ragdoll Hoops

A chaotic arcade basketball game with wobbly articulated characters, momentum-based movement, charge-and-release shooting, dunks, and local or solo play. Runs in desktop Chrome, Edge, and Firefox.

## Play

Open `index.html` in a desktop browser, or use the [shooting and solo-mode preview](https://raw.githack.com/starinkstarink1-byte/ragdoll-hoops/feature/ragdoll-shooting-modes/index.html).

## Game modes

- **1 Player:** Blue vs a CPU-controlled Red opponent.
- **2 Players:** local keyboard multiplayer on one computer.
- First to 5 baskets wins.
- The match clock is 60 seconds. A tied match enters 60-second sudden-death overtime.

## Controls

**Blue (both modes)**
- `A` / `D`: move
- `W`: jump
- Hold `E`, then release: charge and shoot
- `Q`: attempt a close-range dunk

**Red (2-player mode)**
- `←` / `→`: move
- `↑`: jump
- Hold `Enter`, then release: charge and shoot
- `Shift`: attempt a close-range dunk

Get close to the ball to claim possession. Longer shot holds add power; aim your approach and release timing to make the basket. Dunks require a close approach to the attacking hoop.

## Platform scope

- Supported target: desktop PC web browsers.
- Mobile and touch-screen support are out of scope.

## Development

No build step or external dependencies are required.

Run the headless regression tests with Node.js 22 or newer:

```sh
node --test tests/scoring.test.mjs
```

GitHub Actions runs the same suite on pull requests and pushes to feature branches.

## Project coordination

See the [project hub](https://github.com/starinkstarink1-byte/my-projects-hub/tree/main/projects/ragdoll-hoops) for milestones, development handoff, and ChatGPT/Claude collaboration rules.
