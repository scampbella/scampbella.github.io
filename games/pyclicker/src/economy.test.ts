import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, buy, maxCount, migrateSave, restore, saveVersion, offer, production, quote, start, tiers } from './economy.ts'
import { clusterGeometry, corner, motion, positions } from './geometry.ts'
import { silhouette } from './silhouettes.ts'
import { finishes, shopFinish } from './finishes.ts'

test('each shape changes color on its own milestones, including bulk purchases',()=>{
    assert.deepEqual(finishes.map(f=>f.name),[
        'Black','Grey','Brown','Maroon','Bright red','Light blue','Light green','Bronze','Silver','Gold'
    ])
    for(const [i,{targets}] of tiers.entries()){
        assert.equal(finishes.length,targets.length+1)
        for(const [step,target] of targets.entries()){
            assert.equal(production(i,target-1).tier,step+1)
            assert.equal(production(i,target).tier,step+2)
        }
    }
    const game=start()
    assert.ok(buy(game,0,'max',true))
    assert.ok(buy(game,1,784,true))
    assert.ok(buy(game,2,576,true))
    assert.deepEqual(game.counts.map((n,i)=>production(i,n).tier),[10,9,8,1,1,1,1,1,1])
    for(const [index,finish] of finishes.entries()){
        assert.equal(!!finish.metal,index>=7)
        assert.equal(shopFinish(index+1).startsWith('linear-gradient'),index>=7)
    }
})

test('a new game starts with one circle and no money',()=>{
    const game=start()
    assert.deepEqual(game.counts,[1,0,0,0,0,0,0,0,0])
    assert.equal(game.money,0)
    assert.equal(buy(game,0,1),false)
    advance(game,1500)
    assert.equal(buy(game,2,1),true)
    assert.equal(game.counts[1],0)
    assert.equal(buy(game,1,1),true)
})
test('free purchases can skip shapes without changing cash',()=>{
    const game=start()
    assert.ok(buy(game,2,10,true))
    assert.equal(game.money,0)
    assert.deepEqual(game.counts,[1,0,10,0,0,0,0,0,0])
    assert.equal(buy(game,1,1,false),false)
})
test('bulk pricing matches individual purchases',()=>{
    assert.equal(quote(0,1,100),quote(0,1,10)+quote(0,11,90))
})
test('Max includes an exact price and leaves less than the next unit costs',()=>{
    for (const i of tiers.keys()) {
        const game=start()
        game.counts.fill(1)
        game.counts[i]=[17,10,1][i]??1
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
    assert.equal(offer(game,0,'next').quantity,24)
    game.counts[0]=maxCount(0)
    assert.equal(buy(game,0,'next',true),false)
})
test('all purchase modes can buy Sun directly with enough cash',()=>{
    for(const mode of [1,10,100,'next','max'] as const){
        const game=start()
        const count=mode==='next'?tiers[8].targets[0]:mode==='max'?1:mode
        game.money=quote(8,0,count)-1
        assert.equal(buy(game,8,mode),false)
        game.money++
        assert.ok(buy(game,8,mode))
        assert.equal(game.money,0)
        assert.deepEqual(game.counts,[1,0,0,0,0,0,0,0,count])
        assert.equal(advance(game,production(8,count).period)[8],production(8,count).each*count)
    }
})
test('free Max and Next work independently on unowned shapes',()=>{
    const game=start()
    game.money=1e6
    assert.ok(buy(game,8,'max',true))
    assert.equal(game.counts[8],maxCount(8))
    assert.ok(buy(game,4,'next',true))
    assert.equal(game.counts[4],tiers[4].targets[0])
    assert.equal(game.money,1e6)
})
test('every mode stops at the cap and only charges for the remaining units',()=>{
    for (const i of tiers.keys()) {
        for (const mode of [1,10,100,'max','next'] as const) {
            const game=start()
            const remaining=mode===1 ? 1 : 7
            game.counts.fill(1)
            game.counts[i]=maxCount(i)-remaining
            const price=quote(i,game.counts[i],remaining)
            game.money=price+1e12
            assert.equal(offer(game,i,mode).quantity,remaining)
            assert.ok(buy(game,i,mode))
            assert.equal(game.counts[i],maxCount(i))
            assert.equal(game.money,1e12)
            assert.equal(production(i,maxCount(i)).next,undefined)
            assert.equal(buy(game,i,mode),false)
            assert.equal(buy(game,i,mode,true),false)
        }
    }
})
test('old saves keep the final bonus, get excess purchases back, and keep cycle progress',()=>{
    const game=start()
    game.counts=[1000,1027,790]
    game.money=50
    game.elapsed[2]=3/1.4**3
    game.unearned[2]=100
    migrateSave(game,1)
    assert.deepEqual(game.counts,[1024,1024,790])
    assert.equal(game.money,50+[1024,1025,1026].reduce((sum,n)=>sum+Math.ceil(120*(1+n/12)**2.9),0))
    assert.ok(Math.abs(game.elapsed[2]/production(2,790).period-.5)<1e-10)
    assert.equal(game.unearned[2],100*production(2,790).each/(120*2**7))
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
        const single=[Math.PI*x*y,2*x*y,4*x*y-(4-Math.PI)*(x*corner)**2][i] ?? silhouette(i).area*x*x
        return points.length*single
    }
    const dollar=area(0,1)
    for(const n of [1,3,9,10,16,25,50,1000]){
        for(const i of tiers.keys()){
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
    for(const i of tiers.keys()){
        const first=group(i,1)
        const [a,b]=tiers[i].targets
        for(let n=2;n<a;n++) assert.deepEqual(group(i,n).half,first.half)
        const upgraded=group(i,a)
        assert.ok(Math.abs(upgraded.half.x/first.half.x-Math.sqrt(production(i,a).perShape/production(i,1).perShape))<1e-10)
        assert.deepEqual(group(i,a+1).half,upgraded.half)
        assert.ok(Math.abs(group(i,b).half.x/upgraded.half.x-Math.sqrt(production(i,b).perShape/production(i,a).perShape))<1e-10)
    }
    assert.equal(production(1,8).perShape,4)
    assert.equal(production(1,9).perShape,8)
})

test('the cluster bounds follow the icons, including new rows',()=>{
    for(const n of [1,2,3,10,16,25,50,1000]){
        for(const i of tiers.keys()){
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
    assert.equal(motion(game.elapsed[1]/3).lift,1)
    advance(game,2.7)
    assert.ok(motion(game.elapsed[2]/6).width<.1)
    assert.equal(advance(game,.3)[2],3840)
    assert.equal(motion(game.elapsed[2]/6).width,1)
})
test('triangle arrows finish their short stroke on the payout at every speed',()=>{
    for(const count of [1,...tiers[1].targets]){
        const game=start()
        game.counts[1]=count
        const {period,each}=production(1,count)
        const arrowY=()=>motion(game.elapsed[1]/period).arrowY
        assert.equal(advance(game,period/2)[1],0)
        assert.equal(arrowY(),.47)
        assert.equal(advance(game,period/4)[1],0)
        assert.ok(Math.abs(arrowY()-.255)<1e-10)
        assert.equal(advance(game,period/4)[1],count*each)
        assert.ok(Math.abs(arrowY()-.04)<1e-10)
        assert.equal(motion(1).arrowY,arrowY())
    }
})
test('each purchase has a distinct position and each cluster has its own outline',()=>{
    for(const n of [1,2,3,4,5,6,7,8,9,10,11,16,25,50,1000]){
        for(const i of tiers.keys()){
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

test('Next completes all nine shapes at every bonus',()=>{
    const game=start()
    for(const i of tiers.keys()){
        for(const n of tiers[i].targets){
            assert.ok(buy(game,i,'next',true))
            assert.equal(game.counts[i],n)
            const before=production(i,n-1)
            const after=production(i,n)
            assert.ok(after.each>before.each)
            assert.ok(Math.abs(after.each-before.valueBonus*before.each)<2)
            assert.equal(after.period<before.period,before.speedBonus)
        }
        assert.equal(buy(game,i,'next',true),false)
    }
})

test('the original three shapes close on full sides and rings',()=>{
    for(const n of tiers[0].targets){
        const side=Math.sqrt(n)
        const disk=group(0,n)
        assert.ok(Math.abs(disk.w-disk.h)<1e-8)
        const key=(x:number,y:number)=>Math.round(x*1e6)+','+Math.round(y*1e6)
        const centers=new Set(disk.points.map(p=>key(p.x,p.y)))
        assert.equal(centers.size,n)
        for(const {x,y} of disk.points) assert.ok(centers.has(key(-y,x)))

        const triangle=group(1,n)
        assert.ok(Math.abs(triangle.h-triangle.w*Math.sqrt(3)/2)<1e-8)
        const levels=[...new Set(triangle.points.map(p=>p.y))]
        assert.equal(levels.length,side)
        levels.forEach((y,row)=>{
            const tiles=triangle.points.filter(p=>p.y===y)
            assert.equal(tiles.length,2*row+1)
            assert.equal(tiles.filter(p=>p.inverted).length,row)
        })
        const square=group(2,n)
        assert.equal(square.w,square.h)
        assert.equal(new Set(square.points.map(p=>p.x)).size,side)
        assert.equal(new Set(square.points.map(p=>p.y)).size,side)
        assert.equal(new Set(square.points.map(p=>key(p.x,p.y))).size,n)
    }
})

test('even partly filled rings leave space between neighboring circles',()=>{
    for(let n=1;n<=maxCount(0);n++){
        const points=positions(0,n)
        assert.equal(points.length,n)
        let radius=-Infinity
        for(const [index,p] of points.entries()){
            const r=Math.hypot(p.x,p.y)
            if(Math.abs(r-radius)<1e-8){
                const prev=points[index-1]
                assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y)>2)
            } else {
                assert.ok(r-radius>2)
                radius=r
            }
        }
    }
})

test('a three-shape save retains cash, ownership and pending cycle fractions',()=>{
    const old={money:4321,counts:[49,25,9],elapsed:[.3,.5,.25],unearned:[4,0,9]}
    const game=start(old)
    for(const key of ['counts','elapsed','unearned'] as const){
        assert.deepEqual(game[key],[...old[key],0,0,0,0,0,0])
    }
    assert.equal(game.money,old.money)
    assert.equal(buy(game,3,1),false)
    game.money=tiers[3].price
    assert.ok(buy(game,3,1))
    assert.ok(advance(game,7).every(Number.isFinite))
    assert.deepEqual(start(JSON.parse(JSON.stringify(game))),game)
})

test('the nine shapes pay on their own cycle regardless of purchase order',()=>{
    assert.deepEqual(tiers.map(t=>t.name),['Circle','Triangle','Square','Pentagon','Diamond','Heart','Star','Crescent','Sun'])
    const game=start()
    for(let i=tiers.length-1;i>=1;i--){
        game.money=tiers[i].price
        assert.ok(buy(game,i,1))
        assert.equal(game.money,0)
        assert.ok(production(i,1).perShape>production(i-1,1).perShape)
    }
    for(const [i,tier] of tiers.entries()){
        const fresh=start(game)
        assert.equal(advance(fresh,tier.seconds-.5)[i],0)
        assert.equal(advance(fresh,.5)[i],tier.value)
    }
})

test('new clusters preserve tile counts between milestones and mirror their completed silhouettes',()=>{
    for(let i=3;i<tiers.length;i++){
        for(let n=1;n<=maxCount(i);n++){
            const pts=positions(i,n)
            assert.equal(pts.length,n)
            if(!tiers[i].targets.includes(n)) continue
            const key=(x:number,y:number)=>Math.round(x*1e5)+','+Math.round(y*1e5)
            const centers=new Set(pts.map(({x,y})=>key(x,y)))
            assert.equal(centers.size,n)
            for(const {x,y} of pts){
                assert.ok(centers.has(i===7 ? key(x,-y) : key(-x,y)),tiers[i].name+' '+n)
            }
        }
    }
})

test('the old shared milestones migrate once without losing a color or a partial cycle',()=>{
    const game=start()
    game.counts.fill(25)
    game.elapsed[3]=2.5
    game.unearned[3]=25*210*4/2
    migrateSave(game,2)
    assert.deepEqual(game.counts,tiers.map(t=>t.targets[1]))
    assert.equal(game.elapsed[3],2.5)
    assert.equal(advance(game,2.5)[3],31*840*4/2)
    game.counts.fill(1024)
    migrateSave(game,2)
    assert.deepEqual(game.counts,tiers.map((_,i)=>maxCount(i)))
})

test('an unlock is paid once, even in a bulk order',()=>{
    for(const [i,t] of tiers.entries()){
        assert.equal(quote(i,0,1),t.price)
        assert.equal(quote(i,0,100),t.price+quote(i,1,99))
        if(i>=3) assert.ok(t.price>=6*tiers[i-1].price)
    }
})

test('pentagon, star and sun milestones have complete rotational symmetry',()=>{
    for(const i of [3,6,8]){
        const angle=2*Math.PI/(i===8?8:5)
        for(const n of tiers[i].targets){
            const points=positions(i,n)
            const key=(x:number,y:number)=>Math.round(x*1e5)+','+Math.round(y*1e5)
            const centers=new Set(points.map(p=>key(p.x,p.y)))
            for(const {x,y} of points) assert.ok(centers.has(key(
                x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)
            )),tiers[i].name+' '+n)
        }
    }
})

test('an existing v3 Sun keeps its partial payout and does not earn invented offline time',()=>{
    const old=start()
    old.counts[8]=1
    old.elapsed[8]=6
    old.unearned[8]=70_800/2
    const {game,earned}=restore({game:old,version:3},Date.now())
    assert.equal(earned,0)
    assert.equal(game.elapsed[8],6)
    assert.equal(advance(game,6)[8],1_440_000)
    assert.equal(advance(game,12)[8],2_880_000)
})

test('offline time pays at full speed, preserving the unfinished cycle and purchase timing',()=>{
    const game=start()
    game.money=tiers[8].price
    buy(game,8,1)
    advance(game,3)
    buy(game,8,1,true)
    const now=1_800_000_000_000
    const elapsed=8*3600+4
    const snapshot={game,version:saveVersion,savedAt:now-elapsed*1000}
    const result=restore(snapshot,now)
    const online=start(game)
    for(let i=0;i<elapsed;i++) advance(online,1)
    assert.deepEqual(result.game,online)
    assert.equal(result.earned,online.money-game.money)
    assert.equal(result.game.elapsed[8],7)
    assert.equal(restore({...snapshot,game:result.game,savedAt:now},now).earned,0)
    assert.equal(restore(snapshot,snapshot.savedAt-1000).earned,0)
})

test('base purchases take at most ten minutes to repay and repeat prices never drop',()=>{
    for(const [i,t] of tiers.entries()){
        assert.ok(t.price/production(i,1).rate<=600)
        let price=t.price
        for(let n=1;n<maxCount(i);n++){
            const next=quote(i,n,1)
            assert.ok(next>=price)
            price=next
        }
    }
    assert.equal(production(8,1).rate,240_000)
})

test('three check-ins a day reach all gold in roughly one week with Max or Next',()=>{
    // Model a five-minute opening session. At each visit spend the available
    // balance in order of added production per dollar, then close the game.
    for(const mode of ['max','next'] as const){
        let game=start()
        let hours=0
        function shop(modes:('max'|'next')[]){
            while(true){
                let best=0, shape=-1, quantity=0
                for(const i of tiers.keys()){
                    const owned=game.counts[i]
                    for(const choice of modes){
                        const deal=offer(game,i,choice)
                        if(!deal.canBuy) continue
                        const gain=production(i,owned+deal.quantity).rate-production(i,owned).rate
                        if(gain/deal.price>best){
                            best=gain/deal.price
                            shape=i
                            quantity=deal.quantity
                        }
                    }
                }
                if(shape<0) return
                assert.ok(buy(game,shape,quantity))
            }
        }
        for(let seconds=0;seconds<300;seconds+=10){
            shop(['max','next'])
            advance(game,10)
        }
        shop([mode])
        let savedAt=300_000
        while(!game.counts.every((n,i)=>n===maxCount(i)) && hours<216){
            hours+=8
            const now=hours*3600_000
            game=restore({game,version:saveVersion,savedAt},now).game
            savedAt=now
            shop([mode])
        }
        assert.ok(hours>=144 && hours<=192,mode+' finished after '+hours+' hours')
    }
})
