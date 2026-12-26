# Original pilgrim — full body

This native glTF asset derives geometry, costume, face, hood, cloak and metalwork from the authorized Travessia game, exact commit `f23870a9f83d2107ed4bb6ed3014bb8753ae3375` (tree `93ac049d7f614efd02f914067018a72319b0cbe2`). The sources are the original `games/divina-comedia/src/{corpo,personagens,arte,ourivesaria}.js`, `engine/src/{humans,upper-body}.js` and the original `trajes.webp` and `pedra.webp` atlases. See the existing `legacy/PROVENANCE.md`, `LEGACY-PLAYER-CMU.txt` and `LEGACY-PLAYER-QUATERNIUS.txt` notices for the original project and motion provenance.

The offline exporter requires the pinned source and the exact corrected first-person arms asset SHA-256 `a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb`. It keeps the original geometry, approximates original Phong materials as glTF PBR, retains the 65 bone skin and copies animation accessors byte-for-byte — no second bake, retarget, generated motion, or legacy renderer is part of the Sofia runtime. The exact nine existing first-person animation clips are shared. Cloth has a neutral static cloak rather than live cape simulation, and no new gaze or foot-contact animation is invented.

`PilgrimSwordSocket` is an empty node on the original hand, exact local translation (-.048, .094, .123), rotation X 90° and scale .88. Attach the existing sword once using this transform or the equivalent existing native legacy grip; do not attach it twice. The asset faces +Z at original scale. Runtime action selection and normalized time still have to be shared by both cameras; the asset alone does not prove camera switching preserves a running swing. The arms' view-oriented poses are deliberately copied as requested; they may need a future shared-gesture refinement for a natural third-person silhouette.

## Reproduce and verify

```
node tools/assets/prepare-legacy-player-body.mjs <Travessia-checkout> <corrected-arms.glb> <output-directory>
node --test games/divina-comedia/test/legacy-player-body-native.test.js
```

Offline export uses Three 0.186.0 only as a pinned conversion tool, plus Python Pillow. Two exports were byte-identical (SHA-256 `34be7f2395eb42fdd8e9866f6e532f82aa9d8a64d93d6463fcd973e26f303af0`, 5,867,352 bytes), manifest included. Tests inspect 1,170 identical curve accessors, original arm geometry and skin, and actually load/evaluate both native PlayCanvas AnimComponents: 5,265 joint pose samples across nine clips, zero translation/socket difference and maximum quaternion angular difference 5.96e-8 rad. This does not claim a browser placement or gameplay integration pass.

## Shared world-motion pilot (supersedes the initial pose bake above)

The initial literal FP-pose export served as a geometry proof, and is **not** the recommended world stance. The second converter creates the common action master from original Travessia `engine/assets/movimentos.gz` and `mocap.gz` at the same pinned commit. It samples the original source idle, walk, run, guard, attack, prepare and cast; for the compatible master pose it blends the exact earlier authored arm animation, using one constant composition policy in both cameras. SwordIdle uses the original upright idle plus 28% of the original guard stance. Armed gait uses the source walk/run and the stable original sword grip. Source flat-floor support uses the original four-point sole offsets and bounded correction from `corpo.js` and `groundActionMotion`. No simulation/collision positions, new bones, invented mocap, or independent first-person gestures are created. The original arm presentation remains available as a separate unchanged fallback.

`legacy-player-world-arms.glb` is the same original full costume with the original `eyeDrawRange.body` head/neck crop, not a disconnected arm slice: retains full garment rings, hides original face and head accessories. Both assets include `PilgrimSwordSocket` unchanged and `PilgrimEyeSocket` at the anatomical original eye midpoint (0, 1.69857, 0.06594 in bind space, Head-local 0, .101152469, .080457738). Only projection/visibility differs between views. Both must use one action/phase scheduler, including SwordWalk and SwordRun. The whole shared rig is evaluated by PlayCanvas once per presentation time and mirrored without a second independently progressing clock.

Native eye overlay preview used the animated eye socket, a model-space rear/up camera displacement (0, .025, -.10), a 14.6° downward fixed **overlay-only** projection and ~54° vertical FOV for 16:9. This does not alter world-camera aim or gameplay. The attached sword grip, original stance, guard, cast and idle have clean representative views; the sword is partially outside the frame during gait and the low/fast middle of a slash. This is recorded honestly: it is a lab/pilot asset, not a claim of flawless in-browser framing or production replacement. No host/browser acceptance was performed by the asset converter.

Reproducible derivation (the first command above generates the immutable geometry intermediate; use the approved corrected original FP input, SHA a91a58…):
```
node tools/assets/prepare-legacy-player-motion.mjs <Travessia-checkout> <corrected-original-arms.glb> <original-body-intermediate.glb> <output-directory>
node --test games/divina-comedia/test/legacy-player-body-native.test.js
```

Final manifest records all eleven exact clips/durations, source mappings and support ranges; both generated files and manifest repeated byte-identically. Native test compares 1,430 binary curves; actual PlayCanvas AnimComponent evaluates 6,435 joint samples across 11 clips with equal positions, angles within 5.96e-8 rad, same sword and eye sockets, stable stationary fingers and all armed grips. Final shared body SHA-256 `8a629d5f1d3de316d1c04d69d4fcc1bd948b88f791446486c11691a155e7691a`, 6,222,568 bytes; derived eye representation SHA-256 `4915f7f9a10cd2f94267cc96860ddfc91e89e3ffb71a888862a12e45906f0a01`, 5,400,648 bytes.
