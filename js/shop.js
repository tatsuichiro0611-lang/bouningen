const Shop = {
    render(player) {
        if (!player) return;
        const container = document.getElementById('shop-items-grid');
        if (!container) return;

        // Points display
        const pts = document.getElementById('shop-pts-val');
        if (pts) pts.textContent = player.totalPoints;

        container.innerHTML = '';
        for (const def of Object.values(ITEM_DEFS)) {
            const owned    = player.items.includes(def.id);
            const equipped = player.equippedItem === def.id;
            const canBuy   = player.totalPoints >= def.price && !owned;

            const card = document.createElement('div');
            card.className = `shop-card ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}`;
            card.innerHTML = `
                <div class="shop-icon">${def.icon}</div>
                ${def.oniOnly ? '<span class="shop-tag oni-only">鬼専用</span>' : ''}
                <div class="shop-name">${def.name}</div>
                <div class="shop-desc">${def.desc}</div>
                <div class="shop-price">${def.price} pt</div>
            `;

            if (owned) {
                const eq = document.createElement('button');
                eq.className = `btn btn-small ${equipped ? 'btn-primary' : 'btn-secondary'}`;
                eq.textContent = equipped ? '✓ 装備中' : '装備する';
                eq.addEventListener('click', () => {
                    player.equippedItem = equipped ? null : def.id;
                    Storage.updatePlayer(player);
                    this.render(player);
                });
                card.appendChild(eq);
            } else {
                const buy = document.createElement('button');
                buy.className = 'btn btn-small btn-secondary';
                buy.textContent = `${def.price}pt で買う`;
                buy.disabled = !canBuy;
                buy.addEventListener('click', () => {
                    if (player.totalPoints < def.price) {
                        Game.showNotice('shop-notice', 'error', 'ポイントが足りません');
                        return;
                    }
                    player.totalPoints -= def.price;
                    player.items.push(def.id);
                    Storage.updatePlayer(player);
                    this.render(player);
                });
                card.appendChild(buy);
            }

            container.appendChild(card);
        }
    }
};
