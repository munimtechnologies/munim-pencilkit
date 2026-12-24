## [1.19.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.18.1...v1.19.0) (2026-12-24)

### ✨ Features

* PaperKitView and headless PaperKit documents (iOS 26+) ([8252c64](https://github.com/munimtechnologies/munim-pencilkit/commit/8252c647fb1289be34a697ba7ab6cefda91fb46c))
* PencilKit viewport, whole-drawing edits, interpolated strokes and more tool picker options ([42b3576](https://github.com/munimtechnologies/munim-pencilkit/commit/42b3576ca8c6712b33ec847b90456f6d1e7fda4f))

### 📚 Documentation

* Munim Technologies star-repo image instead of Expo's ([ca360a2](https://github.com/munimtechnologies/munim-pencilkit/commit/ca360a21c87a1b0bd987077dbdf56257bf37d6ab))
* PaperKit selection needs the lasso tool; readable PaperKit errors in JS ([620be9c](https://github.com/munimtechnologies/munim-pencilkit/commit/620be9c9aba92ad9d70aba863f58182fb8714ad1))

### 🛠️ Other changes

* **deps:** React Native 0.89.1, security overrides for cross-spawn, glob, minimatch, terser and joi ([fd39186](https://github.com/munimtechnologies/munim-pencilkit/commit/fd39186bdcc33ab3ddb1c9726da68db64e6a5554))
* **example:** PaperKit demo and self-test checks ([06f1d48](https://github.com/munimtechnologies/munim-pencilkit/commit/06f1d48b9de640d2565323abe2478bf16f9166c6))
* **example:** Podfile.lock for React Native 0.89.1 ([4ce23da](https://github.com/munimtechnologies/munim-pencilkit/commit/4ce23dafceb6e0e70745ad9306995b44f6761378))

## [1.18.1](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.18.0...v1.18.1) (2026-11-17)

### 🛠️ Other changes

* **deps:** patch vulnerable dev dependencies (undici, addressable) ([#20](https://github.com/munimtechnologies/munim-pencilkit/issues/20)) ([93410db](https://github.com/munimtechnologies/munim-pencilkit/commit/93410db106e91a2612ab73624d04f827bcc6651c))

## [1.18.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.17.1...v1.18.0) (2026-11-16)

### ✨ Features

* binary drawing archives, Apple Pencil sample stream, Pencil Pro feedback and preferences, zoom ([51ca3c7](https://github.com/munimtechnologies/munim-pencilkit/commit/51ca3c7d0ad2162aa46d5b41e56ce93d0c99d3f5))
* **example:** binary archive, sample stream, Pencil Pro feedback and zoom demos; CI package checks ([012fb30](https://github.com/munimtechnologies/munim-pencilkit/commit/012fb30c1f477dceb3e7a3b154a512dd1c98b2c5))

### 🐛 Bug Fixes

* **example:** archive round-trip self-test compares strokes, not re-encoded byte counts ([2d5e8c9](https://github.com/munimtechnologies/munim-pencilkit/commit/2d5e8c9a1e9ed4833f189a358eabe22ec71a249d))
* **example:** typed performance.now lookup ([58adf5c](https://github.com/munimtechnologies/munim-pencilkit/commit/58adf5c99fe41e953e46dffe3c1f8a3147911de0))

### 🛠️ Other changes

* bump to React Native 0.88.1, Nitro 0.37.2, semantic-release 26, ESLint 10, Jest 30 ([82fcd2e](https://github.com/munimtechnologies/munim-pencilkit/commit/82fcd2e85311770d9daa45e205bd16f6261abeba))
* **example:** Podfile.lock for React Native 0.88.1 / Nitro 0.37.2 ([d63c38a](https://github.com/munimtechnologies/munim-pencilkit/commit/d63c38aa18544d099f47c57d211052d809e930c5))
* regenerate nitrogen 0.37.2 output and lockfile ([e1e36a8](https://github.com/munimtechnologies/munim-pencilkit/commit/e1e36a8b08e95435ee99c18e9258fed8299cc15e))
* TypeScript 6 config (explicit jest types, no baseUrl) ([ffbde83](https://github.com/munimtechnologies/munim-pencilkit/commit/ffbde83b82ff29f5f01c296fd198e9a0717ce641))

## [1.17.1](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.17.0...v1.17.1) (2026-10-17)

### 🐛 Bug Fixes

* accept react-native-nitro-modules 0.36.5 again ([d106e28](https://github.com/munimtechnologies/munim-pencilkit/commit/d106e28c63e80714b9aa63930e7eeddcda46e457)), closes [margelo/nitro#1573](https://github.com/margelo/nitro/issues/1573)

## [1.17.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.16.0...v1.17.0) (2026-10-17)

### ✨ Features

* React Native 0.88 and Nitro Modules 0.37.1 ([#18](https://github.com/munimtechnologies/munim-pencilkit/issues/18)) ([5aa7a0e](https://github.com/munimtechnologies/munim-pencilkit/commit/5aa7a0e3f00cfc69dfaa26700120c8cde0f959d2))

### 📚 Documentation

* fix the README install steps (iOS 17.5 target, Expo SDK, phantom settings) ([#17](https://github.com/munimtechnologies/munim-pencilkit/issues/17)) ([1039959](https://github.com/munimtechnologies/munim-pencilkit/commit/1039959fa701e3315564d711852df9f3c0e61fe4))

## [1.16.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.15.0...v1.16.0) (2026-10-03)

### ✨ Features

* iOS 27 PencilKit stroke ids, selection, erasePath, Bezier paths and handwriting recognition ([#16](https://github.com/munimtechnologies/munim-pencilkit/issues/16)) ([f04a03d](https://github.com/munimtechnologies/munim-pencilkit/commit/f04a03d8fe87c04f7593c68c5b4165818a0d58e4))

### 🛠️ Other changes

* **deps:** React Native CLI 20.2 in the example (fast-xml-parser 5, GHSA fix) ([72ebe08](https://github.com/munimtechnologies/munim-pencilkit/commit/72ebe08e73b591f6b0f4bf644d42016621146d73))

## [1.15.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.14.1...v1.15.0) (2026-09-19)

### ✨ Features

* add stroke access, async API, content versions, and iOS 18 tool items ([c787130](https://github.com/munimtechnologies/munim-pencilkit/commit/c787130eb19520f03dca5d28914b9a189a7e7e37))

### 🐛 Bug Fixes

* compile the iOS 26 ink and stroke-threshold paths only with the iOS 26 SDK ([d26d8b6](https://github.com/munimtechnologies/munim-pencilkit/commit/d26d8b6f5e2f21e01de62b78e013f220772e2276)), closes [#available](https://github.com/munimtechnologies/munim-pencilkit/issues/available) [#if](https://github.com/munimtechnologies/munim-pencilkit/issues/if)
* import NitroModules for Promise and avoid window-less screen and responder lookups ([053a7ca](https://github.com/munimtechnologies/munim-pencilkit/commit/053a7caa3b47a7070b56563590eb5e07aadf84ea))
* make the ink type switch exhaustive ([47ba01e](https://github.com/munimtechnologies/munim-pencilkit/commit/47ba01e24b6855b431fb82206e2e1ad743fd1933))

### 📚 Documentation

* document strokes, async API, content versions, and tool picker focus ([49a1a72](https://github.com/munimtechnologies/munim-pencilkit/commit/49a1a72d1613eae624094c96f1b07cab787cd0c4))

### 🛠️ Other changes

* **example:** add stroke, tool item, and focus demos ([3d2e2f3](https://github.com/munimtechnologies/munim-pencilkit/commit/3d2e2f389f9396db08441010dfa935d60232d313))
* **example:** adopt the UIScene lifecycle ([4d56827](https://github.com/munimtechnologies/munim-pencilkit/commit/4d568275ee7e27628fb03a368449f89d15666270))
* **example:** upgrade React Native to 0.86.3 ([94552a9](https://github.com/munimtechnologies/munim-pencilkit/commit/94552a9e2266d689d55174150658deb9f3a61691))
* silence never-mutated warning in StylusDrawingView ([6e12c0e](https://github.com/munimtechnologies/munim-pencilkit/commit/6e12c0e8f1d3bdf9287bafea31f1ace5d86df90a))
* sync package-lock with the release ([6953057](https://github.com/munimtechnologies/munim-pencilkit/commit/69530571e2f7f809343128f6317275aa94c8686d))

## [1.14.1](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.14.0...v1.14.1) (2026-09-14)

### 🛠️ Other changes

* **deps:** patch js-yaml and joi Dependabot alerts ([193e3fb](https://github.com/munimtechnologies/munim-pencilkit/commit/193e3fb9e257f713ac3c0669a32ab1b9ad2c9e27))
* **deps:** update browserslist to 4.28.9 for GHSA-c83g-rgw3-j3cx and GHSA-73wf-gq98-2v4g ([d0b8472](https://github.com/munimtechnologies/munim-pencilkit/commit/d0b84728116b59a6510ba1e5aaa02d62c4b766ba))
* sync package-lock with the release ([ad1685d](https://github.com/munimtechnologies/munim-pencilkit/commit/ad1685d40e0de00f6fd41fd1d4ed928a34b6b609))

## [1.14.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.13.2...v1.14.0) (2026-09-05)

### ✨ Features

* **ios:** add scrollEnabled config and support the iOS 26 reed ink ([73aa00c](https://github.com/munimtechnologies/munim-pencilkit/commit/73aa00c3bc8a8502ed4024a85ce56ec9e0c0e6f6))

### 🐛 Bug Fixes

* **deps:** resolve Dependabot alerts in dev/example dependencies ([a77f516](https://github.com/munimtechnologies/munim-pencilkit/commit/a77f516e2db755c6eea02c1e1dd8bd817d3b1480))

### 🛠️ Other changes

* sync package-lock version ([911a9c2](https://github.com/munimtechnologies/munim-pencilkit/commit/911a9c21ff3294d814cd6dedb7b0ce74a02f214f))
* upgrade Nitro to 0.36.5 and fix repository metadata ([7afc807](https://github.com/munimtechnologies/munim-pencilkit/commit/7afc807cb9b9ba8176dd3f90062f6331c2aeda2e)), closes [margelo/nitro#1573](https://github.com/margelo/nitro/issues/1573)

## [1.13.2](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.13.1...v1.13.2) (2026-08-15)

### 🛠️ Other changes

* switch license from MIT to Apache-2.0 ([c212bd6](https://github.com/munimtechnologies/munim-pencilkit/commit/c212bd655732cea8841b74495d07e5c8cd726dc5))

## [1.13.1](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.13.0...v1.13.1) (2026-08-12)

### 🐛 Bug Fixes

* make PKCanvasView transparent so paper templates behind the canvas stay visible ([68ffecb](https://github.com/munimtechnologies/munim-pencilkit/commit/68ffecb07a58ce26e1242f3536283373fdba5d86))

### 🛠️ Other changes

* sync package-lock version ([309e083](https://github.com/munimtechnologies/munim-pencilkit/commit/309e083269529a0565a68f1a10504e69b61284bf))

## [1.13.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.12.34...v1.13.0) (2026-08-12)

### ✨ Features

* document export/import, tool selection and picker control, drawing event overhaul, and custom stylus undo/redo ([1472d33](https://github.com/munimtechnologies/munim-pencilkit/commit/1472d333c328f02a50ccb430e6c961bb5aa677bb))

### 🐛 Bug Fixes

* point repository at munimtechnologies org ([ca4511c](https://github.com/munimtechnologies/munim-pencilkit/commit/ca4511c7366a983dddf6fa5c332c0dc642654684))

### 🛠️ Other changes

* drop GitHub Actions; release locally via release:local ([a33a8ac](https://github.com/munimtechnologies/munim-pencilkit/commit/a33a8acb2a7bb76e2d6b76b648ede80e536d03da))
* **release:** 1.13.0 [skip ci] ([94cdef9](https://github.com/munimtechnologies/munim-pencilkit/commit/94cdef9d21275a3dd9f3a72a89426bd0c577d3f1))
* **release:** 1.13.1 [skip ci] ([a3eaf2c](https://github.com/munimtechnologies/munim-pencilkit/commit/a3eaf2ca1fa18f37114ce8a34c382668b438609d))
* restore GitHub Actions workflows ([b86a9af](https://github.com/munimtechnologies/munim-pencilkit/commit/b86a9afac0c290ba66a06ee01018b4ac5156ade8))

## [1.13.1](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.13.0...v1.13.1) (2026-08-12)

### 🛠️ Other changes

* restore GitHub Actions workflows ([b86a9af](https://github.com/munimtechnologies/munim-pencilkit/commit/b86a9afac0c290ba66a06ee01018b4ac5156ade8))

## [1.13.0](https://github.com/munimtechnologies/munim-pencilkit/compare/v1.12.34...v1.13.0) (2026-08-12)

### ✨ Features

* document export/import, tool selection and picker control, drawing event overhaul, and custom stylus undo/redo ([1472d33](https://github.com/munimtechnologies/munim-pencilkit/commit/1472d333c328f02a50ccb430e6c961bb5aa677bb))

### 🐛 Bug Fixes

* point repository at munimtechnologies org ([ca4511c](https://github.com/munimtechnologies/munim-pencilkit/commit/ca4511c7366a983dddf6fa5c332c0dc642654684))

### 🛠️ Other changes

* drop GitHub Actions; release locally via release:local ([a33a8ac](https://github.com/munimtechnologies/munim-pencilkit/commit/a33a8acb2a7bb76e2d6b76b648ede80e536d03da))
