// ============================
// UI Manager (v2 — with Upgrade Panel)
// ============================

export class UIManager {
    constructor() {
        this.woodCountEl = document.getElementById('wood-count');
        this.stoneCountEl = document.getElementById('stone-count');
        this.coinCountEl = document.getElementById('coin-count');
        this.chopLevelEl = document.getElementById('chop-level');
        this.fenceLevelEl = document.getElementById('fence-level');
        this.workerCountEl = document.getElementById('worker-count');
        this.zoneNameEl = document.getElementById('zone-name');
        this.zoneProgressFill = document.getElementById('zone-progress-fill');
        this.zoneProgressText = document.getElementById('zone-progress-text');
        this.statusMessage = document.getElementById('status-message');
        this.actionIndicator = document.getElementById('action-indicator');
        this.unlockNotification = document.getElementById('unlock-notification');
        this.unlockTitleEl = document.getElementById('unlock-title');
        this.unlockDescEl = document.getElementById('unlock-desc');
        this.loadingScreen = document.getElementById('loading-screen');
        this.upgradeBtn = document.getElementById('upgrade-btn');
        this.upgradePanel = document.getElementById('upgrade-panel');
        this.upgradePanelClose = document.getElementById('upgrade-panel-close');
        this.upgradeList = document.getElementById('upgrade-list');

        this._statusTimer = null;
        this._unlockTimer = null;
        this._panelOpen = false;

        // Toggle upgrade panel
        if (this.upgradeBtn) {
            this.upgradeBtn.addEventListener('click', () => this.toggleUpgradePanel());
        }
        if (this.upgradePanelClose) {
            this.upgradePanelClose.addEventListener('click', () => this.hideUpgradePanel());
        }

        // Callbacks (set by main.js)
        this.onUpgradeChop = null;
        this.onHireWorker = null;
        this.onSetWorkerMode = null;
        this.onBuyMiningGear = null;
    }

    hideLoading() {
        if (this.loadingScreen) {
            this.loadingScreen.classList.add('hidden');
            setTimeout(() => { this.loadingScreen.style.display = 'none'; }, 800);
        }
    }

    updateWood(current) {
        if (this.woodCountEl) this.woodCountEl.textContent = current;
    }

    updateCoins(coins) {
        if (this.coinCountEl) this.coinCountEl.textContent = coins;
    }

    updateStones(count) {
        if (this.stoneCountEl) this.stoneCountEl.textContent = count;
    }

    updateChopLevel(level) {
        if (this.chopLevelEl) this.chopLevelEl.textContent = `Lv.${level}`;
    }

    updateFenceLevel(level) {
        if (this.fenceLevelEl) this.fenceLevelEl.textContent = `Lv.${level}`;
    }

    updateWorkerCount(count) {
        if (this.workerCountEl) this.workerCountEl.textContent = count;
    }

    updateZoneInfo(unlockedCount, totalCount) {
        if (this.zoneNameEl) this.zoneNameEl.textContent = `已探索區域`;
        if (this.zoneProgressFill) {
            this.zoneProgressFill.style.width = Math.min(100, Math.floor((unlockedCount / Math.max(totalCount, 1)) * 100)) + '%';
        }
        if (this.zoneProgressText) {
            this.zoneProgressText.textContent = `${unlockedCount} / ${totalCount}`;
        }
    }

    showUpgradeBtn(show) {
        if (this.upgradeBtn) {
            this.upgradeBtn.style.display = show ? 'flex' : 'none';
        }
    }

    toggleUpgradePanel() {
        if (this._panelOpen) {
            this.hideUpgradePanel();
        } else {
            this.showUpgradePanel();
        }
    }

    showUpgradePanel() {
        if (this.upgradePanel) {
            this.upgradePanel.classList.add('show');
            this._panelOpen = true;
        }
    }

    hideUpgradePanel() {
        if (this.upgradePanel) {
            this.upgradePanel.classList.remove('show');
            this._panelOpen = false;
        }
    }

    refreshUpgradePanel(data) {
        if (!this.upgradeList) return;
        this.upgradeList.innerHTML = '';

        // Chop speed upgrade
        const chopItem = document.createElement('div');
        chopItem.className = 'upgrade-item';
        chopItem.innerHTML = `
            <div class="upgrade-info">
                <span class="upgrade-icon">⚡</span>
                <div>
                    <div class="upgrade-name">砍伐速度 Lv.${data.chopLevel}</div>
                    <div class="upgrade-desc">提升50% 砍伐速度</div>
                </div>
            </div>
            <button class="upgrade-buy-btn" id="buy-chop">${data.chopCost} 💰</button>
        `;
        this.upgradeList.appendChild(chopItem);

        const chopBtn = chopItem.querySelector('#buy-chop');
        if (data.coins < data.chopCost) {
            chopBtn.classList.add('disabled');
        }
        chopBtn.addEventListener('click', () => {
            if (this.onUpgradeChop) this.onUpgradeChop();
        });

        // Hire worker
        const workerItem = document.createElement('div');
        workerItem.className = 'upgrade-item';
        const workerMaxed = data.workerCount >= 4;
        workerItem.innerHTML = `
            <div class="upgrade-info">
                <span class="upgrade-icon">👷</span>
                <div>
                    <div class="upgrade-name">雇用工人 (${data.workerCount}/4)</div>
                    <div class="upgrade-desc">${workerMaxed ? '已達上限' : '自動砍伐並運送資源'}</div>
                </div>
            </div>
            ${workerMaxed
                ? '<span style="color:#88ff88;font-size:0.9em;">✅ 已滿</span>'
                : `<button class="upgrade-buy-btn" id="buy-worker">${data.workerCost} 💰</button>`
            }
        `;
        this.upgradeList.appendChild(workerItem);

        if (!workerMaxed) {
            const workerBtn = workerItem.querySelector('#buy-worker');
            if (data.coins < data.workerCost) {
                workerBtn.classList.add('disabled');
            }
            workerBtn.addEventListener('click', () => {
                if (this.onHireWorker) this.onHireWorker();
            });
        }

        // Worker mode toggles (if workers exist)
        if (data.workerCount > 0) {
            const modeItem = document.createElement('div');
            modeItem.className = 'upgrade-item worker-mode-section';
            modeItem.innerHTML = `
                <div class="upgrade-info">
                    <span class="upgrade-icon">🔧</span>
                    <div>
                        <div class="upgrade-name">工人模式設定</div>
                        <div class="upgrade-desc">設定工人自動換金幣或擴建</div>
                    </div>
                </div>
                <div class="worker-mode-btns">
                    <button class="mode-btn ${data.workerMode === 'sell' ? 'active' : ''}" id="mode-sell">💰 換金幣</button>
                    <button class="mode-btn ${data.workerMode === 'build' ? 'active' : ''}" id="mode-build">🏗️ 擴建</button>
                </div>
            `;
            this.upgradeList.appendChild(modeItem);

            modeItem.querySelector('#mode-sell').addEventListener('click', () => {
                if (this.onSetWorkerMode) this.onSetWorkerMode('sell');
            });
            modeItem.querySelector('#mode-build').addEventListener('click', () => {
                if (this.onSetWorkerMode) this.onSetWorkerMode('build');
            });
        }

        // Buy mining gear (pickaxe + cart)
        if (!data.hasPickaxe) {
            const mineItem = document.createElement('div');
            mineItem.className = 'upgrade-item';
            const mineCost = 50;
            mineItem.innerHTML = `
                <div class="upgrade-info">
                    <span class="upgrade-icon">⛏️</span>
                    <div>
                        <div class="upgrade-name">購買鎬+推車</div>
                        <div class="upgrade-desc">進入礦坑挖掘石頭</div>
                    </div>
                </div>
                <button class="upgrade-buy-btn" id="buy-mining">${mineCost} 💰</button>
            `;
            this.upgradeList.appendChild(mineItem);
            const mineBtn = mineItem.querySelector('#buy-mining');
            if (data.coins < mineCost) {
                mineBtn.classList.add('disabled');
            }
            mineBtn.addEventListener('click', () => {
                if (this.onBuyMiningGear) this.onBuyMiningGear();
            });
        } else {
            const ownedItem = document.createElement('div');
            ownedItem.className = 'upgrade-item';
            ownedItem.innerHTML = `
                <div class="upgrade-info">
                    <span class="upgrade-icon">⛏️</span>
                    <div>
                        <div class="upgrade-name">鎬+推車</div>
                        <div class="upgrade-desc">已購買，可在礦坑挖掘</div>
                    </div>
                </div>
                <span style="color:#88ff88;font-size:0.9em;">✅ 已購買</span>
            `;
            this.upgradeList.appendChild(ownedItem);
        }
    }

    showStatus(message, duration = 2000) {
        if (!this.statusMessage) return;
        this.statusMessage.textContent = message;
        this.statusMessage.classList.add('show');
        if (this._statusTimer) clearTimeout(this._statusTimer);
        this._statusTimer = setTimeout(() => {
            this.statusMessage.classList.remove('show');
        }, duration);
    }

    showAction(text) {
        if (!this.actionIndicator) return;
        this.actionIndicator.textContent = text;
        this.actionIndicator.classList.add('show');
    }

    hideAction() {
        if (!this.actionIndicator) return;
        this.actionIndicator.classList.remove('show');
    }

    showUnlock(zoneName) {
        if (!this.unlockNotification) return;
        if (this.unlockTitleEl) this.unlockTitleEl.textContent = '🔓 新區域解鎖！';
        if (this.unlockDescEl) this.unlockDescEl.textContent = `${zoneName} 已開放探索`;
        this.unlockNotification.classList.add('show');
        if (this._unlockTimer) clearTimeout(this._unlockTimer);
        this._unlockTimer = setTimeout(() => {
            this.unlockNotification.classList.remove('show');
        }, 3500);
    }
}
