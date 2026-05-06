const Renderer = {
    canvas: null,
    ctx: null,
    cam: { x: 0, y: 0, w: 0, h: 0 },

    init() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
    },

    resize() {
        this.canvas.width  = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.cam.w = this.canvas.width;
        this.cam.h = this.canvas.height;
    },

    updateCamera(cx, cy) {
        const HUD_TOP = 55;   // HUD bar height at top
        const HUD_BOT = 45;   // guidance bar height at bottom
        const mw = GameMap.width  * GameMap.cellSize;
        const mh = GameMap.height * GameMap.cellSize;
        const playH = this.cam.h - HUD_TOP - HUD_BOT;
        this.cam.x = Math.max(0, Math.min(cx - this.cam.w / 2, mw - this.cam.w));
        this.cam.y = Math.max(0, Math.min(cy - HUD_TOP - playH / 2, mh - this.cam.h));
    },

    render() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        ctx.save();
        ctx.translate(-this.cam.x, -this.cam.y);

        this._drawMap();
        this._drawHidingSpots();
        ItemManager.draw(ctx);

        if (typeof Game !== 'undefined') {
            if (Game.allies)  Game.allies.forEach(a => a.draw(ctx));
            if (Game.enemies) Game.enemies.forEach(e => e.draw(ctx));
            if (Game.player)  Game.player.draw(ctx);
        }

        ctx.restore();
    },

    _drawMap() {
        const ctx = this.ctx;
        const cs = GameMap.cellSize;
        const sc = Math.max(0, Math.floor(this.cam.x / cs));
        const ec = Math.min(GameMap.width,  Math.ceil((this.cam.x + this.cam.w) / cs));
        const sr = Math.max(0, Math.floor(this.cam.y / cs));
        const er = Math.min(GameMap.height, Math.ceil((this.cam.y + this.cam.h) / cs));

        for (let r = sr; r < er; r++) {
            for (let c = sc; c < ec; c++) {
                const t = GameMap.grid[r][c];
                const px = c * cs, py = r * cs;

                if (t === 0) {
                    ctx.fillStyle = '#1c1c1c';
                    ctx.fillRect(px, py, cs, cs);
                    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
                    ctx.lineWidth = 0.5;
                    ctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
                } else if (t === 2) {
                    ctx.fillStyle = '#1a4a6e';
                    ctx.fillRect(px, py, cs, cs);
                    ctx.strokeStyle = 'rgba(56,189,248,0.15)';
                    ctx.lineWidth = 0.5;
                    ctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
                } else {
                    // wall / out-of-bounds
                    ctx.fillStyle = '#0a0a0a';
                    ctx.fillRect(px, py, cs, cs);
                }
            }
        }
    },

    _drawHidingSpots() {
        const ctx = this.ctx;
        const cs = GameMap.cellSize;

        for (const s of GameMap.hidingSpots) {
            const px = s.col * cs + 2;
            const py = s.row * cs + 2;
            const w  = cs - 4;
            const h  = cs - 4;

            if (s.type === 4) {
                // Bucket (yellow)
                const fill = s.isOpen ? '#78350f' : (s.occupant ? '#78350f' : '#ca8a04');
                ctx.fillStyle = fill;
                // Bucket body (trapezoid via path)
                ctx.beginPath();
                ctx.moveTo(px + w * 0.15, py + h * 0.25);
                ctx.lineTo(px + w * 0.85, py + h * 0.25);
                ctx.lineTo(px + w * 0.75, py + h);
                ctx.lineTo(px + w * 0.25, py + h);
                ctx.closePath();
                ctx.fill();
                // Handle
                ctx.strokeStyle = fill;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(px + w / 2, py + h * 0.2, w * 0.28, Math.PI, 0);
                ctx.stroke();
                // Label
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                ctx.font = `bold ${Math.floor(cs * 0.22)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(s.occupant ? '★' : 'バケツ', px + w / 2, py + h * 0.18);
            } else {
                // Shed (orange)
                const fill = s.isOpen ? '#7c2d12' : (s.occupant ? '#7c2d12' : '#c2410c');
                ctx.fillStyle = fill;
                ctx.fillRect(px, py, w, h);
                // Door
                const dw = w * 0.35, dh = h * 0.5;
                ctx.fillStyle = s.occupant ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.4)';
                ctx.fillRect(px + (w - dw) / 2, py + h - dh, dw, dh);
                // Roof triangle
                ctx.fillStyle = '#9a3412';
                ctx.beginPath();
                ctx.moveTo(px - 2, py + h * 0.3);
                ctx.lineTo(px + w / 2, py - 2);
                ctx.lineTo(px + w + 2, py + h * 0.3);
                ctx.closePath();
                ctx.fill();
                // Label
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                ctx.font = `bold ${Math.floor(cs * 0.2)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(s.occupant ? '★' : '物置', px + w / 2, py + h * 0.22);
            }

            ctx.textAlign = 'left'; // reset
        }
    },

    // Draw a stick figure. options: { frozen, barrier, invisible, waterCountdown }
    drawStickFigure(ctx, rx, ry, color, options = {}) {
        if (options.invisible) return;
        const cs = GameMap.cellSize;
        const cx = rx, cy = ry;

        const col = options.frozen ? '#e0f2fe' : color;

        // Outline pass (makes dark oni visible on dark background)
        const outlineColor = (color === '#000000') ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.5)';

        ctx.lineCap  = 'round';
        ctx.lineJoin = 'round';

        const head  = cs * 0.24;
        const bodyT = cy - cs * 0.05;
        const bodyB = bodyT + cs * 0.38;
        const armY  = bodyT + cs * 0.14;
        const armW  = cs * 0.27;
        const legW  = cs * 0.19;
        const legH  = cs * 0.26;
        const headCY = bodyT - head * 0.55;

        const drawShape = (strokeCol, fillCol, lw) => {
            ctx.strokeStyle = strokeCol;
            ctx.fillStyle   = fillCol;
            ctx.lineWidth   = lw;
            // Head
            ctx.beginPath();
            ctx.arc(cx, headCY, head, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            // Body
            ctx.beginPath();
            ctx.moveTo(cx, bodyT); ctx.lineTo(cx, bodyB);
            ctx.stroke();
            // Arms
            ctx.beginPath();
            ctx.moveTo(cx - armW, armY); ctx.lineTo(cx + armW, armY);
            ctx.stroke();
            // Legs
            ctx.beginPath();
            ctx.moveTo(cx, bodyB); ctx.lineTo(cx - legW, bodyB + legH);
            ctx.moveTo(cx, bodyB); ctx.lineTo(cx + legW, bodyB + legH);
            ctx.stroke();
        };

        // Draw outline first (slightly larger)
        drawShape(outlineColor, outlineColor, 5);
        // Draw figure on top
        drawShape(col, col, 3);

        // Barrier ring
        if (options.barrier) {
            ctx.strokeStyle = '#60a5fa';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(cx, cy - cs * 0.04, cs * 0.44, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Frozen shimmer
        if (options.frozen) {
            ctx.strokeStyle = 'rgba(147,210,235,0.6)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy - cs * 0.04, cs * 0.42, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Water countdown above head
        if (options.waterCountdown !== undefined) {
            ctx.fillStyle = '#38bdf8';
            ctx.font = `bold ${Math.floor(cs * 0.28)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`💧${options.waterCountdown}`, cx, headCY - head - 4);
            ctx.textAlign = 'left';
        }

        ctx.lineWidth = 1;
    }
};
