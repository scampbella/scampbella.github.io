import { advance, buy, maxCount, migrateUncappedSave, milestones, offer, production, quote, start, tapValue, tiers } from "./economy.js";
import { controls, draw, layout, popup, setSizeExponent } from "./board.js";
import { defaultExponent } from "./geometry.js";
import { finishes, shopFinish } from "./finishes.js";
// Keep the earlier demo collection separate from new games.
const key = 'pyclicker.shapes.v2';
const game = start();
const shop = document.querySelector('#shop');
const openShop = document.querySelector('#open-shop');
const tools = document.querySelector('#tools');
const wrench = document.querySelector('#wrench');
const free = document.querySelector('#free');
const amount = document.querySelector('#amount');
const status = document.querySelector('#status');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved) {
        Object.assign(game, saved.game);
        if (saved.maxCount === undefined)
            migrateUncappedSave(game);
    }
}
catch {
    status.textContent = 'Could not load the local save.';
}
function save() {
    try {
        localStorage.setItem(key, JSON.stringify({ game, maxCount }));
    }
    catch {
        status.textContent = 'Saving is unavailable in this browser.';
    }
}
function showShop(open) {
    if (shop.hidden === !open)
        return;
    const restoreFocus = shop.contains(document.activeElement);
    shop.hidden = !open;
    openShop.hidden = open;
    openShop.setAttribute('aria-expanded', String(open));
    if (open) {
        balance();
        shop.querySelector('[aria-pressed=true]').focus();
    }
    else if (restoreFocus)
        openShop.focus();
    layout(game);
}
function showTools(open) {
    if (tools.hidden === !open)
        return;
    tools.hidden = !open;
    wrench.setAttribute('aria-expanded', String(open));
    if (open) {
        showShop(false);
        amount.value = String(game.money);
        amount.select();
    }
    layout(game);
}
function dismiss() {
    showTools(false);
    showShop(false);
}
wrench.onclick = () => showTools(!!tools.hidden);
openShop.onclick = () => {
    showTools(false);
    showShop(true);
};
document.querySelector('#close-tools').onclick = () => showTools(false);
document.querySelector('#close-shop').onclick = () => showShop(false);
document.addEventListener('keydown', e => {
    if (e.key === 'Escape')
        dismiss();
});
document.querySelector('#cash-form').onsubmit = e => {
    e.preventDefault();
    tick();
    game.money = amount.valueAsNumber;
    balance();
    save();
    showTools(false);
};
free.checked = false;
const exponent = document.querySelector('#exponent');
const exponentValue = document.querySelector('#exponent-value');
exponent.valueAsNumber = defaultExponent;
exponentValue.value = defaultExponent.toFixed(2);
exponent.oninput = () => {
    exponentValue.value = exponent.valueAsNumber.toFixed(2);
    setSizeExponent(game, exponent.valueAsNumber);
};
document.querySelector('#reset').onclick = () => {
    if (!confirm('Reset cash and all upgrades? You will start again with one circle.'))
        return;
    Object.assign(game, start());
    free.checked = false;
    save();
    location.reload();
};
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const regular = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
function money(n) {
    return '$' + (n >= 100000 ? compact : regular).format(n);
}
let mode = 1;
const buttons = document.querySelectorAll('#bulk button');
buttons.forEach(b => b.onclick = () => {
    mode = b.value === 'next' || b.value === 'max' ? b.value : Number(b.value);
    buttons.forEach(el => el.setAttribute('aria-pressed', String(b === el)));
    balance();
});
free.onchange = balance;
const rows = tiers.map(({ name }, i) => {
    const row = document.createElement('article');
    row.innerHTML = `<div class="row"><span><i class="icon i${i}"></i>${name}<span class="tier"></span></span><span class="count"></span></div>
      <div class="stats"></div>
      <button class="buy"><span></span><span></span></button>
      <div class="milestone"><span></span><span></span></div>
      <div class="track"><div></div></div>`;
    document.querySelector('#items').append(row);
    const button = row.querySelector('button');
    button.onclick = () => {
        tick();
        const unlock = !game.counts[i];
        if (!buy(game, i, mode, free.checked))
            return;
        update();
        const complete = milestones.includes(game.counts[i]);
        layout(game, unlock ? 'unlock' : complete ? 'view' : 'purchase');
        save();
    };
    return { row, button };
});
function update() {
    let total = 0;
    rows.forEach(({ row }, i) => {
        const n = game.counts[i];
        const { tier, each, rate, period, next, speedBonus } = production(i, n);
        total += rate;
        row.style.setProperty('--finish', shopFinish(tier));
        const tierLabel = row.querySelector('.tier');
        tierLabel.textContent = n ? 'Tier ' + tier : '';
        tierLabel.setAttribute('aria-description', n ? finishes[tier - 1].name : '');
        row.querySelector('.count').textContent = '×' + regular.format(n);
        row.querySelector('.stats').textContent = money(each) + ' each / ' + regular.format(period) + 's';
        const info = row.querySelector('.milestone');
        info.children[0].textContent = next ? (speedBonus ? '2× value · 1.4× speed' : '2× value') : 'All milestones reached';
        info.children[1].textContent = regular.format(n) + ' / ' + regular.format(next ?? maxCount);
        row.querySelector('.track div').style.width = (next ? n / next * 100 : 100) + '%';
    });
    document.querySelector('#income').textContent = '+' + money(total) + ' / sec';
    balance();
}
function balance() {
    document.querySelector('#cash').textContent = money(game.money);
    if (shop.hidden)
        return;
    rows.forEach(({ button }, i) => {
        const n = game.counts[i];
        const { quantity, price, locked, next, canBuy } = offer(game, i, mode, free.checked);
        const complete = !next;
        const cost = !complete && mode === 'max' && !quantity ? quote(i, n, 1) : price;
        let label = (n ? 'Buy ' : 'Unlock ') + regular.format(quantity);
        if (locked)
            label = 'Get ' + tiers[i - 1].name;
        else if (complete)
            label = 'Maxed out';
        else if (!quantity)
            label = n ? 'Buy 1' : 'Unlock 1';
        else if (mode === 'next' && n > 0 && next)
            label += ' → ' + regular.format(next);
        const total = complete ? '' : free.checked ? 'Free' : money(cost);
        button.disabled = !canBuy;
        button.children[0].textContent = label;
        button.children[1].textContent = total;
        const spokenPrice = complete || free.checked ? total : '$' + regular.format(cost);
        button.setAttribute('aria-label', [label, tiers[i].name, spokenPrice].filter(Boolean).join(' · '));
    });
}
let last = performance.now();
function tick() {
    const now = performance.now();
    const payouts = advance(game, (now - last) / 1000);
    last = now;
    payouts.forEach((amount, i) => { if (amount)
        popup('+' + money(amount), i); });
    if (payouts.some(Boolean))
        balance();
}
controls(game, (i, p) => {
    const value = tapValue(game, i);
    game.money += value;
    popup('+' + money(value), i, p);
    balance();
    save();
}, dismiss);
function frame() {
    tick();
    draw(game, money, reduced.matches);
    requestAnimationFrame(frame);
}
update();
document.fonts.ready.then(() => layout(game));
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { tick(); save(); });
setInterval(save, 5000);
frame();
