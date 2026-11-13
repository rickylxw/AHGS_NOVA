/* ============ AHGS NOVA · 图表坐标计算 ============ */

export function niceTicks(min, max, count = 4) {
    if (!isFinite(min) || !isFinite(max)) {
        min = 0;
        max = 1;
    }
    const eps = Math.max(1e-12, Math.max(Math.abs(min), Math.abs(max)) * 1e-9);
    if (max - min <= eps) {
        const mid = (min + max) / 2;
        const d = Math.abs(mid) * 0.05 || 0.5;
        min = mid - d;
        max = mid + d;
    }
    const span = max - min;
    const step0 = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const norm = step0 / mag;
    const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const ticks = [];
    const limit = hi + step * 0.5;
    for (let v = lo; v <= limit; v += step) {
        const clean = Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12));
        ticks.push(clean);
        if (!(v + step > v) || ticks.length > 64) break;
    }
    return { ticks, lo, hi };
}

export function fmtTick(v) {
    const a = Math.abs(v);
    if (a >= 1e8) return (v / 1e8).toFixed(1) + "亿";
    if (a >= 1e4) return (v / 1e4).toFixed(1) + "万";
    if (a >= 1000) return (v / 1000).toFixed(1) + "k";
    if (a > 0 && a < 0.01) return v.toExponential(1);
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(a < 1 ? 3 : a < 10 ? 2 : 1);
}
