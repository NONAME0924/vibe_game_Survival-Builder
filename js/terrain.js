// ============================
// Terrain & Zone Management (Grid-based, Infinite)
// ============================

import * as THREE from 'three';

const ZONE_SIZE = 50; // each zone is 50×50 units

// Spiral order for zone expansion (grid offsets from center)
// right, down, left, up, then spiral outward
function getSpiralGridPosition(index) {
    if (index === 0) return { col: 0, row: 0 };

    let col = 0, row = 0;
    let direction = 0; // 0=right, 1=down, 2=left, 3=up
    let stepsInDir = 1;
    let stepsTaken = 0;
    let turnCount = 0;

    for (let i = 0; i < index; i++) {
        switch (direction) {
            case 0: col++; break; // right
            case 1: row++; break; // down (+Z)
            case 2: col--; break; // left
            case 3: row--; break; // up (-Z)
        }
        stepsTaken++;
        if (stepsTaken >= stepsInDir) {
            stepsTaken = 0;
            direction = (direction + 1) % 4;
            turnCount++;
            if (turnCount % 2 === 0) stepsInDir++;
        }
    }
    return { col, row };
}

export class Terrain {
    constructor(scene) {
        this.scene = scene;
        this.zones = [];
        this.barriers = [];
        this._nextZoneId = 0;
        this._usedGridCells = new Set(); // track occupied grid cells

        this._createGround();
        this._defineZones();
    }

    _createGround() {
        const groundGeo = new THREE.PlaneGeometry(400, 400, 60, 60);
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x4a8c3f,
            roughness: 0.95,
            metalness: 0.0
        });

        const pos = groundGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            pos.setZ(i, (Math.sin(x * 0.1) * Math.cos(y * 0.1)) * 0.3);
        }
        groundGeo.computeVertexNormals();

        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        for (let i = 0; i < 200; i++) {
            const size = 0.3 + Math.random() * 0.4;
            const grassGeo = new THREE.PlaneGeometry(size, size * 1.5);
            const grassMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color().setHSL(0.28 + Math.random() * 0.06, 0.6, 0.35 + Math.random() * 0.15),
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.8
            });
            const grass = new THREE.Mesh(grassGeo, grassMat);
            grass.position.set(
                (Math.random() - 0.5) * 120,
                size * 0.75,
                (Math.random() - 0.5) * 120
            );
            grass.rotation.y = Math.random() * Math.PI;
            this.scene.add(grass);
        }
    }

    _gridBounds(col, row) {
        return {
            minX: col * ZONE_SIZE - ZONE_SIZE / 2,
            maxX: col * ZONE_SIZE + ZONE_SIZE / 2,
            minZ: row * ZONE_SIZE - ZONE_SIZE / 2,
            maxZ: row * ZONE_SIZE + ZONE_SIZE / 2
        };
    }

    _defineZones() {
        // Zone 0 - Camp at grid (0, 0)
        const pos0 = getSpiralGridPosition(0); // (0, 0)
        this._usedGridCells.add(`${pos0.col},${pos0.row}`);
        this._addZone({
            name: '森林營地',
            tier: 1,
            bounds: this._gridBounds(pos0.col, pos0.row),
            gridCol: pos0.col,
            gridRow: pos0.row,
            unlocked: true,
            treeCount: 14,
            treeColor: 0x2d5a1e,
            canopyColor: 0x3a8a2a,
            woodPerTree: 2,
            thickTreeRatio: 0.25
        });

        // Pre-define 3 more zones at spiral positions 1, 2, 3
        const predef = [
            { name: '密林深處', tier: 2, treeCount: 20, treeColor: 0x1a4a12, canopyColor: 0x2d7a1e, woodPerTree: 3, thickTreeRatio: 0.35 },
            { name: '古老樹林', tier: 3, treeCount: 16, treeColor: 0x3d2e1a, canopyColor: 0x8a5a2a, woodPerTree: 5, thickTreeRatio: 0.45 },
            { name: '魔法森林', tier: 4, treeCount: 22, treeColor: 0x2a1a4a, canopyColor: 0x8a3a8a, woodPerTree: 8, thickTreeRatio: 0.5 }
        ];

        for (let i = 0; i < predef.length; i++) {
            const gridPos = getSpiralGridPosition(i + 1);
            this._usedGridCells.add(`${gridPos.col},${gridPos.row}`);
            this._addZone({
                ...predef[i],
                bounds: this._gridBounds(gridPos.col, gridPos.row),
                gridCol: gridPos.col,
                gridRow: gridPos.row,
                unlocked: false
            });
        }

        // Create barriers for locked zones
        this.zones.forEach(zone => {
            if (!zone.unlocked) {
                this._createBarrier(zone);
            }
        });

        this.zones.forEach(zone => {
            this._createZoneBorder(zone);
        });
    }

    _addZone(config) {
        const zone = {
            id: this._nextZoneId++,
            ...config
        };
        this.zones.push(zone);
        return zone;
    }

    // Generate a new zone at the next available grid position
    generateNewZone(index) {
        const gridPos = getSpiralGridPosition(index);
        const key = `${gridPos.col},${gridPos.row}`;

        // Safety: skip if already used (shouldn't happen with spiral)
        if (this._usedGridCells.has(key)) {
            // Find next unused position
            let tryIdx = index;
            while (this._usedGridCells.has(`${getSpiralGridPosition(tryIdx).col},${getSpiralGridPosition(tryIdx).row}`)) {
                tryIdx++;
            }
            const altPos = getSpiralGridPosition(tryIdx);
            gridPos.col = altPos.col;
            gridPos.row = altPos.row;
        }
        this._usedGridCells.add(`${gridPos.col},${gridPos.row}`);

        const names = ['迷霧叢林', '暗影之地', '龍息峽谷', '星光草原', '冰霜原野', '火山岩地', '翡翠深淵', '雲頂高原',
            '月影森林', '風暴荒野', '晶石礦區', '幽靈沼澤', '雷鳴山脈', '陽光海灣', '黃金盆地', '紫晶洞穴'];
        const ring = Math.floor(index / 8) + 1;
        const name = names[(index - 4) % names.length] + (ring > 1 ? ` ${ring}` : '');

        const treeColors = [0x1a5a12, 0x3d3e1a, 0x2a2a4a, 0x4a1a1a, 0x1a4a4a, 0x5a3a1a];
        const canopyColors = [0x2d8a1e, 0x8a6a2a, 0x8a4a8a, 0x8a2a2a, 0x2a8a8a, 0x8a6a3a];

        const colorIdx = index % treeColors.length;
        const tier = Math.min(index + 1, 10);

        const zone = this._addZone({
            name: name,
            tier: tier,
            bounds: this._gridBounds(gridPos.col, gridPos.row),
            gridCol: gridPos.col,
            gridRow: gridPos.row,
            unlocked: false,
            treeCount: 18 + Math.floor(index * 1.5) + Math.floor(Math.random() * 8),
            treeColor: treeColors[colorIdx],
            canopyColor: canopyColors[colorIdx],
            woodPerTree: Math.min(2 + index * 2, 30),
            thickTreeRatio: Math.min(0.3 + index * 0.05, 0.7)
        });

        this._createBarrier(zone);
        this._createZoneBorder(zone);

        return zone;
    }

    _createBarrier(zone) {
        const b = zone.bounds;
        const cx = (b.minX + b.maxX) / 2;
        const cz = (b.minZ + b.maxZ) / 2;
        const barrierMeshes = [];

        // Corner fog pillars
        const corners = [
            [b.minX, b.minZ], [b.maxX, b.minZ],
            [b.minX, b.maxZ], [b.maxX, b.maxZ]
        ];
        const pillarGeo = new THREE.CylinderGeometry(0.3, 0.4, 3, 8);
        const pillarMat = new THREE.MeshStandardMaterial({
            color: 0x887766, transparent: true, opacity: 0.4, roughness: 0.9
        });
        for (const [px, pz] of corners) {
            const pillar = new THREE.Mesh(pillarGeo, pillarMat.clone());
            pillar.position.set(px, 1.5, pz);
            pillar.castShadow = true;
            this.scene.add(pillar);
            barrierMeshes.push(pillar);
        }

        // Floating zone name label
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.font = 'bold 48px Outfit, sans-serif';
        ctx.fillStyle = '#ffcc66';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(`🔒 ${zone.name}`, 256, 64);
        ctx.fillText(`🔒 ${zone.name}`, 256, 64);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({
            map: texture, transparent: true, depthTest: false
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(8, 2, 1);
        sprite.position.set(cx, 4, cz);
        this.scene.add(sprite);
        barrierMeshes.push(sprite);

        zone.barrierMeshes = barrierMeshes;
    }

    _createZoneBorder(zone) {
        const b = zone.bounds;
        const points = [
            new THREE.Vector3(b.minX, 0.05, b.minZ),
            new THREE.Vector3(b.maxX, 0.05, b.minZ),
            new THREE.Vector3(b.maxX, 0.05, b.maxZ),
            new THREE.Vector3(b.minX, 0.05, b.maxZ),
            new THREE.Vector3(b.minX, 0.05, b.minZ)
        ];
        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineBasicMaterial({
            color: zone.unlocked ? 0x7aefb2 : 0xff6666,
            transparent: true, opacity: 0.3
        });
        const line = new THREE.Line(geo, mat);
        this.scene.add(line);
        zone.borderLine = line;
    }

    unlockZone(zoneId) {
        const zone = this.zones.find(z => z.id === zoneId);
        if (!zone || zone.unlocked) return false;

        zone.unlocked = true;

        if (zone.barrierMeshes) {
            zone.barrierMeshes.forEach(m => {
                this.scene.remove(m);
                if (m.geometry) m.geometry.dispose();
                if (m.material) m.material.dispose();
            });
            zone.barrierMeshes = null;
        }

        if (zone.borderLine) {
            zone.borderLine.material.color.setHex(0x7aefb2);
        }

        return true;
    }

    getPlayerZone(playerPos) {
        for (const zone of this.zones) {
            if (!zone.unlocked) continue;
            const b = zone.bounds;
            if (playerPos.x >= b.minX && playerPos.x <= b.maxX &&
                playerPos.z >= b.minZ && playerPos.z <= b.maxZ) {
                return zone;
            }
        }
        return this.zones[0];
    }

    clampPlayerPosition(pos) {
        let inAnyZone = false;
        for (const zone of this.zones) {
            if (!zone.unlocked) continue;
            const b = zone.bounds;
            if (pos.x >= b.minX && pos.x <= b.maxX &&
                pos.z >= b.minZ && pos.z <= b.maxZ) {
                inAnyZone = true;
                break;
            }
        }

        if (!inAnyZone) {
            let nearestZone = this.zones[0];
            let nearestDist = Infinity;
            for (const zone of this.zones) {
                if (!zone.unlocked) continue;
                const b = zone.bounds;
                const cx = (b.minX + b.maxX) / 2;
                const cz = (b.minZ + b.maxZ) / 2;
                const d = Math.sqrt((pos.x - cx) ** 2 + (pos.z - cz) ** 2);
                if (d < nearestDist) {
                    nearestDist = d;
                    nearestZone = zone;
                }
            }
            const b = nearestZone.bounds;
            pos.x = Math.max(b.minX + 0.5, Math.min(b.maxX - 0.5, pos.x));
            pos.z = Math.max(b.minZ + 0.5, Math.min(b.maxZ - 0.5, pos.z));
        }
    }
}
