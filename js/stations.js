// ============================
// Interaction Stations (v3 — Inside camp, rectangular range)
// ============================

import * as THREE from 'three';

class Station {
    constructor(scene, config) {
        this.scene = scene;
        this.type = config.type;
        this.label = config.label;
        this.emoji = config.emoji;
        this.range = 2.0;
        this.group = new THREE.Group();
        this.group.position.copy(config.position);

        this._build(config);
        scene.add(this.group);
    }

    _build(config) {
        // Post (shorter)
        const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.6, 8);
        const postMat = new THREE.MeshStandardMaterial({
            color: config.postColor || 0x8B6B3D, roughness: 0.85
        });
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.y = 0.8;
        post.castShadow = true;
        this.group.add(post);

        // Sign board (bigger for visibility)
        const signGeo = new THREE.BoxGeometry(1.3, 0.7, 0.06);
        const signMat = new THREE.MeshStandardMaterial({
            color: config.signColor || 0xD4A050, roughness: 0.75
        });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.y = 1.8;
        sign.castShadow = true;
        this.group.add(sign);

        // Label sprite (larger text)
        const canvas = document.createElement('canvas');
        canvas.width = 384;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.font = 'bold 52px Outfit, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(`${config.emoji} ${config.label}`, 192, 64);
        ctx.fillText(`${config.emoji} ${config.label}`, 192, 64);

        const texture = new THREE.CanvasTexture(canvas);
        const labelGeo = new THREE.PlaneGeometry(1.2, 0.5);
        const labelMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
        const labelMesh = new THREE.Mesh(labelGeo, labelMat);
        labelMesh.position.y = 1.8;
        labelMesh.position.z = 0.04;
        this.group.add(labelMesh);

        const labelBack = new THREE.Mesh(labelGeo, labelMat.clone());
        labelBack.position.y = 1.8;
        labelBack.position.z = -0.04;
        labelBack.rotation.y = Math.PI;
        this.group.add(labelBack);

        // Range indicator — rectangular outline on ground
        const rectShape = new THREE.Shape();
        const rw = this.range;
        const rh = this.range * 0.75;
        rectShape.moveTo(-rw, -rh);
        rectShape.lineTo(rw, -rh);
        rectShape.lineTo(rw, rh);
        rectShape.lineTo(-rw, rh);
        rectShape.lineTo(-rw, -rh);

        const holeShape = new THREE.Path();
        const inset = 0.12;
        holeShape.moveTo(-rw + inset, -rh + inset);
        holeShape.lineTo(rw - inset, -rh + inset);
        holeShape.lineTo(rw - inset, rh - inset);
        holeShape.lineTo(-rw + inset, rh - inset);
        holeShape.lineTo(-rw + inset, -rh + inset);
        rectShape.holes.push(holeShape);

        const ringGeo = new THREE.ShapeGeometry(rectShape);
        const ringMat = new THREE.MeshBasicMaterial({
            color: config.ringColor || 0x7aefb2,
            transparent: true, opacity: 0.0, side: THREE.DoubleSide
        });
        this.rangRing = new THREE.Mesh(ringGeo, ringMat);
        this.rangRing.rotation.x = -Math.PI / 2;
        this.rangRing.position.y = 0.03;
        this.group.add(this.rangRing);

        // Glow disc — full circle that lights up on interaction
        const glowGeo = new THREE.CircleGeometry(rw * 0.9, 32);
        const glowMat = new THREE.MeshBasicMaterial({
            color: config.ringColor || 0x7aefb2,
            transparent: true, opacity: 0.0, side: THREE.DoubleSide
        });
        this.glowDisc = new THREE.Mesh(glowGeo, glowMat);
        this.glowDisc.rotation.x = -Math.PI / 2;
        this.glowDisc.position.y = 0.02;
        this.group.add(this.glowDisc);
        this._glowIntensity = 0;

        // Ground text (for build station — shows remaining wood)
        if (config.type === 'build') {
            this._createGroundText();
        }

        // Top icon (smaller)
        this._buildIcon(config);
    }

    _createGroundText() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        this._groundCanvas = canvas;
        this._groundCtx = canvas.getContext('2d');

        const texture = new THREE.CanvasTexture(canvas);
        const geo = new THREE.PlaneGeometry(2.5, 0.6);
        const mat = new THREE.MeshBasicMaterial({
            map: texture, transparent: true, depthTest: false
        });
        this.groundLabel = new THREE.Mesh(geo, mat);
        this.groundLabel.rotation.x = -Math.PI / 2;
        this.groundLabel.position.y = 0.06;
        this.groundLabel.position.z = -1.4;
        this.group.add(this.groundLabel);
        this._groundTexture = texture;
    }

    updateGroundText(delivered, cost) {
        if (!this._groundCanvas) return;
        const ctx = this._groundCtx;
        ctx.clearRect(0, 0, 256, 64);
        ctx.font = 'bold 30px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (cost <= 0) {
            ctx.fillStyle = '#88ff88';
            ctx.fillText('✅ 已完成', 128, 32);
        } else {
            ctx.fillStyle = '#ffcc44';
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 3;
            const text = `🪵 ${delivered} / ${cost}`;
            ctx.strokeText(text, 128, 32);
            ctx.fillText(text, 128, 32);
        }
        this._groundTexture.needsUpdate = true;
    }

    _buildIcon(config) {
        let iconMesh;
        if (config.type === 'build') {
            const geo = new THREE.BoxGeometry(0.25, 0.15, 0.15);
            const mat = new THREE.MeshStandardMaterial({ color: 0xB8860B, emissive: 0x554400, emissiveIntensity: 0.15 });
            iconMesh = new THREE.Mesh(geo, mat);
        } else {
            // Coin shape for sell
            const geo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16);
            const mat = new THREE.MeshStandardMaterial({ color: 0xFFD700, metalness: 0.7, roughness: 0.2, emissive: 0x886600, emissiveIntensity: 0.2 });
            iconMesh = new THREE.Mesh(geo, mat);
            iconMesh.rotation.x = Math.PI / 2;
        }
        iconMesh.position.y = 2.3;
        this.iconMesh = iconMesh;
        this.group.add(iconMesh);
    }

    // Trigger a bright glow flash on the ground
    triggerGlow() {
        this._glowIntensity = 1.0;
    }

    get position() {
        return this.group.position;
    }

    isPlayerInRange(playerPos) {
        const dx = Math.abs(playerPos.x - this.group.position.x);
        const dz = Math.abs(playerPos.z - this.group.position.z);
        return dx <= this.range && dz <= this.range * 0.75;
    }

    update(delta, playerPos) {
        if (this.iconMesh) {
            this.iconMesh.position.y = 2.3 + Math.sin(Date.now() * 0.003) * 0.1;
            this.iconMesh.rotation.y += delta * 1.5;
        }
        const inRange = this.isPlayerInRange(playerPos);
        const targetOpacity = inRange ? 0.25 : 0.0;
        this.rangRing.material.opacity += (targetOpacity - this.rangRing.material.opacity) * 0.1;

        // Glow disc animation — bright flash that fades
        if (this._glowIntensity > 0) {
            this._glowIntensity = Math.max(0, this._glowIntensity - delta * 2.5);
        }
        this.glowDisc.material.opacity = this._glowIntensity * 0.5;
    }
}

export class StationManager {
    constructor(scene) {
        this.scene = scene;
        this.stations = {};

        // Build Station — inside camp, top-right
        this.stations.build = new Station(scene, {
            type: 'build',
            label: '擴建',
            emoji: '🏗️',
            position: new THREE.Vector3(4, 0, -4),
            postColor: 0x8B6B3D,
            signColor: 0xB8860B,
            ringColor: 0xFFAA44
        });

        // Sell Station — inside camp, bottom-right
        this.stations.sell = new Station(scene, {
            type: 'sell',
            label: '售賣',
            emoji: '💰',
            position: new THREE.Vector3(4, 0, 4),
            postColor: 0x8B6B3D,
            signColor: 0xD4A050,
            ringColor: 0xFFDD00
        });

        // No upgrade station in 3D — handled via UI panel in camp

        this.fenceLevel = 0;
    }

    getFenceCost(level) {
        // Infinite scaling: 10 * (level + 1)
        const lvl = level !== undefined ? level : this.fenceLevel;
        return 10 * (lvl + 1);
    }

    getChopUpgradeCost(currentLevel) {
        // 20, 40, 80, 160, 320... (20 * 2^level)
        return 20 * Math.pow(2, currentLevel);
    }

    getWorkerCost(currentWorkerCount) {
        // 40, 80, 160, 320... (40 * 2^count)
        return 40 * Math.pow(2, currentWorkerCount);
    }

    advanceFenceLevel() {
        this.fenceLevel++;
    }

    repositionStations(fenceHalf) {
        // Keep stations in top-right and bottom-right corners inside camp
        const offset = Math.min(fenceHalf * 0.65, fenceHalf - 2);
        this.stations.build.group.position.set(offset, 0, -offset);
        this.stations.sell.group.position.set(offset, 0, offset);
    }

    update(delta, playerPos) {
        for (const key in this.stations) {
            this.stations[key].update(delta, playerPos);
        }
    }

    getStationInRange(playerPos) {
        for (const key in this.stations) {
            if (this.stations[key].isPlayerInRange(playerPos)) {
                return this.stations[key];
            }
        }
        return null;
    }
}
