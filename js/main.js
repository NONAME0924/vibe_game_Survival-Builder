// ============================
// Main Game Loop (v2 — Workers, Fence Collision, Camp UI)
// ============================

import * as THREE from 'three';
import { SceneManager } from './scene.js';
import { Controls } from './controls.js';
import { Player } from './player.js';
import { Terrain } from './terrain.js';
import { ResourceManager } from './resources.js';
import { Camp } from './camp.js';
import { StationManager } from './stations.js';
import { WorkerManager } from './workers.js';
import { Progression } from './progression.js';
import { UIManager } from './ui.js';

class Game {
    constructor() {
        this.clock = new THREE.Clock();
        this.state = 'EXPLORING';
        this.isRunning = false;
        this.actionCooldown = 0;
        this.actionCooldownMax = 0.35;
        this.workerMode = 'sell'; // global mode for all workers
        this.wasInCamp = false;
        this.mapExpandCount = 0;   // total map expansions (infinite)
        this.campExpandCount = 0;  // camp fence expansions (max 3)
        this.mineSpawned = false;
        this.minePosition = null;
        this._minePortal = null;
        this._mineGlowRing = null;
        this._mineCaveLight = null;
        this._inMine = false;
        this._returnPortal = null;
        this._nearMine = false;
        this._nearReturnPortal = false;

        // Mine tunnel state
        this._mineExpandLevel = 0;
        this._mineRocks = [];        // { mesh, position, hp }
        this._mineGate = null;
        this._mineGatePos = 0;
        this._mineMiningTarget = null;
        this._mineMiningTimer = 0;
        this._mineExpandStation = null;
        this._nearMineExpand = false;
        this._mineDelivered = 0;

        // Cheat code sequence: w w s s a a d d a d
        this._cheatSequence = ['KeyW', 'KeyW', 'KeyS', 'KeyS', 'KeyA', 'KeyA', 'KeyD', 'KeyD', 'KeyA', 'KeyD'];
        this._cheatIndex = 0;
        this._cheatTimer = null;

        this._init();
    }

    _init() {
        const canvas = document.getElementById('game-canvas');

        // Core systems
        this.sceneManager = new SceneManager(canvas);
        this.controls = new Controls();
        this.terrain = new Terrain(this.sceneManager.scene);
        this.player = new Player(this.sceneManager.scene);
        this.resourceManager = new ResourceManager(this.sceneManager.scene, this.terrain);
        this.camp = new Camp(this.sceneManager.scene);
        this.stationManager = new StationManager(this.sceneManager.scene);
        this.workerManager = new WorkerManager(this.sceneManager.scene);
        this.progression = new Progression(this.terrain, this.resourceManager);
        this.ui = new UIManager();

        // Progression callback
        this.progression.onUnlock = (zone) => {
            this.ui.showUnlock(zone.name);
            this.ui.showStatus(`🔓 ${zone.name} 已解鎖！`, 3000);
            this._updateAllUI();
        };

        // UI upgrade callbacks
        this.ui.onUpgradeChop = () => this._upgradeChopSpeed();
        this.ui.onHireWorker = () => this._hireWorker();
        this.ui.onSetWorkerMode = (mode) => this._setWorkerMode(mode);
        this.ui.onBuyMiningGear = () => this._buyMiningGear();

        // Cheat code listener
        window.addEventListener('keydown', (e) => this._checkCheatCode(e));

        // Click handler for mine entry/exit confirmation
        const gameCanvas = document.getElementById('game-canvas');
        gameCanvas.addEventListener('click', () => {
            if (this._nearMine && !this._inMine) {
                this._nearMine = false;
                this._enterMine();
            }
            if (this._nearReturnPortal && this._inMine) {
                this._nearReturnPortal = false;
                this._exitMine();
            }
        });

        // Initialize UI
        this._updateAllUI();

        // Position camera
        this.sceneManager.cameraPosition.copy(
            this.player.position.clone().add(this.sceneManager.cameraOffset)
        );

        this._addRocks();

        // Update build station ground text
        this._updateBuildGroundText();

        setTimeout(() => {
            this.ui.hideLoading();
        }, 500);

        this.isRunning = true;
        this._gameLoop();
    }

    _addRocks() {
        const rockColors = [0x777777, 0x888888, 0x666666, 0x999999];
        for (let i = 0; i < 25; i++) {
            const size = 0.3 + Math.random() * 0.5;
            const geo = new THREE.DodecahedronGeometry(size, 0);
            const mat = new THREE.MeshStandardMaterial({
                color: rockColors[Math.floor(Math.random() * rockColors.length)],
                roughness: 0.95, metalness: 0.05
            });
            const rock = new THREE.Mesh(geo, mat);
            rock.position.set(
                (Math.random() - 0.5) * 40,
                size * 0.3,
                (Math.random() - 0.5) * 40
            );
            rock.rotation.set(
                Math.random() * Math.PI,
                Math.random() * Math.PI,
                Math.random() * Math.PI
            );
            rock.castShadow = true;
            rock.receiveShadow = true;
            this.sceneManager.scene.add(rock);
        }
    }

    _gameLoop() {
        if (!this.isRunning) return;
        requestAnimationFrame(() => this._gameLoop());

        const delta = Math.min(this.clock.getDelta(), 0.05);

        this.controls.update();

        // Player movement always runs
        const nearestTree = this._inMine ? null : this.resourceManager.findNearestTree(this.player.position);
        const action = this.player.update(delta, this.controls.moveVector, nearestTree);

        // ── OVERWORLD ONLY ──
        if (!this._inMine) {
            // Zone clamping
            this.terrain.clampPlayerPosition(this.player.position);

            // Fence collision
            this.camp.clampToFence(this.player.position);

            // Handle chopping
            if (action && action.action === 'chop') {
                const woodGained = action.tree.hit();
                if (woodGained > 0) {
                    const collected = this.player.collectWood(woodGained);
                    this.resourceManager.showWoodCollected(action.tree.position, collected);
                    this.ui.updateWood(this.player.wood);
                }
            }

            // Action cooldown
            if (this.actionCooldown > 0) {
                this.actionCooldown -= delta;
            }

            // Station interactions
            if (!this.player.isMoving && this.actionCooldown <= 0) {
                this._checkStationInteractions();
            }

            // Show/hide upgrade button based on camp proximity
            const inCamp = this.camp.isInsideFence(this.player.position);
            if (inCamp !== this.wasInCamp) {
                this.wasInCamp = inCamp;
                this.ui.showUpgradeBtn(inCamp);
                if (inCamp) {
                    this._refreshUpgradePanel();
                } else {
                    this.ui.hideUpgradePanel();
                }
            }

            // Update workers
            this.workerManager.update(
                delta,
                this.resourceManager,
                this.stationManager.stations,
                this.camp,
                (wood) => this._workerSellWood(wood),
                (wood) => this._workerBuildWood(wood),
                this.player.position
            );

            this._updateState();

            // Update overworld systems
            this.resourceManager.update(delta);
            this.camp.update(delta);
            this.stationManager.update(delta, this.player.position);

            // Mine cave animation and proximity (overworld)
            if (this.mineSpawned) {
                if (this._mineGlowRing) {
                    this._mineGlowRing.material.opacity = 0.4 + Math.sin(Date.now() * 0.003) * 0.3;
                }
                if (this._mineCaveLight) {
                    this._mineCaveLight.intensity = 2 + Math.sin(Date.now() * 0.004) * 1;
                }

                if (this.minePosition) {
                    const dist = this.player.position.distanceTo(this.minePosition);
                    if (dist < 5) {
                        this._nearMine = true;
                        this.ui.showAction('⛏️ 點擊畫面進入礦坑');
                    } else {
                        this._nearMine = false;
                    }
                }
            }
        }

        // ── MINE ONLY ──
        if (this._inMine) {
            // Clamp player inside tunnel
            const tunnelHalfW = 5;
            const tunnelMaxZ = 6;
            const tunnelMinZ = this._mineGatePos + 1;
            this.player.position.x = Math.max(-tunnelHalfW, Math.min(tunnelHalfW, this.player.position.x));
            this.player.position.z = Math.max(tunnelMinZ, Math.min(tunnelMaxZ, this.player.position.z));

            // Wall rock collision
            for (const rock of this._mineRocks) {
                if (!rock.mesh) continue;
                const dx = this.player.position.x - rock.position.x;
                const dz = this.player.position.z - rock.position.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                const minDist = 1.2;
                if (dist < minDist && dist > 0.01) {
                    const push = (minDist - dist);
                    this.player.position.x += (dx / dist) * push;
                    this.player.position.z += (dz / dist) * push;
                }
            }

            // Rock mining (auto-mine while walking — no movement block)
            if (this.player.hasPickaxe) {
                let nearestRock = null;
                let nearestDist = Infinity;
                for (const rock of this._mineRocks) {
                    if (!rock.mesh) continue;
                    const d = this.player.position.distanceTo(rock.position);
                    if (d < 2.5 && d < nearestDist) {
                        nearestDist = d;
                        nearestRock = rock;
                    }
                }

                if (nearestRock && this.player.stones < this.player.maxStones) {
                    this._mineMiningTimer += delta;
                    this.ui.showAction(`⛏️ 挖掘中... (${this.player.stones}/${this.player.maxStones})`);
                    if (this._mineMiningTimer >= 0.6) {
                        this._mineMiningTimer = 0;
                        nearestRock.hp--;
                        if (nearestRock.mesh) {
                            nearestRock.mesh.scale.multiplyScalar(0.7);
                        }
                        if (nearestRock.hp <= 0) {
                            this._mineScene.remove(nearestRock.mesh);
                            nearestRock.mesh.geometry.dispose();
                            nearestRock.mesh.material.dispose();
                            nearestRock.mesh = null;
                        }
                        const got = this.player.collectStone(1);
                        if (got > 0) {
                            this.ui.updateStones(this.player.stones);
                        }
                    }
                } else {
                    this._mineMiningTimer = 0;
                    if (this.player.stones >= this.player.maxStones) {
                        this.ui.showAction(`🧱 石頭已滿 (${this.player.maxStones}/${this.player.maxStones})`);
                    }
                }
            }

            // Mine expansion — auto-deliver stones when standing near gate (camp-style)
            if (this._mineGate && !this.player.isMoving) {
                const gateZ = this._mineGatePos;
                const distToGate = Math.abs(this.player.position.z - (gateZ + 2));
                const expandCost = 5 + this._mineExpandLevel * 3;
                if (distToGate < 3 && Math.abs(this.player.position.x) < 4) {
                    this._nearMineExpand = true;
                    if (this.player.stones > 0) {
                        this._mineExpandTimer = (this._mineExpandTimer || 0) + delta;
                        this.ui.showAction(`🧱 繳交石頭中... (${this._mineDelivered}/${expandCost})`);
                        if (this._mineExpandTimer >= 0.3) {
                            this._mineExpandTimer = 0;
                            this.player.stones--;
                            this._mineDelivered++;
                            this.ui.updateStones(this.player.stones);
                            if (this._mineDelivered >= expandCost) {
                                this._expandMineTunnel();
                            }
                        }
                    } else {
                        this.ui.showAction(`🧱 擴增隧道 (${this._mineDelivered}/${expandCost} 石頭)`);
                        this._mineExpandTimer = 0;
                    }
                } else {
                    this._nearMineExpand = false;
                    this._mineExpandTimer = 0;
                }
            }

            // Return portal animation + click-to-confirm check
            if (this._returnPortalPos) {
                if (this._returnPortal) {
                    this._returnPortal.material.opacity = 0.4 + Math.sin(Date.now() * 0.004) * 0.2;
                }
                const dist = this.player.position.distanceTo(this._returnPortalPos);
                if (dist < 3) {
                    this._nearReturnPortal = true;
                    this.ui.showAction('🔙 點擊畫面返回地面');
                } else {
                    this._nearReturnPortal = false;
                }
            }
        }

        // Camera always follows player
        this.sceneManager.updateCamera(this.player.position, delta);

        this.sceneManager.render();
    }

    _checkStationInteractions() {
        const stations = this.stationManager.stations;
        const pos = this.player.position;

        // Build station
        if (stations.build.isPlayerInRange(pos) && this.player.wood > 0) {
            const cost = this.stationManager.getFenceCost();
            if (cost > 0) {
                this.player.removeWood(1);
                this.camp._buildDelivered = (this.camp._buildDelivered || 0) + 1;
                this.ui.updateWood(this.player.wood);
                this._updateBuildGroundText();
                stations.build.triggerGlow();

                if (this.camp._buildDelivered >= cost) {
                    this._expandFence();
                }

                this.actionCooldown = this.actionCooldownMax;
                return;
            }
        }

        // Sell station
        if (stations.sell.isPlayerInRange(pos) && this.player.wood > 0) {
            // After 3 camp expansions, sell ALL wood at once
            const sellAmount = this.campExpandCount >= 3 ? this.player.wood : 1;
            this.player.removeWood(sellAmount);
            const coinsEarned = sellAmount * 2;
            this.player.addCoins(coinsEarned);
            this.resourceManager.showCoinCollected(stations.sell.position, coinsEarned);
            stations.sell.triggerGlow();
            this.ui.updateWood(this.player.wood);
            this.ui.updateCoins(this.player.coins);
            this._refreshUpgradePanel();
            this.actionCooldown = this.actionCooldownMax;
            return;
        }
    }

    _expandFence() {
        this.camp._buildDelivered = 0;
        this.mapExpandCount++;
        this.stationManager.advanceFenceLevel();

        // Camp fence only expands every 2 map expansions, max 3 times
        const shouldExpandCamp = (this.mapExpandCount % 2 === 0) && (this.campExpandCount < 3);
        if (shouldExpandCamp) {
            this.campExpandCount++;
            this.camp.expandFence();
            this.stationManager.repositionStations(this.camp.fenceHalf);
            // Remove trees that are now inside the expanded fence
            this.resourceManager.removeTreesInRange(this.camp.position, this.camp.fenceHalf);
            this.ui.showStatus(`🏗️ 地圖擴展！營地已擴建 (${this.campExpandCount}/3)`, 2500);
        } else if (this.campExpandCount >= 3) {
            this.ui.showStatus(`🗺️ 地圖擴展！(營地已達最大)`, 2500);
        } else {
            this.ui.showStatus(`🗺️ 地圖擴展！(再1次擴展營地)`, 2500);
        }

        // Always unlock new zones
        this.progression.onFenceExpanded(this.mapExpandCount);
        this._updateAllUI();
        this._updateBuildGroundText();

        // After 5 expansions, spawn a mine entrance
        if (this.mapExpandCount === 5 && !this.mineSpawned) {
            this._spawnMineEntrance();
        }
    }

    _spawnMineEntrance() {
        this.mineSpawned = true;

        // Find a random position in an unlocked zone (not the camp zone)
        const unlockedZones = this.terrain.zones.filter(z => z.unlocked && z.id !== 0);
        const zone = unlockedZones[Math.floor(Math.random() * unlockedZones.length)];
        const b = zone.bounds;
        const mx = (b.minX + b.maxX) / 2;
        const mz = (b.minZ + b.maxZ) / 2;

        // Build cave entrance (downward hole)
        const mineGroup = new THREE.Group();
        mineGroup.position.set(mx, 0, mz);

        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x4a4a4a, roughness: 0.95, metalness: 0.1
        });

        // Stone rim (ring around the hole)
        const rimGeo = new THREE.TorusGeometry(2.5, 0.5, 8, 24);
        const rim = new THREE.Mesh(rimGeo, stoneMat);
        rim.rotation.x = -Math.PI / 2;
        rim.position.y = 0.2;
        rim.castShadow = true;
        mineGroup.add(rim);

        // Dark pit (circle in the ground)
        const pitGeo = new THREE.CircleGeometry(2.2, 24);
        const pitMat = new THREE.MeshStandardMaterial({
            color: 0x111118, roughness: 1.0
        });
        const pit = new THREE.Mesh(pitGeo, pitMat);
        pit.rotation.x = -Math.PI / 2;
        pit.position.y = 0.05;
        mineGroup.add(pit);

        // Glowing inner ring (pulsing light)
        const glowRingGeo = new THREE.TorusGeometry(1.8, 0.15, 8, 24);
        const glowRingMat = new THREE.MeshStandardMaterial({
            color: 0x66aaff, emissive: 0x3366aa, emissiveIntensity: 1.0,
            transparent: true, opacity: 0.7
        });
        this._mineGlowRing = new THREE.Mesh(glowRingGeo, glowRingMat);
        this._mineGlowRing.rotation.x = -Math.PI / 2;
        this._mineGlowRing.position.y = 0.1;
        mineGroup.add(this._mineGlowRing);

        // Stair steps leading down (visual only)
        for (let i = 0; i < 4; i++) {
            const stepGeo = new THREE.BoxGeometry(1.2, 0.2, 0.5);
            const step = new THREE.Mesh(stepGeo, stoneMat.clone());
            step.position.set(0, -0.1 - i * 0.3, 0.8 - i * 0.4);
            step.castShadow = true;
            mineGroup.add(step);
        }

        // Underground light glow
        const caveLight = new THREE.PointLight(0x4488ff, 3, 12);
        caveLight.position.set(0, -1, 0);
        mineGroup.add(caveLight);
        this._mineCaveLight = caveLight;

        // Floating label
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.font = 'bold 48px Outfit, sans-serif';
        ctx.fillStyle = '#88ccff';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('⛏️ 神秘礦坑', 256, 64);
        ctx.fillText('⛏️ 神秘礦坑', 256, 64);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({
            map: texture, transparent: true, depthTest: false
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(5, 1.25, 1);
        sprite.position.set(0, 3.5, 0);
        mineGroup.add(sprite);

        // Scattered rocks around the cave
        for (let i = 0; i < 10; i++) {
            const rockGeo = new THREE.SphereGeometry(0.2 + Math.random() * 0.5, 6, 4);
            const rockMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color().setHSL(0, 0, 0.2 + Math.random() * 0.15), roughness: 0.95
            });
            const rock = new THREE.Mesh(rockGeo, rockMat);
            const angle = Math.random() * Math.PI * 2;
            const dist = 2.8 + Math.random() * 2;
            rock.position.set(Math.cos(angle) * dist, 0.1, Math.sin(angle) * dist);
            rock.scale.y = 0.4 + Math.random() * 0.4;
            rock.castShadow = true;
            mineGroup.add(rock);
        }

        this.sceneManager.scene.add(mineGroup);
        this.minePosition = new THREE.Vector3(mx, 0, mz);
        this.mineGroup = mineGroup;

        // Remove trees near the cave
        this.resourceManager.removeTreesInRange(this.minePosition, 5);

        this.ui.showStatus('⛏️ 神秘礦坑出現了！走近探索吧！', 4000);
    }

    _enterMine() {
        if (this._inMine) return;
        this._inMine = true;

        this.ui.showUpgradeBtn(false);
        this.ui.hideUpgradePanel();
        this.wasInCamp = false;

        this._overworldPlayerPos = this.player.position.clone();
        this.sceneManager.scene.remove(this.player.group);

        // ── Create Mine Scene — Tunnel goes NEGATIVE Z (up on screen) ──
        this._mineScene = new THREE.Scene();
        this._mineScene.background = new THREE.Color(0x1a1a2e);
        this._mineScene.fog = new THREE.FogExp2(0x1a1a2e, 0.01);

        this._mineScene.add(new THREE.AmbientLight(0xffeedd, 1.8));
        const overhead = new THREE.PointLight(0xfff5cc, 4.0, 100);
        overhead.position.set(0, 6, 0);
        this._mineScene.add(overhead);

        this._mineRocks = [];
        this._mineMiningTimer = 0;
        this._mineDelivered = 0;

        const TUNNEL_W = 12;
        const WALL_H = 5;
        const SEG_LEN = 12;
        const totalLen = SEG_LEN * (this._mineExpandLevel + 1);
        // Gate is at negative Z
        this._mineGatePos = -totalLen;

        // Floor (centered on tunnel)
        const floorGeo = new THREE.PlaneGeometry(TUNNEL_W, totalLen + 12);
        const floorMat = new THREE.MeshStandardMaterial({ color: 0x44444e, roughness: 0.95 });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(0, -0.01, -(totalLen / 2 - 3));
        floor.receiveShadow = true;
        this._mineScene.add(floor);

        // Left and right stone walls (going negative Z)
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3a4a, roughness: 0.9 });
        for (let z = 7; z > this._mineGatePos - 2; z -= 2) {
            for (const side of [-1, 1]) {
                const h = WALL_H + Math.random() * 2;
                const w = 1.2 + Math.random() * 0.6;
                const wallGeo = new THREE.BoxGeometry(w, h, 2.2);
                const wall = new THREE.Mesh(wallGeo, wallMat.clone());
                wall.material.color.setHSL(0.6, 0.05, 0.18 + Math.random() * 0.08);
                wall.position.set(side * (TUNNEL_W / 2), h / 2, z);
                wall.castShadow = true;
                this._mineScene.add(wall);
            }
        }

        // Back wall (behind entrance, at z=8)
        const backWallGeo = new THREE.BoxGeometry(TUNNEL_W + 2, WALL_H + 2, 1);
        const backWall = new THREE.Mesh(backWallGeo, wallMat.clone());
        backWall.position.set(0, (WALL_H + 2) / 2, 8);
        this._mineScene.add(backWall);

        // Torches (going negative Z)
        for (let z = 0; z > this._mineGatePos; z -= 6) {
            for (const side of [-1, 1]) {
                const tl = new THREE.PointLight(0xff8844, 1.5, 15);
                tl.position.set(side * (TUNNEL_W / 2 - 0.5), 3.5, z);
                this._mineScene.add(tl);
                const fg = new THREE.ConeGeometry(0.12, 0.35, 6);
                const fm = new THREE.MeshStandardMaterial({
                    color: 0xff6600, emissive: 0xff4400, emissiveIntensity: 1.5,
                    transparent: true, opacity: 0.85
                });
                const fl = new THREE.Mesh(fg, fm);
                fl.position.set(side * (TUNNEL_W / 2 - 0.3), 3.2, z);
                this._mineScene.add(fl);
            }
        }

        // Wall-mounted rocks in each segment
        for (let seg = 0; seg <= this._mineExpandLevel; seg++) {
            this._spawnMineRocks(seg);
        }

        // Gate at end of tunnel
        this._createMineGate();

        // Return portal at entrance (z=4)
        const returnGeo = new THREE.CircleGeometry(1.5, 24);
        const returnMat = new THREE.MeshStandardMaterial({
            color: 0x44ff88, emissive: 0x22aa44, emissiveIntensity: 1.0,
            transparent: true, opacity: 0.6
        });
        this._returnPortal = new THREE.Mesh(returnGeo, returnMat);
        this._returnPortal.rotation.x = -Math.PI / 2;
        this._returnPortal.position.set(0, 0.05, 5);
        this._mineScene.add(this._returnPortal);
        this._returnPortalPos = new THREE.Vector3(0, 0, 5);

        const portalLight = new THREE.PointLight(0x44ff88, 2, 8);
        portalLight.position.set(0, 1, 5);
        this._mineScene.add(portalLight);

        // Return label
        const rCanvas = document.createElement('canvas');
        rCanvas.width = 384; rCanvas.height = 96;
        const rCtx = rCanvas.getContext('2d');
        rCtx.font = 'bold 40px Outfit, sans-serif';
        rCtx.fillStyle = '#88ffaa'; rCtx.strokeStyle = '#000'; rCtx.lineWidth = 3;
        rCtx.textAlign = 'center'; rCtx.textBaseline = 'middle';
        rCtx.strokeText('🔙 返回地面', 192, 48);
        rCtx.fillText('🔙 返回地面', 192, 48);
        const rTex = new THREE.CanvasTexture(rCanvas);
        const rSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: rTex, transparent: true, depthTest: false }));
        rSprite.scale.set(4, 1, 1);
        rSprite.position.set(0, 2.5, 5);
        this._mineScene.add(rSprite);

        // Expansion label near gate
        const eCanvas = document.createElement('canvas');
        eCanvas.width = 512; eCanvas.height = 96;
        const eCtx = eCanvas.getContext('2d');
        eCtx.font = 'bold 36px Outfit, sans-serif';
        eCtx.fillStyle = '#ffcc66'; eCtx.strokeStyle = '#000'; eCtx.lineWidth = 3;
        eCtx.textAlign = 'center'; eCtx.textBaseline = 'middle';
        eCtx.strokeText('🧱 繳交石頭擴增隧道', 256, 48);
        eCtx.fillText('🧱 繳交石頭擴增隧道', 256, 48);
        const eTex = new THREE.CanvasTexture(eCanvas);
        this._mineExpandLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: eTex, transparent: true, depthTest: false }));
        this._mineExpandLabel.scale.set(5, 1, 1);
        this._mineExpandLabel.position.set(0, 3, this._mineGatePos + 2);
        this._mineScene.add(this._mineExpandLabel);

        // Player at tunnel entrance
        this.player.position.set(0, 0, 3);
        this._mineScene.add(this.player.group);

        this.sceneManager.setActiveScene(this._mineScene);
        this.ui.updateStones(this.player.stones);
        this.ui.showStatus('⛏️ 進入礦坑...', 2000);
    }

    _spawnMineRocks(segIndex) {
        // Rocks on the WALLS (left/right), going negative Z
        const segStart = -(segIndex * 12 + 2);
        const segEnd = segStart - 10;
        const TUNNEL_W = 12;
        const rockCount = 5 + Math.floor(Math.random() * 4);
        for (let i = 0; i < rockCount; i++) {
            const size = 0.5 + Math.random() * 0.4;
            const geo = new THREE.DodecahedronGeometry(size, 1);
            const mat = new THREE.MeshStandardMaterial({
                color: new THREE.Color().setHSL(0.08, 0.25, 0.35 + Math.random() * 0.15),
                roughness: 0.85, metalness: 0.1
            });
            const mesh = new THREE.Mesh(geo, mat);
            // Place on left or right wall
            const side = Math.random() < 0.5 ? -1 : 1;
            const x = side * (TUNNEL_W / 2 - 0.8 - Math.random() * 0.5);
            const y = 0.8 + Math.random() * 2.0;
            const z = segStart + Math.random() * (segEnd - segStart);
            mesh.position.set(x, y, z);
            mesh.castShadow = true;
            this._mineScene.add(mesh);
            this._mineRocks.push({
                mesh,
                position: new THREE.Vector3(x, 0, z),
                hp: 2 + Math.floor(Math.random() * 2)
            });
        }
    }

    _createMineGate() {
        // Clear previous gate
        if (this._mineGateParts) {
            for (const part of this._mineGateParts) {
                this._mineScene.remove(part);
                if (part.geometry) part.geometry.dispose();
                if (part.material) part.material.dispose();
            }
        }
        this._mineGateParts = [];

        const TUNNEL_W = 12;
        const postMat = new THREE.MeshStandardMaterial({ color: 0x6B4226, roughness: 0.9 });
        const plankMat = new THREE.MeshStandardMaterial({ color: 0x8B6B3D, roughness: 0.85 });
        const z = this._mineGatePos;
        const spacing = 1.5;
        const postCount = Math.max(2, Math.floor(TUNNEL_W / spacing) + 1);

        for (let i = 0; i < postCount; i++) {
            const x = -TUNNEL_W / 2 + (i / (postCount - 1)) * TUNNEL_W;
            const postH = 1.5 + Math.random() * 0.3;
            const postGeo = new THREE.CylinderGeometry(0.08, 0.1, postH, 6);
            const post = new THREE.Mesh(postGeo, postMat.clone());
            post.position.set(x, postH / 2, z);
            post.castShadow = true;
            this._mineScene.add(post);
            this._mineGateParts.push(post);

            // Horizontal planks between posts
            if (i < postCount - 1) {
                const nextX = -TUNNEL_W / 2 + ((i + 1) / (postCount - 1)) * TUNNEL_W;
                const segLen = Math.abs(nextX - x);
                const midX = (x + nextX) / 2;
                for (let h = 0; h < 2; h++) {
                    const plankGeo = new THREE.BoxGeometry(segLen, 0.1, 0.06);
                    const plank = new THREE.Mesh(plankGeo, plankMat.clone());
                    plank.position.set(midX, 0.5 + h * 0.5, z);
                    plank.castShadow = true;
                    this._mineScene.add(plank);
                    this._mineGateParts.push(plank);
                }
            }
        }

        // Create a dummy mesh for the gate reference (for position tracking)
        this._mineGate = { position: new THREE.Vector3(0, 0, z) };
    }

    _expandMineTunnel() {
        this._mineExpandLevel++;
        this._mineDelivered = 0;
        const oldGatePos = this._mineGatePos;
        this._mineGatePos = -(12 * (this._mineExpandLevel + 1));
        const TUNNEL_W = 12;
        const WALL_H = 5;

        // Extend floor
        const extFloorGeo = new THREE.PlaneGeometry(TUNNEL_W, 14);
        const extFloorMat = new THREE.MeshStandardMaterial({ color: 0x44444e, roughness: 0.95 });
        const extFloor = new THREE.Mesh(extFloorGeo, extFloorMat);
        extFloor.rotation.x = -Math.PI / 2;
        extFloor.position.set(0, -0.01, oldGatePos - 6);
        extFloor.receiveShadow = true;
        this._mineScene.add(extFloor);

        // Extend walls
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3a4a, roughness: 0.9 });
        for (let z = oldGatePos; z > this._mineGatePos - 2; z -= 2) {
            for (const side of [-1, 1]) {
                const h = WALL_H + Math.random() * 2;
                const w = 1.2 + Math.random() * 0.6;
                const wGeo = new THREE.BoxGeometry(w, h, 2.2);
                const wall = new THREE.Mesh(wGeo, wallMat.clone());
                wall.material.color.setHSL(0.6, 0.05, 0.18 + Math.random() * 0.08);
                wall.position.set(side * (TUNNEL_W / 2), h / 2, z);
                wall.castShadow = true;
                this._mineScene.add(wall);
            }
        }

        // Torches
        for (let z = oldGatePos; z > this._mineGatePos; z -= 6) {
            for (const side of [-1, 1]) {
                const tl = new THREE.PointLight(0xff8844, 1.5, 15);
                tl.position.set(side * (TUNNEL_W / 2 - 0.5), 3.5, z);
                this._mineScene.add(tl);
                const fg = new THREE.ConeGeometry(0.12, 0.35, 6);
                const fm = new THREE.MeshStandardMaterial({
                    color: 0xff6600, emissive: 0xff4400, emissiveIntensity: 1.5,
                    transparent: true, opacity: 0.85
                });
                const fl = new THREE.Mesh(fg, fm);
                fl.position.set(side * (TUNNEL_W / 2 - 0.3), 3.2, z);
                this._mineScene.add(fl);
            }
        }

        // New wall rocks
        this._spawnMineRocks(this._mineExpandLevel);

        // New gate
        this._createMineGate();

        // Move expand label
        if (this._mineExpandLabel) {
            this._mineExpandLabel.position.z = this._mineGatePos + 2;
        }

        this.ui.showStatus(`⛏️ 隧道擴增到 Lv.${this._mineExpandLevel + 1}!`, 2500);
    }

    _exitMine() {
        if (!this._inMine) return;
        this._inMine = false;

        if (this._mineScene) {
            this._mineScene.remove(this.player.group);
        }

        if (this._overworldPlayerPos) {
            this.player.position.copy(this._overworldPlayerPos);
        }
        this.sceneManager.scene.add(this.player.group);

        if (this._mineScene) {
            this._mineScene.traverse((child) => {
                if (child.geometry) child.geometry.dispose();
                if (child.material) child.material.dispose();
            });
            this._mineScene = null;
        }
        this._returnPortal = null;
        this._returnPortalPos = null;
        this._mineRocks = [];
        this._mineGate = null;
        this._mineGateParts = null;
        this._mineExpandLabel = null;
        this._mineExpandTimer = 0;

        this.sceneManager.setActiveScene(this.sceneManager.scene);
        this.ui.showStatus('🌲 返回地面', 2000);
    }

    _updateBuildGroundText() {
        const cost = this.stationManager.getFenceCost();
        const delivered = this.camp._buildDelivered || 0;
        this.stationManager.stations.build.updateGroundText(delivered, cost);
    }

    _upgradeChopSpeed() {
        const cost = this.stationManager.getChopUpgradeCost(this.player.chopSpeedLevel);
        if (this.player.coins >= cost) {
            this.player.spendCoins(cost);
            this.player.chopSpeedLevel++;
            this.ui.updateCoins(this.player.coins);
            this.ui.updateChopLevel(this.player.chopSpeedLevel);
            this.ui.showStatus(`⚡ 砍伐速度提升至 Lv.${this.player.chopSpeedLevel}！`, 2500);
            this._refreshUpgradePanel();
        }
    }

    _buyMiningGear() {
        const cost = 50;
        if (this.player.coins >= cost && !this.player.hasPickaxe) {
            this.player.spendCoins(cost);
            this.player.hasPickaxe = true;
            this.player.hasCart = true;
            this.ui.updateCoins(this.player.coins);
            this.ui.showStatus('⛏️ 已購買鎬和推車！可以進入礦坑挖掘了！', 3000);
            this._refreshUpgradePanel();
        }
    }

    _hireWorker() {
        if (this.workerManager.isFull) {
            this.ui.showStatus('👷 工人已達上限（4人）', 2000);
            return;
        }
        const cost = this.stationManager.getWorkerCost(this.workerManager.count);
        if (this.player.coins >= cost) {
            this.player.spendCoins(cost);
            const worker = this.workerManager.hireWorker();
            if (worker) {
                // Open a gate on the worker's direction
                this.camp.addGate(worker.direction.gate);
                worker.setMode(this.workerMode);
                this.ui.updateCoins(this.player.coins);
                this.ui.updateWorkerCount(this.workerManager.count);
                this.ui.showStatus(`👷 雇用了${worker.direction.name}方工人！(共${this.workerManager.count}/4人)`, 2500);
                this._refreshUpgradePanel();
            }
        }
    }

    _setWorkerMode(mode) {
        this.workerMode = mode;
        this.workerManager.setAllMode(mode);
        this._refreshUpgradePanel();
    }

    _workerSellWood(wood) {
        const coinsEarned = wood * 2;
        this.player.addCoins(coinsEarned);
        this.ui.updateCoins(this.player.coins);
        this.resourceManager.showCoinCollected(
            this.stationManager.stations.sell.position, coinsEarned
        );
    }

    _workerBuildWood(wood) {
        this.camp._buildDelivered = (this.camp._buildDelivered || 0) + wood;
        this._updateBuildGroundText();
        const cost = this.stationManager.getFenceCost();
        if (this.camp._buildDelivered >= cost) {
            this._expandFence();
        }
    }

    _refreshUpgradePanel() {
        this.ui.refreshUpgradePanel({
            chopLevel: this.player.chopSpeedLevel,
            chopCost: this.stationManager.getChopUpgradeCost(this.player.chopSpeedLevel),
            workerCount: this.workerManager.count,
            workerCost: this.stationManager.getWorkerCost(this.workerManager.count),
            workerMode: this.workerMode,
            coins: this.player.coins,
            hasPickaxe: this.player.hasPickaxe
        });
    }

    _updateState() {
        const isMoving = this.player.isMoving;
        const isChopping = this.player.isChopping;
        const station = this.stationManager.getStationInRange(this.player.position);

        if (isChopping) {
            const tree = this.player.targetTree;
            if (tree) {
                const thickLabel = tree.thickness > 1.2 ? '(粗)' : tree.thickness < 0.7 ? '(細)' : '';
                this.ui.showAction(`🪓 砍伐中... ${thickLabel}`);
            } else {
                this.ui.showAction('🪓 砍伐中...');
            }
        } else if (station && !isMoving) {
            if (station.type === 'build') {
                const cost = this.stationManager.getFenceCost();
                const delivered = this.camp._buildDelivered || 0;
                this.ui.showAction(`🏗️ 擴建圍牆 (${delivered}/${cost} 木頭)`);
            } else if (station.type === 'sell') {
                if (this.campExpandCount >= 3) {
                    this.ui.showAction(`💰 一鍵售賣所有木頭 (${this.player.wood}木→${this.player.wood * 2}金幣)`);
                } else {
                    this.ui.showAction(`💰 售賣木頭 (1木→2金幣)`);
                }
            }
        } else if (!isMoving && !isChopping) {
            const nearest = this.resourceManager.findNearestTree(this.player.position, 8);
            if (nearest) {
                this.ui.showAction('🌲 靠近樹木自動砍伐');
            } else {
                this.ui.hideAction();
            }
        } else {
            this.ui.hideAction();
        }
    }

    _updateAllUI() {
        this.ui.updateWood(this.player.wood);
        this.ui.updateCoins(this.player.coins);
        this.ui.updateStones(this.player.stones);
        this.ui.updateChopLevel(this.player.chopSpeedLevel);
        this.ui.updateFenceLevel(this.camp.fenceLevel);
        this.ui.updateWorkerCount(this.workerManager.count);
        this.ui.updateZoneInfo(
            this.progression.getUnlockedZoneCount(),
            this.progression.getTotalZoneCount()
        );
    }

    _checkCheatCode(e) {
        const expected = this._cheatSequence[this._cheatIndex];
        if (e.code === expected) {
            this._cheatIndex++;

            // Reset timer — sequence must be completed within 3 seconds of each key
            if (this._cheatTimer) clearTimeout(this._cheatTimer);
            this._cheatTimer = setTimeout(() => {
                this._cheatIndex = 0;
            }, 3000);

            // Full sequence matched!
            if (this._cheatIndex >= this._cheatSequence.length) {
                this._cheatIndex = 0;
                if (this._cheatTimer) clearTimeout(this._cheatTimer);
                this._activateCheat();
            }
        } else {
            this._cheatIndex = 0;
        }
    }

    _activateCheat() {
        // Pause movement by resetting controls before prompt
        this.controls.keys = {};
        this.controls.moveVector = { x: 0, z: 0 };

        const input = prompt(
            `🔧 秘技啟動！\n` +
            `目前金幣: ${this.player.coins}\n` +
            `目前擴增等級: ${this.mapExpandCount}\n\n` +
            `請輸入指令：\n` +
            `1. 輸入數字 = 設定金幣\n` +
            `2. 輸入 e數字 = 設定擴增等級 (例: e5)`
        );

        // Reset controls again after prompt
        this.controls.keys = {};
        this.controls.moveVector = { x: 0, z: 0 };

        if (input !== null && input.trim() !== '') {
            const trimmed = input.trim().toLowerCase();

            // Expansion level command: e<number>
            if (trimmed.startsWith('e')) {
                const level = parseInt(trimmed.substring(1), 10);
                if (!isNaN(level) && level >= 0) {
                    // Set expansion to target level
                    const targetLevel = level;
                    while (this.mapExpandCount < targetLevel) {
                        this._expandFence();
                    }
                    this.ui.showStatus(`🔧 擴增等級已設為 ${this.mapExpandCount}`, 2500);
                } else {
                    this.ui.showStatus('❌ 無效指令', 2000);
                }
            } else {
                // Coin command: just a number
                const amount = parseInt(trimmed, 10);
                if (!isNaN(amount) && amount >= 0) {
                    this.player.coins = amount;
                    this.ui.updateCoins(this.player.coins);
                    this._refreshUpgradePanel();
                    this.ui.showStatus(`🔧 金幣已設為 ${amount}`, 2500);
                } else {
                    this.ui.showStatus('❌ 無效指令', 2000);
                }
            }
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new Game();
});
