// ============================
// Resource System - Trees (Thick/Thin Variety)
// ============================

import * as THREE from 'three';

class Tree {
    constructor(scene, x, z, config) {
        this.scene = scene;
        this.alive = true;
        this.thickness = config.thickness || 1.0; // 0.5 = thin, 1.0 = normal, 1.8 = thick
        this.maxHealth = Math.ceil(2 + this.thickness * 3); // thin=3, thick=7
        this.health = this.maxHealth;
        this.woodAmount = Math.ceil(this.thickness * (config.woodPerTree || 2));
        this.chopTimeMultiplier = 0.6 + this.thickness * 0.5; // thin=0.85, thick=1.5
        this.respawnTime = 6 + this.thickness * 3;
        this.respawnTimer = 0;
        this.zoneId = config.zoneId;
        this.originalY = 0;
        this.fallProgress = 0;
        this.isFalling = false;
        this.originalX = x;
        this.originalZ = z;

        this.group = new THREE.Group();
        this.group.position.set(x, 0, z);

        this._build(config);
        scene.add(this.group);
    }

    _build(config) {
        const t = this.thickness;

        // Trunk — size based on thickness
        const trunkH = (1.5 + Math.random() * 1.0) * (0.7 + t * 0.5);
        const trunkR = (0.08 + Math.random() * 0.05) * (0.5 + t * 0.8);
        const trunkGeo = new THREE.CylinderGeometry(trunkR * 0.7, trunkR, trunkH, 8);
        const trunkColor = config.treeColor || 0x4a3520;
        const trunkMat = new THREE.MeshStandardMaterial({
            color: trunkColor,
            roughness: 0.9
        });
        this.trunk = new THREE.Mesh(trunkGeo, trunkMat);
        this.trunk.position.y = trunkH / 2;
        this.trunk.castShadow = true;
        this.group.add(this.trunk);
        this.trunkHeight = trunkH;
        this.trunkColor = trunkColor;

        // Canopy layers — thicker trees have more & bigger canopies
        const canopyColor = config.canopyColor || 0x2d7a1e;
        const canopyCount = Math.ceil(1.5 + t * 1.2);

        for (let i = 0; i < canopyCount; i++) {
            const radius = (0.6 + Math.random() * 0.4) * (0.6 + t * 0.6) - i * 0.2;
            const coneH = (1.0 + Math.random() * 0.4) * (0.7 + t * 0.4);
            const canopyGeo = new THREE.ConeGeometry(Math.max(0.3, radius), coneH, 8);
            const canopyMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color(canopyColor).offsetHSL(0, 0, (Math.random() - 0.5) * 0.1),
                roughness: 0.85
            });
            const canopy = new THREE.Mesh(canopyGeo, canopyMat);
            canopy.position.y = trunkH + i * 0.7 - 0.2;
            canopy.castShadow = true;
            canopy.receiveShadow = true;
            this.group.add(canopy);
        }

        // Random rotation for variety
        this.group.rotation.y = Math.random() * Math.PI * 2;

        // Scale — thick trees are taller overall
        const baseScale = (0.7 + Math.random() * 0.3) * (0.7 + t * 0.35);
        this.group.scale.setScalar(baseScale);
        this.baseScale = baseScale;
    }

    get position() {
        return this.group.position;
    }

    hit() {
        if (!this.alive) return 0;

        this.health--;

        // Shake effect
        this.group.position.x = this.originalX + (Math.random() - 0.5) * 0.12;
        this.group.position.z = this.originalZ + (Math.random() - 0.5) * 0.12;

        // Visual damage — trunk darkens
        if (this.trunk.material) {
            const dmgRatio = 1 - (this.health / this.maxHealth);
            this.trunk.material.color.lerp(new THREE.Color(0x8B4513), dmgRatio * 0.5);
        }

        if (this.health <= 0) {
            this.alive = false;
            this.isFalling = true;
            this.fallProgress = 0;
            return this.woodAmount;
        }
        return 0;
    }

    update(delta) {
        // Falling animation
        if (this.isFalling) {
            this.fallProgress += delta * 2;
            this.group.rotation.z = this.fallProgress * (Math.PI / 2);
            this.group.position.y = -this.fallProgress * 0.5;

            if (this.fallProgress >= 1) {
                this.isFalling = false;
                this.group.visible = false;
                this.respawnTimer = this.respawnTime;
            }
        }

        // Respawn
        if (!this.alive && !this.isFalling && this.respawnTimer > 0) {
            this.respawnTimer -= delta;
            if (this.respawnTimer <= 0) {
                this._respawn();
            }
        }

        // Gentle sway for alive trees
        if (this.alive && !this.isFalling) {
            this.group.rotation.z = Math.sin(Date.now() * 0.001 + this.originalX) * 0.015;
            // Restore position after shake
            this.group.position.x += (this.originalX - this.group.position.x) * 0.1;
            this.group.position.z += (this.originalZ - this.group.position.z) * 0.1;
        }
    }

    _respawn() {
        this.alive = true;
        this.health = this.maxHealth;
        this.group.visible = true;
        this.group.rotation.z = 0;
        this.group.position.set(this.originalX, 0, this.originalZ);
        this.fallProgress = 0;

        // Reset trunk color
        if (this.trunk.material) {
            this.trunk.material.color.set(this.trunkColor);
        }

        // Scale-up animation
        this.group.scale.setScalar(0.01);
        this._growAnimation();
    }

    _growAnimation() {
        const targetScale = this.baseScale;
        const grow = () => {
            if (this.group.scale.x < targetScale) {
                this.group.scale.addScalar(0.02);
                requestAnimationFrame(grow);
            } else {
                this.group.scale.setScalar(targetScale);
            }
        };
        grow();
    }
}

export class ResourceManager {
    constructor(scene, terrain) {
        this.scene = scene;
        this.terrain = terrain;
        this.trees = [];
        this.floatingTexts = [];

        this._spawnTrees();
    }

    _spawnTrees() {
        for (const zone of this.terrain.zones) {
            if (!zone.unlocked) continue;
            this._spawnTreesForZone(zone);
        }
    }

    _spawnTreesForZone(zone) {
        const b = zone.bounds;
        const padding = 3;
        const isCampZone = zone.id === 0;
        const tier = zone.tier || 1;

        // 5 tiers of tree thickness, distribution shifts with zone tier
        // tier 1: mostly fine/medium, tier 5+: lots of huge/colossal
        const getThickness = () => {
            const roll = Math.random();
            // Cumulative probability thresholds shift with tier
            const colossalChance = Math.min(0.02 + tier * 0.04, 0.25);    // 2%→25%
            const hugeChance = colossalChance + Math.min(0.05 + tier * 0.05, 0.25); // 5%→25%
            const largeChance = hugeChance + Math.min(0.15 + tier * 0.03, 0.25);     // 15%→25%
            const mediumChance = largeChance + 0.35;                       // 35% (fixed)
            // rest = fine

            if (roll < colossalChance) return 2.6 + Math.random() * 0.9;   // 🏔️ colossal: 2.6–3.5
            if (roll < hugeChance) return 1.8 + Math.random() * 0.7;       // 🌴 huge: 1.8–2.5
            if (roll < largeChance) return 1.2 + Math.random() * 0.5;      // 🌳 large: 1.2–1.7
            if (roll < mediumChance) return 0.7 + Math.random() * 0.4;     // 🌲 medium: 0.7–1.1
            return 0.3 + Math.random() * 0.3;                              // 🌱 fine: 0.3–0.6
        };

        for (let i = 0; i < zone.treeCount; i++) {
            let x, z;
            let attempts = 0;
            do {
                x = b.minX + padding + Math.random() * (b.maxX - b.minX - padding * 2);
                z = b.minZ + padding + Math.random() * (b.maxZ - b.minZ - padding * 2);
                attempts++;
            } while (isCampZone && Math.sqrt(x * x + z * z) < 10 && attempts < 30);

            const thickness = getThickness();

            const tree = new Tree(this.scene, x, z, {
                treeColor: zone.treeColor,
                canopyColor: zone.canopyColor,
                woodPerTree: zone.woodPerTree,
                zoneId: zone.id,
                thickness: thickness
            });
            this.trees.push(tree);
        }
    }

    spawnTreesForNewZone(zone) {
        this._spawnTreesForZone(zone);
    }

    update(delta) {
        for (const tree of this.trees) {
            tree.update(delta);
        }

        // Update floating texts
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.life -= delta;
            ft.mesh.position.y += delta * 2;
            ft.mesh.material.opacity = Math.max(0, ft.life / ft.maxLife);
            if (ft.life <= 0) {
                this.scene.remove(ft.mesh);
                ft.mesh.geometry.dispose();
                ft.mesh.material.dispose();
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    // Remove trees inside a square area (camp fence)
    removeTreesInRange(center, half) {
        for (let i = this.trees.length - 1; i >= 0; i--) {
            const tree = this.trees[i];
            const dx = Math.abs(tree.position.x - center.x);
            const dz = Math.abs(tree.position.z - center.z);
            if (dx <= half && dz <= half) {
                this.scene.remove(tree.group);
                // Dispose geometry/materials
                tree.group.traverse((child) => {
                    if (child.geometry) child.geometry.dispose();
                    if (child.material) child.material.dispose();
                });
                this.trees.splice(i, 1);
            }
        }
    }

    findNearestTree(playerPos, range = 4) {
        let nearest = null;
        let nearestDist = range;

        for (const tree of this.trees) {
            if (!tree.alive) continue;
            const d = playerPos.distanceTo(tree.position);
            if (d < nearestDist) {
                nearestDist = d;
                nearest = tree;
            }
        }
        return nearest;
    }

    showWoodCollected(position, amount) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.font = 'bold 40px Outfit, sans-serif';
        ctx.fillStyle = '#ffcc44';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText(`+${amount}`, 64, 45);
        ctx.fillText(`+${amount}`, 64, 45);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(2.5, 1.25, 1);
        sprite.position.copy(position);
        sprite.position.y += 3;
        this.scene.add(sprite);

        this.floatingTexts.push({
            mesh: sprite,
            life: 1.5,
            maxLife: 1.5
        });
    }

    showCoinCollected(position, amount) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.font = 'bold 38px Outfit, sans-serif';
        ctx.fillStyle = '#ffdd00';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText(`+$${amount}`, 64, 45);
        ctx.fillText(`+$${amount}`, 64, 45);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(2.5, 1.25, 1);
        sprite.position.copy(position);
        sprite.position.y += 3;
        this.scene.add(sprite);

        this.floatingTexts.push({
            mesh: sprite,
            life: 1.5,
            maxLife: 1.5
        });
    }
}
