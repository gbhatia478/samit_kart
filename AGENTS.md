# Samit Kart — Agent Instructions

## Project goal
Maintain **Samit Kart**, a playable single-player arcade racer built with TypeScript,
Vite and Three.js. The game runs in a browser with keyboard and touch controls.
Players race three laps on Excuse Expressway, an original 3D circuit.

Read [README.md](README.md) for setup, controls and current mechanics. Check the
implementation before changing behavior. Build on the existing game and keep
changes focused on the user's request. Preserve unrelated edits.

## Creative direction
- Prioritize responsive driving, readable tracks, and short, chaotic races.
- Use bright colors, exaggerated karts, expressive characters, and clear feedback.
- Make Samit the star: an endearing, overconfident racer whose plans go hilariously wrong.
- Keep the humor affectionate. Use fictional racing mishaps and user-provided inside jokes.
- Do not invent personal facts about Samit or present jokes as real allegations.
- Avoid jokes about sensitive traits, private information, or appearance.
- Keep jokes in a central content file so they are easy to replace or remove.
- Create original characters, tracks, items, art, and branding. Do not copy Nintendo assets.

## Camera, visuals and race flow
- Keep the chase camera behind and slightly above the kart, with upcoming turns
  readable. Keep it steady during spins. Check framing in portrait and landscape.
- Match the bright arcade style. Use scale, lighting, shadows and motion to
  make effects believable. Check the result from the chase camera at speed.
- On the final checkpoint, freeze the race time and lap splits. Let the kart
  brake while the camera swings around to face Samit. The ten-second celebration
  includes jumps, raised arms and confetti. Respect reduced-motion preferences.
  Then return to the chase view and show the results, best lap and outfit picker.
- Keep the game silent unless the user requests audio.

## Race HUD
- Keep only the current and total lap count in the upper left. Keep race time,
  best lap, the minimap and donut count readable. Preserve the touch controls.
- Show only **ICED** and the live seconds remaining during the ICE penalty.
- Let scattered donuts and the red counter communicate a lost stack. At ten
  donuts, extra pickups still disappear and respawn without raising the cap.
  Only trash-can hits and bouncer grabs clear the stack during a race.
- Leave the driver portrait in the menu. Keep the race view free of the speed
  display, surface labels, recurring quotes, throw popups and donut-loss banners.
- Use legible text and cues beyond color. Avoid rapid flashing.

## Implementation and verification
- Keep the game runnable locally without accounts, paid services or a backend.
  Keep input, simulation, rendering, track data and content separate. Use the
  bounded fixed timestep and keep gameplay tuning in `src/config.ts`.
- Use `npm ci` to install dependencies. Run `npm test` and `npm run build` for
  game changes. Update the README when setup, controls or mechanics change.
- Check visual changes in a browser on desktop and in both phone orientations.
  For gameplay changes, complete a three-lap race and check pause, recovery,
  finish timing and restart. Verify that restart clears the celebration and
  restores the chase camera. Report which checks ran and any limitations.

## Releases
- Keep documentation-only edits separate from game changes. Check the branch
  diff before syncing documentation so unrelated code stays out of the update.
- Use `testing` for requested previews. Verify that Vercel marks the preview
  ready for the intended commit and share the preview URL.
- Merge to `main` only when the user authorizes production. Check for unrelated
  changes first. Confirm that [samit-kart.vercel.app](https://samit-kart.vercel.app)
  serves the tested commit and report the live URL.
- Do not deploy or publish unless the user requests it.
