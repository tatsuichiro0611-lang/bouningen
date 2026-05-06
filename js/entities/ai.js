// ──────────────────────────────────────────
//  OniAI  – chases escapees
// ──────────────────────────────────────────
class OniAI {
    constructor(col, row, difficulty = 'normal') {
        this.col = col; this.row = row;
        this.renderX = col * GameMap.cellSize + GameMap.cellSize / 2;
        this.renderY = row * GameMap.cellSize + GameMap.cellSize / 2;
        this.color = '#000000';
        this.difficulty = difficulty;

        this.moveCooldown = Math.random() * 0.3; // stagger start
        this.BASE_DELAY   = difficulty === 'hard' ? 0.1 : difficulty === 'easy' ? 0.2 : 0.15;
        this.pathTimer    = 0;
        this.path         = [];

        this.equippedItem   = null;
        this.hasBarrier     = false;
        this.speedBoost     = false;
        this.speedBoostTimer = 0;
        this.hellEarsActive = false;
        this.slipping       = false;
        this.slipTimer      = 0;
        this.lastDc = 0; this.lastDr = 0;

        GameMap.setOccupied(col, row, true);
    }

    get moveDelay() { return this.speedBoost ? this.BASE_DELAY * 0.6 : this.BASE_DELAY; }

    update(dt) {
        // Lerp render
        const tx = this.col * GameMap.cellSize + GameMap.cellSize / 2;
        const ty = this.row * GameMap.cellSize + GameMap.cellSize / 2;
        this.renderX += (tx - this.renderX) * Math.min(1, dt * 18);
        this.renderY += (ty - this.renderY) * Math.min(1, dt * 18);

        if (this.speedBoost) {
            this.speedBoostTimer -= dt;
            if (this.speedBoostTimer <= 0) this.speedBoost = false;
        }

        if (this.slipping) {
            this.slipTimer -= dt;
            if (this.slipTimer <= 0) this.slipping = false;
            return;
        }

        // Auto use hellears at half time
        const game = Game;
        if (this.equippedItem === 'hellears' && game && game.session.timeRemaining <= game.config.timeLimit / 2) {
            ItemManager.useItem('hellears', this, true);
            this.equippedItem = null;
        }

        this.moveCooldown = Math.max(0, this.moveCooldown - dt);
        if (this.moveCooldown > 0) return;

        // Recalculate path periodically
        this.pathTimer = Math.max(0, this.pathTimer - dt);
        if (this.pathTimer <= 0 || this.path.length === 0) {
            this._recalcPath();
            this.pathTimer = 0.4 + Math.random() * 0.2;
        }

        this._moveAlongPath();
        this.moveCooldown = this.moveDelay;

        // Check banana peels
        ItemManager.checkBananas(this);
    }

    _getTargets() {
        const game = Game;
        if (!game) return [];
        return [game.player, ...(game.allies || [])].filter(e => e && !e.isCaught && !e.isHidden && !(e.isFrozen));
    }

    _recalcPath() {
        const targets = this._getTargets();
        if (targets.length === 0) {
            // All escapees are hidden — wander randomly so the oni keeps moving
            this._randomWalk();
            return;
        }

        // Easy mode: sometimes pick a wrong target or wander
        if (this.difficulty === 'easy' && Math.random() < 0.35) {
            // Random walk
            this.path = [{ col: this.col + (Math.random() > 0.5 ? 1 : -1), row: this.row + (Math.random() > 0.5 ? 1 : -1) }];
            return;
        }

        // Hard mode: cooperate – one oni goes ahead, other chases (simplified: both pick nearest)
        const nearest = targets.reduce((best, t) => {
            const d = Math.abs(t.col - this.col) + Math.abs(t.row - this.row);
            return d < best.d ? { t, d } : best;
        }, { t: null, d: Infinity });

        if (!nearest.t) { this.path = []; return; }

        this.path = GameMap.findPath(this.col, this.row, nearest.t.col, nearest.t.row, [0]);
        if (this.path.length === 0) {
            // Fallback: random adjacent ground
            const dirs = [[0,1],[0,-1],[1,0],[-1,0]].sort(() => Math.random() - 0.5);
            for (const [dc, dr] of dirs) {
                if (GameMap.isWalkable(this.col + dc, this.row + dr, true)) {
                    this.path = [{ col: this.col + dc, row: this.row + dr }];
                    break;
                }
            }
        }
    }

    _randomWalk() {
        const dirs = [[0,1],[0,-1],[1,0],[-1,0]].sort(() => Math.random() - 0.5);
        for (const [dc, dr] of dirs) {
            const nc = this.col + dc, nr = this.row + dr;
            if (GameMap.isWalkable(nc, nr)) {
                this.path = [{ col: nc, row: nr }];
                return;
            }
        }
        this.path = [];
    }

    _moveAlongPath() {
        if (this.path.length === 0) return;
        const next = this.path[0];
        // Oni can walk on water (for pathfinding) but checks basic walkability (no wall)
        if (!GameMap.isWalkable(next.col, next.row)) { this.path = []; return; }

        this.lastDc = next.col - this.col;
        this.lastDr = next.row - this.row;
        GameMap.setOccupied(this.col, this.row, false);
        this.col = next.col; this.row = next.row;
        GameMap.setOccupied(this.col, this.row, true);
        this.path.shift();
    }

    draw(ctx) {
        const opts = { barrier: this.hasBarrier };
        if (this.hellEarsActive && ItemManager.checkHellEars(this)) {
            // Draw a flashing ring to show hellears active
            ctx.strokeStyle = 'rgba(239,68,68,0.5)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4,4]);
            ctx.beginPath();
            ctx.arc(this.renderX, this.renderY - GameMap.cellSize * 0.05,
                    GameMap.cellSize * 3, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        Renderer.drawStickFigure(ctx, this.renderX, this.renderY, this.color, opts);
    }
}

// ──────────────────────────────────────────
//  EscapeeAI  – flees from oni, hides
// ──────────────────────────────────────────
class EscapeeAI {
    constructor(col, row) {
        this.col = col; this.row = row;
        this.renderX = col * GameMap.cellSize + GameMap.cellSize / 2;
        this.renderY = row * GameMap.cellSize + GameMap.cellSize / 2;
        this.color = '#22c55e'; // green

        this.moveCooldown = Math.random() * 0.3;
        this.BASE_DELAY   = 0.14;
        this.pathTimer    = 0;
        this.path         = [];
        this.state        = 'flee'; // flee | hide | hidden | idle

        this.isHidden   = false;
        this.isCaught   = false;
        this.isFrozen   = false;
        this.invincible = false;
        this.invTimer   = 0;
        this.slipping   = false;
        this.slipTimer  = 0;

        this.hasBarrier = false;
        this.speedBoost = false;
        this.speedBoostTimer = 0;
        this.waterWalk  = false;
        this.waterWalkTimer = 0;
        this.equippedItem = null;

        this.lastDc = 0; this.lastDr = 0;
        this.idleTimer = 0;

        GameMap.setOccupied(col, row, true);
    }

    get moveDelay() { return this.speedBoost ? this.BASE_DELAY * 0.6 : this.BASE_DELAY; }

    _nearestOniDist() {
        const game = Game;
        if (!game || !game.enemies) return Infinity;
        return game.enemies.reduce((min, oni) => {
            const d = Math.abs(oni.col - this.col) + Math.abs(oni.row - this.row);
            return Math.min(min, d);
        }, Infinity);
    }

    update(dt) {
        const tx = this.col * GameMap.cellSize + GameMap.cellSize / 2;
        const ty = this.row * GameMap.cellSize + GameMap.cellSize / 2;
        this.renderX += (tx - this.renderX) * Math.min(1, dt * 18);
        this.renderY += (ty - this.renderY) * Math.min(1, dt * 18);

        if (this.isCaught) return;

        if (this.speedBoost) { this.speedBoostTimer -= dt; if (this.speedBoostTimer <= 0) this.speedBoost = false; }
        if (this.waterWalk)  { this.waterWalkTimer  -= dt; if (this.waterWalkTimer  <= 0) this.waterWalk  = false; }
        if (this.invincible) { this.invTimer -= dt; if (this.invTimer <= 0) this.invincible = false; }
        if (this.slipping)   { this.slipTimer -= dt; if (this.slipTimer <= 0) this.slipping = false; return; }

        if (this.isHidden) {
            // Occasionally unhide if no oni nearby
            this.idleTimer -= dt;
            if (this.idleTimer <= 0) {
                if (this._nearestOniDist() > 6) {
                    this.isHidden = false;
                    const spot = GameMap.getHidingSpot(this.col, this.row);
                    if (spot) spot.occupant = null;
                    GameMap.setOccupied(this.col, this.row, true);
                    this.state = 'flee';
                } else {
                    this.idleTimer = 2;
                }
            }
            return;
        }

        this.moveCooldown = Math.max(0, this.moveCooldown - dt);
        if (this.moveCooldown > 0) return;

        this.pathTimer = Math.max(0, this.pathTimer - dt);
        if (this.pathTimer <= 0) {
            this._decide();
            this.pathTimer = 0.5 + Math.random() * 0.3;
        }

        this._moveAlongPath();
        this.moveCooldown = this.moveDelay;

        ItemManager.checkBananas(this);
    }

    _decide() {
        const oniDist = this._nearestOniDist();

        // If oni very close: try to hide
        if (oniDist <= 3) {
            const freeSpot = GameMap.hidingSpots.find(s => !s.occupant);
            if (freeSpot) {
                this.path = GameMap.findPath(this.col, this.row, freeSpot.col, freeSpot.row, [0]);
                if (this.path.length > 0) { this.state = 'hide'; return; }
            }
        }

        // Otherwise: flee – find a cell far from oni
        const game = Game;
        if (!game || !game.enemies || game.enemies.length === 0) { this._randomWalk(); return; }

        // Sample a few candidates and pick the one maximising dist from nearest oni
        const candidates = [];
        for (let a = 0; a < 12; a++) {
            const c = Math.floor(Math.random() * (GameMap.width - 2)) + 1;
            const r = Math.floor(Math.random() * (GameMap.height - 2)) + 1;
            if (GameMap.isWalkable(c, r) && !GameMap.isOccupied(c, r)) {
                const d = game.enemies.reduce((min, oni) => Math.min(min, Math.abs(oni.col - c) + Math.abs(oni.row - r)), Infinity);
                candidates.push({ c, r, d });
            }
        }
        if (candidates.length === 0) { this._randomWalk(); return; }
        const best = candidates.reduce((a, b) => b.d > a.d ? b : a);

        // Add slight random mistake (やさしい behavior base)
        if (Math.random() < 0.1) { this._randomWalk(); return; }

        this.path = GameMap.findPath(this.col, this.row, best.c, best.r, [0]);
        if (this.path.length === 0) this._randomWalk();
    }

    _randomWalk() {
        const dirs = [[0,1],[0,-1],[1,0],[-1,0]].sort(() => Math.random() - 0.5);
        for (const [dc, dr] of dirs) {
            const nc = this.col + dc, nr = this.row + dr;
            if (GameMap.isWalkable(nc, nr) && !GameMap.isOccupied(nc, nr)) {
                this.path = [{ col: nc, row: nr }];
                return;
            }
        }
        this.path = [];
    }

    _moveAlongPath() {
        if (this.path.length === 0) return;
        const next = this.path[0];
        if (!GameMap.isWalkable(next.col, next.row)) { this.path = []; return; }
        if (GameMap.isOccupied(next.col, next.row))  { this.path = []; return; }

        GameMap.setOccupied(this.col, this.row, false);
        this.lastDc = next.col - this.col;
        this.lastDr = next.row - this.row;
        this.col = next.col; this.row = next.row;
        GameMap.setOccupied(this.col, this.row, true);
        this.path.shift();

        // Reached a hiding spot while in hide state?
        if (this.state === 'hide') {
            const spot = GameMap.getHidingSpot(this.col, this.row);
            if (spot && !spot.occupant) {
                this.isHidden = true;
                spot.occupant = this;
                GameMap.setOccupied(this.col, this.row, false);
                this.idleTimer = 3 + Math.random() * 3;
                this.path = [];
                this.state = 'hidden';
            }
        }
    }

    // Called when oni tags this AI
    catchAI(mode) {
        if (this.invincible || this.isHidden || this.isCaught || this.isFrozen) return false;
        if (this.hasBarrier) { this.hasBarrier = false; return false; }

        if (mode === 'ice') {
            this.isFrozen   = true;
            this.invincible = true;
            this.invTimer   = 3;
        } else {
            this.isCaught = true;
        }
        GameMap.setOccupied(this.col, this.row, false);
        return true;
    }

    unfreeze() {
        if (!this.isFrozen) return false;
        this.isFrozen = false;
        GameMap.setOccupied(this.col, this.row, true);
        return true;
    }

    draw(ctx) {
        if (this.isHidden || this.isCaught) return;   // 隠れ中・捕まったら描画しない
        const opts = {
            frozen:  this.isFrozen,
            barrier: this.hasBarrier
        };
        if (this.invincible && Math.floor(Date.now() / 150) % 2 === 0) opts.invisible = true;
        Renderer.drawStickFigure(ctx, this.renderX, this.renderY, this.color, opts);
    }
}
