import { crescentTargets, heartTargets, hexagonTargets, starTargets, sunTargets } from "./silhouettes.js";
// Complete rings, rows of alternating triangles and square grids all close
// on square numbers. A diamond is a rotated grid with its own side lengths.
const squares = (sides) => sides.map(side => side ** 2);
const originalTargets = squares([3, 5, 7, 10, 14, 20, 24, 28, 32]);
const diamondTargets = squares([4, 6, 8, 11, 15, 21, 25, 29, 32]);
// The first purchase and every repeat follow one continuous price curve.
// The opening shapes keep their original doubling bonuses and cost curve
// through 'doubles' milestones. After that they get larger value boosts
// and steeper prices so their final tiers can compete with later shapes.
export const tiers = [
    { name: 'Circle', price: 8, value: 1, seconds: 1, targets: originalTargets, doubles: 4, bonus: 5.5, growth: 7.5 },
    { name: 'Triangle', price: 120, value: 12, seconds: 3, targets: originalTargets, doubles: 4, bonus: 4.5, growth: 6.5 },
    { name: 'Square', price: 1_200, value: 200, seconds: 10, targets: originalTargets, doubles: 4, bonus: 3.5, growth: 5.7 },
    { name: 'Hexagon', price: 12_000, value: 3_600, seconds: 30, targets: hexagonTargets, doubles: 2, bonus: 2.5, growth: 4.3 },
    { name: 'Diamond', price: 90_000, value: 36_000, seconds: 60, targets: diamondTargets, doubles: 0, bonus: 2.1, growth: 3.6 },
    { name: 'Heart', price: 600_000, value: 450_000, seconds: 3 * 60, targets: heartTargets, doubles: 0, bonus: 1.8, growth: 3.2 },
    { name: 'Star', price: 4_000_000, value: 7_500_000, seconds: 10 * 60, targets: starTargets, doubles: 0, bonus: 1.65, growth: 2.9 },
    { name: 'Crescent', price: 24_000_000, value: 60_000_000, seconds: 20 * 60, targets: crescentTargets, doubles: 0, bonus: 1.45, growth: 2.6 },
    { name: 'Sun', price: 144_000_000, value: 864_000_000, seconds: 60 * 60, targets: sunTargets, doubles: 0, bonus: 1.3, growth: 2.3 }
];
export function maxCount(i) { return tiers[i].targets.at(-1); }
export function start(saved) {
    return {
        money: saved?.money ?? 0,
        counts: tiers.map((_, i) => saved?.counts[i] ?? (i === 0 ? 1 : 0)),
        elapsed: tiers.map((_, i) => saved?.elapsed[i] ?? 0),
        unearned: tiers.map((_, i) => saved?.unearned[i] ?? 0)
    };
}
function cycleValue(i, step, base) {
    const { doubles, bonus } = tiers[i];
    const early = Math.min(step, doubles);
    return Math.round(base * 2 ** early * bonus ** (step - early));
}
// Multipliers are cumulative. Every other milestone also shortens the cycle.
export function production(i, count) {
    const { targets, value, doubles, bonus } = tiers[i];
    const step = targets.filter(n => count >= n).length;
    const each = cycleValue(i, step, value);
    const valueBonus = step < doubles ? 2 : bonus;
    const period = tiers[i].seconds / 1.4 ** Math.floor(step / 2);
    const perShape = each / period;
    return { tier: step + 1, each, period, perShape, rate: count * perShape, next: targets[step], valueBonus, speedBonus: step % 2 === 1 };
}
function unitPrice(i, owned) {
    const { price, targets, doubles, growth } = tiers[i];
    const pivot = targets[doubles - 1] ?? 0;
    if (owned <= pivot)
        return Math.ceil(price * (1 + owned / 12) ** 2.9);
    const base = price * (1 + pivot / 12) ** 2.9;
    return Math.ceil(base * ((12 + owned) / (12 + pivot)) ** growth);
}
export function quote(i, count, quantity) {
    let price = 0;
    for (let k = 0; k < quantity; k++)
        price += unitPrice(i, count + k);
    return price;
}
// Versions 3–6 used pentagons in slot four. Map between complete rings
// so the tier, partial cycle and progress toward the next tier survive.
function convertPentagons(game) {
    const n = game.counts[3];
    if (!n)
        return;
    const old = [16, 31, 51, 106, 181, 391, 601, 766, 1051];
    const step = old.filter(target => n >= target).length;
    let count = maxCount(3);
    if (step < old.length) {
        const previous = old[step - 1] ?? 0;
        const progress = (n - previous) / (old[step] - previous);
        const from = hexagonTargets[step - 1] ?? 0;
        const to = hexagonTargets[step];
        count = Math.min(to - 1, from + Math.round(progress * (to - from)));
    }
    game.counts[3] = count;
    game.unearned[3] *= count / n;
}
// Reconstruct the previous cycle before scaling its progress and unpaid
// share. Versions 1–3 doubled at every milestone. Version 4 added bonuses.
export function migrateSave(game, version) {
    if (version >= 3 && version <= 6)
        convertPentagons(game);
    if (version >= 6)
        return;
    const originalValues = [1, 12, 120, 210, 336, 504, 720, 1056, 1500];
    const v3Values = [1, 12, 120, 420, 1200, 3375, 9400, 25850, 70800];
    const oldSeconds = [1, 3, 6, 7, 8, 9, 10, 11, 12];
    const v4Values = [1, 12, 120, 840, 4800, 22500, 125000, 550000, 2880000];
    const v5Seconds = [1, 3, 10, 30, 60, 180, 3600, 600, 1200];
    const uncappedTargets = [10, 25, 50, 100, 200, 400, 600, 800, 1000];
    game.counts.forEach((n, i) => {
        if (!n)
            return;
        const targets = version === 1 ? uncappedTargets : version === 2 ? originalTargets : tiers[i].targets;
        const oldStep = targets.filter(target => n >= target).length;
        const cap = maxCount(i);
        const count = Math.min(cap, Math.max(n, tiers[i].targets[oldStep - 1] ?? 0));
        // Only the original three-shape game allowed purchases past gold.
        for (let k = cap; k < n; k++)
            game.money += Math.ceil(tiers[i].price * (1 + k / 12) ** 2.9);
        game.counts[i] = count;
        const { period, each } = production(i, count);
        const previousSeconds = version === 5 ? v5Seconds[i] : oldSeconds[i];
        const oldPeriod = previousSeconds / 1.4 ** Math.floor(oldStep / 2);
        const oldValue = version === 3 ? v3Values[i] : originalValues[i];
        const oldBase = version === 5 ? tiers[i].value * previousSeconds / tiers[i].seconds : v4Values[i];
        const oldEach = version >= 4 ? cycleValue(i, oldStep, oldBase) : oldValue * 2 ** oldStep;
        game.elapsed[i] *= period / oldPeriod;
        game.unearned[i] *= count * each / (n * oldEach);
    });
}
export const saveVersion = 7;
export function restore(snapshot, now) {
    const game = start(snapshot.game);
    const version = snapshot.version ?? (snapshot.maxCount === undefined ? 1 : 2);
    if (version < saveVersion)
        migrateSave(game, version);
    const seconds = snapshot.savedAt === undefined ? 0 : Math.max(0, now - snapshot.savedAt) / 1000;
    const earned = advance(game, seconds).reduce((sum, n) => sum + n, 0);
    return { game, seconds, earned };
}
// Use the same rounded prices for the live shop preview and the purchase.
export function offer(game, i, mode, free = false) {
    const n = game.counts[i];
    const remaining = Math.max(0, maxCount(i) - n);
    const next = tiers[i].targets.find(target => target > n);
    let quantity = 0;
    let price = 0;
    if (mode === 'max') {
        if (free)
            quantity = remaining;
        else if (Number.isFinite(game.money)) {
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
    return { quantity, price, next, canBuy: quantity > 0 && price <= game.money };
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
    if (after.period !== before.period)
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
