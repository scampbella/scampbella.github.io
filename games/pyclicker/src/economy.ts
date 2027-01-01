export const tiers = [
    {name: 'Circle', price: 8, value: 1, seconds: 1},
    {name: 'Triangle', price: 120, value: 12, seconds: 3},
    {name: 'Square', price: 1200, value: 120, seconds: 6}
]

export function start() {
    return {money: 0, counts: [1,0,0], elapsed: [0,0,0], unearned: [0,0,0]}
}
export type Game = ReturnType<typeof start>

// Multipliers are cumulative. Every other milestone also shortens the cycle.
export const milestones = [10,25,50,100,200,400,600,800,1000]
export function production(i: number, count: number) {
    const step = milestones.filter(n => count >= n).length
    const each = tiers[i].value * 2 ** step
    const period = tiers[i].seconds / 1.4 ** Math.floor(step / 2)
    const perShape = each / period
    return {each, period, perShape, rate: count * perShape, next: milestones[step], speedBonus: step % 2 === 1}
}

export type Quantity = number | 'max' | 'next'

function unitPrice(i: number, owned: number) {
    return Math.ceil(tiers[i].price * (1 + owned / 12) ** 2.9)
}

export function quote(i: number, count: number, quantity: number) {
    let price=0
    for (let k=0; k<quantity; k++) price+=unitPrice(i,count+k)
    return price
}

// Use the same rounded prices for the live shop preview and the purchase.
export function offer(game: Game, i: number, mode: Quantity, free = false) {
    const n = game.counts[i]
    const locked = i > 0 && !game.counts[i-1]
    const next = milestones.find(target => target > n)
    let quantity = 0
    let price = 0
    if (mode === 'max') {
        // There is no finite maximum while developer purchases are free.
        if (!free && !locked && Number.isFinite(game.money)) {
            while (true) {
                const cost = unitPrice(i,n+quantity)
                if (price + cost > game.money) break
                price += cost
                quantity++
            }
        }
    } else {
        quantity = mode === 'next' ? (next ?? n) - n : mode
        if (!free) price=quote(i,n,quantity)
    }
    return {quantity,price,locked,next,canBuy:!locked && quantity>0 && price<=game.money}
}

export function buy(game: Game, i: number, mode: Quantity, free = false) {
    const {quantity,price,canBuy} = offer(game,i,mode,free)
    if (!canBuy) return false
    const n = game.counts[i]
    game.money -= price
    game.counts[i] += quantity
    // Keep the cluster in sync without retroactively applying a purchase.
    const before = production(i,n)
    const after = production(i,n+quantity)
    const fraction = game.elapsed[i] / before.period
    game.unearned[i] += fraction * ((n+quantity)*after.each - n*before.each)
    game.elapsed[i] = fraction * after.period
    return true
}

export function tapValue(game: Game, i: number) {
    const passive = game.counts.reduce((sum,n,j) => sum + production(j,n).rate, 0)
    return Math.ceil(passive * 0.1) + production(i, game.counts[i]).each
}

export function advance(game: Game, seconds: number) {
    return game.counts.map((n, i) => {
        if (!n) return 0
        const {period, each} = production(i,n)
        const time = game.elapsed[i] + seconds
        const cycles = Math.floor(time / period)
        game.elapsed[i] = time - cycles * period
        if (!cycles) return 0
        const paid = cycles * each * n - Math.round(game.unearned[i])
        game.unearned[i] = 0
        game.money += paid
        return paid
    })
}
