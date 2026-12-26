# Original Divina Comédia first-person Pilgrim

User-approved restoration from Travessia exact revision
`f23870a9f83d2107ed4bb6ed3014bb8753ae3375`. This is the real earlier
player arm skin, not the interim KinemIQ forearm crop or a new generated
human. The original 65-bone Quaternius rig is independent of the current
third-person KinemIQ 66-bone human. No animation track is retargeted
between those skeletons. The first-person and third-person fighting
actions share the same rule events/window, not an identical skeleton.
The original CC0 Quaternius and CMU notices are included here. The
original project-authored vambraces, rings, arm palette and gesture
trajectories are converted from the pinned user-owned source.

- Skin: `engine/assets/humano-m.gz`, original indices selected only by
  original `eyeDrawRange` (4422 original arm triangles); original joint
  hierarchy, native weights and existing original body vertex attributes.
- Metalwork: exact authored `games/divina-comedia/src/ourivesaria.js`
  `vambrace` construction, including six metal lamellae per forearm and
  actual ring details. Rigid pieces with matching nearest bone/material/
  attributes are merged in local bind space (131 → 17 total render meshes,
  still 9318 triangles), retaining transforms, UVs and normals.
- Animation: original source idle/walk/run, original source
  `engine/src/gestures.js` and `upper-body.js` gesture/sway/grip functions
  sampled offline at 30Hz for neutral camera/gait. Native GLTF clips:
  Idle, Walk, Run, SwordIdle, SwordSlash, SwordBlock, Guard, CastReach,
  CastSweep. Existing source-authored safe trajectory, not fabricated
  mocap or a new procedural runtime. The two cast presentation windows
  sample the actual left-handed source release. The camera/gaze/terrain
  controller remains Sofia's. No old engine runtime bundled.
- Exact original sword grip uses the old palm socket plus authored blade
  placement = `(-.048,.094,.123)` in original hand_r local coordinates,
  rotate X 90°, scale .88. The sword model remains separate and the
  existing native VFX can follow the original hand bones.

Reproduce using the exact local Travessia checkout and its pinned Three
0.186.0 dependency (conversion only) with Python/Pillow:
```
node tools/assets/prepare-legacy-player-arms.mjs /path/to/Travessia /tmp/pilgrim-output
```
GLB SHA-256: a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb.
See `legacy-player-arms-manifest.json` for exact counts and clip durations.
Source materials converted Phong to PBR with original color/atlas choices;
the actual metalwork geometry/skin were retained. Offline Blender pose
inspection at the neutral effective eye position (1.64m and .12m behind
model) shows actual open fingers, attached blue/bronze bracers and natural
arm movement, without the visible detached forearm ends of the interim
crop in the reviewed idle/slash/block/cast images. Actual native PlayCanvas
test parses this GLB and original sword prop, checks the original motion
during guard/charge/cast/slash, and confirms the sword socket follows
the animated right hand. This is not a claim of a full browser walkthrough,
perfect synchronization of blade contact with gameplay damage, or identical
third-person presentation.

### Full sequence visual correction

Review of nine uniformly sampled frames for each of the nine authored
clips found a visible red sleeve cut on a sprint frame. The original
Run capture's pelvis sits about .115m higher than idle; fixed framing
had exposed the arm-only cut. The complete original body eye-range
alternative was rendered and rejected because the torso obscures the
image. The retained arm range instead uses whole-rig framing for Run
at effective eye height 1.74m and rear offset .04m (other poses remain
1.64m and .12m), with the existing viewmodel's smooth transition.
No change to the player's world camera, source joints, or gameplay.

The corrected run was inspected in seven rendered phase positions
and critical Run/slash/block/cast phases at 56°, 62° and 68° FOV.
The runtime overlay FOV is 62°. The actual original sword geometry
was additionally rendered with its exact original palm socket in 27
SwordIdle/slash/block phase images. The original left-handed spell
gesture spreads its fingers: that is in the predecessor's authored
trajectory, not an invented pose. Actual native 60Hz evaluation of
all nine original clips preserved both upper-arm and forearm lengths
(.2511m and .2436m respectively, within 1mm); observed elbow angle
61.18–164.27° and wrist direction bend 5.31–56.45°. Native projection
also exercised world camera yaw/pitch changes (±40° pitch) and overlay
FOV 56/68. These pose/framing checks are bounded evidence, not a claim
that every viewport, transition or a live browser walkthrough was
visually homologated.

### Stationary digit jitter fix

The original source idle digit curves are nearly constant (some values
differ only in the last decimal). The offline evaluator restored the
entire rig to its bind pose each frame, then called AnimationMixer.update(0).
Three's cached identical-value optimization could skip rewriting the
digit, leaving the bind quaternion for one frame. This inadvertently
inserted alternating bind/idle poses and an 86.85° loop seam. Native
PlayCanvas correctly played those erroneous baked samples.

Only stationary Idle/SwordIdle digits are held at the actual dominant
prior source pose (open original bind/rest, except the two middle thumb
joints use their dominant curved original idle quaternion). The exact
source gesture and right-hand sword grip still compose afterwards. Direct
constant source sampling would instead produce a closed fist and change
the previously visible look; that candidate was rejected before publication.
All 30/30 stationary digit joints in each clip match their exact previous
dominant quaternion (2179/2280 Idle and 2237/2280 SwordIdle prior samples).
The native test checks the previous open index/curved thumb and closed
weapon grip in addition to stability. All other animation samples/times,
mesh, skin, inverse-bind matrices, rigid armor and textures are unchanged.
No live animator or gameplay code changed. Actual attack, cast, block and
gait tracks remain byte exact. This is a narrow stationary-pose correction.
Actual native 60Hz old→final: Idle peak 2605.43→0°/s, RMS 339.84→0°/s;
SwordIdle peak 2605.43→0.000145°/s, RMS 222.58→0.000056°/s.
Spine breathing travel exactly unchanged 24.24618°. Ten real Blender
before/after poses sampled at the former jumps and loop endpoints confirm
the open hand silhouette remains; no closed fist regression.
