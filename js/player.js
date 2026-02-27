// ============================
// Player Character (with Backpack Visuals)
// ============================

import * as THREE from 'three';

export class Player {
    constructor(scene) {
        this.scene = scene;
        this.speed = 8;
        this.wood = 0;
        this.maxWood = Infinity;
        this.coins = 0;
        this.isChopping = false;
        this.chopTimer = 0;
        this.baseChopDuration = 0.8;
        this.chopSpeedLevel = 0;     // 0, 1, 2, 3
        this.targetTree = null;
        this.chopRange = 3.0;
        this.walkCycle = 0;
        this.isMoving = false;
        this.backpackLogs = [];

        // Mining equipment
        this.hasPickaxe = false;
        this.hasCart = false;
        this.stones = 0;
        this.maxStones = 10;

        this.group = new THREE.Group();
        this._buildCharacter();
        this.group.position.set(0, 0, 0);
        scene.add(this.group);
    }

    get chopDuration() {
        // Each level reduces chop time by 50%
        return this.baseChopDuration * Math.pow(0.5, this.chopSpeedLevel);
    }

    _buildCharacter() {
        // Body
        const bodyGeo = new THREE.BoxGeometry(0.8, 1.2, 0.5);
        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0x3b7dd8,
            roughness: 0.6,
            metalness: 0.1
        });
        this.body = new THREE.Mesh(bodyGeo, bodyMat);
        this.body.position.y = 1.4;
        this.body.castShadow = true;
        this.group.add(this.body);

        // Head
        const headGeo = new THREE.SphereGeometry(0.35, 16, 12);
        const headMat = new THREE.MeshStandardMaterial({
            color: 0xf5c6a0,
            roughness: 0.7
        });
        this.head = new THREE.Mesh(headGeo, headMat);
        this.head.position.y = 2.35;
        this.head.castShadow = true;
        this.group.add(this.head);

        // Hair
        const hairGeo = new THREE.SphereGeometry(0.37, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = 2.38;
        this.group.add(hair);

        // Left Arm
        const armGeo = new THREE.BoxGeometry(0.25, 0.8, 0.25);
        const armMat = new THREE.MeshStandardMaterial({ color: 0xf5c6a0, roughness: 0.7 });

        this.leftArm = new THREE.Mesh(armGeo, armMat);
        this.leftArm.position.set(-0.55, 1.5, 0);
        this.leftArm.castShadow = true;
        this.group.add(this.leftArm);

        // Right Arm
        this.rightArm = new THREE.Mesh(armGeo, armMat.clone());
        this.rightArm.position.set(0.55, 1.5, 0);
        this.rightArm.castShadow = true;
        this.group.add(this.rightArm);

        // Axe (attached to right arm)
        const axeGroup = new THREE.Group();
        const handleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6);
        const handleMat = new THREE.MeshStandardMaterial({ color: 0x8B5A2B });
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.rotation.z = Math.PI / 2;
        axeGroup.add(handle);

        const bladeGeo = new THREE.BoxGeometry(0.04, 0.25, 0.18);
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.6, roughness: 0.3 });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.set(0.3, 0, 0);
        axeGroup.add(blade);

        axeGroup.position.set(0.15, -0.15, 0.2);
        this.rightArm.add(axeGroup);
        this.axeGroup = axeGroup;

        // Left Leg
        const legGeo = new THREE.BoxGeometry(0.3, 0.7, 0.3);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.8 });
        this.leftLeg = new THREE.Mesh(legGeo, legMat);
        this.leftLeg.position.set(-0.2, 0.45, 0);
        this.leftLeg.castShadow = true;
        this.group.add(this.leftLeg);

        // Right Leg
        this.rightLeg = new THREE.Mesh(legGeo, legMat.clone());
        this.rightLeg.position.set(0.2, 0.45, 0);
        this.rightLeg.castShadow = true;
        this.group.add(this.rightLeg);

        // Shadow on ground
        const shadowGeo = new THREE.CircleGeometry(0.6, 16);
        const shadowMat = new THREE.MeshBasicMaterial({
            color: 0x000000,
            transparent: true,
            opacity: 0.15
        });
        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.02;
        this.group.add(shadow);

        // Backpack group (behind the body)
        this.backpackGroup = new THREE.Group();
        this.backpackGroup.position.set(0, 1.0, -0.4);
        this.group.add(this.backpackGroup);
    }

    updateBackpack() {
        // Clear old logs
        while (this.backpackGroup.children.length > 0) {
            const child = this.backpackGroup.children[0];
            this.backpackGroup.remove(child);
            if (child.geometry) child.geometry.dispose();
            if (child.material) child.material.dispose();
        }
        this.backpackLogs = [];

        if (this.wood <= 0) return;

        const logColors = [0xB8860B, 0xA0752B, 0xC09030, 0x9B6B25];

        // Show individual logs up to 50 for performance
        const displayCount = Math.min(this.wood, 50);

        for (let i = 0; i < displayCount; i++) {
            const logGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.5, 6);
            const logMat = new THREE.MeshStandardMaterial({
                color: logColors[i % logColors.length],
                roughness: 0.85
            });
            const log = new THREE.Mesh(logGeo, logMat);

            // Stack arrangement: rows of 3 logs going up
            const row = Math.floor(i / 3);
            const col = i % 3;
            log.rotation.z = Math.PI / 2;
            log.rotation.y = (Math.random() - 0.5) * 0.2;
            log.position.set(
                (col - 1) * 0.14,
                row * 0.15 + 0.1,
                -0.02 * row
            );
            log.castShadow = true;

            this.backpackGroup.add(log);
            this.backpackLogs.push(log);
        }
    }

    get position() {
        return this.group.position;
    }

    update(delta, moveVector, nearestTree) {
        const mx = moveVector.x;
        const mz = moveVector.z;
        this.isMoving = (Math.abs(mx) > 0.1 || Math.abs(mz) > 0.1);

        if (this.isMoving && !this.isChopping) {
            // Move
            this.group.position.x += mx * this.speed * delta;
            this.group.position.z += mz * this.speed * delta;

            // Rotate to face direction
            const angle = Math.atan2(mx, mz);
            this.group.rotation.y = angle;

            // Walk animation
            this.walkCycle += delta * 8;
            const swing = Math.sin(this.walkCycle) * 0.4;
            this.leftLeg.rotation.x = swing;
            this.rightLeg.rotation.x = -swing;
            this.leftArm.rotation.x = -swing * 0.6;
            this.rightArm.rotation.x = swing * 0.6;
            this.body.position.y = 1.4 + Math.abs(Math.sin(this.walkCycle * 2)) * 0.05;
        } else if (!this.isChopping) {
            // Idle
            this.leftLeg.rotation.x = 0;
            this.rightLeg.rotation.x = 0;
            this.leftArm.rotation.x = 0;
            this.rightArm.rotation.x = 0;
            this.body.position.y = 1.4 + Math.sin(Date.now() * 0.003) * 0.03;
        }

        // Auto chop
        if (nearestTree && !this.isMoving) {
            const dist = this.group.position.distanceTo(nearestTree.position);
            if (dist < this.chopRange && nearestTree.alive && !this.isFull) {
                this.isChopping = true;
                this.targetTree = nearestTree;

                // Face tree
                const dir = nearestTree.position.clone().sub(this.group.position);
                this.group.rotation.y = Math.atan2(dir.x, dir.z);

                // Calculate effective chop duration based on tree thickness
                const effectiveDuration = this.chopDuration * (nearestTree.chopTimeMultiplier || 1);

                // Chop animation
                this.chopTimer += delta;
                const chopSwing = Math.sin(this.chopTimer * 6) * 0.8;
                this.rightArm.rotation.x = -1.2 + chopSwing;
                this.leftArm.rotation.x = -0.3;
                this.body.rotation.z = Math.sin(this.chopTimer * 6) * 0.05;

                if (this.chopTimer >= effectiveDuration) {
                    this.chopTimer = 0;
                    return { action: 'chop', tree: nearestTree };
                }
            } else {
                this.isChopping = false;
                this.targetTree = null;
            }
        } else {
            this.isChopping = false;
            this.targetTree = null;
        }

        return null;
    }

    collectWood(amount) {
        this.wood += amount;
        this.updateBackpack();
        return amount;
    }

    removeWood(amount) {
        const removed = Math.min(amount, this.wood);
        this.wood -= removed;
        this.updateBackpack();
        return removed;
    }

    addCoins(amount) {
        this.coins += amount;
    }

    spendCoins(amount) {
        if (this.coins >= amount) {
            this.coins -= amount;
            return true;
        }
        return false;
    }

    deliverWood() {
        const amount = this.wood;
        this.wood = 0;
        this.updateBackpack();
        return amount;
    }

    get isFull() {
        return false;
    }

    collectStone(amount = 1) {
        const space = this.maxStones - this.stones;
        const collected = Math.min(amount, space);
        this.stones += collected;
        return collected;
    }

    spendStones(amount) {
        if (this.stones >= amount) {
            this.stones -= amount;
            return true;
        }
        return false;
    }
}
