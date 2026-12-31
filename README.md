# Samit Kart

A playable browser kart racer with an original 3D circuit, a camera behind the
kart, and fictional Samit racing excuses. Built with TypeScript, Vite and Three.js.

## Run

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev -- --host 0.0.0.0 --port 3000 --strictPort
```

Open the server's URL and click **Let's drive**. The race starts after a three-second countdown.

| Control            | Action                                    |
| ------------------ | ----------------------------------------- |
| W / Up             | Accelerate                                |
| A, D / Left, Right | Steer                                     |
| S / Down           | Brake, then reverse                       |
| Space              | Throw a sandwich                          |
| F                  | Recover onto the nearest section of track |
| P / Escape         | Pause or resume                           |
| R / Restart button | Restart the race                          |

Brake before corners and release the throttle if you run onto the grass. Barriers
keep the kart on the circuit. Complete three laps through the checkpoints in order
to see your race time and best lap. Recovery stops the kart without granting progress.
Pick up giant chocolate donuts to raise the kart's top speed by 0.4 m/s each,
up to ten donuts (42 m/s). Extra pickups still disappear at the cap.
Hitting a trash can or getting grabbed by a bouncer
clears the stack. ICE, rail impacts and recovery keep your donuts. Donuts return
after seven seconds of racing. A restart restores the pickups and clears the count.

Eleven "Samit Punch Club" trash cans land in random spots, different every race, always
spaced out enough to leave a way past. A hit knocks the can over, cuts your speed, and
spins the kart twice for 1.25 seconds. Steering and throttle return automatically; the
chase camera stays steady. Brief collision immunity prevents chain hits. Cans return
after four seconds, and restart brings them all back in new places. Pause freezes their
timers along with the race. After the final lap the race clock stops. The kart brakes and the camera
swings around for a ten-second celebration before the results appear.

Fourteen brown paper bags each hide an ICE. Hit one and the kart spins once while
you keep driving. Each hit adds 10 seconds of driving with unsteady steering.
The **ICED** countdown shows the remaining time.

Fourteen bouncers wander the circuit in random directions, different every race. Each
can lift the kart and carry it to the grass on the outside of the circuit, which takes
three to five seconds depending on how far they have to walk. Then they wander off again.

Throw sandwiches to destroy any obstacle for 15 seconds. Normally each tap throws one,
at most one every two seconds. Hitting an ICE also starts **DEGENERATE MODE** for the
rest of that lap: up to five every two seconds, including while holding the button.
Samit cannot throw during a trash-can spin or while being carried. Counts, speeds and timings
are in `src/config.ts` and `src/obstacles.ts`.

The driver is a stylized geometric likeness based on the supplied reference photos:
swept-up dark hair, a smiling face, and a red-and-black plaid shirt. A front-facing
portrait appears in the menu. The reference photographs are not published.

Pick an outfit under **Samit Gear** on the start or finish screen: Red Plaid,
Bengali Tiger (a tiger onesie) or Samity Samit (a trash can). Gear never changes
handling, and the browser remembers the choice. Outfit text lives in `GEAR` in
`src/content.ts`, the list in `src/outfits.ts` and the costumes in `src/driver.ts`.

On a phone or tablet, the game fills the screen and shows two-thumb controls:
left/right on the left, **Go**, **Brake / Reverse** and **Throw sandwich** on the right. Hold Go to
accelerate; hold Brake to stop, then reverse. You can steer and use a pedal at the
same time. The on-screen **Recover** and **Pause** buttons work without a keyboard;
pause also offers **Restart race**. Both portrait and landscape are supported,
with space for notches and the home indicator. Portrait pulls the camera back to
keep the road visible, and touch devices use lighter rendering. Rotate for a wider view.

Releasing a finger, cancelling a touch, pausing, rotating, or switching apps clears
held controls so acceleration cannot stay stuck on. Keyboard controls still work.

Leaving the browser window pauses the race automatically.

## Checks

```sh
npm test
npm run build
```

The simulation uses a fixed timestep. Tests cover checkpoints, reverse crossings,
recovery, race completion, pause, restart, basic driving responses, and independent
multi-touch holds and releases.

## Project layout

- `src/donuts.ts`, `donutModel.ts`: chocolate donut pickups and their 3D models.
- `src/physics.ts`, `config.ts`: kart handling and tuning.
- `src/track.ts`: the shared circuit used by rendering, collision and race progress.
- `src/obstacles.ts`: shared obstacle placement, collision and respawn state.
- `src/sandwiches.ts`: throwing, fire rate, sandwich hits and DEGENERATE MODE.
- `src/props.ts`: brown bag, bottle, bouncer and sandwich models.
- `src/race.ts`: countdown, ordered checkpoints, timing and laps.
- `src/driver.ts`: reference-inspired character and generated driver portrait.
- `src/outfits.ts`: Samit Gear outfit options and the saved choice (cosmetic only).
- `src/scene.ts`: original geometric scenery, kart and chase camera.
- `src/input.ts`, `main.ts`: keyboard input, HUD and game loop.
- `src/content.ts`: fictional jokes in one place.
- `preview/index.html`: the earlier static visual concept, kept for reference.

This first playable has one solo circuit, keyboard and touch controls and no audio. AI racers,
items, multiplayer and advanced drifting are not implemented.
A browser with WebGL and hardware acceleration is required.
