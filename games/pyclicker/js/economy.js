export const tiers = [
    { name: 'Circle', price: 8, value: 1, seconds: 1 },
    { name: 'Triangle', price: 120, value: 12, seconds: 3 },
    { name: 'Square', price: 1200, value: 120, seconds: 6 }
];
export function start() {
    return { money: 0, counts: [1, 0, 0], elapsed: [0, 0, 0], unearned: [0, 0, 0] };
}
// A side of s fits s² tiles in both the triangle and square, or a full disk.
export const milestones = [3, 5, 7, 10, 14, 20, 24, 28, 32].map(side => side ** 2);
export const maxCount = milestones.at(-1);
// Multipliers are cumulative. Every other milestone also shortens the cycle.
export function production(i, count) {
    const step = milestones.filter(n => count >= n).length;
    const each = tiers[i].value * 2 ** step;
    const period = tiers[i].seconds / 1.4 ** Math.floor(step / 2);
    const perShape = each / period;
    return { tier: step + 1, each, period, perShape, rate: count * perShape, next: milestones[step], speedBonus: step % 2 === 1 };
}
function unitPrice(i, owned) {
    return Math.ceil(tiers[i].price * (1 + owned / 12) ** 2.9);
}
export function quote(i, count, quantity) {
    let price = 0;
    for (let k = 0; k < quantity; k++)
        price += unitPrice(i, count + k);
    return price;
}
// The original saves allowed purchases past the last bonus at 1,000.
export function migrateUncappedSave(game) {
    const oldTargets = [10, 25, 50, 100, 200, 400, 600, 800, 1000];
    game.counts.forEach((n, i) => {
        if (!n)
            return;
        const oldStep = oldTargets.filter(target => n >= target).length;
        const count = n >= oldTargets.at(-1) ? maxCount : n;
        if (n > maxCount)
            game.money += quote(i, maxCount, n - maxCount);
        game.counts[i] = count;
        // Carry over the fraction of the current cycle, including partial purchases.
        const { period, each } = production(i, count);
        const oldPeriod = tiers[i].seconds / 1.4 ** Math.floor(oldStep / 2);
        game.elapsed[i] *= period / oldPeriod;
        game.unearned[i] *= count * each / (n * tiers[i].value * 2 ** oldStep);
    });
}
// Use the same rounded prices for the live shop preview and the purchase.
export function offer(game, i, mode, free = false) {
    const n = game.counts[i];
    const remaining = Math.max(0, maxCount - n);
    const locked = i > 0 && !game.counts[i - 1];
    const next = milestones.find(target => target > n);
    let quantity = 0;
    let price = 0;
    if (mode === 'max') {
        if (free && !locked)
            quantity = remaining;
        else if (!locked && Number.isFinite(game.money)) {
            while (quantity < remaining) {
                const cost = unitPrice(i, n + quantity);
                if (price + cost > game.money)
                    break;
                price += cost;
                quantity++;
            }
        }
    }
    else {
        quantity = mode === 'next' ? (next ?? n) - n : Math.min(mode, remaining);
        if (!free)
            price = quote(i, n, quantity);
    }
    return { quantity, price, locked, next, canBuy: !locked && quantity > 0 && price <= game.money };
}
export function buy(game, i, mode, free = false) {
    const { quantity, price, canBuy } = offer(game, i, mode, free);
    if (!canBuy)
        return false;
    const n = game.counts[i];
    game.money -= price;
    game.counts[i] += quantity;
    // Keep the cluster in sync without retroactively applying a purchase.
    const before = production(i, n);
    const after = production(i, n + quantity);
    const fraction = game.elapsed[i] / before.period;
    game.unearned[i] += fraction * ((n + quantity) * after.each - n * before.each);
    game.elapsed[i] = fraction * after.period;
    return true;
}
export function tapValue(game, i) {
    const passive = game.counts.reduce((sum, n, j) => sum + production(j, n).rate, 0);
    return Math.ceil(passive * 0.1) + production(i, game.counts[i]).each;
}
export function advance(game, seconds) {
    return game.counts.map((n, i) => {
        if (!n)
            return 0;
        const { period, each } = production(i, n);
        const time = game.elapsed[i] + seconds;
        const cycles = Math.floor(time / period);
        game.elapsed[i] = time - cycles * period;
        if (!cycles)
            return 0;
        const paid = cycles * each * n - Math.round(game.unearned[i]);
        game.unearned[i] = 0;
        game.money += paid;
        return paid;
    });
}
