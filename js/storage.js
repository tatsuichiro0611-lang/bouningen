const Storage = {
    PLAYERS_KEY: 'bouningen_players',
    STAGES_KEY: 'bouningen_stages',
    MAX_PLAYERS: 5,
    MAX_STAGES: 10,

    getPlayers() {
        try { return JSON.parse(localStorage.getItem(this.PLAYERS_KEY)) || []; }
        catch(e) { return []; }
    },
    savePlayers(players) {
        localStorage.setItem(this.PLAYERS_KEY, JSON.stringify(players));
    },
    addPlayer(name) {
        const players = this.getPlayers();
        if (players.length >= this.MAX_PLAYERS) return { ok: false, msg: 'プレイヤー数が上限（5人）に達しています' };
        if (players.find(p => p.name === name)) return { ok: false, msg: 'その名前はすでに使われています' };
        players.push({ name, totalPoints: 0, items: [], equippedItem: null });
        this.savePlayers(players);
        return { ok: true };
    },
    updatePlayer(data) {
        const players = this.getPlayers();
        const i = players.findIndex(p => p.name === data.name);
        if (i >= 0) { players[i] = data; this.savePlayers(players); }
    },
    deletePlayer(name) {
        this.savePlayers(this.getPlayers().filter(p => p.name !== name));
    },

    getStages() {
        try { return JSON.parse(localStorage.getItem(this.STAGES_KEY)) || []; }
        catch(e) { return []; }
    },
    saveStages(stages) {
        localStorage.setItem(this.STAGES_KEY, JSON.stringify(stages));
    },
    addStage(stageData) {
        const stages = this.getStages();
        if (stages.length >= this.MAX_STAGES) return false;
        stages.push(stageData);
        this.saveStages(stages);
        return true;
    },
    deleteStage(name) {
        this.saveStages(this.getStages().filter(s => s.name !== name));
    },
    replaceStage(deleteName, newStage) {
        let stages = this.getStages().filter(s => s.name !== deleteName);
        stages.push(newStage);
        this.saveStages(stages);
    },
    getStageCount() {
        return this.getStages().length;
    }
};
