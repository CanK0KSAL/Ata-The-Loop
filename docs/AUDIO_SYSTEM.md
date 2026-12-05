# Audio System (Phase 1.8)

## Architecture

- `AudioManager` — channels MASTER / AMBIENCE / SFX / MUSIC; user-gesture resume
- `WebAudioBackend` / `SilentAudioBackend` — graceful failure
- `AudioManifest` — data-driven IDs, paths relative to Vite `base` (`./`)
- `SpatialEmitter` — positional handle API (silent until assets exist)
- `DoorAudioBinding` — state-change driven door SFX
- `FootstepSystem` — grounded travel distance cadence (not WASD alone)

## Asset policy

No audio files are bundled in Week 1. Manifest entries use `available: false` and `path: null` to avoid 404 spam. Missing assets never crash gameplay or block observation attempts.

## Settings

Pause overlay: master / effects / ambience sliders, subtitles toggle, optional sound captions flag (captions content deferred until recordings exist).

## Lifecycle

Start gesture → resume context. Pause → suspend. Transition/restart → cancel obsolete playback. Victory → stop obsolete gameplay audio.

See `docs/AUDIO_DISCOVERY.md` for future recording evaluation.
