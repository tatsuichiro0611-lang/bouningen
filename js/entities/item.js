const ITEM_DEFS = {
    speed_up:  { id: 'speed_up',  name: '足が速くなる', desc: '10秒間スピードアップ',          price: 2, icon: '🏃', oniOnly: false },
    barrier:   { id: 'barrier',   name: 'バリア',       desc: '1回だけタッチを防ぐ',           price: 3, icon: '🛡️', oniOnly: false },
    hellears:  { id: 'hellears',  name: '地獄耳',       desc: '隠れた逃げが近いと音が鳴る',    price: 3, icon: '👂', oniOnly: true  },
    timeshift: { id: 'timeshift', name: '時間変化',     desc: '鬼+10秒・逃げ-10秒',           price: 4, icon: '⏳', oniOnly: false },
    waterwalk: { id: 'waterwalk', name: '水の上を歩ける', desc: '10秒間だけ水に入れる',         price: 2, icon: '💧', oniOnly: false },
    banana:    { id: 'banana',    name: 'バナナの皮',   desc: '何度でも使える滑り罠を設置',    price: 3, icon: '🍌', oniOnly: false },
};

const ItemManager = {
    placed: [],  // [{type, col, row}]  banana peels on the ground

    reset() { this.placed = []; },

    useItem(itemId, user, isOni = false) {
        switch (itemId) {
            case 'speed_up':
                user.speedBoost     = true;
                user.speedBoostTimer = 10;
                break;
            case 'barrier':
                user.hasBarrier = true;
                break;
            case 'hellears':
                if (isOni) user.hellEarsActive = true;
                break;
            case 'timeshift':
                if (isOni) Game.session.timeRemaining += 10;
                else       Game.session.timeRemaining = Math.max(0, Game.session.timeRemaining - 10);
                break;
            case 'waterwalk':
                user.waterWalk      = true;
                user.waterWalkTimer = 10;
                break;
            case 'banana':
                this.placed.push({ col: user.col, row: user.row });
                break;
        }
        // Consume equipped item
        if (user.equippedItem === itemId) user.equippedItem = null;
    },

    // Check if any character stepped on a banana peel
    checkBananas(character) {
        for (const peel of this.placed) {
            if (peel.col === character.col && peel.row === character.row) {
                this._applySlip(character);
                // Banana peel stays (infinite)
                break;
            }
        }
    },

    _applySlip(char) {
        // Slide 5 cells in the direction OPPOSITE to current facing
        if (char.slipping) return;
        char.slipping = true;
        char.slipTimer = 0.8; // stun duration
        // Kick back 5 cells
        const dc = -(char.lastDc || 0);
        const dr = -(char.lastDr || 0);
        let steps = 5;
        let nc = char.col, nr = char.row;
        for (let i = 0; i < steps; i++) {
            const tc = nc + dc, tr = nr + dr;
            if (!GameMap.isWalkable(tc, tr)) break;
            nc = tc; nr = tr;
        }
        GameMap.setOccupied(char.col, char.row, false);
        char.col = nc; char.row = nr;
        GameMap.setOccupied(nc, nr, true);
    },

    update(dt) {
        // No per-frame update needed for items currently
    },

    draw(ctx) {
        const cs = GameMap.cellSize;
        for (const peel of this.placed) {
            const px = peel.col * cs + cs * 0.3;
            const py = peel.row * cs + cs * 0.5;
            ctx.font = `${Math.floor(cs * 0.4)}px sans-serif`;
            ctx.fillText('🍌', px, py);
        }
    },

    // Hell ears check – returns true if any hidden escapee is within 3 cells of oni
    checkHellEars(oni) {
        if (!oni.hellEarsActive) return false;
        const game = Game;
        if (!game) return false;
        const all = [game.player, ...(game.allies || [])];
        for (const e of all) {
            if (!e || !e.isHidden) continue;
            const dist = Math.abs(e.col - oni.col) + Math.abs(e.row - oni.row);
            if (dist <= 3) return true;
        }
        return false;
    }
};
