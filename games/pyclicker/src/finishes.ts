type Stop = [number, string]
type Finish = {
    name: string
    base: string
    mark: string
    metal?: {face: Stop[], rim: Stop[], glint: string}
}

function medal(name:string, mark:string, shade:string, base:string, light:string, glint:string): Finish {
    return {name, base, mark, metal:{
        face: [[0,shade],[.19,base],[.34,light],[.4,glint],[.47,light],[.64,base],[.82,shade],[1,light]],
        rim: [[0,light],[.15,glint],[.34,base],[.47,shade],[.7,glint],[.83,base],[1,shade]],
        glint
    }}
}

// Each shape advances through the same finishes independently.
export const finishes: Finish[] = [
    {name:'Black', base:'#191919', mark:'#ffffff'},
    {name:'Grey', base:'#83848a', mark:'#ffffff'},
    {name:'Brown', base:'#895331', mark:'#ffffff'},
    {name:'Maroon', base:'#780e30', mark:'#ffffff'},
    {name:'Bright red', base:'#ff3032', mark:'#ffffff'},
    {name:'Light blue', base:'#7ccffa', mark:'#154f77'},
    {name:'Light green', base:'#92e79a', mark:'#185c3b'},
    medal('Bronze','#602b16','#9e4821','#ce753a','#ffb87a','#ffe3bd'),
    medal('Silver','#303b4b','#4e596e','#96a3b4','#d8e1ec','#ffffff'),
    medal('Gold','#744003','#b46b02','#f5b519','#ffdf66','#fff9bd')
]

export function shopFinish(tier:number) {
    const {base,metal} = finishes[tier-1]
    if (!metal) return base
    const stops = metal.face.map(([offset,color])=>color+' '+offset*100+'%')
    return 'linear-gradient(125deg,'+stops.join(',')+')'
}
