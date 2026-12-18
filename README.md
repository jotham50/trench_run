# Rift Runner

An original arcade trench-run shooter that runs in the browser, built with solid, lit 3D geometry
(textured hull panelling, real-time shadows, dynamic lights) rather than vector wireframe.

Fly the Kestrel interceptor across the surface of the Bastion fortress-moon, dive into its service
rift, survive the gun turrets, hazard barriers and hunter drones, then lock on to the thermal vent at
the far end and put a torpedo into it.

## Playing

No build step and no server needed: open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari).

To serve it locally instead (for example to play from another device on your network):

```bash
python3 -m http.server 8000
```

Then browse to <http://localhost:8000>.

Because it's a static site, it also works on GitHub Pages: Settings → Pages → deploy from branch.

### Controls

| Action | Input |
| --- | --- |
| Steer | Mouse (offset from screen centre), or WASD / arrow keys |
| Fire cannons | Left mouse button (hold) or Space |
| Launch torpedo | Right mouse button, E, F or Shift |
| Toggle chase / cockpit camera | C |
| Mute | M |
| Pause | P or Esc |

### How a wave plays

1. **Surface**: towers and gun emplacements, plus a few drone squadrons. Shoot them for points and
   weave around the towers.
2. **Dive**: follow the cyan lane lights; the ship is guided down into the rift.
3. **The rift**: wall, floor and rim turrets fire leading shots (you can shoot their bolts down).
   Hazard barriers block the top, bottom, middle or one side of the trench, so fly around them.
4. **The vent**: lasers bounce off its shield. Put the crosshair over it until it shows **LOCK**,
   then launch a torpedo. You have three per pass. If you miss, you loop round for another pass.

Fuel pods are bolted to the rift walls. Blue pods explode and set off every pod, turret and drone within
18 m, which can chain down a whole section of wall (chained kills earn a growing bonus). Green pods
repair one point of shield. Each wave is longer and faster, with more guns. Shields recharge between waves.

## Project layout

```
index.html        page, HUD and title screen
css/style.css     HUD styling
js/game.js        level generation, entities, collision, game loop
js/models.js      ship, drone, turret, tower and vent models built from primitives
js/textures.js    procedural canvas textures (hull panels, bump maps, hazard stripes, planet)
js/audio.js       synthesised WebAudio sound effects
vendor/three.min.js  three.js r159 (MIT, see vendor/three.LICENSE)
```

Add `?debug` to the URL to expose game internals as `window.__game` in the browser console.
