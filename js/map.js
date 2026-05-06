const GameMap = {
    cellSize: 40,
    grid: [],       // [row][col]: 0=ground, 1=wall, 2=water
    width: 0,
    height: 0,
    hidingSpots: [],  // [{col,row,type,isOpen,occupant}] type: 3=shed, 4=bucket
    startPositions: { escapees: [], oni: [] },
    occupiedCells: new Set(),

    generate(sizeType, numEscapees, numOni) {
        const sizes = {
            small:  { cols: 20, rows: 14 },
            normal: { cols: 40, rows: 28 },
            large:  { cols: 60, rows: 42 }
        };
        const s = sizes[sizeType] || sizes.normal;
        this.width = s.cols;
        this.height = s.rows;
        this.occupiedCells = new Set();

        for (let attempt = 0; attempt < 20; attempt++) {
            if (this._tryGenerate(numEscapees, numOni, sizeType)) return;
        }
        this._fallback(numEscapees, numOni, sizeType);
    },

    _tryGenerate(numEscapees, numOni, sizeType) {
        const W = this.width, H = this.height;
        this.grid = Array.from({ length: H }, (_, r) =>
            Array.from({ length: W }, (_, c) => (r === 0 || r === H - 1 || c === 0 || c === W - 1) ? 1 : 0)
        );

        // Water blobs (~15% of interior)
        const inner = (W - 2) * (H - 2);
        let budget = Math.floor(inner * 0.15);
        for (let a = 0; a < budget * 8 && budget > 0; a++) {
            const c = Math.floor(Math.random() * (W - 4)) + 2;
            const r = Math.floor(Math.random() * (H - 4)) + 2;
            const bw = Math.floor(Math.random() * 3) + 1;
            const bh = Math.floor(Math.random() * 3) + 1;
            for (let dr = 0; dr < bh && budget > 0; dr++) {
                for (let dc = 0; dc < bw && budget > 0; dc++) {
                    if (r + dr < H - 1 && c + dc < W - 1 && this.grid[r + dr][c + dc] === 0) {
                        this.grid[r + dr][c + dc] = 2;
                        budget--;
                    }
                }
            }
        }

        if (!this._isConnected()) return false;

        const spotCount = sizeType === 'small' ? numEscapees + 2 : numEscapees + 3;
        this.hidingSpots = [];
        if (!this._placeHiding(spotCount)) return false;

        return this._placeStarts(numEscapees, numOni);
    },

    _isConnected() {
        let sc = -1, sr = -1;
        outer: for (let r = 1; r < this.height - 1; r++) {
            for (let c = 1; c < this.width - 1; c++) {
                if (this.grid[r][c] === 0) { sc = c; sr = r; break outer; }
            }
        }
        if (sc < 0) return false;

        const vis = new Set([`${sc},${sr}`]);
        const q = [[sc, sr]];
        while (q.length) {
            const [c, r] = q.shift();
            for (const [dc, dr] of [[0,1],[0,-1],[1,0],[-1,0]]) {
                const nc = c + dc, nr = r + dr;
                const key = `${nc},${nr}`;
                if (!vis.has(key) && nr > 0 && nr < this.height - 1 && nc > 0 && nc < this.width - 1 && this.grid[nr][nc] === 0) {
                    vis.add(key);
                    q.push([nc, nr]);
                }
            }
        }
        for (let r = 1; r < this.height - 1; r++)
            for (let c = 1; c < this.width - 1; c++)
                if (this.grid[r][c] === 0 && !vis.has(`${c},${r}`)) return false;
        return true;
    },

    _placeHiding(count) {
        const placed = [];
        for (let att = 0; att < 3000 && placed.length < count; att++) {
            const c = Math.floor(Math.random() * (this.width - 4)) + 2;
            const r = Math.floor(Math.random() * (this.height - 4)) + 2;
            if (this.grid[r][c] !== 0) continue;
            if (placed.some(s => Math.abs(s.col - c) <= 2 && Math.abs(s.row - r) <= 2)) continue;
            if (c <= 1 || c >= this.width - 2 || r <= 1 || r >= this.height - 2) continue;
            placed.push({ col: c, row: r, type: Math.random() > 0.5 ? 3 : 4, isOpen: false, occupant: null });
        }
        if (placed.length < count) return false;
        this.hidingSpots = placed;
        return true;
    },

    _placeStarts(numEscapees, numOni) {
        const W = this.width, H = this.height;
        const midC = Math.floor(W / 2), midR = Math.floor(H / 2);
        const allPos = [];
        this.startPositions = { escapees: [], oni: [] };

        const find = (minC, maxC, minR, maxR) => {
            for (let a = 0; a < 400; a++) {
                const c = Math.floor(Math.random() * (maxC - minC)) + minC;
                const r = Math.floor(Math.random() * (maxR - minR)) + minR;
                if (this.grid[r][c] !== 0) continue;
                if (this.hidingSpots.some(s => s.col === c && s.row === r)) continue;
                if (allPos.some(p => Math.abs(p.col - c) + Math.abs(p.row - r) < 5)) continue;
                return { col: c, row: r };
            }
            return null;
        };

        for (let i = 0; i < numEscapees; i++) {
            const p = find(2, midC, 2, midR);
            if (!p) return false;
            this.startPositions.escapees.push(p);
            allPos.push(p);
        }
        for (let i = 0; i < numOni; i++) {
            const p = find(midC, W - 2, midR, H - 2);
            if (!p) return false;
            this.startPositions.oni.push(p);
            allPos.push(p);
        }
        return true;
    },

    _fallback(numEscapees, numOni, sizeType) {
        const W = this.width, H = this.height;
        this.grid = Array.from({ length: H }, (_, r) =>
            Array.from({ length: W }, (_, c) => (r === 0 || r === H - 1 || c === 0 || c === W - 1) ? 1 : 0)
        );
        this.hidingSpots = [];
        const spotCount = sizeType === 'small' ? numEscapees + 2 : numEscapees + 3;
        for (let i = 0; i < spotCount; i++) {
            this.hidingSpots.push({ col: 3 + i * 4, row: Math.floor(H / 2), type: i % 2 === 0 ? 3 : 4, isOpen: false, occupant: null });
        }
        this.startPositions.escapees = Array.from({ length: numEscapees }, (_, i) => ({ col: 2 + i * 2, row: 2 }));
        this.startPositions.oni = Array.from({ length: numOni }, (_, i) => ({ col: W - 3 - i * 2, row: H - 3 }));
        this.occupiedCells = new Set();
    },

    getTile(col, row) {
        if (col < 0 || col >= this.width || row < 0 || row >= this.height) return 1;
        return this.grid[row][col];
    },

    isWalkable(col, row, canWalkOnWater = false) {
        const t = this.getTile(col, row);
        if (t === 0) return true;
        if (t === 2 && canWalkOnWater) return true;
        return false;
    },

    getHidingSpot(col, row) {
        return this.hidingSpots.find(s => s.col === col && s.row === row) || null;
    },

    setOccupied(col, row, val) {
        const k = `${col},${row}`;
        val ? this.occupiedCells.add(k) : this.occupiedCells.delete(k);
    },

    isOccupied(col, row) {
        return this.occupiedCells.has(`${col},${row}`);
    },

    // BFS pathfinding using parent map (efficient)
    findPath(sc, sr, ec, er, walkableTiles = [0]) {
        if (sc === ec && sr === er) return [];
        const q = [[sc, sr]];
        const parent = new Map([[`${sc},${sr}`, null]]);
        const maxIter = Math.min(this.width * this.height, 4000);
        let found = false;
        let iter = 0;

        while (q.length && iter++ < maxIter && !found) {
            const [c, r] = q.shift();
            for (const [dc, dr] of [[0,1],[0,-1],[1,0],[-1,0]]) {
                const nc = c + dc, nr = r + dr;
                const key = `${nc},${nr}`;
                if (parent.has(key)) continue;
                if (!walkableTiles.includes(this.getTile(nc, nr))) continue;
                parent.set(key, `${c},${r}`);
                if (nc === ec && nr === er) { found = true; break; }
                q.push([nc, nr]);
            }
        }
        if (!found) return [];

        const path = [];
        let cur = `${ec},${er}`;
        const start = `${sc},${sr}`;
        while (cur !== start) {
            const [c, r] = cur.split(',').map(Number);
            path.unshift({ col: c, row: r });
            cur = parent.get(cur);
        }
        return path;
    },

    // Get pixel center of a cell
    cellCenter(col, row) {
        return {
            x: col * this.cellSize + this.cellSize / 2,
            y: row * this.cellSize + this.cellSize / 2
        };
    },

    // Generate thumbnail image of stage as data URL
    generateThumbnail(width = 200, height = 140) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const scaleX = width / this.width;
        const scaleY = height / this.height;

        for (let r = 0; r < this.height; r++) {
            for (let c = 0; c < this.width; c++) {
                const t = this.grid[r][c];
                ctx.fillStyle = t === 0 ? '#222' : t === 2 ? '#2980b9' : '#111';
                ctx.fillRect(c * scaleX, r * scaleY, scaleX + 1, scaleY + 1);
            }
        }
        for (const s of this.hidingSpots) {
            ctx.fillStyle = s.type === 3 ? '#f97316' : '#eab308';
            ctx.fillRect(s.col * scaleX, s.row * scaleY, scaleX * 1.5, scaleY * 1.5);
        }
        return canvas.toDataURL('image/jpeg', 0.8);
    }
};
