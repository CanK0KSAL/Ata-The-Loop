import type { Light } from 'three'
import {
  getLightingProfile,
  type LightingProfile,
  type LightingProfileId,
} from './LightingProfiles'

export interface LightGroupEntry {
  groupId: string
  light: Light
  baseIntensity: number
  enabled: boolean
}

/**
 * Addressable light groups for future floor-state mood changes.
 * Fixtures keep stable entity ids separately; this registry controls intensity.
 */
export class LightGroupRegistry {
  private readonly entries: LightGroupEntry[] = []
  private profile: LightingProfile = getLightingProfile('NORMAL')
  private readonly manualDisabled = new Set<string>()
  /** Atmosphere tension lightingScale — secondary to profile groupScales. */
  private globalIntensityScale = 1

  register(groupId: string, light: Light, baseIntensity?: number): void {
    this.entries.push({
      groupId,
      light,
      baseIntensity: baseIntensity ?? light.intensity,
      enabled: true,
    })
  }

  setGlobalIntensityScale(scale: number): void {
    this.globalIntensityScale = Math.min(1.25, Math.max(0.35, scale))
    this.apply()
  }

  getGlobalIntensityScale(): number {
    return this.globalIntensityScale
  }

  getGroupIds(): string[] {
    return [...new Set(this.entries.map((e) => e.groupId))].sort()
  }

  getLightsInGroup(groupId: string): Light[] {
    return this.entries.filter((e) => e.groupId === groupId).map((e) => e.light)
  }

  setGroupEnabled(groupId: string, enabled: boolean): void {
    if (enabled) {
      this.manualDisabled.delete(groupId)
    } else {
      this.manualDisabled.add(groupId)
    }
    for (const entry of this.entries) {
      if (entry.groupId === groupId) {
        entry.enabled = enabled
      }
    }
    this.apply()
  }

  setProfile(id: LightingProfileId): void {
    this.profile = getLightingProfile(id)
    this.apply()
  }

  getProfile(): LightingProfile {
    return this.profile
  }

  /** Apply current profile × enable flags × atmosphere lightingScale. */
  apply(): void {
    const profileDisabled = new Set(this.profile.disabledGroups)
    for (const entry of this.entries) {
      const forcedOff =
        profileDisabled.has(entry.groupId) ||
        this.manualDisabled.has(entry.groupId) ||
        !entry.enabled
      if (forcedOff) {
        entry.light.intensity = 0
        continue
      }
      const scale = this.profile.groupScales[entry.groupId] ?? 1
      // Secondary corridor/stair groups feel abandonment sooner.
      const secondaryBias =
        entry.groupId.includes('secondary') || entry.groupId.includes('hemi')
          ? Math.min(1, this.globalIntensityScale * 0.92)
          : this.globalIntensityScale
      entry.light.intensity = entry.baseIntensity * scale * secondaryBias
    }
  }

  clear(): void {
    this.entries.length = 0
    this.manualDisabled.clear()
    this.globalIntensityScale = 1
  }
}
