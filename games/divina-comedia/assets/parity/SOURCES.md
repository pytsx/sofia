# Selva Escura — Travessia canonical comparison

Source: user's own [Travessia repository](https://github.com/pytsx/Travessia/tree/f23870a9f83d2107ed4bb6ed3014bb8753ae3375/games/divina-comedia), main commit f23870a9f83d2107ed4bb6ed3014bb8753ae3375, exact Git tree 93ac049d7f614efd02f914067018a72319b0cbe2. The equivalent locally available commit 7f8a0c11a09cb85ee73794bd935352df8fa5edee has exactly the same tree. Seed 234890 is an established seed in Travessia's own relief tests; other randomly generated visits differ.

Reproduce from a clean checkout with that exact tree and installed original game dependencies:

```
node games/divina-comedia/tools/export-selva-parity.mjs /absolute/path/to/travessia
```

The exporter invokes Travessia's actual renderer-independent `layout(0,234890)`, `field.height`, and random utility. No renderer, Three.js, or physics runtime is imported by the Sofia game. It stores the original height-field Float32 samples, obstacle/scenery records, bridge crossing, faróis, star, spawns, terrain mask samples, water surface coordinates and 589 original height oracle samples, with a local SHA-256 checksum manifest (checksums only, not a signature). The exact matrix inputs for foliage are reproduced from the original `flora.js` seeded placement routine, using the actual original game coordinates and queries. The original geometry LOD arrays and WebP textures are extracted from its `flora.gz`. This is not a downloaded model substitute.

## Original third-party assets reused

Travessia's existing `docs/licencas/PolyHaven.txt` identifies the source geometry and texture assets as Poly Haven CC0-1.0, including:

- [Tree Small 02](https://polyhaven.com/a/tree_small_02)
- [Grass Bermuda 01](https://polyhaven.com/a/grass_bermuda_01)
- [Shrub 02](https://polyhaven.com/a/shrub_02)
- [Rock 07](https://polyhaven.com/a/rock_07)
- [Forest Ground 04](https://polyhaven.com/a/forest_ground_04)
- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02)
- [Mossy Rock](https://polyhaven.com/a/mossy_rock)

[Poly Haven license](https://polyhaven.com/license) · [CC0-1.0 legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode). The original Travessia model conversions used meshoptimizer 1.3.0. Sofia preserves the resulting LOD positions, UVs and indices and the original compressed WebP texture payloads; the local SHA-256 manifest identifies exact original packs and generated files. No proprietary third-party asset was introduced.

## Comparison scope and limits

One canonical Selva Escura. Original 144×144 m terrain, 192×192 quads/37,249 vertices, limits ±56 m, spawn (0,43), exit (0,-43), bridge crossing z=16, all 252 original scenery records and 224 original obstacles, 3 faróis and secondary star, and 4 enemy spawn positions are kept. No invented underground route in this parity map. The old continuous-cavern prototype has separate source.

Native PlayCanvas renders the same data using single native terrain geometry split by surface material, honest native bridge/side tread supports, the original authored vegetation mesh and LOD transforms, native instancing, and a rebuilt silhouette of the seeded distant city, decorative architecture and objective markers. Surface shaders, water dynamics/reflections, weather, postprocessing, animation, and the collision implementation are intentionally not imported. Material mixing, sky gradient, fog/light response, farol shapes and skyline shading are approximations, not pixel-identical claims. Grass grouping/LOD visibility differs; original placement input is preserved. A stable seed makes engine comparison repeatable but does not represent every random Selva visit. Combat, quests, and other chapters are separate gameplay work.

Native headless tests verify all 589 original height queries, original file checksums, actual native terrain vertices/73,728 triangles, and controller traversal of the original bridge in both directions. They cannot establish rendered graphical similarity, frame rate, browser texture decoding or subjective playfeel.

## Canonical world-query parity

`tools/export-selva-ports-oracle.mjs /absolute/path/to/travessia` samples the
actual original `layout(0,234890)` and `blocked` entry points from the same
verified source tree into a test-only fixture: 2,090 bank/depth/player-circle/
dry-spawn queries and 2,065 closed-segment sight queries. The native world map
exposes the original seeded bank/depth functions; dry valleys outside the
river never become flooded just because they lie below the mathematical water
plane. Sight preserves Travessia's original horizontal analytic circle test
(radius .06 including both endpoints), not sampled sight or new 3D terrain
occlusion. Player circle clearance defaults to the source character's .38 m
radius. The original native step-up behavior for low scenery and slope limits
are still different from the Sofia kinematic controller; do not equate this
world-query parity to full collision-solver parity.

The three native campaign semantic replays (Chama, Geada and Laço) pass after
the correction, with the original mandatory faróis, all three guardian phases
and the exit. No gameplay fixtures or behavior were modified to achieve that.
