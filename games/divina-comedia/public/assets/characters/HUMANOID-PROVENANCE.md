# Anatomical humanoid and first-person forearms

Original asset and authored motion: Quaternius, Universal Base Characters
(SuperHero Male) and Universal Animation Library, CC0 1.0. Retargeted,
cleaned and exported by KinemIQ, CC0 1.0, distributed in the official release:
https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0

Exact source archive:
https://github.com/Kinemiq/free-game-animations/releases/download/v1.0/KinemIQ_Free_Animations_CC0_GLB.zip
Publisher and locally verified SHA-256:
64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc.
The archive's original README/CC0 license is retained as HUMANOID-LICENSE.txt
(SHA-256 52b2a2ad3ffd1dc670b56fc175d83d71124e8f926af9c176d0509ba2ee208170).

## Derived runtime files

- humanoid.glb SHA-256 87cba330e9aae0841ee4886ee68955c7fe5a486df1b0686fab000353434485c3.
  Native 66-joint human rig; original 12,566 body triangles plus eyes and
  eyebrows; original anatomical model, skin weights, bind transforms and
  materials. Y-up, height approximately 1.82m, forward +Z. Source KinemIQ
  mannequin asset is not a clothed/photorealistic knight.
- first-person-arms.glb SHA-256 5c6a1d266195b85c8e8930cd6a17cd3ebc70113e5a3d1f7f28cf9556a5d8148e.
  Forearm and hand triangles only, selected from the same original body using
  majority lower-arm/hand/finger skin influence. 2,528 compact original
  vertices, 3,992 original faces, exact original joint weights, vertex
  attributes and 66-joint skeleton. Head/torso/upper arms are not render nodes.
  Existing original surface is given a dark warm skin / navy / bronze
  material split (3,374 / 460 / 158 faces). This is material-only trim,
  not a claim of newly modeled armor, bracer volume or procedural limbs.

## Genuine animation data

The source archive's Idle_relaxed, Walk_forwards, Run_jog_forwards clips
match the original 66-joint hierarchy and non-pelvis translations exactly.
The preparation joins animation descriptors without retargeting, preserving
all original rotation channels, timing, skin data and vertical pelvis bob.
For controller-driven Walk and Run, only the linear horizontal pelvis
displacement across the cycle has been subtracted, retaining sway. This is
a documented in-place conversion, not generated mocap.

- Idle: 2.5s; Walk: 1.3s (original travel ~1.356m, ~1.04m/s).
- Run: ~0.867s (original travel ~5.217m, ~6.02m/s). At actual movement
  speeds 4.75/7.35m/s, respective playback rates ~0.79/1.22 reproduce the
  source gait speed without accelerating the slow Walk clip.
- Arms-only Guard: a held original first authored pose from
  GLB/Punch_jab_left_2.glb. The exact first keyframe values of all 66
  rotations and pelvis translation are duplicated at t=0 and t=1s.
  No invented pose, retargeting, combat action or new skeletal motion.
  Actual source pose hands forward and separated, elbows ~0.19–0.20m
  below hands. In a camera-local viewmodel, orient +Z toward camera
  forward -Z (whole rig yaw180); a root offset about y=-1.52..-1.58,
  z=-.18..-.25 with unit scale and a wide FOV keeps hands in lower corners.
  Do not modify bone rotations in runtime to force the framing.

## Reproduce

The deterministic standard-library tools are:
- tools/assets/prepare-kinemiq-humanoid.py ARCHIVE OUTPUT_HUMANOID
- tools/assets/prepare-first-person-arms.py OUTPUT_HUMANOID OUTPUT_ARMS ARCHIVE

Both verify the exact official archive/input hash, reject conflicting
existing outputs, and preserve source rotation/mesh bytes. No runtime
download, licensed proprietary game model or legacy engine code is included.
The actual GLBs were imported into Blender 4.3.2: 66-bone rig, native Idle,
Walk, Run and arms Guard actions. Native humanoid and first-person view
renders were visually inspected: anatomical fists, forearms and material
trim visible; upper-arm cut removed to avoid a visible shoulder seam.
This file-level/Blender proof is separate from PlayCanvas runtime proof.

## Authored Selva combat extension

The two runtime GLBs retain the original exact model and all earlier tracks.
The deterministic append-only derivative tool
`tools/assets/append-kinemiq-combat.py ARCHIVE ORIGINAL_GLB OUTPUT_GLB`
accepts only the two exact earlier GLBs (hashes embedded in the script).
First reproduce these original GLBs into temporary files using the two
preparation scripts above, then append the five combat clips to each.
All asset rotation channels/times and mesh bytes remain source data.
Only net horizontal pelvis displacement is removed, as for gait.
The exact archive also contains, under the same CC0 license:

- SwordIdle: Idle_with_a_sword; SwordSlash: Sword_slash;
  SwordBlock: Block_with_the_sword.
- CastSweep: Punch_jab_left_2 (left-arm gesture); CastReach:
  Punch_cross_right_2 (right-arm gesture). These are repurposed authored
  striking gestures, **not** dedicated magical motion capture.
- Relaxed neutral is the original animated Idle; charging uses the previously
  held authored Guard. The sword block holds an actual middle source sample
  at 0.60s while defense remains true, with native blend to recovery.

The game presenter plays those tracks on the actual body and first-person
arm rig, compressing the slash to the historical 0.40/0.56s action cooldown
and cast to the existing 0.33/0.46/0.64s presentation window. The game still
applies hits, costs, and casting at its original tick, independently of clip
timing. Native camera-relative whole-rig framing is bounded and smoothed;
no skeletal keyframes or joint poses are authored in code. The exact same
skin and model are still used. No new open-hand magical mocap or modeled
metal bracer is claimed.

Actual PlayCanvas NullGraphicsDevice tests parse both GLBs and evaluate
authored joints, action interruption/recovery, sustained block, native
skin, shared asset ownership, and camera-projected hand trajectories.
At least one actual hand projects inside the viewport in all sampled
frames for the six tested Idle/SwordIdle/SwordSlash/SwordBlock/CastReach/
CastSweep tracks at the intended framing. This is a projection/pose proof,
not a browser-rendered visual or a sword/impact synchronization guarantee.
