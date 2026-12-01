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

  register(groupId: string, light: Light, baseIntensity?: number): void {
    this.entries.push({
      groupId,
      light,
      baseIntensity: baseIntensity ?? light.intensity,
      enabled: true,
    })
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

  /** Apply current profile × enable flags to all registered lights. */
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
      entry.light.intensity = entry.baseIntensity * scale
    }
  }

  clear(): void {
    this.entries.length = 0
    this.manualDisabled.clear()
  }
}
