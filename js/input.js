const Input = {
    keys: {},
    justPressed: {},
    justReleased: {},

    init() {
        this.keys = {};
        this.justPressed = {};
        this.justReleased = {};
        window.addEventListener('keydown', e => this._onDown(e));
        window.addEventListener('keyup',   e => this._onUp(e));
    },

    _onDown(e) {
        const k = this._map(e.key);
        if (!k) return;
        e.preventDefault();
        if (!this.keys[k]) this.justPressed[k] = true;
        this.keys[k] = true;
    },

    _onUp(e) {
        const k = this._map(e.key);
        if (!k) return;
        e.preventDefault();
        this.keys[k] = false;
        this.justReleased[k] = true;
    },

    _map(key) {
        const map = {
            'ArrowUp': 'up',    'w': 'up',    'W': 'up',
            'ArrowDown': 'down', 's': 'down',  'S': 'down',
            'ArrowLeft': 'left', 'a': 'left',  'A': 'left',
            'ArrowRight': 'right','d': 'right', 'D': 'right',
            ' ': 'hide',  'Spacebar': 'hide',
            'q': 'item',  'Q': 'item',
            'Escape': 'menu',
            'Enter': 'confirm',
        };
        return map[key] || null;
    },

    // Call at end of each game frame to clear one-shot flags
    flush() {
        this.justPressed = {};
        this.justReleased = {};
    },

    isDown(k) { return !!this.keys[k]; },
    wasPressed(k) { return !!this.justPressed[k]; }
};
