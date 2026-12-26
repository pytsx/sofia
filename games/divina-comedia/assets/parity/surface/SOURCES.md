# Selva PBR surface data

The existing parity diffuse maps are the actual Travessia material files
(documented in ../SOURCES.md). These additional normal (OpenGL tangent-space)
and roughness maps are from those **same** original CC0 Poly Haven texture sets:

- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) — ground normal and roughness.
- [Mossy Rock](https://polyhaven.com/a/mossy_rock) — cliff and stone normal and roughness.
- [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) — path normal and roughness. The normal is reused from the previously verified layered-forest asset, not duplicated.

[Poly Haven license](https://polyhaven.com/license) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode).
All six original 1K JPEG maps are byte-for-byte unmodified; their published
provider URL, byte count and API MD5, independently checked local SHA-256, and
license appear in sources.json. Native regression tests check these bytes and
JPEG dimensions. No proprietary asset or external runtime CDN dependency is
introduced. New downloaded texture files total 3,834,938 bytes; the existing
Forest Ground 04 normal is 1,326,812 bytes and is shared rather than copied.

The authored water normal is generated at 256×256 from six periodic
height-gradient components in legacy-selva-surface.js, with normalized RGB
tangent vectors. It is original mathematical texture data, not an external
recording/image or a new rendering engine. The 64×64 radial marker alpha
gradient in legacy-selva-markers.js follows the existing Travessia source glow
stops and is rendered by a native depth-tested additive material.

## Rendering choices

- Native PlayCanvas StandardMaterial uses nonmetal dielectric normals and
  roughness (linear data maps, roughness inversion via glossInvert); original
  color maps use sRGB as in Travessia. The water uses a native Fresnel response
  and translucent material, with two independently offset samples of the
  **same** periodic normal texture in full quality, one sample in low quality.
- Offsets follow the original +0.52/+0.04 m/s river current at the canonical
  map's 0.55 repeat/m UV scale, from the host's one deterministic simulation
  clock. Rain modulates roughness/bumpiness only, without geometry or physics
  changes. Full quality loads three normal and three roughness textures;
  low quality loads the normals but uses bounded scalar roughness. Approximate
  uncompressed RGBA8+mip data texture memory is ~32 MiB full/~16 MiB low
  (excluding original diffuse textures); actual GPU allocation depends on
  the browser/backend.
- All terrain vertices, bridge supports, water vertices, original coordinates,
  world collision, campaign and map data are unchanged. Native farol glyphs
  use the original time-dependent height, spin, active pulse and radial aura.
- This does **not** restore Travessia's exact custom reflection/refraction,
  wet-material mixing, animated wave geometry, water contact wakes or shader
  lighting. No screen-grab, dynamic refraction, extra reflection cameras,
  new particle engine, or additional world simulation was introduced.
  Browser texture decoding, rendered parity and GPU frame rate require
  graphical acceptance; native headless tests are not screenshots.

## Local CPU sample

Three fresh worlds per profile, alternating before/after for 3,000 measured
headless map-update calls, same 60 Hz camera route after 200 warmup calls:
full p95 0.039→0.097 ms, low p95 0.038→0.074 ms. Surface-only p95 0.021/0.024 ms.
This measures JavaScript scene/material updates, **not** draw time or GPU FPS;
there are no external texture uploads in the NullGraphicsDevice. Local timing
can vary significantly; no speedup claim.

In a separate 3,000-call headless sample including native
`StandardMaterial.prepareForRender` (uniform transform preparation, no draw),
surface-only p95 was 0.089 ms full and 0.052 ms low. The native regression
asserts that the transformed UV uniform changes, not just the JavaScript
offset vector.
