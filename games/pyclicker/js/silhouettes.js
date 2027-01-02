function polar(angle, r = 1) {
    return { x: r * Math.sin(angle), y: -r * Math.cos(angle) };
}
function radial(sides, inner = 1) {
    return Array.from({ length: sides }, (_, j) => polar(j * 2 * Math.PI / sides, j % 2 ? inner : 1));
}
function heart() {
    const right = [];
    function curve(a, b, c, d) {
        for (let k = 0; k < 16; k++) {
            const t = k / 16, u = 1 - t;
            const at = (axis) => u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
            right.push({ x: at('x'), y: at('y') });
        }
    }
    curve({ x: 0, y: -.58 }, { x: .37, y: -1.28 }, { x: 1, y: -.97 }, { x: 1, y: -.39 });
    curve({ x: 1, y: -.39 }, { x: 1, y: .1 }, { x: .47, y: .55 }, { x: 0, y: .97 });
    return [...right, { x: 0, y: .97 }, ...right.slice(1).reverse().map(p => ({ x: -p.x, y: p.y }))];
}
function crescent() {
    // Intersect the two arcs at the horns.
    const offset = .72, cut = .95;
    const x = (1 + offset ** 2 - cut ** 2) / (2 * offset);
    const arc = (cx, r, angle) => Array.from({ length: 48 }, (_, k) => {
        const a = angle * (1 - k / 24);
        return { x: cx - r * Math.cos(a), y: r * Math.sin(a) };
    });
    return [...arc(0, 1, Math.acos(-x)), ...arc(offset, cut, -Math.acos((offset - x) / cut))];
}
function normalize(path) {
    const xs = path.map(p => p.x), ys = path.map(p => p.y);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.max(...xs) - left, h = Math.max(...ys) - top;
    let area = 0;
    const points = path.map((p, j) => {
        const q = path[(j + 1) % path.length];
        area += p.x * q.y - p.y * q.x;
        return { x: 2 * (p.x - left) / w - 1, y: 2 * (p.y - top) / h - 1 };
    });
    return { points, aspect: h / w, area: Math.abs(area) * 2 / (w * w) };
}
const starInner = .46;
const extra = [
    radial(6), [{ x: 0, y: -1 }, { x: .78, y: 0 }, { x: 0, y: 1 }, { x: -.78, y: 0 }],
    heart(), radial(10, starInner), crescent(), radial(16, .62)
].map(normalize);
export function silhouette(i) { return extra[i - 3]; }
export function iconClip(i) {
    const coordinates = silhouette(i).points.map(p => ((p.x + 1) * 50).toFixed(2) + '% ' + ((p.y + 1) * 50).toFixed(2) + '%');
    return 'polygon(' + coordinates.join(',') + ')';
}
// A horizontal slice may have several runs, e.g. the lobes of the heart.
function slice(points, y) {
    const xs = [];
    for (let j = 0; j < points.length; j++) {
        const a = points[j], b = points[(j + 1) % points.length];
        if ((a.y > y) !== (b.y > y))
            xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
    }
    xs.sort((a, b) => a - b);
    const runs = [];
    for (let j = 0; j < xs.length; j += 2)
        runs.push({ x: (xs[j] + xs[j + 1]) / 2, length: xs[j + 1] - xs[j] });
    return runs;
}
function diamond(n) {
    // A rotated square grid closes all four edges on every milestone.
    const side = Math.ceil(Math.sqrt(n));
    return Array.from({ length: n }, (_, k) => {
        const row = Math.floor(k / side), col = k % side;
        return { x: (col - row) * 1.24, y: (col + row) * 1.24 };
    });
}
function smallStar(n) {
    const ring = (k, r, offset = 0) => Array.from({ length: k }, (_, j) => polar((j + offset) * 2 * Math.PI / k, r));
    if (n <= 5)
        return ring(n, n === 1 ? 0 : Math.max(1.2, 1.08 / Math.sin(Math.PI / n)));
    const core = n - 5;
    const radius = core === 1 ? 0 : Math.max(1.2, 1.08 / Math.sin(Math.PI / core));
    return [...ring(core, radius, core === 4 ? .5 : 0), ...ring(5, Math.max(2.85, radius + 2.17))];
}
// Each additional hexagon ring has six more tiles than the last.
// A star adds five triangular points to a downward-facing pentagon.
const triangular = (n) => n * (n + 1) / 2;
export const hexagonTargets = [2, 3, 4, 5, 7, 11, 14, 16, 18].map(k => 1 + 6 * triangular(k));
export const starTargets = [1, 2, 3, 4, 6, 8, 10, 12, 14].map(k => 1 + 10 * triangular(k));
const starStep = 2.35;
function polygonRings(n, sides) {
    // A star has a downward-facing pentagonal core. Hexagons point up.
    const offset = sides === 5 ? .5 : 0;
    const step = sides === 5 ? starStep : 2.48;
    const aspect = sides === 5 ? 1 : silhouette(3).aspect;
    const points = [{ x: 0, y: 0 }];
    for (let ring = 1; points.length < n; ring++) {
        const count = Math.min(n - points.length, ring * sides);
        const vertex = (j) => polar((j + offset) * 2 * Math.PI / sides, ring * step);
        // Spread a partial ring evenly around the perimeter.
        for (let k = 0; k < count; k++) {
            const t = k * sides / count;
            const a = vertex(Math.floor(t)), b = vertex(Math.floor(t) + 1);
            points.push({ x: a.x + (b.x - a.x) * (t % 1), y: (a.y + (b.y - a.y) * (t % 1)) / aspect });
        }
    }
    return points;
}
// The sun combines a full circular core with eight equal triangular rays.
// Each pair specifies the disk diameter in tiles and the ray depth.
const suns = [[3, 1], [5, 1], [7, 2], [9, 3], [11, 4], [17, 5], [21, 6], [23, 8], [27, 9]].map(([side, depth]) => {
    const perRay = triangular(depth);
    return { count: side * side + 8 * perRay, perRay };
});
export const sunTargets = suns.map(s => s.count);
function sunRaySize(n) {
    let previous = suns[0];
    for (const next of suns.slice(1)) {
        if (n <= next.count) {
            const fraction = (n - previous.count) / (next.count - previous.count);
            return Math.round(previous.perRay + fraction * (next.perRay - previous.perRay));
        }
        previous = next;
    }
    return previous.perRay;
}
function rays(points, sides, total, depth, base, pitch, height) {
    for (let j = 0; j < sides; j++) {
        const axis = polar(j * 2 * Math.PI / sides);
        let left = Math.round((j + 1) * total / sides) - Math.round(j * total / sides);
        for (let level = depth; level > 0; level--) {
            const count = Math.min(left - level + 1, Math.round(2 * left / (level + 1)));
            left -= count;
            const distance = base + height * (depth - level + 1);
            for (let k = 0; k < count; k++) {
                const offset = (k - (count - 1) / 2) * pitch;
                points.push({ x: axis.x * distance - axis.y * offset, y: axis.y * distance + axis.x * offset });
            }
        }
    }
    return points;
}
export function sunPositions(n, disk) {
    if (n < 9)
        return disk(n);
    const perRay = sunRaySize(n);
    const points = disk(n - 8 * perRay);
    const radius = Math.max(...points.map(p => Math.hypot(p.x, p.y)));
    const depth = Math.round((Math.sqrt(1 + 8 * perRay) - 1) / 2);
    return rays(points, 8, 8 * perRay, depth, Math.max(.9, radius), 2.12, 2.15);
}
function star(n) {
    if (n < 11)
        return smallStar(n);
    // The inner pentagon occupies this fraction of the star's area.
    // Round to whole rings so every arm starts on a complete edge.
    const angle = Math.PI / 5;
    const coreShare = starInner * Math.cos(angle);
    // Size the core for the fullest arm so a partially filled set of
    // five cannot push adjacent arms into each other at the corners.
    const sector = Math.ceil((n - 1) / 5);
    const idealRings = (Math.sqrt(1 + 8 * sector * coreShare) - 1) / 2;
    const rings = Math.round(idealRings);
    const points = polygonRings(1 + 5 * triangular(rings), 5);
    const remaining = n - points.length;
    // Continue the pentagon's spacing in both directions. Derive the
    // tip distance before rounding so adding a ring never shortens it.
    const pitch = 2 * starStep * Math.sin(angle);
    const height = starStep * Math.cos(angle);
    const depth = Math.min(Math.floor(remaining / 5), Math.round(idealRings / coreShare) - rings);
    return rays(points, 5, remaining, depth, rings * height, pitch, height);
}
// For curved outlines, a completed profile has a whole number of icons
// in each horizontal slice, including each separate lobe of the heart.
function profiles(i, heights) {
    const { aspect, points } = silhouette(i);
    return heights.map(rows => {
        const scale = (rows - .82) / (2 * (i === 7 ? 1 : aspect));
        let count = 0;
        for (let j = 0; j < rows; j++) {
            for (const run of slice(points, (2 * j - rows + 1) / (rows - .82))) {
                count += Math.max(1, Math.round(run.length * scale));
            }
        }
        return { rows, scale, count };
    });
}
const hearts = profiles(5, [5, 7, 9, 13, 18, 25, 30, 34, 40]);
const crescents = profiles(7, [6, 8, 11, 15, 21, 29, 34, 39, 45]);
export const heartTargets = hearts.map(p => p.count);
export const crescentTargets = crescents.map(p => p.count);
export function silhouettePositions(i, n) {
    if (i === 3)
        return polygonRings(n, 6);
    if (i === 4)
        return diamond(n);
    if (i === 6)
        return star(n);
    if (n === 1)
        return [{ x: 0, y: 0 }];
    const { aspect, area, points } = silhouette(i);
    const moon = i === 7;
    // Estimate the number of rows from the area, then apportion the exact
    // purchase count between the runs. A mirrored pair is allocated together.
    const profile = (moon ? crescents : hearts).find(p => p.count === n);
    const scale = profile?.scale ?? Math.sqrt(n / area) * (moon ? Math.sqrt(aspect) : 1);
    let rows = profile?.rows ?? Math.min(n, Math.round(2 * (moon ? 1 : aspect) * scale));
    if (!profile && moon && rows % 2 !== n % 2)
        rows++;
    const runs = [];
    for (let j = 0; j < rows; j++) {
        const row = j - (rows - 1) / 2;
        if (moon && row > 0)
            continue;
        const y = 2 * row / (rows - .82);
        for (const run of slice(points, y)) {
            if (!moon && run.x < -1e-6)
                continue;
            const pair = moon ? row !== 0 : run.x > 1e-6;
            const target = run.length * scale;
            runs.push({ row, x: run.x, target, pair, count: profile ? Math.max(1, Math.round(target)) : 0 });
        }
    }
    let left = profile ? 0 : n;
    while (left > 0) {
        let best, score = -Infinity;
        for (const run of runs) {
            if (left === 1 && run.pair)
                continue;
            // Fill empty runs first so the outer tips survive rounding.
            const priority = run.target - run.count + (run.count === 0 ? n : 0);
            if (priority > score) {
                best = run;
                score = priority;
            }
        }
        if (!best)
            break;
        best.count++;
        left -= best.pair ? 2 : 1;
    }
    const result = [];
    const pitch = moon ? 2.12 : 2.4;
    for (const { row, x, count, pair } of runs) {
        const mid = pair && !moon ? Math.max(x * scale, count / 2) : x * scale;
        for (let j = 0; j < count; j++) {
            const px = (mid + j - (count - 1) / 2) * pitch, py = moon ? row * 2.16 : row * pitch / aspect;
            result.push({ x: px, y: py });
            if (pair)
                result.push(moon ? { x: px, y: -py } : { x: -px, y: py });
        }
    }
    return result;
}
