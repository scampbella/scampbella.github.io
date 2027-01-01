import { milestones, production } from "./economy.js";
import { clusterGeometry, corner, defaultExponent, motion } from "./geometry.js";
import { finishes } from "./finishes.js";
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const main = document.querySelector('main');
const shop = document.querySelector('#shop');
const tools = document.querySelector('#tools');
const guide = document.querySelector('#tier-guide');
const clickIncome = document.querySelector('#click-income');
const openShop = document.querySelector('#open-shop');
const balance = document.querySelector('#balance');
const zoomOut = document.querySelector('#minus');
const zoomIn = document.querySelector('#plus');
const zoomLevel = document.querySelector('#percent');
const centerBoard = document.querySelector('#fit');
const ink = '#191919';
// A fresh board is always 100%. Fitting a growing collection reveals its scale.
const startingZoom = 3.6;
const maxZoom = 12;
const zoomStep = 1.25;
const camera = { x: 0, y: 0, zoom: 1, fit: 1, auto: true };
const effects = [];
const pointers = new Map();
let groups = [];
let center = { x: 0, y: 0 };
let sizeExponent = defaultExponent;
export function setSizeExponent(game, value) {
    sizeExponent = value;
    layout(game);
}
function cluster(i, n) {
    const { period, rate, perShape, tier } = production(i, n);
    const geometry = clusterGeometry(i, n, perShape, sizeExponent);
    const rise = i === 1 ? .12 * geometry.half.y : 0;
    return { x: 0, y: 0, period, rate, i, paint: paints[tier - 1], rise, ...geometry };
}
export function layout(game, change = 'view') {
    groups = game.counts.flatMap((n, i) => n ? [cluster(i, n)] : []);
    const top = balance.getBoundingClientRect().bottom + 62;
    const bottom = (shop.hidden ? openShop : shop).offsetTop - 54;
    const available = !tools.hidden ? tools.offsetLeft : !guide.hidden ? guide.offsetLeft : main.clientWidth;
    const gap = Math.min(175, available * .11);
    const gaps = (groups.length - 1) * gap;
    const width = groups.reduce((sum, g) => sum + g.w, 0);
    const height = Math.max(...groups.map(g => g.h));
    // Leave room for the first milestone while shopping. Show the full
    // silhouette when a milestone lands, respecting manual pan and zoom.
    const first = milestones[0];
    const framing = groups.map(g => !shop.hidden && g.points.length < first ? cluster(g.i, first) : g);
    const frameWidth = framing.reduce((sum, g) => sum + g.w, 0);
    const frameHeight = Math.max(...framing.map(g => g.h));
    camera.fit = Math.max(.0001, Math.min(startingZoom, (available * .88 - gaps) / frameWidth, Math.max(85, bottom - top) / frameHeight));
    if (change === 'unlock' || (camera.auto && change === 'view'))
        fit();
    const z = camera.zoom;
    const middle = (top + bottom) / 2;
    const slack = Math.max(0, (bottom - top - height * z) / 2);
    const y = Math.max(middle - slack, Math.min(main.clientHeight / 2, middle + slack));
    center = { x: available / 2, y };
    let x = -(width + gaps / camera.fit) / 2;
    for (const g of groups) {
        g.x = x + g.w / 2;
        x += g.w + gap / camera.fit;
    }
    updateZoomControls();
}
function updateZoomControls() {
    const percent = 100 * camera.zoom / startingZoom;
    zoomLevel.textContent = (percent < 1 ? Number(percent.toPrecision(2)) :
        percent < 10 ? Number(percent.toFixed(1)) : Math.round(percent)) + '%';
    zoomOut.disabled = camera.zoom <= camera.fit * .48;
    zoomIn.disabled = camera.zoom >= maxZoom;
}
function fit() {
    Object.assign(camera, { x: 0, y: 0, zoom: camera.fit, auto: true });
}
function world(p) {
    return { x: (p.x - center.x - camera.x) / camera.zoom, y: (p.y - center.y - camera.y) / camera.zoom };
}
function zoom(mult, at) {
    const p = world(at);
    // Scrolling back to the overview also recovers a board dragged off-screen.
    if (mult < 1 && camera.zoom * mult <= camera.fit && (camera.zoom > camera.fit || camera.x || camera.y)) {
        fit();
        updateZoomControls();
        return;
    }
    camera.auto = false;
    camera.zoom = Math.min(maxZoom, Math.max(camera.fit * .48, camera.zoom * mult));
    camera.x = at.x - center.x - p.x * camera.zoom;
    camera.y = at.y - center.y - p.y * camera.zoom;
    if (camera.zoom <= camera.fit)
        camera.x = camera.y = 0;
    updateZoomControls();
}
function hit(p) {
    if (!clickIncome.checked)
        return;
    const { x, y } = world(p);
    const tolerance = 3 / camera.zoom;
    return groups.find(g => {
        if (Math.abs(x - g.x) > g.w / 2 + tolerance || Math.abs(y - g.y) > g.h / 2 + tolerance)
            return false;
        return g.points.some(q => {
            const dx = Math.abs(x - g.x - q.x) / (g.half.x + tolerance);
            const dy = (y - g.y - q.y) / (g.half.y + tolerance);
            if (g.i === 0)
                return dx * dx + dy * dy <= 1;
            if (g.i === 1) {
                const localY = q.inverted ? -dy : dy;
                return localY <= 1 && 2 * dx <= 1 + localY + .1;
            }
            return dx <= 1 && Math.abs(dy) <= 1;
        });
    });
}
export function controls(game, tap, dismiss) {
    clickIncome.checked = false;
    const defaultLabel = canvas.getAttribute('aria-label');
    clickIncome.onchange = () => {
        canvas.style.cursor = 'grab';
        canvas.setAttribute('aria-label', defaultLabel + (clickIncome.checked
            ? ' Click a shape or press 1, 2 or 3 for extra income.' : ''));
    };
    function resize() {
        const ratio = Math.min(2, devicePixelRatio);
        canvas.width = canvas.clientWidth * ratio;
        canvas.height = canvas.clientHeight * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        layout(game);
    }
    new ResizeObserver(resize).observe(main);
    resize();
    zoomOut.onclick = () => zoom(1 / zoomStep, center);
    zoomIn.onclick = () => zoom(zoomStep, center);
    zoomLevel.onclick = () => zoom(startingZoom / camera.zoom, center);
    centerBoard.onclick = () => {
        camera.auto = true;
        layout(game);
    };
    canvas.onwheel = e => {
        e.preventDefault();
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
        zoom(Math.exp(-delta * (e.ctrlKey ? .01 : .002)), e);
    };
    let origin = null;
    canvas.onpointerdown = e => {
        if (e.button !== 0)
            return;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, e);
        origin = pointers.size === 1 ? e : null;
    };
    canvas.onpointermove = e => {
        const last = pointers.get(e.pointerId);
        if (!last) {
            canvas.style.cursor = hit(e) ? 'pointer' : 'grab';
            return;
        }
        if (origin && Math.hypot(origin.x - e.x, origin.y - e.y) < 5)
            return;
        canvas.style.cursor = 'grabbing';
        origin = null;
        camera.auto = false;
        const other = [...pointers.values()].find(p => p !== last);
        if (other) {
            const distance = (p) => Math.hypot(other.x - p.x, other.y - p.y);
            zoom(distance(e) / Math.max(1, distance(last)), other);
        }
        else {
            camera.x += e.x - last.x;
            camera.y += e.y - last.y;
        }
        pointers.set(e.pointerId, e);
    };
    canvas.onpointerup = e => {
        if (origin) {
            const g = hit(e);
            if (g)
                tap(g.i, world(e));
            else
                dismiss();
        }
        origin = null;
        pointers.delete(e.pointerId);
        canvas.style.cursor = hit(e) ? 'pointer' : 'grab';
    };
    canvas.onpointercancel = e => { pointers.delete(e.pointerId); origin = null; };
    canvas.onkeydown = e => {
        if (e.key.startsWith('Arrow')) {
            camera.auto = false;
            camera.x += (Number(e.key === 'ArrowLeft') - Number(e.key === 'ArrowRight')) * 40;
            camera.y += (Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')) * 40;
        }
    };
    document.addEventListener('keydown', e => {
        if (!clickIncome.checked || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey || e.repeat)
            return;
        const g = groups[Number(e.key) - 1];
        if (g)
            tap(g.i, g);
    });
}
export function popup(text, i, p) {
    const g = groups[i];
    if (!p) {
        const old = effects.findIndex(effect => effect.group === i);
        if (old >= 0)
            effects.splice(old, 1);
    }
    effects.push({ text, group: p ? undefined : i, start: performance.now(), x: p?.x ?? g.x, y: p?.y ?? g.y - g.h / 2 });
}
// Cache the artwork in local coordinates, including the reversed lighting
// on downward triangles. Every tile shares the same light source.
function gradient(stops, y) {
    const gradient = ctx.createLinearGradient(-.85, -y, .85, y);
    for (const [offset, color] of stops)
        gradient.addColorStop(offset, color);
    return gradient;
}
const paints = finishes.map(({ base, mark, metal }) => ({
    base, mark,
    metal: metal && {
        glint: metal.glint,
        face: gradient(metal.face, .5), invertedFace: gradient(metal.face, -.5),
        rim: gradient(metal.rim, .88), invertedRim: gradient(metal.rim, -.88)
    }
}));
function outline(i, inset) {
    const path = new Path2D();
    const r = 1 - inset;
    if (i === 0)
        path.arc(0, 0, r, 0, Math.PI * 2);
    else if (i === 1) {
        // Inset around the centroid to keep the three edges equally thick.
        path.moveTo(0, -1 + 3 * inset);
        path.lineTo(1 - 2 * inset, r);
        path.lineTo(-1 + 2 * inset, r);
        path.closePath();
    }
    else
        path.roundRect(-r, -r, 2 * r, 2 * r, corner * r);
    return path;
}
const outlines = [0, 1, 2].map(i => ({
    outer: outline(i, 0), rim: outline(i, .025), groove: outline(i, .105), face: outline(i, .134)
}));
function shape(g, phase, movement, index, radius, shine) {
    const { i, paint: { base, mark, metal } } = g;
    const { outer, rim, groove, face } = outlines[i];
    if (i === 2)
        ctx.scale(movement.width, 1);
    if (metal) {
        const inverted = g.points[index].inverted;
        // Use a single dark lip at smaller sizes, then show the full bevel.
        const detailed = radius >= 12;
        const edged = radius >= 4;
        if (edged) {
            ctx.fillStyle = mark;
            ctx.fill(outer);
        }
        if (detailed) {
            ctx.fillStyle = inverted ? metal.invertedRim : metal.rim;
            ctx.fill(rim);
            ctx.fillStyle = mark;
            ctx.fill(groove);
        }
        ctx.fillStyle = inverted ? metal.invertedFace : metal.face;
        ctx.fill(detailed ? face : edged ? rim : outer);
        if (shine > 0) {
            ctx.globalAlpha = shine;
            ctx.fillStyle = metal.glint;
            ctx.fill(outer);
            ctx.globalAlpha = 1;
        }
    }
    else {
        ctx.fillStyle = base;
        ctx.fill(outer);
    }
    ctx.strokeStyle = mark;
    ctx.lineWidth = .08;
    ctx.lineCap = 'round';
    if (i === 0) {
        ctx.rotate(movement.rotation + index * 2.4);
        ctx.beginPath();
        ctx.arc(0, 0, .66, -1.7, -.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(.66, .1, .1, 0, 2 * Math.PI);
        ctx.fillStyle = mark;
        ctx.fill();
    }
    else if (i === 1) {
        ctx.translate(0, movement.arrowY);
        ctx.beginPath();
        ctx.moveTo(-.28, .12);
        ctx.lineTo(0, -.40);
        ctx.lineTo(.28, .12);
        ctx.stroke();
    }
    else {
        ctx.lineWidth = .06;
        ctx.globalAlpha = .33;
        ctx.strokeRect(-.5, -.5, 1, 1);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.rect(-.5, -.5, 1, 1);
        ctx.setLineDash([phase * 4, 4]);
        ctx.stroke();
    }
}
export function draw(game, money, reduced) {
    const { x, y, zoom: z } = camera;
    const ox = center.x + x, oy = center.y + y;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    let spacing = z * 24;
    while (spacing < 16)
        spacing *= 2;
    while (spacing > 32)
        spacing /= 2;
    ctx.fillStyle = '#d7d7d5';
    ctx.beginPath();
    for (let i = ox % spacing; i < w; i += spacing)
        for (let j = oy % spacing; j < h; j += spacing) {
            ctx.moveTo(i + 1, j);
            ctx.arc(i, j, 1, 0, Math.PI * 2);
        }
    ctx.fill();
    ctx.textAlign = 'center';
    const time = performance.now();
    for (const g of groups) {
        const phase = reduced ? (g.i === 1 ? .25 : .5) : game.elapsed[g.i] / g.period;
        const movement = motion(phase);
        const rx = g.half.x * z, ry = g.half.y * z;
        const cx = ox + g.x * z, cy = oy + (g.y - g.rise * movement.lift) * z;
        // A slow diagonal reflection travels across the whole cluster,
        // independent of the much faster production animations.
        const sweep = reduced ? -.16 : ((time / 5100 + g.i * .27) % 1) * 2 - .8;
        g.points.forEach((p, k) => {
            const px = cx + p.x * z, py = cy + p.y * z;
            if (px < -rx || py < -ry || px > w + rx || py > h + ry)
                return;
            ctx.save();
            ctx.translate(px, py);
            ctx.scale(rx, p.inverted ? -ry : ry);
            const band = g.paint.metal ? Math.max(0, 1 - Math.abs(.68 * p.x / g.w + .32 * p.y / g.h - sweep) * 9) : 0;
            shape(g, phase, movement, k, rx, .65 * band * band);
            ctx.restore();
        });
        if (g.w * z > 50 || z >= camera.fit || groups.length === 1) {
            ctx.font = '14px Mono, monospace';
            ctx.fillStyle = '#363636';
            ctx.fillText(money(g.rate) + '/s', cx, oy + (g.y + g.h / 2) * z + 28);
        }
    }
    for (let j = effects.length - 1; j >= 0; j--) {
        const p = effects[j];
        const age = (time - p.start) / 850;
        if (age >= 1) {
            effects.splice(j, 1);
            continue;
        }
        if (reduced)
            continue;
        ctx.globalAlpha = Math.min(1, (1 - age) * 2);
        ctx.font = '650 17px Geist, sans-serif';
        ctx.strokeStyle = '#fcfcfb';
        ctx.lineWidth = 4;
        const group = p.group === undefined ? null : groups[p.group];
        const px = ox + (group?.x ?? p.x) * z;
        const py = oy + (group ? group.y - group.h / 2 - group.rise : p.y) * z - 10 - age * 28;
        ctx.strokeText(p.text, px, py);
        ctx.fillStyle = ink;
        ctx.fillText(p.text, px, py);
    }
    ctx.globalAlpha = 1;
}
