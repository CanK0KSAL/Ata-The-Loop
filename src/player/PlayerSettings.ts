/**
 * Tunable first-person locomotion and look settings.
 * Defaults target a grounded horror pace, not a shooter feel.
 */
export interface PlayerSettings {
  /** Standing eye height in metres. */
  eyeHeight: number
  /** Horizontal walk speed in metres per second. */
  walkSpeed: number
  /** Horizontal sprint speed in metres per second. */
  sprintSpeed: number
  /** Multiplier applied to PointerLockControls look sensitivity. */
  mouseSensitivity: number
  /** Camera vertical field of view in degrees. */
  fov: number
  /** Max look pitch from horizontal, in radians. */
  maxPitchRadians: number
  /** How quickly velocity rises toward the target speed (m/s²). */
  acceleration: number
  /** How quickly velocity falls when input stops (m/s²). */
  deceleration: number
  /** Enable procedural walk bob. */
  headBobEnabled: boolean
  /** Vertical bob amplitude while walking (metres). */
  headBobWalkAmplitude: number
  /** Vertical bob amplitude while sprinting (metres). */
  headBobSprintAmplitude: number
  /** Walk bob cycles per second at full walk speed. */
  headBobWalkFrequency: number
  /** Sprint bob cycles per second at full sprint speed. */
  headBobSprintFrequency: number
  /** How fast bob fades out after stopping. */
  headBobReturnSpeed: number
  /** Downward acceleration while airborne (m/s²). */
  gravity: number
  /** Capsule height in metres. */
  capsuleHeight: number
  /** Capsule radius in metres. */
  capsuleRadius: number
}

export const DEFAULT_PLAYER_SETTINGS: Readonly<PlayerSettings> = {
  eyeHeight: 1.7,
  walkSpeed: 2.4,
  sprintSpeed: 4.2,
  mouseSensitivity: 0.85,
  fov: 75,
  maxPitchRadians: (85 * Math.PI) / 180,
  acceleration: 14,
  deceleration: 22,
  headBobEnabled: true,
  headBobWalkAmplitude: 0.018,
  headBobSprintAmplitude: 0.03,
  headBobWalkFrequency: 1.55,
  headBobSprintFrequency: 1.85,
  headBobReturnSpeed: 8,
  gravity: 18,
  capsuleHeight: 1.8,
  capsuleRadius: 0.3,
}
