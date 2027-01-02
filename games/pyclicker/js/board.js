import { production, tiers } from "./economy.js";
import { boardGrid, clusterGeometry, corner, cycleBar, defaultExponent, motion, payoutStyle, payoutY, rateOpacity, rateStyle } from "./geometry.js";
import { silhouette } from "./silhouettes.js";
import { finishes } from "./finishes.js";
const canvas = document.querySelector('canvas');
const defaultLabel = canvas.getAttribute('aria-label');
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
const arrange = document.querySelector('#arrange');
const resetGrid = document.querySelector('#reset-grid');
const ink = '#191919';
// A fresh board is always 100%. Fitting a growing collection reveals its scale.
const startingZoom = 3.6;
const zoomStep = 1.25;
const camera = { x: 0, y: 0, zoom: 1, fit: 1, auto: true };
const effects = [];
const pointers = new Map();
let groups = [];
let labels;
let center = { x: 0, y: 0 };
let sizeExponent = defaultExponent;
let pitch = 1;
let arranging = false;
let dragging;
export let offsets = {};
export function restoreOffsets(saved) {
    offsets = {};
    for (const i of tiers.keys()) {
        const p = saved?.[i];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y))
            offsets[i] = { x: p.x, y: p.y };
    }
}
export function setArranging(enabled) {
    arranging = enabled;
    dragging = undefined;
    arrange.setAttribute('aria-pressed', String(enabled));
    arrange.setAttribute('aria-label', enabled ? 'Done moving groups' : 'Move groups');
    resetGrid.hidden = !enabled;
    updateCursor();
}
function updateCursor() {
    canvas.style.cursor = 'grab';
    const hint = arranging ? ' Drag a group to move it. Press Escape to finish.' :
        clickIncome.checked ? ' Click a shape or press 1 through 9 for extra income.' : '';
    canvas.setAttribute('aria-label', defaultLabel + hint);
}
export function setSizeExponent(game, value) {
    sizeExponent = value;
    layout(game);
}
function cluster(i, n) {
    const { period, rate, perShape, tier } = production(i, n);
    const geometry = clusterGeometry(i, n, perShape, sizeExponent);
    const rise = i === 1 ? .12 * geometry.half.y : 0;
    return { x: 0, y: 0, period, rate, i, paint: finishes[tier - 1], rise, ...geometry };
}
export function layout(game, change = 'view') {
    groups = game.counts.flatMap((n, i) => n ? [cluster(i, n)] : []);
    const panel = [tools, guide].find(el => !el.hidden);
    const available = Math.max(1, panel ? panel.offsetLeft : main.clientWidth);
    balance.style.left = available / 2 + 'px';
    const top = balance.getBoundingClientRect().bottom + 48;
    // Leave room for the lowest rate and cycle bar above the shop button.
    const width = available * .91, height = Math.max(60, main.clientHeight - 130 - top);
    const grid = boardGrid(groups, width, height, startingZoom, offsets);
    pitch = grid.pitch;
    groups.forEach((g, k) => Object.assign(g, grid.positions[k]));
    center = { x: available / 2, y: top + height / 2 };
    camera.fit = grid.zoom;
    if (change !== 'view' || camera.auto) {
        const left = Math.min(...groups.map(g => g.x - g.w / 2));
        const right = Math.max(...groups.map(g => g.x + g.w / 2));
        const topEdge = Math.min(...groups.map(g => g.y - g.h / 2 - g.rise));
        const bottom = Math.max(...groups.map(g => g.y + g.h / 2));
        // Preserve the grid origin on reload unless a drag took a group
        // outside the viewport. Recenter can always recover a spread-out board.
        const custom = Object.keys(offsets).length > 0;
        const recenter = custom && (change === 'fit' ||
            Math.max(-left, right) * grid.zoom > width / 2 || Math.max(-topEdge, bottom) * grid.zoom > height / 2);
        const zoom = Math.min(grid.zoom, width / (right - left), height / (bottom - topEdge));
        Object.assign(camera, { zoom, auto: true,
            x: recenter ? -(left + right) * zoom / 2 : 0,
            y: recenter ? -(topEdge + bottom) * zoom / 2 : 0 });
    }
    updateZoomControls();
}
function updateZoomControls() {
    labels = undefined;
    const percent = camera.zoom * (100 / startingZoom);
    zoomLevel.textContent = (percent >= 1e6 ? percent.toExponential(2) :
        percent < 1 ? Number(percent.toPrecision(2)) :
            percent < 10 ? Number(percent.toFixed(1)) : Math.round(percent)) + '%';
}
function world(p) {
    return { x: (p.x - center.x - camera.x) / camera.zoom, y: (p.y - center.y - camera.y) / camera.zoom };
}
function zoom(mult, at) {
    // Keep the anchor under the pointer even when crossing the fitted scale.
    const next = camera.zoom * mult;
    const x = at.x - center.x, y = at.y - center.y;
    const offsetX = x + (camera.x - x) * mult, offsetY = y + (camera.y - y) * mult;
    if (next <= 0 || !Number.isFinite(next) || !Number.isFinite(offsetX) || !Number.isFinite(offsetY))
        return;
    Object.assign(camera, { zoom: next, x: offsetX, y: offsetY, auto: false });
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
            return ctx.isPointInPath(outlines[g.i], ratio * (x - g.x - q.x) / g.half.x, ratio * (y - g.y - q.y) / g.half.y);
        });
    });
}
function moveTarget(p) {
    if (!arranging || !labels)
        return;
    const x = p.x - center.x - camera.x, y = p.y - center.y - camera.y;
    // Where frames overlap, prefer the closest group.
    let target, distance = Infinity;
    for (const frame of labels.frames) {
        if (Math.abs(x - frame.x) > frame.w / 2 || Math.abs(y - frame.y) > frame.h / 2)
            continue;
        const d = Math.hypot(x - frame.x, y - frame.y);
        if (d < distance) {
            target = frame.i;
            distance = d;
        }
    }
    return target;
}
function cursor(p) {
    if (arranging)
        return moveTarget(p) === undefined ? 'grab' : 'move';
    return hit(p) ? 'pointer' : 'grab';
}
export function controls(game, tap, dismiss, save) {
    clickIncome.checked = false;
    clickIncome.onchange = updateCursor;
    arrange.onclick = () => {
        dismiss();
        setArranging(!arranging);
    };
    resetGrid.onclick = () => {
        restoreOffsets();
        layout(game, 'fit');
        save();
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
    centerBoard.onclick = () => layout(game, 'fit');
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
        dragging = origin ? moveTarget(e) : undefined;
    };
    canvas.onpointermove = e => {
        const last = pointers.get(e.pointerId);
        if (!last) {
            canvas.style.cursor = cursor(e);
            return;
        }
        if (origin && Math.hypot(origin.x - e.x, origin.y - e.y) < 5)
            return;
        canvas.style.cursor = 'grabbing';
        origin = null;
        const group = groups.find(g => g.i === dragging);
        const other = [...pointers.values()].find(p => p !== last);
        if (other) {
            const distance = (p) => Math.hypot(other.x - p.x, other.y - p.y);
            zoom(distance(e) / Math.max(1, distance(last)), other);
        }
        else if (group) {
            const dx = (e.x - last.x) / camera.zoom, dy = (e.y - last.y) / camera.zoom;
            const offset = offsets[group.i] ??= { x: 0, y: 0 };
            offset.x += dx / pitch;
            offset.y += dy / pitch;
            group.x += dx;
            group.y += dy;
            labels = undefined;
        }
        else {
            camera.auto = false;
            camera.x += e.x - last.x;
            camera.y += e.y - last.y;
        }
        pointers.set(e.pointerId, e);
    };
    function release(e) {
        if (dragging !== undefined && !origin)
            save();
        dragging = undefined;
        origin = null;
        pointers.delete(e.pointerId);
        canvas.style.cursor = cursor(e);
    }
    canvas.onpointerup = e => {
        if (origin && !arranging) {
            const g = hit(e);
            if (g)
                tap(g.i, world(e));
            else
                dismiss();
        }
        release(e);
    };
    canvas.onpointercancel = release;
    canvas.onkeydown = e => {
        if (e.key.startsWith('Arrow')) {
            camera.auto = false;
            camera.x += (Number(e.key === 'ArrowLeft') - Number(e.key === 'ArrowRight')) * 40;
            camera.y += (Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')) * 40;
        }
    };
    document.addEventListener('keydown', e => {
        if (arranging || !clickIncome.checked || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey || e.repeat)
            return;
        if (e.target instanceof Element && e.target.closest('dialog'))
            return;
        const g = groups.find(g => g.i === Number(e.key) - 1);
        if (g)
            tap(g.i, g);
    });
}
export function popup(amount, i, p) {
    const g = groups.find(g => g.i === i);
    if (!g)
        return;
    if (!p) {
        const old = effects.findIndex(effect => effect.group === i);
        if (old >= 0)
            effects.splice(old, 1);
    }
    effects.push({ amount, group: p ? undefined : i, start: performance.now(), x: p?.x ?? g.x, y: p?.y ?? g.y - g.h / 2 });
}
const outlines = tiers.map((_, i) => {
    const path = new Path2D();
    if (i === 0)
        path.arc(0, 0, 1, 0, Math.PI * 2);
    else if (i === 1) {
        path.moveTo(0, -1);
        path.lineTo(1, 1);
        path.lineTo(-1, 1);
        path.closePath();
    }
    else if (i === 2)
        path.roundRect(-1, -1, 2, 2, corner);
    else {
        for (const { x, y } of silhouette(i).points)
            path.lineTo(x, y);
        path.closePath();
    }
    return path;
});
function shape(ctx, g, phase, movement, index) {
    const { i, paint: { base, mark } } = g;
    if (i === 2)
        ctx.scale(movement.width, 1);
    ctx.fillStyle = base;
    ctx.fill(outlines[i]);
    if (i >= 3)
        return;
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
}
// Small repeated tiles can share a single drawing per cluster.
const tile = document.createElement('canvas');
tile.width = tile.height = 64;
const tileCtx = tile.getContext('2d');
const shortMoney = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
function measureRates(money) {
    const z = camera.zoom, scale = z / camera.fit;
    const { size, offset } = rateStyle(scale);
    const font = size + 'px Mono, monospace';
    ctx.font = font;
    const rates = groups.map(g => {
        const amount = scale < .5 ? '$' + shortMoney.format(g.rate) : money(g.rate);
        const text = amount + '/s';
        return { text, group: g, x: g.x * z, y: (g.y + g.h / 2) * z + offset, w: ctx.measureText(text).width, h: size };
    });
    const shapes = groups.map(g => ({
        x: g.x * z, y: (g.y - g.rise / 2) * z, w: g.w * z, h: (g.h + g.rise) * z
    }));
    const obstacles = [...rates, ...shapes];
    const bars = rates.map(cycleBar);
    const barObstacles = [...obstacles, ...bars];
    const visible = rates.map((r, i) => {
        const opacity = rateOpacity(r, obstacles);
        // Let the bar fade first when space between rows gets tight.
        const bar = bars[i];
        const barOpacity = Math.min(opacity, rateOpacity(bar, barObstacles));
        return { ...r, opacity, bar, barOpacity };
    }).filter(r => r.opacity > 0);
    const bounds = visible.map(r => {
        if (!r.barOpacity)
            return r;
        const extra = r.bar.y + r.bar.h / 2 - (r.y + r.h / 2);
        return { x: r.x, y: r.y + extra / 2, w: Math.max(r.w, r.bar.w), h: r.h + extra };
    });
    const frames = shapes.map((shape, k) => {
        const label = visible.find(r => r.group === groups[k]);
        const top = shape.y - shape.h / 2 - 9;
        const bottom = label ? label.bar.y + label.bar.h / 2 + 9 : shape.y + shape.h / 2 + 9;
        const w = Math.max(32, shape.w, label?.w ?? 0, label?.bar.w ?? 0) + 18;
        return { i: groups[k].i, x: shape.x, y: (top + bottom) / 2, w, h: bottom - top };
    });
    return { font, rates: visible, bounds, frames };
}
export function draw(game, money, reduced) {
    const { x, y, zoom: z } = camera;
    const ox = center.x + x, oy = center.y + y;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    // Repeat the grid every doubling without overflowing at extreme zoom.
    const gridScale = Math.log2(z) + Math.log2(24);
    const spacing = 16 * 2 ** (gridScale - Math.floor(gridScale));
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
        // Once individual tiles are narrower than one pixel, drawing
        // them separately can erase a whole cluster through undersampling.
        if (rx < .5 && g.points.length >= 9) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(g.w * z / 2, g.h * z / 2);
            ctx.fillStyle = g.paint.base;
            ctx.fill(outlines[g.i]);
            ctx.restore();
            continue;
        }
        const repeat = rx < (g.i < 2 ? 2 : 10) && g.points.length >= 196;
        if (repeat) {
            tileCtx.clearRect(0, 0, 64, 64);
            tileCtx.save();
            tileCtx.setTransform(25, 0, 0, 25, 32, 32);
            shape(tileCtx, g, phase, movement, 0);
            tileCtx.restore();
            ctx.imageSmoothingQuality = 'medium';
        }
        g.points.forEach((p, k) => {
            const px = cx + p.x * z, py = cy + p.y * z;
            if (px < -rx || py < -ry || px > w + rx || py > h + ry)
                return;
            if (repeat) {
                const dx = rx * 32 / 25, dy = ry * 32 / 25;
                if (p.inverted) {
                    ctx.save();
                    ctx.scale(1, -1);
                }
                ctx.drawImage(tile, px - dx, (p.inverted ? -py : py) - dy, 2 * dx, 2 * dy);
                if (p.inverted)
                    ctx.restore();
            }
            else {
                ctx.save();
                ctx.translate(px, py);
                ctx.scale(rx, p.inverted ? -ry : ry);
                shape(ctx, g, phase, movement, k);
                ctx.restore();
            }
        });
    }
    labels ??= measureRates(money);
    if (arranging) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        for (const frame of labels.frames) {
            ctx.strokeStyle = frame.i === dragging ? ink : '#adadaa';
            ctx.beginPath();
            ctx.roundRect(ox + frame.x - frame.w / 2, oy + frame.y - frame.h / 2, frame.w, frame.h, 10);
            ctx.stroke();
        }
        ctx.restore();
    }
    ctx.save();
    ctx.font = labels.font;
    ctx.textBaseline = 'middle';
    for (const label of labels.rates) {
        ctx.globalAlpha = label.opacity;
        ctx.fillStyle = '#363636';
        ctx.fillText(label.text, ox + label.x, oy + label.y);
        const { bar, barOpacity, group } = label;
        if (!barOpacity)
            continue;
        const progress = game.elapsed[group.i] / group.period;
        const left = ox + bar.x - bar.w / 2, top = oy + bar.y - bar.h / 2;
        ctx.globalAlpha = barOpacity;
        ctx.fillStyle = '#e6e6e4';
        ctx.beginPath();
        ctx.roundRect(left, top, bar.w, bar.h, bar.h / 2);
        ctx.fill();
        ctx.fillStyle = group.paint.base;
        ctx.beginPath();
        ctx.roundRect(left, top, bar.w * progress, bar.h, bar.h / 2);
        ctx.fill();
    }
    const scale = z / camera.fit;
    const { size, gap, travel } = payoutStyle(scale);
    ctx.font = '650 ' + size + 'px Geist, sans-serif';
    ctx.strokeStyle = '#fcfcfb';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.fillStyle = ink;
    const placed = [];
    for (let j = effects.length - 1; j >= 0; j--) {
        const p = effects[j];
        const age = (time - p.start) / 850;
        if (age >= 1) {
            effects.splice(j, 1);
            continue;
        }
        if (reduced)
            continue;
        const text = scale < .5 ? '+$' + shortMoney.format(p.amount) : '+' + money(p.amount);
        const group = p.group === undefined ? null : groups.find(g => g.i === p.group);
        const top = (group ? group.y - group.h / 2 - group.rise : p.y) * z;
        const box = { x: (group?.x ?? p.x) * z, y: top - gap - size / 2, w: ctx.measureText(text).width, h: size };
        box.y = payoutY(box, travel, age, labels.bounds);
        if (rateOpacity(box, placed) === 0)
            continue;
        placed.push(box);
        ctx.globalAlpha = Math.min(1, (1 - age) * 2.5);
        ctx.strokeText(text, ox + box.x, oy + box.y);
        ctx.fillText(text, ox + box.x, oy + box.y);
    }
    ctx.restore();
}
