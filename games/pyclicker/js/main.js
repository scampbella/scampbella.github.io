import { advance, buy, maxCount, restore, saveVersion, offer, production, quote, start, tapValue, tiers } from "./economy.js";
import { controls, draw, layout, offsets, popup, restoreOffsets, setArranging, setSizeExponent } from "./board.js";
import { defaultExponent } from "./geometry.js";
import { iconClip, silhouette } from "./silhouettes.js";
import { finishes } from "./finishes.js";
// Keep the earlier demo collection separate from new games.
const key = 'pyclicker.shapes.v2';
const game = start();
const shop = document.querySelector('#shop');
const openShop = document.querySelector('#open-shop');
const tools = document.querySelector('#tools');
const wrench = document.querySelector('#wrench');
const help = document.querySelector('#help');
const guide = document.querySelector('#tier-guide');
const closeGuide = document.querySelector('#close-guide');
const free = document.querySelector('#free');
const amount = document.querySelector('#amount');
const status = document.querySelector('#status');
const welcome = document.querySelector('#welcome');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Timestamp the last cycle calculation, even if the save itself is later.
let last = Date.now();
function save() {
    try {
        localStorage.setItem(key, JSON.stringify({ game, offsets, version: saveVersion, savedAt: last }));
    }
    catch {
        status.textContent = 'Saving is unavailable in this browser.';
    }
}
const colorList = guide.querySelector('ol');
finishes.forEach(({ name, base }, index) => {
    const tier = index + 1;
    const item = document.createElement('li');
    item.style.setProperty('--finish', base);
    item.innerHTML = `<span>Tier ${tier}</span><i class="icon i0"></i>${name}`;
    colorList.append(item);
});
const panels = [
    { panel: shop, button: openShop },
    { panel: guide, button: help },
    { panel: tools, button: wrench }
];
function showPanel(active) {
    if (active)
        setArranging(false);
    if (!active && panels.every(({ panel }) => panel.hidden))
        return;
    const sidePanelOpen = !tools.hidden || !guide.hidden;
    openShop.hidden = active === shop;
    for (const { panel, button } of panels) {
        const restoreFocus = !active && panel.contains(document.activeElement);
        panel.hidden = panel !== active;
        button.setAttribute('aria-expanded', String(panel === active));
        if (restoreFocus)
            button.focus();
    }
    if (active === shop) {
        balance();
        shop.querySelector('[aria-pressed=true]').focus();
    }
    else if (active === tools) {
        amount.value = String(game.money);
        amount.select();
    }
    else if (active === guide)
        closeGuide.focus();
    if (sidePanelOpen || active === tools || active === guide)
        layout(game);
}
function dismiss() {
    showPanel();
}
for (const { panel, button } of panels) {
    button.onclick = () => showPanel(panel.hidden ? panel : undefined);
    panel.querySelector('.close').onclick = dismiss;
}
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !welcome.open) {
        setArranging(false);
        dismiss();
    }
});
document.querySelector('#cash-form').onsubmit = e => {
    e.preventDefault();
    tick();
    game.money = amount.valueAsNumber;
    balance();
    save();
    dismiss();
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
    last = Date.now();
    Object.assign(game, start());
    restoreOffsets();
    free.checked = false;
    save();
    location.reload();
};
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const regular = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
function money(n) {
    return '$' + (n >= 100000 ? compact : regular).format(n);
}
function duration(seconds) {
    if (seconds < 60)
        return regular.format(seconds) + 's';
    if (seconds === 3600)
        return '1h';
    const whole = Math.ceil(seconds);
    return Math.floor(whole / 60) + 'm' + (whole % 60 ? ' ' + whole % 60 + 's' : '');
}
function showOffline(seconds) {
    // Short absences still pay, without interrupting a quick tab switch.
    if (seconds < 60)
        return;
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds / 3600) % 24;
    const minutes = Math.floor(seconds / 60) % 60;
    const duration = [days && days + 'd', hours && hours + 'h', minutes && minutes + 'm'].filter(Boolean).join(' ');
    document.querySelector('#away-time').textContent = 'You were away for ' + duration;
    if (!welcome.open)
        welcome.showModal();
}
try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved) {
        const result = restore(saved, last);
        Object.assign(game, result.game);
        restoreOffsets(saved.offsets);
        save();
        showOffline(result.seconds);
    }
}
catch {
    status.textContent = 'Could not load the local save.';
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
    row.innerHTML = `<div class="row"><span><i class="icon i${i}"></i>${name}</span><span class="count"></span></div>
      <div class="stats"></div>
      <button class="buy"><span></span><span></span></button>
      <div class="milestone">
        <span class="tier"></span>
        <div class="track"><div></div></div>
        <span class="progress"></span>
      </div>
      <div class="bonus"></div>`;
    if (i >= 3) {
        const icon = row.querySelector('.icon');
        icon.style.clipPath = iconClip(i);
        const aspect = silhouette(i).aspect;
        icon.style.width = Math.min(18, 18 / aspect) + 'px';
        icon.style.height = Math.min(18, 18 * aspect) + 'px';
    }
    document.querySelector('#items').append(row);
    const button = row.querySelector('button');
    button.onclick = () => {
        tick();
        const unlock = !game.counts[i];
        if (!buy(game, i, mode, free.checked))
            return;
        update();
        layout(game, unlock ? 'unlock' : 'view');
        save();
    };
    return { row, button };
});
function update() {
    let total = 0;
    rows.forEach(({ row }, i) => {
        const n = game.counts[i];
        const { tier, each, rate, period, next, valueBonus, speedBonus } = production(i, n);
        total += rate;
        row.style.setProperty('--finish', finishes[tier - 1].base);
        const tierLabel = row.querySelector('.tier');
        tierLabel.textContent = 'Tier ' + tier;
        tierLabel.setAttribute('aria-description', finishes[tier - 1].name);
        row.querySelector('.count').textContent = '×' + regular.format(n);
        row.querySelector('.stats').textContent = money(each) + ' each / ' + duration(period);
        row.querySelector('.bonus').textContent = next ? 'Next · ' + valueBonus + '× value' + (speedBonus ? ' · 1.4× speed' : '') : 'All milestones reached';
        row.querySelector('.progress').textContent = regular.format(n) + ' / ' + regular.format(next ?? maxCount(i));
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
        const { quantity, price, next, canBuy } = offer(game, i, mode, free.checked);
        const complete = !next;
        const cost = !complete && mode === 'max' && !quantity ? quote(i, n, 1) : price;
        const label = complete ? 'Maxed out' : (n ? 'Buy ' : 'Unlock ') + regular.format(quantity || 1);
        const total = complete ? '' : free.checked ? 'Free' : money(cost);
        button.disabled = !canBuy;
        button.children[0].textContent = label;
        button.children[1].textContent = total;
        const spokenPrice = complete || free.checked ? total : '$' + regular.format(cost);
        button.setAttribute('aria-label', [label, tiers[i].name, spokenPrice].filter(Boolean).join(' · '));
    });
}
function tick() {
    const now = Math.max(last, Date.now());
    const seconds = (now - last) / 1000;
    const payouts = advance(game, seconds);
    last = now;
    if (seconds >= 60)
        showOffline(seconds);
    else
        payouts.forEach((amount, i) => { if (amount)
            popup(amount, i); });
    if (payouts.some(Boolean))
        balance();
}
controls(game, (i, p) => {
    const value = tapValue(game, i);
    game.money += value;
    popup(value, i, p);
    balance();
    save();
}, dismiss, save);
function frame() {
    if (!document.hidden) {
        tick();
        draw(game, money, reduced.matches);
    }
    requestAnimationFrame(frame);
}
update();
document.fonts.ready.then(() => layout(game));
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { tick(); save(); });
setInterval(() => { if (!document.hidden)
    save(); }, 5000);
frame();
