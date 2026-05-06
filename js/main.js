const Game = {
    // ─── State ───
    state: 'TITLE',
    currentPlayer: null,  // loaded player data object
    animFrameId: null,
    lastTime: 0,

    config: {
        mode: 'normal',
        totalPlayers: 2,
        oniCount: 1,
        timeLimit: 3 * 60,
        stageSize: 'small',
        equippedItem: null
    },

    session: {
        timeRemaining: 0,
    },

    // In-game entities
    player:  null,
    enemies: [],
    allies:  [],

    // ─── Init ───
    init() {
        Input.init();
        Renderer.init();
        this._buildScreens();
        this.showScreen('title');
    },

    // ─── Screen management ───
    showScreen(name) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById('hud').classList.remove('active');
        document.getElementById('game-canvas').classList.remove('active');
        document.getElementById('match-setup-overlay').classList.remove('active');

        const el = document.getElementById(`screen-${name}`);
        if (el) el.classList.add('active');

        this.state = name.toUpperCase();

        // Per-screen init
        if (name === 'continue')  this._buildContinueScreen();
        if (name === 'menu')      this._buildMenuScreen();
        if (name === 'shop')      this._buildShopScreen();
        if (name === 'admin')     this._buildAdminScreen();
        if (name === 'stages')    this._buildStagesScreen();
    },

    // ─── Title Screen ───
    _onNewGame() {
        this.showScreen('new-player');
        document.getElementById('np-notice').classList.remove('active');
        document.getElementById('np-name').value = '';
    },
    _onContinue() {
        const players = Storage.getPlayers();
        if (players.length === 0) {
            alert('保存されたプレイヤーがいません。「はじめからあそぶ」を選んでください。');
            return;
        }
        this.showScreen('continue');
    },
    _onAdmin() { this.showScreen('admin'); },

    // ─── New Player Screen ───
    _onNameSubmit() {
        const input = document.getElementById('np-name');
        const name  = input.value.trim();
        const notice = document.getElementById('np-notice');

        if (name.length === 0 || name.length > 10) {
            notice.textContent = '1～10文字で入力してください';
            notice.className = 'notice error active';
            return;
        }
        if (!/^[぀-ゟ゠-ヿA-za-z0-9A-Za-z0-9ぁ-んァ-ン]*$/.test(name)) {
            notice.textContent = 'ひらがな、カタカナ、英数字のみ使えます';
            notice.className = 'notice error active';
            return;
        }
        const result = Storage.addPlayer(name);
        if (!result.ok) {
            notice.textContent = result.msg;
            notice.className = 'notice error active';
            return;
        }
        this.currentPlayer = Storage.getPlayers().find(p => p.name === name);
        this.showScreen('menu');
    },

    // ─── Continue Screen ───
    _buildContinueScreen() {
        const list = document.getElementById('continue-list');
        list.innerHTML = '';
        const players = Storage.getPlayers();
        if (players.length === 0) {
            list.innerHTML = '<li class="text-muted text-center">保存されたプレイヤーがいません</li>';
            return;
        }
        players.forEach(p => {
            const li = document.createElement('li');
            li.className = 'player-item';
            li.innerHTML = `<span class="player-name">${p.name}</span><span class="player-pts">${p.totalPoints} pt</span>`;
            li.addEventListener('click', () => {
                this.currentPlayer = p;
                this.showScreen('menu');
            });
            list.appendChild(li);
        });
    },

    // ─── Menu Screen ───
    _buildMenuScreen() {
        const p = this.currentPlayer;
        if (!p) return;
        document.getElementById('menu-player-name').textContent = p.name;
        document.getElementById('menu-player-pts').textContent  = `所持ポイント: ${p.totalPoints} pt`;
        // Item display
        const itemTxt = p.equippedItem ? (ITEM_DEFS[p.equippedItem]?.icon + ' ' + ITEM_DEFS[p.equippedItem]?.name) : 'なし';
        document.getElementById('menu-item').textContent = `装備アイテム: ${itemTxt}`;
    },

    // ─── Shop Screen ───
    _buildShopScreen() {
        Shop.render(this.currentPlayer);
    },

    // ─── Match Setup ───
    _openMatchSetup() {
        const overlay = document.getElementById('match-setup-overlay');
        overlay.classList.add('active');

        // Refresh equipped item selector
        this._refreshItemSelect();
    },

    _refreshItemSelect() {
        const p = this.currentPlayer;
        const sel = document.getElementById('setup-item');
        sel.innerHTML = '<option value="">なし</option>';
        if (p && p.items.length > 0) {
            p.items.forEach(id => {
                const def = ITEM_DEFS[id];
                if (def) {
                    const opt = document.createElement('option');
                    opt.value = id;
                    opt.textContent = def.icon + ' ' + def.name;
                    if (p.equippedItem === id) opt.selected = true;
                    sel.appendChild(opt);
                }
            });
        }
    },

    _startMatch() {
        const overlay = document.getElementById('match-setup-overlay');
        overlay.classList.remove('active');

        // Read config
        this.config.mode        = document.querySelector('#setup-mode .tgl.active')?.dataset.val || 'normal';
        this.config.totalPlayers = parseInt(document.getElementById('setup-players').value) || 2;
        this.config.oniCount    = parseInt(document.getElementById('setup-oni').value) || 1;
        this.config.timeLimit   = parseInt(document.getElementById('setup-time').value) * 60;
        this.config.stageSize   = document.getElementById('setup-size').value;
        this.config.equippedItem = document.getElementById('setup-item').value || null;

        // Clamp oni count
        this.config.oniCount = Math.min(this.config.oniCount, this.config.totalPlayers - 1);

        const numEscapees = this.config.totalPlayers - this.config.oniCount;

        // Generate stage
        GameMap.generate(this.config.stageSize, numEscapees, this.config.oniCount);
        ItemManager.reset();

        // Hide all screens, show canvas
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        this.canvas = document.getElementById('game-canvas');
        this.canvas.classList.add('active');
        Renderer.init();
        document.getElementById('hud').classList.add('active');

        // Session
        this.session.timeRemaining = this.config.timeLimit;

        // Spawn player
        const pStart = GameMap.startPositions.escapees[0] || { col: 2, row: 2 };
        this.player = new Player(pStart.col, pStart.row);
        this.player.equippedItem = this.config.equippedItem;

        // Spawn AI escapees (remaining escapees)
        this.allies = [];
        for (let i = 1; i < numEscapees; i++) {
            const s = GameMap.startPositions.escapees[i] || { col: 3 + i, row: 2 };
            this.allies.push(new EscapeeAI(s.col, s.row));
        }

        // Equip item to AI escapees randomly
        // (AI doesn't use items in this version)

        // Spawn oni AIs
        this.enemies = [];
        for (let i = 0; i < this.config.oniCount; i++) {
            const s = GameMap.startPositions.oni[i] || { col: GameMap.width - 3, row: GameMap.height - 3 };
            const oni = new OniAI(s.col, s.row, document.getElementById('setup-diff')?.value || 'normal');
            this.enemies.push(oni);
        }

        // Show HUD
        this.updateHUD();
        const itemBox = document.getElementById('hud-item-box');
        if (this.config.equippedItem && ITEM_DEFS[this.config.equippedItem]) {
            const def = ITEM_DEFS[this.config.equippedItem];
            document.getElementById('hud-item-icon').textContent = def.icon;
            document.getElementById('hud-item-name').textContent = def.name;
            itemBox.classList.remove('hidden');
        } else {
            itemBox.classList.add('hidden');
        }

        this.state = 'PLAYING';
        this._showOverlay('鬼ごっこ開始！', 2000);
        setTimeout(() => {
            this.lastTime = performance.now();
            this._loop(this.lastTime);
        }, 2000);
    },

    // ─── Game Loop ───
    _loop(ts) {
        if (this.state !== 'PLAYING') return;
        const dt = Math.min((ts - this.lastTime) / 1000, 0.1);
        this.lastTime = ts;

        this._update(dt);
        Renderer.render();
        Input.flush();

        this.animFrameId = requestAnimationFrame(ts => this._loop(ts));
    },

    _update(dt) {
        this.session.timeRemaining -= dt;
        if (this.session.timeRemaining <= 0) {
            this.session.timeRemaining = 0;
            this._endGame('timeup');
            return;
        }

        // ESC opens end-match dialog regardless of player state
        if (Input.wasPressed('menu')) {
            this.showEndDialog();
        }

        ItemManager.update(dt);

        if (this.player)  this.player.update(dt);
        for (const e of this.enemies) e.update(dt);
        for (const a of this.allies)  a.update(dt);

        this._checkCollisions();
        this.updateHUD();

        // Flush justPressed after all updates used them
        // (flush is called in loop AFTER render)
    },

    _checkCollisions() {
        const mode = this.config.mode;
        const allEscapees = [this.player, ...this.allies].filter(Boolean);

        for (const oni of this.enemies) {
            for (const esc of allEscapees) {
                if (!esc || esc.isCaught) continue;
                if (esc.col !== oni.col || esc.row !== oni.row) continue;

                // Same cell = caught
                const caught = esc instanceof Player ? esc.catchPlayer(mode) : esc.catchAI(mode);
                if (!caught) continue;

                if (mode === 'zombie') {
                    // Turn escapee into oni
                    if (esc === this.player) {
                        this._endGame('all_caught');
                        return;
                    } else {
                        this.allies = this.allies.filter(a => a !== esc);
                        const newOni = new OniAI(esc.col, esc.row, 'normal');
                        this.enemies.push(newOni);
                    }
                }
            }

            // Ice mode: friendly unfreeze
            if (mode === 'ice') {
                for (const rescuer of allEscapees) {
                    if (!rescuer || rescuer.isCaught || rescuer === this.player && this.player.isFrozen) continue;
                    if (rescuer.isHidden) continue;
                    for (const frozen of allEscapees) {
                        if (!frozen || !frozen.isFrozen) continue;
                        if (frozen === rescuer) continue;
                        if (frozen.col === rescuer.col && frozen.row === rescuer.row) {
                            frozen.unfreeze();
                        }
                    }
                }
            }
        }

        // Check win/lose
        const survivors = allEscapees.filter(e => e && !e.isCaught && !e.isFrozen);
        if (survivors.length === 0 && this.state === 'PLAYING') {
            this._endGame('all_caught');
        }
    },

    updateHUD() {
        const t = Math.max(0, this.session.timeRemaining);
        const m = Math.floor(t / 60).toString().padStart(2, '0');
        const s = Math.floor(t % 60).toString().padStart(2, '0');
        const timerEl = document.getElementById('hud-timer');
        if (timerEl) {
            timerEl.textContent = `${m}:${s}`;
            timerEl.classList.toggle('urgent', t <= 30);
        }

        const allEscapees = [this.player, ...this.allies].filter(Boolean);
        const survivors = allEscapees.filter(e => !e.isCaught && !e.isFrozen).length;
        const survivorEl = document.getElementById('hud-survivors');
        if (survivorEl) survivorEl.textContent = survivors;

        const oniEl = document.getElementById('hud-oni-count');
        if (oniEl) oniEl.textContent = this.enemies.length;

        // Item
        if (this.player) {
            const itemBox = document.getElementById('hud-item-box');
            if (this.player.equippedItem && ITEM_DEFS[this.player.equippedItem]) {
                const def = ITEM_DEFS[this.player.equippedItem];
                document.getElementById('hud-item-icon').textContent = def.icon;
                document.getElementById('hud-item-name').textContent = def.name;
                itemBox?.classList.remove('hidden');
            } else {
                itemBox?.classList.add('hidden');
            }
        }
    },

    // ─── End Game ───
    _endGame(reason) {
        if (this.state !== 'PLAYING') return;
        this.state = 'RESULT';
        cancelAnimationFrame(this.animFrameId);
        document.getElementById('game-canvas').classList.remove('active');
        document.getElementById('hud').classList.remove('active');

        let title, won, pts = 0;
        const allEscapees = [this.player, ...this.allies].filter(Boolean);
        const survivors   = allEscapees.filter(e => !e.isCaught && !e.isFrozen);

        if (reason === 'timeup') {
            won   = true;
            title = '逃げが勝ち！';
            pts   = 5;
            if (survivors.length === 1) pts += 2; // bonus
        } else {
            won   = false;
            title = '鬼が勝ち！';
            pts   = 0;
        }

        // Award points to oni if won
        // (In this version player always plays as escapee)
        if (this.currentPlayer) {
            this.currentPlayer.totalPoints += pts;
            Storage.updatePlayer(this.currentPlayer);
        }

        // Save used item
        if (this.currentPlayer && this.config.equippedItem) {
            this.currentPlayer.items = this.currentPlayer.items.filter(i => i !== this.config.equippedItem);
            this.currentPlayer.equippedItem = null;
            Storage.updatePlayer(this.currentPlayer);
        }

        this._buildResultScreen(title, won, pts);
        this.showScreen('result');
    },

    _buildResultScreen(title, won, pts) {
        const titleEl = document.getElementById('result-title');
        if (titleEl) {
            titleEl.textContent = title;
            titleEl.className = `result-title ${won ? 'result-win' : 'result-lose'}`;
        }
        const ptsEl = document.getElementById('result-pts');
        if (ptsEl) ptsEl.innerHTML = `獲得ポイント: <span>${pts} pt</span>`;
        const totalEl = document.getElementById('result-total-pts');
        if (totalEl) totalEl.textContent = this.currentPlayer ? `合計: ${this.currentPlayer.totalPoints} pt` : '';
    },

    // ─── Stage Save ───
    _saveStageDialog() {
        const dialog = document.getElementById('save-stage-dialog');
        dialog.classList.add('active');
        document.getElementById('save-stage-name').value = '';
    },

    _confirmSaveStage() {
        const name = document.getElementById('save-stage-name').value.trim();
        if (!name || name.length > 10) {
            alert('ステージ名を1～10文字で入力してください');
            return;
        }
        const stages = Storage.getStages();
        if (stages.length >= Storage.MAX_STAGES) {
            // Navigate to stage selection to delete one
            document.getElementById('save-stage-dialog').classList.remove('active');
            this._pendingStageSave = { name, grid: GameMap.grid, hidingSpots: GameMap.hidingSpots, width: GameMap.width, height: GameMap.height };
            this.showScreen('stages');
            this._buildStagesScreen(true); // deleteMode
            return;
        }
        this._doSaveStage(name);
        document.getElementById('save-stage-dialog').classList.remove('active');
        this.showScreen('menu');
    },

    _doSaveStage(name) {
        const imageUrl = GameMap.generateThumbnail();
        const stageData = {
            name,
            grid:        GameMap.grid,
            hidingSpots: GameMap.hidingSpots,
            width:       GameMap.width,
            height:      GameMap.height,
            imageUrl,
            lastPlayed:  new Date().toLocaleDateString('ja-JP')
        };
        Storage.addStage(stageData);
    },

    // ─── Stages Screen ───
    _buildStagesScreen(deleteMode = false) {
        const grid = document.getElementById('stages-grid');
        if (!grid) return;
        grid.innerHTML = '';

        const stages = Storage.getStages();
        for (let i = 0; i < Storage.MAX_STAGES; i++) {
            const s = stages[i];
            const slot = document.createElement('div');
            slot.className = `stage-slot ${s ? '' : 'empty'}`;

            if (s) {
                const img = document.createElement('img');
                img.src = s.imageUrl || '';
                img.alt = s.name;
                img.className = 'stage-thumb';
                slot.appendChild(img);

                const nameEl = document.createElement('div');
                nameEl.className = 'stage-slot-name';
                nameEl.textContent = s.name;
                slot.appendChild(nameEl);

                slot.addEventListener('click', () => this._onStageSelect(s, deleteMode));
            } else {
                const empty = document.createElement('div');
                empty.className = 'stage-slot-name text-muted';
                empty.textContent = '（空き）';
                slot.appendChild(empty);
            }

            grid.appendChild(slot);
        }

        const heading = document.getElementById('stages-heading');
        if (heading) heading.textContent = deleteMode ? 'どのステージを消しますか？' : 'ステージ管理';
    },

    _onStageSelect(stage, deleteMode) {
        if (deleteMode) {
            if (confirm(`「${stage.name}」を消してもよいですか？`)) {
                Storage.deleteStage(stage.name);
                if (this._pendingStageSave) {
                    this._doSaveStage(this._pendingStageSave.name);
                    this._pendingStageSave = null;
                }
                this.showScreen('menu');
            }
            return;
        }
        const action = confirm(`「${stage.name}」\n\nOK: このステージで遊ぶ\nキャンセル: このステージを消す`);
        if (action) {
            // Load stage and start match
            // (Stage loading is a bonus feature – for now just go to setup)
            this._openMatchSetup();
        } else {
            if (confirm('本当に消しますか？')) {
                Storage.deleteStage(stage.name);
                this._buildStagesScreen(false);
            }
        }
    },

    // ─── Admin Screen ───
    _buildAdminScreen() {
        const list = document.getElementById('admin-list');
        if (!list) return;
        list.innerHTML = '';
        const players = Storage.getPlayers();
        if (players.length === 0) {
            list.innerHTML = '<li class="text-muted text-center">プレイヤーがいません</li>';
            return;
        }
        players.forEach(p => {
            const li = document.createElement('li');
            li.className = 'player-item';
            li.innerHTML = `
                <div><span class="player-name">${p.name}</span><br><span class="player-pts">${p.totalPoints} pt ／ アイテム ${p.items.length} 個</span></div>
                <button class="del-btn" title="削除">✕</button>
            `;
            li.querySelector('.del-btn').addEventListener('click', e => {
                e.stopPropagation();
                if (confirm(`「${p.name}」のデータを消しますか？`)) {
                    Storage.deletePlayer(p.name);
                    if (this.currentPlayer?.name === p.name) this.currentPlayer = null;
                    this._buildAdminScreen();
                }
            });
            list.appendChild(li);
        });
    },

    // ─── End match dialog ───
    showEndDialog() {
        const dialog = document.getElementById('end-match-dialog');
        if (dialog) dialog.classList.add('active');
    },
    _closeEndDialog() {
        const dialog = document.getElementById('end-match-dialog');
        if (dialog) dialog.classList.remove('active');
    },
    _confirmEndMatch() {
        this._closeEndDialog();
        cancelAnimationFrame(this.animFrameId);
        this.state = 'MENU';
        document.getElementById('game-canvas').classList.remove('active');
        document.getElementById('hud').classList.remove('active');
        this.showScreen('menu');
    },

    // ─── Helpers ───
    _showOverlay(text, duration) {
        const el = document.getElementById('overlay-msg');
        const tx = document.getElementById('overlay-msg-text');
        if (!el || !tx) return;
        tx.textContent = text;
        el.classList.add('active');
        setTimeout(() => el.classList.remove('active'), duration);
    },

    showMessage(text, duration = 2000) {
        this._showOverlay(text, duration);
    },

    showNotice(id, type, msg) {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = msg;
        el.className = `notice ${type} active`;
        setTimeout(() => el.classList.remove('active'), 3000);
    },

    // ─── Build all static screen event wiring ───
    _buildScreens() {
        // Title
        document.getElementById('btn-new-game')?.addEventListener('click',    () => this._onNewGame());
        document.getElementById('btn-continue')?.addEventListener('click',    () => this._onContinue());
        document.getElementById('btn-admin')?.addEventListener('click',       () => this._onAdmin());

        // New player
        document.getElementById('btn-np-submit')?.addEventListener('click',   () => this._onNameSubmit());
        document.getElementById('btn-np-back')?.addEventListener('click',     () => this.showScreen('title'));
        document.getElementById('np-name')?.addEventListener('keydown', e => { if (e.key === 'Enter') this._onNameSubmit(); });

        // Continue
        document.getElementById('btn-continue-back')?.addEventListener('click', () => this.showScreen('title'));

        // Menu
        document.getElementById('btn-play')?.addEventListener('click',        () => this._openMatchSetup());
        document.getElementById('btn-shop')?.addEventListener('click',        () => this.showScreen('shop'));
        document.getElementById('btn-stages')?.addEventListener('click',      () => { this.showScreen('stages'); this._buildStagesScreen(); });
        document.getElementById('btn-menu-back')?.addEventListener('click',   () => this.showScreen('title'));

        // Match setup
        document.querySelectorAll('#setup-mode .tgl').forEach(t => {
            t.addEventListener('click', e => {
                document.querySelectorAll('#setup-mode .tgl').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
        document.getElementById('btn-start-match')?.addEventListener('click', () => this._startMatch());
        document.getElementById('btn-setup-cancel')?.addEventListener('click', () => {
            document.getElementById('match-setup-overlay').classList.remove('active');
        });

        // Shop
        document.getElementById('btn-shop-back')?.addEventListener('click',   () => this.showScreen('menu'));

        // Result
        document.getElementById('btn-result-menu')?.addEventListener('click', () => this.showScreen('menu'));
        document.getElementById('btn-result-save')?.addEventListener('click', () => this._saveStageDialog());

        // Save stage dialog
        document.getElementById('btn-save-confirm')?.addEventListener('click', () => this._confirmSaveStage());
        document.getElementById('btn-save-cancel')?.addEventListener('click',  () => {
            document.getElementById('save-stage-dialog').classList.remove('active');
        });

        // Stages
        document.getElementById('btn-stages-back')?.addEventListener('click', () => this.showScreen('menu'));

        // Admin
        document.getElementById('btn-admin-stages')?.addEventListener('click', () => { this.showScreen('stages'); this._buildStagesScreen(); });
        document.getElementById('btn-admin-back')?.addEventListener('click',   () => this.showScreen('title'));

        // End match dialog
        document.getElementById('btn-end-yes')?.addEventListener('click',  () => this._confirmEndMatch());
        document.getElementById('btn-end-no')?.addEventListener('click',   () => this._closeEndDialog());
    }
};

document.addEventListener('DOMContentLoaded', () => Game.init());
