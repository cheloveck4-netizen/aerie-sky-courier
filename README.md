![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![Rank](https://make.fun/badge/best-flight-game-20261219-1200/cheloveck4-netizen/aerie-sky-courier/rank.svg)
![Reward](https://make.fun/badge/best-flight-game-20261219-1200/cheloveck4-netizen/aerie-sky-courier/reward.svg)
# AERIE · Sky Courier V3

An offline flight game for [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200). Carry a mail load through four gates in Ember Canyon, cross three more in the squall, then land and brake on Saltwake Island.

## Fly

Open `game/index.html` in Chrome, or run `node serve.ts` with Node.js 22.18+ and open `http://localhost:8080`. The game can run from disk without a build or internet connection. Chrome needs WebGL and enables procedural audio after Begin flight.

| Action | Keyboard | Mouse | Touch |
| --- | --- | --- | --- |
| Pitch and bank | WASD or arrows | Move away from the screen center | Drag on the open scene |
| Throttle | Q down, E up | Scroll down or up | Hold − or + |
| Brake | Hold Space | Hold the right button | Hold Brake |
| Pause | Esc | Pause button | Pause button |

Use small inputs as the wind picks up. Clean gates reward crossing close to the center. After the last gate, align with runway 36 and reduce power. Descend toward the marked runway, level the wings and ease back just before contact. Hold the brake through the rollout. Your final rating reflects gate precision, landing and remaining fuel.

## Local dossier

Run the following PowerShell commands from this repository:

```powershell
$env:MAKEFUN_OUTPUT_DIR = (Join-Path $PWD 'out')
node main.ts
```

The generated `out/` contains the static game, the four Chrome captures and `dossier.json`. Screenshots in order show Ember Canyon, Squall Passage, final approach and touchdown. The official kit's `vendor/makefun-game.ts` builds the dossier. The included Three.js 0.159.0 runtime retains its license at `game/vendor/THREE-LICENSE.txt`. AERIE source is under MIT.
