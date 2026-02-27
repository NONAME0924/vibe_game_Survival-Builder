// ============================
// Camp & Fence System (v4 — Multi-Gate Square Fence)
// ============================

import * as THREE from 'three';

export class Camp {
    constructor(scene) {
        this.scene = scene;
        this.position = new THREE.Vector3(0, 0, 0);
        this.fenceHalf = 6;
        this.fenceLevel = 0;
        this.fencePosts = [];
        this.fencePlanks = [];
        this.group = new THREE.Group();

        // Entrance gap config
        this.entranceWidth = 3.0;

        // Multi-gate system: starts with south gate (+Z)
        // Possible: '+Z' (south), '+X' (east), '-Z' (north), '-X' (west)
        this.gates = ['+Z'];

        // Build delivery tracking
        this._buildDelivered = 0;

        // Track if player was inside fence last frame
        this._playerWasInside = true;

        this._build();
        scene.add(this.group);
    }

    _build() {
        this._createFloor();
        this._createCampfire();
        this._createTent();
        this._buildFence(this.fenceHalf);
    }

    _createFloor() {
        const floorGeo = new THREE.PlaneGeometry(this.fenceHalf * 2, this.fenceHalf * 2);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0x6B8E5A, roughness: 0.95, metalness: 0.0
        });
        this.floor = new THREE.Mesh(floorGeo, floorMat);
        this.floor.rotation.x = -Math.PI / 2;
        this.floor.position.y = 0.01;
        this.floor.receiveShadow = true;
        this.group.add(this.floor);
    }

    _createCampfire() {
        // Fire pit
        const pitGeo = new THREE.CylinderGeometry(0.6, 0.7, 0.15, 12);
        const pitMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.9 });
        const pit = new THREE.Mesh(pitGeo, pitMat);
        pit.position.y = 0.08;
        pit.receiveShadow = true;
        this.group.add(pit);

        // Rocks around pit
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2;
            const rockGeo = new THREE.SphereGeometry(0.15 + Math.random() * 0.1, 6, 4);
            const rockMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color().setHSL(0, 0, 0.3 + Math.random() * 0.15),
                roughness: 0.95
            });
            const rock = new THREE.Mesh(rockGeo, rockMat);
            rock.position.set(Math.cos(angle) * 0.65, 0.12, Math.sin(angle) * 0.65);
            rock.scale.y = 0.6;
            rock.castShadow = true;
            this.group.add(rock);
        }

        // Fire
        const fireGeo = new THREE.ConeGeometry(0.25, 0.8, 8);
        const fireMat = new THREE.MeshStandardMaterial({
            color: 0xff6600, emissive: 0xff4400, emissiveIntensity: 1.0,
            transparent: true, opacity: 0.85
        });
        this.fireMesh = new THREE.Mesh(fireGeo, fireMat);
        this.fireMesh.position.y = 0.5;
        this.group.add(this.fireMesh);

        // Fire light
        this.fireLight = new THREE.PointLight(0xff8844, 1.5, 15);
        this.fireLight.position.set(0, 1.5, 0);
        this.fireLight.castShadow = false;
        this.group.add(this.fireLight);

        // Smoke particles
        this.smokeParticles = [];
        for (let i = 0; i < 5; i++) {
            const smokeGeo = new THREE.SphereGeometry(0.1 + Math.random() * 0.1, 6, 4);
            const smokeMat = new THREE.MeshBasicMaterial({
                color: 0x888888, transparent: true, opacity: 0.1
            });
            const smoke = new THREE.Mesh(smokeGeo, smokeMat);
            smoke.position.set(
                (Math.random() - 0.5) * 0.3,
                1 + Math.random() * 2,
                (Math.random() - 0.5) * 0.3
            );
            smoke.userData.speed = 0.3 + Math.random() * 0.3;
            smoke.userData.maxY = 3 + Math.random() * 2;
            this.group.add(smoke);
            this.smokeParticles.push(smoke);
        }
    }

    _createTent() {
        const tentW = 3.5, tentD = 2.5, tentH = 2.5;
        const tentGeo = new THREE.ConeGeometry(tentW / 1.5, tentH, 4);
        const tentMat = new THREE.MeshStandardMaterial({
            color: 0xD2691E, roughness: 0.8,
            side: THREE.DoubleSide
        });
        const tent = new THREE.Mesh(tentGeo, tentMat);
        tent.position.set(-2, tentH / 2, -2);
        tent.rotation.y = Math.PI / 4;
        tent.castShadow = true;
        this.group.add(tent);

        const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, tentH + 0.3, 6);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x8B6B3D, roughness: 0.9 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(-2, tentH / 2 + 0.15, -2);
        this.group.add(pole);

        const flapGeo = new THREE.PlaneGeometry(1.2, tentH * 0.7);
        const flapMat = new THREE.MeshStandardMaterial({
            color: 0xCD853F, roughness: 0.7, side: THREE.DoubleSide,
            transparent: true, opacity: 0.9
        });
        const flap = new THREE.Mesh(flapGeo, flapMat);
        flap.position.set(-1.2, tentH * 0.3, -1.2);
        flap.rotation.y = Math.PI / 4 + 0.3;
        this.group.add(flap);
    }

    _buildFence(half) {
        this._clearFence();

        const postMat = new THREE.MeshStandardMaterial({ color: 0x6B4226, roughness: 0.9 });
        const plankMat = new THREE.MeshStandardMaterial({ color: 0x8B6B3D, roughness: 0.85 });

        // 4 sides — check which have gates
        const sides = [
            { axis: 'x', fixed: -half, from: -half, to: half, fixedAxis: 'z', gate: this.gates.includes('-X') },
            { axis: 'x', fixed: half, from: -half, to: half, fixedAxis: 'z', gate: this.gates.includes('+X') },
            { axis: 'z', fixed: -half, from: -half, to: half, fixedAxis: 'x', gate: this.gates.includes('-Z') },
            { axis: 'z', fixed: half, from: -half, to: half, fixedAxis: 'x', gate: this.gates.includes('+Z') },
        ];

        const spacing = 1.5;

        for (const side of sides) {
            const length = side.to - side.from;
            const postCount = Math.max(2, Math.floor(length / spacing) + 1);

            for (let i = 0; i < postCount; i++) {
                const t = side.from + (i / (postCount - 1)) * length;

                if (side.gate && Math.abs(t) < this.entranceWidth / 2) continue;

                const postH = 1.5 + Math.random() * 0.3;
                const postGeo = new THREE.CylinderGeometry(0.08, 0.1, postH, 6);
                const post = new THREE.Mesh(postGeo, postMat.clone());

                if (side.fixedAxis === 'z') {
                    post.position.set(side.fixed, postH / 2, t);
                } else {
                    post.position.set(t, postH / 2, side.fixed);
                }
                post.castShadow = true;
                this.scene.add(post);
                this.fencePosts.push(post);

                if (i < postCount - 1) {
                    const nextT = side.from + ((i + 1) / (postCount - 1)) * length;

                    if (side.gate) {
                        if (Math.abs(nextT) < this.entranceWidth / 2 || Math.abs(t) < this.entranceWidth / 2) continue;
                        if (t < -this.entranceWidth / 2 && nextT > -this.entranceWidth / 2) continue;
                    }

                    const segLen = Math.abs(nextT - t);
                    const midT = (t + nextT) / 2;

                    for (let h = 0; h < 2; h++) {
                        let plankGeo, plank;
                        if (side.fixedAxis === 'z') {
                            plankGeo = new THREE.BoxGeometry(0.06, 0.1, segLen);
                            plank = new THREE.Mesh(plankGeo, plankMat.clone());
                            plank.position.set(side.fixed, 0.5 + h * 0.5, midT);
                        } else {
                            plankGeo = new THREE.BoxGeometry(segLen, 0.1, 0.06);
                            plank = new THREE.Mesh(plankGeo, plankMat.clone());
                            plank.position.set(midT, 0.5 + h * 0.5, side.fixed);
                        }
                        plank.castShadow = true;
                        this.scene.add(plank);
                        this.fencePlanks.push(plank);
                    }
                }
            }
        }

        // Gate posts at each gate entrance
        const gatePostGeo = new THREE.CylinderGeometry(0.12, 0.14, 2.0, 8);
        const gateMat = new THREE.MeshStandardMaterial({ color: 0x5a3a1a, roughness: 0.85 });

        for (const dir of this.gates) {
            const ew = this.entranceWidth / 2;
            let positions;
            if (dir === '+Z') positions = [[-ew, 1.0, half], [ew, 1.0, half]];
            else if (dir === '-Z') positions = [[-ew, 1.0, -half], [ew, 1.0, -half]];
            else if (dir === '+X') positions = [[half, 1.0, -ew], [half, 1.0, ew]];
            else positions = [[-half, 1.0, -ew], [-half, 1.0, ew]];

            for (const [gx, gy, gz] of positions) {
                const gatePost = new THREE.Mesh(gatePostGeo, gateMat.clone());
                gatePost.position.set(gx, gy, gz);
                gatePost.castShadow = true;
                this.scene.add(gatePost);
                this.fencePosts.push(gatePost);
            }
        }
    }

    _clearFence() {
        for (const p of this.fencePosts) {
            this.scene.remove(p);
            if (p.geometry) p.geometry.dispose();
            if (p.material) p.material.dispose();
        }
        for (const p of this.fencePlanks) {
            this.scene.remove(p);
            if (p.geometry) p.geometry.dispose();
            if (p.material) p.material.dispose();
        }
        this.fencePosts = [];
        this.fencePlanks = [];
    }

    // Add a gate on a new side and rebuild fence
    addGate(direction) {
        if (!this.gates.includes(direction)) {
            this.gates.push(direction);
            this._buildFence(this.fenceHalf);
        }
    }

    expandFence() {
        this.fenceLevel++;
        this.fenceHalf += 4;
        this._buildFence(this.fenceHalf);

        if (this.floor) {
            this.group.remove(this.floor);
            this.floor.geometry.dispose();
            this.floor.material.dispose();
        }
        this._createFloor();

        return true;
    }

    // Check if position is inside the square fence
    isInsideFence(pos) {
        const dx = Math.abs(pos.x - this.position.x);
        const dz = Math.abs(pos.z - this.position.z);
        return dx <= this.fenceHalf && dz <= this.fenceHalf;
    }

    // Check if position is at ANY gate entrance
    isAtEntrance(pos) {
        const half = this.fenceHalf;
        const ew = this.entranceWidth / 2 + 0.5;
        const px = pos.x - this.position.x;
        const pz = pos.z - this.position.z;

        for (const dir of this.gates) {
            if (dir === '+Z' && pz > half - 1.5 && Math.abs(px) < ew) return true;
            if (dir === '-Z' && pz < -half + 1.5 && Math.abs(px) < ew) return true;
            if (dir === '+X' && px > half - 1.5 && Math.abs(pz) < ew) return true;
            if (dir === '-X' && px < -half + 1.5 && Math.abs(pz) < ew) return true;
        }
        return false;
    }

    // Get a specific gate's outside position
    getGatePosition(direction) {
        const half = this.fenceHalf;
        const offset = half + 1.0;
        if (direction === '+Z') return new THREE.Vector3(0, 0, offset);
        if (direction === '-Z') return new THREE.Vector3(0, 0, -offset);
        if (direction === '+X') return new THREE.Vector3(offset, 0, 0);
        if (direction === '-X') return new THREE.Vector3(-offset, 0, 0);
        return new THREE.Vector3(0, 0, offset);
    }

    // Block crossing THROUGH the fence wall
    clampToFence(pos) {
        const half = this.fenceHalf;
        const cx = this.position.x;
        const cz = this.position.z;

        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const isInside = Math.abs(dx) <= half && Math.abs(dz) <= half;

        // If at any entrance gap, always allow
        if (this.isAtEntrance(pos)) {
            this._playerWasInside = isInside;
            return;
        }

        if (this._playerWasInside && !isInside) {
            pos.x = cx + Math.max(-half + 0.3, Math.min(half - 0.3, dx));
            pos.z = cz + Math.max(-half + 0.3, Math.min(half - 0.3, dz));
            return;
        }

        if (!this._playerWasInside && isInside) {
            const distToLeft = Math.abs(dx - (-half));
            const distToRight = Math.abs(dx - half);
            const distToBack = Math.abs(dz - (-half));
            const distToFront = Math.abs(dz - half);
            const minDist = Math.min(distToLeft, distToRight, distToBack, distToFront);

            if (minDist < 1.0) {
                if (minDist === distToLeft) pos.x = cx - half - 0.3;
                else if (minDist === distToRight) pos.x = cx + half + 0.3;
                else if (minDist === distToBack) pos.z = cz - half - 0.3;
                else pos.z = cz + half + 0.3;
                return;
            }
        }

        this._playerWasInside = isInside;
    }

    update(delta) {
        if (this.fireMesh) {
            this.fireMesh.scale.y = 1 + Math.sin(Date.now() * 0.01) * 0.2;
            this.fireMesh.scale.x = 1 + Math.sin(Date.now() * 0.013) * 0.1;
            this.fireMesh.rotation.y += delta * 2;
        }
        if (this.fireLight) {
            this.fireLight.intensity = 1.5 + Math.sin(Date.now() * 0.008) * 0.5;
        }
        for (const smoke of this.smokeParticles) {
            smoke.position.y += smoke.userData.speed * delta;
            smoke.position.x += Math.sin(Date.now() * 0.002 + smoke.position.y) * 0.003;
            smoke.material.opacity = 0.15 * (1 - smoke.position.y / smoke.userData.maxY);
            if (smoke.position.y > smoke.userData.maxY) {
                smoke.position.y = 1;
                smoke.position.x = (Math.random() - 0.5) * 0.3;
                smoke.position.z = (Math.random() - 0.5) * 0.3;
            }
        }
    }

    isPlayerInRange(playerPos) {
        return this.isInsideFence(playerPos);
    }
}
