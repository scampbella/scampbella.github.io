import { silhouette, silhouettePositions, sunPositions } from "./silhouettes.js";
export const corner = 0.15; // fraction of a square's half-width
export const defaultExponent = 0.5;
// Store drags in cell units so an upgrade can grow the whole layout
// without changing the relative arrangement or the order of the slots.
export function boardGrid(items, width, height, maxZoom, offsets) {
    const columns = 1 + Math.max(...items.map(g => g.i % 3));
    const rows = 1 + Math.max(...items.map(g => Math.floor(g.i / 3)));
    const side = Math.max(...items.map(g => Math.max(g.w, g.h + 2 * g.rise)));
    const gap = Math.min(80, width / (2 * columns), height / (2 * rows));
    const cell = Math.min((width + gap) / columns, (height + gap) / rows) - gap;
    const zoom = Math.min(maxZoom, cell / side);
    const pitch = side + gap / zoom;
    const positions = items.map(({ i }) => ({
        x: (i % 3 - (columns - 1) / 2 + (offsets[i]?.x ?? 0)) * pitch,
        y: (Math.floor(i / 3) - (rows - 1) / 2 + (offsets[i]?.y ?? 0)) * pitch
    }));
    return { positions, pitch, zoom };
}
// Screen-space measurements keep the labels legible on both a fresh
// board and a fully upgraded one, despite very different world scales.
export function rateStyle(scale) {
    const size = Math.min(22, Math.max(11, 14 * scale ** .36));
    const gap = Math.min(24, Math.max(4, 14 * scale ** .85));
    return { size, offset: gap + size / 2 };
}
export function cycleBar(rate) {
    const h = Math.round(rate.h * .28);
    const w = Math.round(rate.h * 4.5);
    const gap = Math.max(4, rate.h * .35);
    return { x: rate.x, y: rate.y + rate.h / 2 + gap + h / 2, w, h };
}
export function payoutStyle(scale) {
    const size = Math.min(22, Math.max(13, 17 * scale ** .36));
    const gap = Math.min(9, Math.max(2, 9 * scale));
    const travel = Math.min(24, Math.max(6, 24 * scale));
    return { size, gap, travel };
}
// Shorten the upward motion when the previous row's rate is close.
// With very little room, let the outlined payout sit over its own tiles.
export function payoutY(box, travel, age, rates) {
    let end = box.y - travel, bottom = Infinity;
    for (const r of rates) {
        if (Math.abs(r.x - box.x) >= (r.w + box.w) / 2 + 2)
            continue;
        const clearance = (r.h + box.h) / 2 + 2;
        if (r.y < box.y + box.h / 2)
            end = Math.max(end, r.y + clearance);
        else
            bottom = Math.min(bottom, r.y - clearance);
    }
    if (end > bottom)
        return (end + bottom) / 2;
    const start = Math.min(bottom, Math.max(box.y, end + 4));
    return start + (end - start) * age;
}
// Fade only the labels that are about to run into other text or artwork.
// Use static cluster bounds so a moving triangle cannot flicker a label.
export function rateOpacity(label, obstacles) {
    let opacity = 1;
    for (const other of obstacles) {
        if (other === label)
            continue;
        const dx = Math.abs(label.x - other.x) - (label.w + other.w) / 2;
        const dy = Math.abs(label.y - other.y) - (label.h + other.h) / 2;
        opacity = Math.min(opacity, Math.max(dx / 8, dy / 4));
    }
    return Math.max(0, opacity);
}
// Area at unit half-width. Equal $/s should occupy equal silhouette area
// even though a triangle fills less of its bounding box than a square.
const unitArea = [
    Math.PI,
    Math.sqrt(3),
    4 - (4 - Math.PI) * corner ** 2
];
export function clusterGeometry(i, count, perShape, exponent = defaultExponent) {
    // At 0.5 the areas add up to a constant times total production.
    // Count only affects placement. A new row never shrinks an icon.
    const base = 20 * Math.sqrt(Math.PI / (unitArea[i] ?? silhouette(i).area));
    const radius = base * perShape ** exponent;
    const aspect = i === 1 ? Math.sqrt(3) / 2 : silhouette(i)?.aspect ?? 1;
    const half = { x: radius, y: radius * aspect };
    const points = positions(i, count);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const p of points) {
        p.x *= half.x;
        p.y *= half.y;
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
    }
    for (const p of points) {
        p.x -= (left + right) / 2;
        p.y -= (top + bottom) / 2;
    }
    return { w: right - left + 2 * half.x, h: bottom - top + 2 * half.y, points, half };
}
// One complete motion per production cycle, including after speed upgrades.
export function motion(phase) {
    const flip = Math.max(0, (phase - .9) * 10);
    const lift = (1 + Math.cos(phase * Math.PI * 2)) / 2;
    return {
        rotation: phase * Math.PI * 2,
        lift,
        // The tile transform mirrors this short stroke for inverted triangles.
        arrowY: .47 - .43 * lift,
        width: Math.max(.06, Math.abs(Math.cos(Math.PI * flip)))
    };
}
export function positions(i, n) {
    if (i === 8)
        return sunPositions(n, count => positions(0, count));
    if (i >= 3)
        return silhouettePositions(i, n);
    const points = [];
    if (i === 0) {
        // Wrap successive square perimeters into rings. At a milestone
        // each ring holds s² - (s-2)² circles, a multiple of four.
        // Between milestones share spare space across all the rings.
        const side = Math.ceil(Math.sqrt(n));
        let radius = 0;
        for (let s = side % 2 ? 1 : 2; s <= side; s += 2) {
            const throughRing = s <= 2 ? Math.min(n, s * s) : Math.round(n * s * s / (side * side));
            const count = throughRing - points.length;
            // Keep centers at least 2.1 radii apart across rings and
            // 2.16 along a ring (chord length = 2r sin(π/count)).
            if (count > 1)
                radius = Math.max(points.length ? radius + 2.1 : 0, 1.08 / Math.sin(Math.PI / count));
            for (let k = 0; k < count; k++) {
                const angle = (k + .5) * 2 * Math.PI / count - Math.PI / 2;
                points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
            }
        }
    }
    else if (i === 1) {
        // Nest downward triangles in the gaps to keep the cluster density
        // comparable to circles and squares. A complete row holds 2*row-1.
        const rows = Math.ceil(Math.sqrt(n));
        // Keep a triangular outline when starting a row. Fill the widest
        // gaps first, one inverted icon per row on each pass.
        const fills = Array(rows).fill(0);
        // Two and five icons are one short of a full set of upright rows.
        const uprightCount = rows * (rows + 1) / 2;
        const firstRow = n < uprightCount ? 1 : 0;
        let extra = n - uprightCount + firstRow;
        for (let pass = 1; extra > 0; pass++) {
            for (let row = rows - 1; row >= pass && extra > 0; row--) {
                fills[row]++;
                extra--;
            }
        }
        const step = 2.16;
        for (let row = firstRow; row < rows; row++) {
            const upright = row + 1;
            const inverted = fills[row];
            for (let col = 0; col < upright; col++) {
                points.push({ x: (col - (upright - 1) / 2) * step, y: row * step });
            }
            for (let k = 0; k < inverted; k++) {
                const gap = Math.floor((k + .5) * (upright - 1) / inverted);
                points.push({ x: (gap - (upright - 2) / 2) * step, y: row * step, inverted: true });
            }
        }
    }
    else {
        const side = Math.ceil(Math.sqrt(n));
        for (let k = 0; k < n; k++) {
            points.push({ x: (k % side) * 2.85, y: Math.floor(k / side) * 2.85 });
        }
    }
    return points;
}
