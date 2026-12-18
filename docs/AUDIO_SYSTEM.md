# Audio System

## Architecture

- `AudioManager` — channels MASTER / AMBIENCE / SFX / MUSIC; user-gesture resume
- `WebAudioBackend` / `SilentAudioBackend` — graceful failure
- `AudioManifest` — data-driven IDs, paths relative to Vite `base` (`./`)
- `SpatialEmitter` — positional handle API (silent until assets exist)
- `DoorAudioBinding` consumes manual motion events after each simulation step. A leaf leaving the closed pose requests one opening sound. Only a completed manual close requests an impact. Directed motion, corrections and restores are silent.
- `FootstepSystem` measures grounded travel using the controller's sprint decision. Spawn, loop arrival, recovery and DEV relocation rebase the sample before measuring displacement.

## Asset policy

Playback and asset decoding are still placeholders. No audio files are bundled. Manifest entries use `available: false` and `path: null` to avoid 404 spam. Missing assets never crash gameplay or block observation attempts.

## Settings

Pause overlay: master / effects / ambience sliders, subtitles toggle, optional sound captions flag (captions content deferred until recordings exist).

## Lifecycle

Start requests audio activation. Pause freezes gameplay events and suspends the context. Observation changes discard old motion events. Restart and victory reset the audio manager. Tests count requests before the silent asset fallback.

See `docs/AUDIO_DISCOVERY.md` for future recording evaluation.
