# Knight character — KayKit Adventurers Character Pack 1.0

Creator: Kay Lousberg (https://www.kaylousberg.com/), CC0 1.0.
Official source: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
Pinned revision: 672074b73ba276876a19e8816ecdc5241817ab47
Source file: addons/kaykit_character_pack_adventures/Characters/gltf/Knight.glb
Source license: LICENSE.txt (identical to the addon's license)
Official engine import reference: https://developer.playcanvas.com/en/tutorials/importing-first-model-and-animation/

The local GLB is an unmodified copy of the creator's original binary. No
runtime CDN, AI-generated substitute, proprietary game model or fabricated
animation is included. The asset is a polished stylized low-poly knight,
not a photorealistic or AAA-quality human.

SHA-256:
- knight.glb: 60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168
- KNIGHT-LICENSE.txt: ae322141814056dda0deea7540d74c41d87aee1da319977cd1bd84ee5a923629

Technical inspection of GLB 2.0: 3,659,532 bytes; one embedded binary
buffer; one embedded PNG texture; 57 nodes, 15 meshes, one skin with 41
joints; 76 named animations. The six skin-bound body parts and original
helmet/cape are retained. Exact in-place locomotion clips: Idle (1.067s),
Walking_A (1.067s), Running_A (0.800s). The root's X/Z translation is
zero throughout these clips; running includes up to 0.05 units vertical
root movement. Character movement must be supplied by the game controller.

The GLB coordinate system is Y-up, feet at approximately Y=0, body plus
helmet bind bounds approximately Y=0..2.467. A uniform model scale of
approximately 0.75 produces ~1.85 world units of rest height. Do not scale
individual joints or retarget this native rig. Adjust facing in the render
entity's parent if necessary, not inside authored animations.

Original optional accessory nodes are present; disable undesired nodes
(named 1H_Sword_Offhand, Badge_Shield, Rectangle_Shield, Round_Shield,
Spike_Shield, 1H_Sword, 2H_Sword) in the instantiated hierarchy so only
approved visual accessories appear. Keep Knight_Helmet, Knight_Cape and
all six skinned body parts. The original art is stylized and should be
presented accordingly. Engine import/render/animation transitions require
a real runtime test separate from file-level verification.
