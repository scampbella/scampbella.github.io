import { production, tiers } from "./economy.js";
import { clusterGeometry, corner, defaultExponent, motion } from "./geometry.js";
import { silhouette } from "./silhouettes.js";
import { finishes } from "./finishes.js";
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const main = document.querySelector('main');
const tools = document.querySelector('#tools');
const guide = document.querySelector('#tier-guide');
const clickIncome = document.querySelector('#click-income');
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
    const panel = [tools, guide].find(el => !el.hidden);
    const available = Math.max(1, panel ? panel.offsetLeft : main.clientWidth);
    balance.style.left = available / 2 + 'px';
    // Each shape keeps its shop cell even when earlier shapes are skipped.
    const columns = 1 + Math.max(...groups.map(g => g.i % 3));
    const rows = 1 + Math.max(...groups.map(g => Math.floor(g.i / 3)));
    const top = balance.getBoundingClientRect().bottom + (rows > 1 ? 45 : 62);
    // The shop floats above the board and never changes its viewport.
    const bottom = main.clientHeight - 112;
    const gapX = Math.min(175, available * .1);
    const gapY = rows === 3 ? 72 : 90;
    const widths = Array(columns).fill(0);
    const heights = Array(rows).fill(0);
    for (const g of groups) {
        const col = g.i % 3, row = Math.floor(g.i / 3);
        widths[col] = Math.max(widths[col], g.w);
        heights[row] = Math.max(heights[row], g.h);
    }
    const sum = (values) => values.reduce((a, b) => a + b, 0);
    const minWidth = Math.min(100, available * .23);
    const roomX = available * .91 - gapX * (columns - 1);
    const roomY = Math.max(60, bottom - top - gapY * (rows - 1));
    // Leave space for labels even if one column earns very little.
    let fitWidth = roomX / sum(widths);
    for (let k = 0; k < columns; k++) {
        const large = widths.filter(w => w * fitWidth > minWidth);
        if (!large.length)
            break;
        fitWidth = (roomX - (columns - large.length) * minWidth) / sum(large);
    }
    camera.fit = Math.min(startingZoom, fitWidth, roomY / sum(heights));
    if (change === 'unlock' || camera.auto)
        fit();
    const z = camera.fit;
    const cellWidths = widths.map(w => Math.max(w * z, minWidth));
    const totalWidth = sum(cellWidths) + gapX * (columns - 1);
    const totalHeight = sum(heights) * z + gapY * (rows - 1);
    center = { x: available / 2, y: Math.min((top + bottom) / 2, Math.max(main.clientHeight / 2, top + totalHeight / 2)) };
    for (const g of groups) {
        const col = g.i % 3, row = Math.floor(g.i / 3);
        g.x = (sum(cellWidths.slice(0, col)) + cellWidths[col] / 2 + gapX * col - totalWidth / 2) / z;
        g.y = sum(heights.slice(0, row)) + heights[row] / 2 + (gapY * row - totalHeight / 2) / z;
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
    const ratio = ctx.getTransform().a;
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
            if (dx > 1 || Math.abs(dy) > 1)
                return false;
            if (g.i === 2)
                return true;
            return ctx.isPointInPath(outlines[g.i].outer, ratio * (x - g.x - q.x) / g.half.x, ratio * (y - g.y - q.y) / g.half.y);
        });
    });
}
export function controls(game, tap, dismiss) {
    clickIncome.checked = false;
    const defaultLabel = canvas.getAttribute('aria-label');
    clickIncome.onchange = () => {
        canvas.style.cursor = 'grab';
        canvas.setAttribute('aria-label', defaultLabel + (clickIncome.checked
            ? ' Click a shape or press 1 through 9 for extra income.' : ''));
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
        if (e.target instanceof Element && e.target.closest('dialog'))
            return;
        const g = groups.find(g => g.i === Number(e.key) - 1);
        if (g)
            tap(g.i, g);
    });
}
export function popup(text, i, p) {
    const g = groups.find(g => g.i === i);
    if (!g)
        return;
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
    else if (i === 2)
        path.roundRect(-r, -r, 2 * r, 2 * r, corner * r);
    else {
        const points = silhouette(i).points;
        for (const { x, y } of points)
            path.lineTo(x * r, y * r);
        path.closePath();
    }
    return path;
}
const outlines = tiers.map((_, i) => ({
    outer: outline(i, 0), rim: outline(i, .025), groove: outline(i, .105), face: outline(i, .134)
}));
const twinkle = new Path2D('M0 -.45 Q.04 -.05 .43 0 Q.04 .05 0 .45 Q-.04 .05 -.43 0 Q-.04 -.05 0 -.45Z');
const pentagonCenter = 2 / (1 + Math.cos(Math.PI / 5)) - 1;
function shape(ctx, g, phase, movement, index, radius, shine) {
    const { i, paint: { base, mark, metal } } = g;
    const { outer, rim, groove, face } = outlines[i];
    if (i === 2)
        ctx.scale(movement.width, 1);
    if (metal) {
        if (i === 7)
            ctx.clip(outer);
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
    else if (i === 2) {
        ctx.lineWidth = .06;
        ctx.globalAlpha = .33;
        ctx.strokeRect(-.5, -.5, 1, 1);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.rect(-.5, -.5, 1, 1);
        ctx.setLineDash([phase * 4, 4]);
        ctx.stroke();
    }
    else if (i === 3) {
        ctx.scale(.5, .5);
        ctx.translate(0, pentagonCenter);
        ctx.lineWidth = .14;
        ctx.stroke(outer);
    }
    else if (i === 4) {
        ctx.beginPath();
        ctx.moveTo(-.62, 0);
        ctx.lineTo(0, -.62);
        ctx.lineTo(.62, 0);
        ctx.lineTo(0, .62);
        ctx.closePath();
        ctx.lineWidth = .055;
        ctx.stroke();
    }
    else if (i === 5) {
        ctx.beginPath();
        ctx.moveTo(-.62, -.08);
        ctx.lineTo(-.27, -.08);
        ctx.lineTo(-.09, -.39);
        ctx.lineTo(.1, .22);
        ctx.lineTo(.28, -.08);
        ctx.lineTo(.62, -.08);
        ctx.lineJoin = 'round';
        ctx.stroke();
    }
    else if (i === 6) {
        ctx.translate(0, .08);
        ctx.fillStyle = mark;
        ctx.fill(twinkle);
    }
    else if (i === 7) {
        ctx.beginPath();
        ctx.arc(.4, 0, .87, Math.PI - .62, Math.PI + .62);
        ctx.stroke();
    }
    else {
        ctx.beginPath();
        ctx.arc(0, 0, .4, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, .085, 0, 2 * Math.PI);
        ctx.fillStyle = mark;
        ctx.fill();
    }
}
// Small repeated tiles share a drawing for the current frame. Keep the
// large vector versions, individual circle spins and flipped triangles live.
const glints = 4;
const tiles = Array.from({ length: glints * 2 }, () => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    return tile.getContext('2d');
});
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
        const still = reduced || g.i >= 3;
        const phase = still ? (g.i === 1 ? .25 : .5) : game.elapsed[g.i] / g.period;
        const movement = motion(phase);
        const rx = g.half.x * z, ry = g.half.y * z;
        const cx = ox + g.x * z, cy = oy + (g.y - g.rise * movement.lift) * z;
        if (z >= camera.fit * .86 || groups.length === 1) {
            ctx.font = '14px Mono, monospace';
            ctx.fillStyle = '#363636';
            ctx.fillText(money(g.rate) + '/s', cx, oy + (g.y + g.h / 2) * z + 28);
        }
        // Once individual tiles are narrower than one pixel, drawing
        // them separately can erase a whole cluster through undersampling.
        if (rx < .5 && g.points.length >= 9) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(g.w * z / 2, g.h * z / 2);
            ctx.fillStyle = g.paint.base;
            ctx.fill(outlines[g.i].outer);
            ctx.restore();
            continue;
        }
        // A slow diagonal reflection travels across the whole cluster,
        // independent of the much faster production animations.
        const sweep = still ? -.16 : ((time / 5100 + g.i * .27) % 1) * 2 - .8;
        const repeat = rx < (g.i < 2 ? 2 : 10) && g.points.length >= 196;
        if (repeat) {
            // The only mirrored tiles are the downward-facing triangles.
            const variants = g.i === 1 ? 2 : 1;
            for (let v = 0; v < variants; v++) {
                const index = v ? g.points.findIndex(p => p.inverted) : 0;
                for (let j = 0; j < (g.paint.metal ? glints : 1); j++) {
                    const tile = tiles[v * glints + j];
                    tile.clearRect(0, 0, 64, 64);
                    tile.save();
                    tile.setTransform(25, 0, 0, v ? -25 : 25, 32, 32);
                    shape(tile, g, phase, movement, index, rx, .65 * j / (glints - 1));
                    tile.restore();
                }
            }
            ctx.imageSmoothingQuality = 'medium';
        }
        g.points.forEach((p, k) => {
            const px = cx + p.x * z, py = cy + p.y * z;
            if (px < -rx || py < -ry || px > w + rx || py > h + ry)
                return;
            const band = g.paint.metal ? Math.max(0, 1 - Math.abs(.68 * p.x / g.w + .32 * p.y / g.h - sweep) * 9) : 0;
            if (repeat) {
                const tile = tiles[(p.inverted ? glints : 0) + Math.round(band * band * (glints - 1))];
                const dx = rx * 32 / 25, dy = ry * 32 / 25;
                ctx.drawImage(tile.canvas, px - dx, py - dy, 2 * dx, 2 * dy);
            }
            else {
                ctx.save();
                ctx.translate(px, py);
                ctx.scale(rx, p.inverted ? -ry : ry);
                shape(ctx, g, phase, movement, k, rx, .65 * band * band);
                ctx.restore();
            }
        });
    }
    for (let j = effects.length - 1; j >= 0; j--) {
        const p = effects[j];
        const age = (time - p.start) / 850;
        if (age >= 1) {
            effects.splice(j, 1);
            continue;
        }
        if (reduced || (z < camera.fit * .86 && groups.length > 1))
            continue;
        ctx.globalAlpha = Math.min(1, (1 - age) * 2);
        ctx.font = '650 17px Geist, sans-serif';
        ctx.strokeStyle = '#fcfcfb';
        ctx.lineWidth = 4;
        const group = p.group === undefined ? null : groups.find(g => g.i === p.group);
        const px = ox + (group?.x ?? p.x) * z;
        const py = oy + (group ? group.y - group.h / 2 - group.rise : p.y) * z - 10 - age * 28;
        ctx.strokeText(p.text, px, py);
        ctx.fillStyle = ink;
        ctx.fillText(p.text, px, py);
    }
    ctx.globalAlpha = 1;
}
