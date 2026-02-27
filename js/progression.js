// ============================
// Progression System (Infinite, Fence-based)
// ============================

import * as THREE from 'three';

export class Progression {
    constructor(terrain, resourceManager) {
        this.terrain = terrain;
        this.resourceManager = resourceManager;
        this.onUnlock = null;
    }

    onFenceExpanded(fenceLevel) {
        // Each fence level unlocks the next zone
        const zoneIndex = fenceLevel;

        // If we've run out of predefined zones, generate a new one
        if (zoneIndex >= this.terrain.zones.length) {
            this.terrain.generateNewZone(zoneIndex);
        }

        const zone = this.terrain.zones[zoneIndex];
        if (zone && !zone.unlocked) {
            const success = this.terrain.unlockZone(zone.id);
            if (success) {
                this.resourceManager.spawnTreesForNewZone(zone);
                if (this.onUnlock) {
                    this.onUnlock(zone);
                }
            }
        }
    }

    getUnlockedZoneCount() {
        return this.terrain.zones.filter(z => z.unlocked).length;
    }

    getTotalZoneCount() {
        return this.terrain.zones.length;
    }
}
