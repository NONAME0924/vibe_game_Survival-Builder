// ============================
// Auto-Chop Workers System (v5 — Directional Gates, Zone-First)
// ============================

import * as THREE from 'three';

// Each worker is assigned a direction with a corresponding gate
const DIRECTIONS = [
    { name: '南', gate: '+Z', dx: 0, dz: 1 },   // Worker 1 — South
    { name: '東', gate: '+X', dx: 1, dz: 0 },   // Worker 2 — East
    { name: '北', gate: '-Z', dx: 0, dz: -1 },   // Worker 3 — North
    { name: '西', gate: '-X', dx: -1, dz: 0 },   // Worker 4 — West
];

class Worker {
    constructor(scene, id, direction) {
        this.scene = scene;
        this.id = id;
        this.direction = direction; // { name, gate, dx, dz }

        // States: IDLE → WALK_OUT → SEARCH → WALK_TO_TREE → CHOPPING → WALK_IN → DELIVER → IDLE
        this.state = 'IDLE';
        this.mode = 'sell';
        this.wood = 0;
        this.maxWood = 5;
        this.speed = 4;
        this.chopTimer = 0;
        this.chopDuration = 1.2;
        this.targetTree = null;
        this.idleTimer = 0;
        this.walkCycle = 0;
        this.collisionRadius = 0.6;

        this.group = new THREE.Group();
        this._buildCharacter(id);
        // Spawn inside camp near center
        this.group.position.set(direction.dx * 2, 0, direction.dz * 2);
        scene.add(this.group);
    }

    _buildCharacter(id) {
        const colors = [0xE06040, 0x40A0E0, 0xE0C040, 0x60C060];
        const color = colors[id % colors.length];

        const bodyGeo = new THREE.BoxGeometry(0.5, 0.8, 0.35);
        const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
        this.body = new THREE.Mesh(bodyGeo, bodyMat);
        this.body.position.y = 1.0;
        this.body.castShadow = true;
        this.group.add(this.body);

        const headGeo = new THREE.SphereGeometry(0.22, 12, 8);
        const headMat = new THREE.MeshStandardMaterial({ color: 0xf5c6a0, roughness: 0.7 });
        this.head = new THREE.Mesh(headGeo, headMat);
        this.head.position.y = 1.65;
        this.head.castShadow = true;
        this.group.add(this.head);

        const hatGeo = new THREE.CylinderGeometry(0.2, 0.28, 0.15, 8);
        const hatMat = new THREE.MeshStandardMaterial({ color });
        const hat = new THREE.Mesh(hatGeo, hatMat);
        hat.position.y = 1.88;
        this.group.add(hat);

        const legGeo = new THREE.BoxGeometry(0.18, 0.45, 0.18);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.8 });
        this.leftLeg = new THREE.Mesh(legGeo, legMat);
        this.leftLeg.position.set(-0.12, 0.35, 0);
        this.group.add(this.leftLeg);
        this.rightLeg = new THREE.Mesh(legGeo, legMat.clone());
        this.rightLeg.position.set(0.12, 0.35, 0);
        this.group.add(this.rightLeg);

        const shadowGeo = new THREE.CircleGeometry(0.35, 12);
        const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 });
        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.02;
        this.group.add(shadow);

        const indicGeo = new THREE.SphereGeometry(0.08, 8, 6);
        const indicMat = new THREE.MeshStandardMaterial({
            color: 0xFFDD00, emissive: 0xFFDD00, emissiveIntensity: 0.5
        });
        this.modeIndicator = new THREE.Mesh(indicGeo, indicMat);
        this.modeIndicator.position.y = 2.1;
        this.group.add(this.modeIndicator);
    }

    get position() {
        return this.group.position;
    }

    setMode(mode) {
        this.mode = mode;
        if (this.modeIndicator) {
            this.modeIndicator.material.color.setHex(mode === 'sell' ? 0xFFDD00 : 0xFF8844);
            this.modeIndicator.material.emissive.setHex(mode === 'sell' ? 0xFFDD00 : 0xFF8844);
        }
    }

    // This worker's own gate position (outside the fence)
    _getMyGatePos(camp) {
        return camp.getGatePosition(this.direction.gate);
    }

    // Search position: further out in my direction
    _getSearchPos(camp) {
        const dist = camp.fenceHalf + 10;
        return new THREE.Vector3(this.direction.dx * dist, 0, this.direction.dz * dist);
    }

    // Find nearest tree in my sector (outside camp)
    _findTreeInSector(resourceManager, camp) {
        let nearest = null;
        let nearestDist = 80;

        for (const tree of resourceManager.trees) {
            if (!tree.alive) continue;
            if (camp.isInsideFence(tree.position)) continue;

            // Sector check: prefer trees in my direction quadrant
            const dot = tree.position.x * this.direction.dx + tree.position.z * this.direction.dz;
            if (dot < -5) continue;

            const d = this.position.distanceTo(tree.position);
            if (d < nearestDist) {
                nearestDist = d;
                nearest = tree;
            }
        }

        // Fallback: any tree outside camp
        if (!nearest) {
            for (const tree of resourceManager.trees) {
                if (!tree.alive) continue;
                if (camp.isInsideFence(tree.position)) continue;
                const d = this.position.distanceTo(tree.position);
                if (d < nearestDist) {
                    nearestDist = d;
                    nearest = tree;
                }
            }
        }

        return nearest;
    }

    update(delta, resourceManager, stations, camp, onSellWood, onBuildWood) {
        switch (this.state) {
            case 'IDLE':
                this.idleTimer += delta;
                if (this.idleTimer >= 1.0) {
                    this.idleTimer = 0;
                    this.state = 'WALK_OUT';
                }
                break;

            case 'WALK_OUT':
                // Walk to my own gate, then continue to search area
                this._walkTo(delta, this._getMyGatePos(camp), 1.5, () => {
                    this.state = 'SEARCH';
                });
                break;

            case 'SEARCH':
                // Walk to search area in my direction, then find tree
                this._walkTo(delta, this._getSearchPos(camp), 3.0, () => {
                    const tree = this._findTreeInSector(resourceManager, camp);
                    if (tree) {
                        this.targetTree = tree;
                        this.state = 'WALK_TO_TREE';
                    } else {
                        this.state = 'WALK_IN';
                    }
                });
                // Also check for nearby trees while walking to search area
                if (this.state === 'SEARCH') {
                    const nearTree = this._findTreeInSector(resourceManager, camp);
                    if (nearTree) {
                        const d = this.position.distanceTo(nearTree.position);
                        if (d < 8) {
                            this.targetTree = nearTree;
                            this.state = 'WALK_TO_TREE';
                        }
                    }
                }
                break;

            case 'WALK_TO_TREE':
                if (!this.targetTree || !this.targetTree.alive) {
                    this.targetTree = null;
                    if (this.wood >= this.maxWood) {
                        this.state = 'WALK_IN';
                    } else {
                        this.state = 'SEARCH';
                    }
                    break;
                }
                this._walkTo(delta, this.targetTree.position, 2.0, () => {
                    this.state = 'CHOPPING';
                    this.chopTimer = 0;
                });
                break;

            case 'CHOPPING':
                if (!this.targetTree || !this.targetTree.alive) {
                    this.targetTree = null;
                    if (this.wood >= this.maxWood) {
                        this.state = 'WALK_IN';
                    } else {
                        this.state = 'SEARCH';
                    }
                    break;
                }

                this.chopTimer += delta;
                if (this.chopTimer >= this.chopDuration) {
                    this.chopTimer = 0;
                    const woodGained = this.targetTree.hit();
                    if (woodGained > 0) {
                        this.wood += Math.min(woodGained, this.maxWood - this.wood);
                        resourceManager.showWoodCollected(this.targetTree.position, woodGained);
                    }

                    if (this.wood >= this.maxWood) {
                        this.targetTree = null;
                        this.state = 'WALK_IN';
                    } else if (!this.targetTree.alive) {
                        this.targetTree = null;
                        this.state = 'SEARCH';
                    }
                }
                break;

            case 'WALK_IN':
                // Walk back to my gate
                this._walkTo(delta, this._getMyGatePos(camp), 1.5, () => {
                    this.state = 'DELIVER';
                });
                break;

            case 'DELIVER': {
                const station = this.mode === 'sell' ? stations.sell : stations.build;
                this._walkTo(delta, station.position, 2.0, () => {
                    if (this.mode === 'sell' && onSellWood) {
                        onSellWood(this.wood);
                    } else if (this.mode === 'build' && onBuildWood) {
                        onBuildWood(this.wood);
                    }
                    this.wood = 0;
                    this.state = 'IDLE';
                    this.idleTimer = 0;
                });
                break;
            }
        }

        // Animation
        const isWalking = ['WALK_OUT', 'WALK_TO_TREE', 'WALK_IN', 'DELIVER', 'SEARCH'].includes(this.state);
        if (isWalking) {
            this.walkCycle += delta * 8;
            const swing = Math.sin(this.walkCycle) * 0.3;
            this.leftLeg.rotation.x = swing;
            this.rightLeg.rotation.x = -swing;
            this.body.position.y = 1.0 + Math.abs(Math.sin(this.walkCycle * 2)) * 0.03;
        } else if (this.state === 'CHOPPING') {
            this.body.rotation.z = Math.sin(Date.now() * 0.006) * 0.1;
            this.leftLeg.rotation.x = 0;
            this.rightLeg.rotation.x = 0;
        } else {
            this.leftLeg.rotation.x = 0;
            this.rightLeg.rotation.x = 0;
            this.body.rotation.z = 0;
            this.body.position.y = 1.0 + Math.sin(Date.now() * 0.003) * 0.02;
        }
    }

    _walkTo(delta, target, arrivalDist, onArrived) {
        const dir = target.clone().sub(this.position);
        dir.y = 0;
        const dist = dir.length();

        if (dist < arrivalDist) {
            onArrived();
            return;
        }

        dir.normalize();
        this.position.x += dir.x * this.speed * delta;
        this.position.z += dir.z * this.speed * delta;
        this.group.rotation.y = Math.atan2(dir.x, dir.z);
    }
}

export class WorkerManager {
    constructor(scene) {
        this.scene = scene;
        this.workers = [];
        this.maxWorkers = 4;
    }

    hireWorker() {
        if (this.workers.length >= this.maxWorkers) return null;
        const dirIndex = this.workers.length;
        const direction = DIRECTIONS[dirIndex];
        const worker = new Worker(this.scene, this.workers.length, direction);
        this.workers.push(worker);
        return worker;
    }

    get count() {
        return this.workers.length;
    }

    get isFull() {
        return this.workers.length >= this.maxWorkers;
    }

    setAllMode(mode) {
        for (const w of this.workers) {
            w.setMode(mode);
        }
    }

    update(delta, resourceManager, stations, camp, onSellWood, onBuildWood, playerPos) {
        for (const worker of this.workers) {
            worker.update(delta, resourceManager, stations, camp, onSellWood, onBuildWood);
        }
        this._applyCollisionAvoidance(delta, playerPos);
    }

    _applyCollisionAvoidance(delta, playerPos) {
        const minDist = 1.2;
        const pushForce = 3.0;

        for (let i = 0; i < this.workers.length; i++) {
            for (let j = i + 1; j < this.workers.length; j++) {
                const a = this.workers[i];
                const b = this.workers[j];
                const dx = b.position.x - a.position.x;
                const dz = b.position.z - a.position.z;
                const dist = Math.sqrt(dx * dx + dz * dz);

                if (dist < minDist && dist > 0.01) {
                    const overlap = (minDist - dist) * 0.5;
                    const nx = dx / dist;
                    const nz = dz / dist;
                    const push = overlap * pushForce * delta;
                    a.position.x -= nx * push;
                    a.position.z -= nz * push;
                    b.position.x += nx * push;
                    b.position.z += nz * push;
                }
            }
        }

        if (playerPos) {
            for (const worker of this.workers) {
                const dx = worker.position.x - playerPos.x;
                const dz = worker.position.z - playerPos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);

                if (dist < minDist && dist > 0.01) {
                    const overlap = minDist - dist;
                    const nx = dx / dist;
                    const nz = dz / dist;
                    const push = overlap * pushForce * delta;
                    worker.position.x += nx * push;
                    worker.position.z += nz * push;
                }
            }
        }
    }
}
