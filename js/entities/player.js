class Player {
    constructor(col, row) {
        this.col = col;
        this.row = row;
        this.renderX = col * GameMap.cellSize + GameMap.cellSize / 2;
        this.renderY = row * GameMap.cellSize + GameMap.cellSize / 2;
        this.color = '#ef4444';  // red

        // Movement
        this.moveCooldown  = 0;
        this.MOVE_DELAY    = 0.13;
        this.INITIAL_DELAY = 0.18;
        this.firstMove     = true;
        this.lastDc = 0; this.lastDr = 0;

        // Status
        this.isHidden   = false;
        this.isCaught   = false;
        this.isFrozen   = false;
        this.invincible = false;
        this.invTimer   = 0;
        this.slipping   = false;
        this.slipTimer  = 0;

        // Items / effects
        this.equippedItem   = null;
        this.hasBarrier     = false;
        this.speedBoost     = false;
        this.speedBoostTimer = 0;
        this.waterWalk      = false;
        this.waterWalkTimer = 0;

        GameMap.setOccupied(col, row, true);
    }

    get speed() { return this.speedBoost ? this.MOVE_DELAY * 0.6 : this.MOVE_DELAY; }

    update(dt) {
        // Lerp render position for smooth visuals
        const tx = this.col * GameMap.cellSize + GameMap.cellSize / 2;
        const ty = this.row * GameMap.cellSize + GameMap.cellSize / 2;
        const lerpF = Math.min(1, dt * 18);
        this.renderX += (tx - this.renderX) * lerpF;
        this.renderY += (ty - this.renderY) * lerpF;

        // Space (hide/unhide) and ESC (menu) must be handled BEFORE
        // the isHidden/isCaught early-return so they work in all states
        if (Input.wasPressed('hide')) {
            this._tryHide();
        }
        if (Input.wasPressed('menu')) {
            Game.showEndDialog();
        }

        if (this.isHidden || this.isCaught) return;

        // Item timers
        if (this.speedBoost) {
            this.speedBoostTimer -= dt;
            if (this.speedBoostTimer <= 0) { this.speedBoost = false; this.speedBoostTimer = 0; }
        }
        if (this.waterWalk) {
            this.waterWalkTimer -= dt;
            if (this.waterWalkTimer <= 0) {
                this.waterWalk = false; this.waterWalkTimer = 0;
                // Sunk! Caught
                if (GameMap.getTile(this.col, this.row) === 2) {
                    this.isCaught = true;
                    return;
                }
            }
        }

        // Invincibility (ice mode after being tagged)
        if (this.invincible) {
            this.invTimer -= dt;
            if (this.invTimer <= 0) this.invincible = false;
        }

        // Slipping stun
        if (this.slipping) {
            this.slipTimer -= dt;
            if (this.slipTimer <= 0) this.slipping = false;
            return;
        }

        // Item use
        if (Input.wasPressed('item') && this.equippedItem) {
            ItemManager.useItem(this.equippedItem, this, false);
            this.equippedItem = null;
            Game.updateHUD();
        }

        // Movement
        this.moveCooldown = Math.max(0, this.moveCooldown - dt);
        if (this.moveCooldown > 0) return;

        let dc = 0, dr = 0;
        if      (Input.isDown('left'))  dc = -1;
        else if (Input.isDown('right')) dc =  1;
        else if (Input.isDown('up'))    dr = -1;
        else if (Input.isDown('down'))  dr =  1;

        const justDir = Input.wasPressed('left') || Input.wasPressed('right') || Input.wasPressed('up') || Input.wasPressed('down');

        if ((dc !== 0 || dr !== 0) && (justDir || this.moveCooldown <= 0)) {
            if (this._tryMove(dc, dr)) {
                this.moveCooldown = justDir ? this.INITIAL_DELAY : this.speed;
                this.lastDc = dc; this.lastDr = dr;
            }
        } else if (dc === 0 && dr === 0) {
            this.firstMove = true;
        }

        // Check for hiding spot under player (show hint)
        const spot = GameMap.getHidingSpot(this.col, this.row);
        const prompt = document.querySelector('.hud-hide-prompt');
        if (prompt) prompt.classList.toggle('hidden', !spot || this.isHidden);

        // Check banana peels
        ItemManager.checkBananas(this);

        // Camera
        Renderer.updateCamera(this.renderX, this.renderY);
    }

    _tryMove(dc, dr) {
        const nc = this.col + dc, nr = this.row + dr;
        // Must be walkable
        if (!GameMap.isWalkable(nc, nr, this.waterWalk)) return false;
        // Non-oni can't enter occupied cells
        if (GameMap.isOccupied(nc, nr)) return false;

        GameMap.setOccupied(this.col, this.row, false);
        this.col = nc; this.row = nr;
        GameMap.setOccupied(nc, nr, true);
        return true;
    }

    _tryHide() {
        // Unhide: always works even if spot lookup fails
        if (this.isHidden) {
            this.isHidden = false;
            const spot = GameMap.getHidingSpot(this.col, this.row);
            if (spot) spot.occupant = null;
            GameMap.setOccupied(this.col, this.row, true);
            return;
        }

        // Hide: must be standing on a free hiding spot
        const spot = GameMap.getHidingSpot(this.col, this.row);
        if (!spot) return;
        if (spot.occupant) {
            Game.showMessage('そこはもういっぱいだ！', 1500);
            return;
        }
        this.isHidden = true;
        spot.occupant = this;
        GameMap.setOccupied(this.col, this.row, false);
    }

    draw(ctx) {
        if (this.isCaught) return;   // 捕まったら消える
        const opts = {
            frozen:    this.isFrozen,
            barrier:   this.hasBarrier,
            invisible: this.isHidden,
            waterCountdown: (this.waterWalk && this.waterWalkTimer < 4) ? Math.ceil(this.waterWalkTimer) : undefined
        };
        // Invincible blink
        if (this.invincible && Math.floor(Date.now() / 150) % 2 === 0) opts.invisible = true;
        Renderer.drawStickFigure(ctx, this.renderX, this.renderY, this.color, opts);
    }

    // Called when caught by oni
    catchPlayer(mode) {
        if (this.invincible || this.isHidden || this.isCaught) return false;
        if (this.hasBarrier) { this.hasBarrier = false; return false; }

        if (mode === 'ice') {
            this.isFrozen   = true;
            this.invincible = true;
            this.invTimer   = 3;
            setTimeout(() => { this.invincible = false; }, 3000);
        } else if (mode === 'zombie') {
            this.isCaught = true;
        } else {
            this.isCaught = true;
        }
        GameMap.setOccupied(this.col, this.row, false);
        return true;
    }

    // Ice mode: unfreeze by touch
    unfreeze() {
        if (!this.isFrozen) return false;
        this.isFrozen = false;
        return true;
    }
}
