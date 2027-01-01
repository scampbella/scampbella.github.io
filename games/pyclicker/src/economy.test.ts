import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, buy, offer, production, quote, start } from './economy.ts'
import { clusterGeometry, corner, motion, positions } from './geometry.ts'

test('a new game starts with one circle and no money',()=>{
    const game=start()
    assert.deepEqual(game.counts,[1,0,0])
    assert.equal(game.money,0)
    assert.equal(buy(game,0,1),false)
    advance(game,1500)
    assert.equal(buy(game,2,1),false)
    assert.equal(buy(game,1,1),true)
    assert.equal(buy(game,2,1),true)
})
test('free purchases cost nothing and still follow the unlock order',()=>{
    const game=start()
    assert.equal(buy(game,2,10,true),false)
    assert.equal(buy(game,1,10,true),true)
    assert.equal(buy(game,2,1,true),true)
    assert.equal(game.money,0)
    assert.deepEqual(game.counts,[1,10,1])
    assert.equal(buy(game,1,1,false),false)
})
test('bulk pricing matches individual purchases',()=>{
    assert.equal(quote(0,1,100),quote(0,1,10)+quote(0,11,90))
})
test('Max includes an exact price and leaves less than the next unit costs',()=>{
    for (const i of [0,1,2]) {
        const game=start()
        game.counts=[17,10,1]
        const owned=game.counts[i]
        const price=quote(i,owned,121)
        game.money=price-1
        assert.equal(offer(game,i,'max').quantity,120)
        game.money=price
        assert.equal(offer(game,i,'max').quantity,121)
        game.money+=7
        assert.ok(buy(game,i,'max'))
        assert.equal(game.money,7)
        assert.equal(game.counts[i],owned+121)
        assert.equal(buy(game,i,'max'),false)
    }
})
test('Next waits for the whole milestone and skips completed ones',()=>{
    const game=start()
    game.counts[0]=17
    game.money=quote(0,17,8)-1
    assert.equal(offer(game,0,'next').quantity,8)
    assert.equal(buy(game,0,'next'),false)
    assert.equal(game.counts[0],17)
    game.money++
    assert.ok(buy(game,0,'next'))
    assert.equal(game.money,0)
    assert.equal(game.counts[0],25)
    assert.equal(offer(game,0,'next').quantity,25)
    game.counts[0]=1000
    assert.equal(buy(game,0,'next',true),false)
})
test('dynamic quantities respect locks and free upgrades have no finite Max',()=>{
    const game=start()
    game.money=1e6
    assert.equal(buy(game,2,'max'),false)
    assert.equal(buy(game,2,'next'),false)
    assert.equal(buy(game,0,'max',true),false)
    assert.ok(buy(game,1,'next',true))
    assert.equal(game.counts[1],10)
    assert.equal(game.money,1e6)
})
test('a milestone only affects remaining production time',()=>{
    const game=start()
    game.money=100000
    buy(game,0,23)
    advance(game,.5)
    buy(game,0,1)
    const upgraded=production(0,25)
    assert.ok(upgraded.period<1)
    assert.equal(advance(game,upgraded.period/2)[0],24+50)
    assert.equal(advance(game,upgraded.period)[0],100)
})
function group(i:number,n:number){
    return clusterGeometry(i,n,production(i,n).perShape)
}

test('at rest, combined silhouette area tracks income across shapes and milestones',()=>{
    function area(i:number,n:number){
        const {half:{x,y},points}=group(i,n)
        const single=[Math.PI*x*y,2*x*y,4*x*y-(4-Math.PI)*(x*corner)**2][i]
        return points.length*single
    }
    const dollar=area(0,1)
    for(const n of [1,3,9,10,16,25,50,1000]){
        for(const i of [0,1,2]){
            assert.ok(Math.abs(area(i,n)/dollar/production(i,n).rate-1)<1e-10)
        }
    }
    assert.ok(Math.abs(area(0,10)/area(1,3)-20/12)<1e-10)
    assert.ok(Math.abs(area(2,16)/area(0,50)-640/560)<1e-10)
    assert.ok(Math.abs(area(1,25)/area(0,50)-1)<1e-10)
})

test('adjustable exponent controls the response to a doubled rate',()=>{
    for(const power of [.25,.5,.75,1]){
        const width=clusterGeometry(1,1,4,power).half.x
        const doubled=clusterGeometry(1,1,8,power).half.x
        assert.ok(Math.abs(doubled/width-2**power)<1e-10)
    }
})

test('buying a shape leaves its size unchanged until its own income changes',()=>{
    for(const i of [0,1,2]){
        const first=group(i,1)
        for(let n=2;n<10;n++) assert.deepEqual(group(i,n).half,first.half)
        const upgraded=group(i,10)
        assert.ok(Math.abs(upgraded.half.x/first.half.x-Math.SQRT2)<1e-10)
        assert.deepEqual(group(i,11).half,upgraded.half)
        assert.ok(Math.abs(group(i,25).half.x/upgraded.half.x-Math.sqrt(2*1.4))<1e-10)
    }
    assert.equal(production(1,9).perShape,4)
    assert.equal(production(1,10).perShape,8)
})

test('the cluster bounds follow the icons, including new rows',()=>{
    for(const n of [1,2,3,10,16,25,50,1000]){
        for(const i of [0,1,2]){
            const {half,points,w,h}=group(i,n)
            const xs=points.map(p=>p.x)
            const ys=points.map(p=>p.y)
            assert.ok(Math.abs(Math.max(...xs)-Math.min(...xs)+2*half.x-w)<1e-8)
            assert.ok(Math.abs(Math.max(...ys)-Math.min(...ys)+2*half.y-h)<1e-8)
        }
    }
    assert.ok(group(0,10).w>group(1,3).w)
    assert.ok(group(2,16).w>group(0,50).w)
})
test('animation phase wraps on the same tick as the payout',()=>{
    const game=start()
    game.counts=[50,1,16]
    const fast=production(0,50)
    assert.equal(fast.rate,560)
    assert.equal(production(2,16).rate,640)
    assert.deepEqual(advance(game,fast.period/2),[0,0,0])
    assert.equal(motion(game.elapsed[0]/fast.period).rotation,Math.PI)
    assert.deepEqual(advance(game,fast.period/2),[400,0,0])
    assert.equal(motion(game.elapsed[0]/fast.period).rotation,0)
    advance(game,3-fast.period)
    assert.equal(motion(game.elapsed[2]/6).width,1)
    assert.equal(motion(game.elapsed[1]/3).lift,0)
    advance(game,2.7)
    assert.ok(motion(game.elapsed[2]/6).width<.1)
    assert.equal(advance(game,.3)[2],3840)
    assert.equal(motion(game.elapsed[2]/6).width,1)
})
test('each purchase has a distinct position and each cluster has its own outline',()=>{
    for(const n of [1,2,3,4,5,6,7,8,9,10,11,16,25,50,1000]){
        for(const i of [0,1,2]){
            const points=positions(i,n)
            assert.equal(points.length,n)
            assert.equal(new Set(points.map(p=>p.x+','+p.y)).size,n)
        }
    }
    const squares=positions(2,16)
    assert.equal(new Set(squares.map(p=>p.x)).size,4)
    assert.equal(new Set(squares.map(p=>p.y)).size,4)
    const triangles=positions(1,9)
    const levels=[...new Set(triangles.map(p=>p.y))]
    assert.deepEqual(levels.map(y=>triangles.filter(p=>p.y===y).length),[1,3,5])
    assert.equal(triangles.filter(p=>p.inverted).length,3)
})
