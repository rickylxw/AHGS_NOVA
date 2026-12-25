/* ============ 成绩图导出 · 水墨主题（山水画卷打底、墨韵遮罩、六朝松与新版东南大学校标） ============ */

/** 墨分五色与丹青配色（宣纸亮底，兼顾山水意境与文字可读性） */
export const INK_PALETTE = {
    text: "#1c1814",       // 焦墨 / 浓墨：主文字
    dim: "#484138",        // 重墨：次要文字
    faint: "#7d7365",      // 淡墨：辅助与未参加
    accent: "#244c5b",     // 黛蓝 / 石青
    accent2: "#3f6573",    // 花青
    pineGreen: "#143f32",  // 东南大学校标松绿墨
    seal: "#b43424",       // 朱砂印泥
    good: "#1f614d",       // 松绿
    bad: "#9c2b22",        // 绛红
    gold: "#8a5e1c",       // 泥金 / 赭石（第 1 名）
    silver: "#4b5258",     // 青灰墨（第 2 名）
    bronze: "#81492a",     // 熟褐（第 3 名）
    border: "rgba(38,32,25,.20)",
    borderSoft: "rgba(38,32,25,.10)",
    rowLine: "rgba(38,32,25,.085)",
    card: "#f5efe1",       // 温润古宣
    card2: "#eae0cc",      // 熟宣
    bgTop: "#e6dcc8",      // 画卷外底（淡古宣）
    bgBottom: "#d1c5ad",   // 画卷外底（沉香宣）
};

export const INK_FW_THEME = {
    custom: ["#1d5744", "rgba(29,87,68,.09)"],
    ahg: ["#2b4f61", "rgba(43,79,97,.09)"],
};

export const INK_PILL_BG = {
    1: "rgba(180,52,36,.12)",
    2: "rgba(75,82,88,.11)",
    3: "rgba(129,73,42,.12)",
    def: "rgba(36,76,91,.10)",
};

/** 固定种子的伪随机（保证导出构图稳定自然） */
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function roundPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
}

/** 异步加载 SVG/图片素材，失败时返回 null（不阻断导出） */
export function loadInkAsset(url, timeoutMs = 2000) {
    if (!url) return Promise.resolve(null);
    return new Promise(resolve => {
        const im = new Image();
        if (/^https?:\/\//i.test(url)) im.crossOrigin = "anonymous";
        const timer = setTimeout(() => resolve(null), timeoutMs);
        im.onload = () => { clearTimeout(timer); resolve(im); };
        im.onerror = () => { clearTimeout(timer); resolve(null); };
        im.src = url;
    });
}

/** 泼墨晕染 + 零星飞点 */
function drawInkSplash(ctx, cx, cy, rx, ry, rgb, alpha, seed, lobes = 7, dots = 10, angle = 0) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    for (let i = 0; i < lobes; i++) {
        const ox = (rand() - 0.5) * rx * 0.72;
        const oy = (rand() - 0.5) * ry * 0.66;
        const lrx = rx * (0.44 + rand() * 0.55);
        const lry = ry * (0.40 + rand() * 0.52);
        const la = alpha * (0.42 + rand() * 0.58);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(1, lry / lrx);
        const g = ctx.createRadialGradient(0, 0, lrx * 0.06, 0, 0, lrx);
        g.addColorStop(0, `rgba(${rgb},${(la * 0.94).toFixed(4)})`);
        g.addColorStop(0.52, `rgba(${rgb},${(la * 0.44).toFixed(4)})`);
        g.addColorStop(0.84, `rgba(${rgb},${(la * 0.30).toFixed(4)})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, lrx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    for (let i = 0; i < dots; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 0.58 + rand() * 0.74;
        const dx = Math.cos(a) * rx * dist;
        const dy = Math.sin(a) * ry * dist;
        const r = 0.9 + Math.pow(rand(), 2) * 4.4;
        const da = alpha * (0.4 + rand() * 0.7);
        ctx.fillStyle = `rgba(${rgb},${Math.min(0.55, da).toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 墨韵行底遮罩（两头化入宣纸，中间柔和托字） */
export function drawInkRowWash(ctx, x, y, w, h, r, tint = "42,36,28", alpha = 0.045) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, `rgba(${tint},${(alpha * 0.25).toFixed(4)})`);
    g.addColorStop(0.06, `rgba(${tint},${alpha.toFixed(4)})`);
    g.addColorStop(0.42, `rgba(${tint},${(alpha * 0.68).toFixed(4)})`);
    g.addColorStop(0.85, `rgba(${tint},${(alpha * 0.20).toFixed(4)})`);
    g.addColorStop(1, `rgba(${tint},0)`);
    roundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = g;
    ctx.fill();
}

/** 墨韵徽章遮罩（中心稍润、边缘微收，告别生硬纯色胶囊） */
export function drawInkBadgeWash(ctx, x, y, w, h, r, tintRgb, alpha = 0.13, strokeAlpha = 0.28) {
    const g = ctx.createRadialGradient(x + w * 0.46, y + h * 0.48, 1, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.75);
    g.addColorStop(0, `rgba(${tintRgb},${(alpha * 1.15).toFixed(4)})`);
    g.addColorStop(0.7, `rgba(${tintRgb},${(alpha * 0.78).toFixed(4)})`);
    g.addColorStop(1, `rgba(${tintRgb},${(alpha * 0.36).toFixed(4)})`);
    roundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = g;
    ctx.fill();

    if (strokeAlpha > 0) {
        const sg = ctx.createLinearGradient(x, y, x + w, y + h);
        sg.addColorStop(0, `rgba(${tintRgb},${(strokeAlpha * 1.1).toFixed(4)})`);
        sg.addColorStop(0.55, `rgba(${tintRgb},${(strokeAlpha * 0.55).toFixed(4)})`);
        sg.addColorStop(1, `rgba(${tintRgb},${strokeAlpha.toFixed(4)})`);
        roundPath(ctx, x, y, w, h, r);
        ctx.strokeStyle = sg;
        ctx.lineWidth = 0.9;
        ctx.stroke();
    }
}

/** 飞白干笔扫墨 */
function drawDryBrushSweep(ctx, x1, y1, cx, cy, x2, y2, baseWidth, rgb, alpha, seed) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.lineCap = "round";
    const strands = 9;
    for (let s = 0; s < strands; s++) {
        const off = (s / (strands - 1) - 0.5) * baseWidth * 0.92;
        const endFade = 0.56 + rand() * 0.44;
        const segs = 22;
        const sw = (baseWidth / strands) * (0.9 + rand() * 0.9);
        const sa = alpha * (0.34 + rand() * 0.66);
        ctx.strokeStyle = `rgba(${rgb},${sa.toFixed(4)})`;
        ctx.lineWidth = sw;
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
            const t = (i / segs) * endFade;
            const u = 1 - t;
            const px = u * u * x1 + 2 * u * t * cx + t * t * x2;
            const py = u * u * y1 + 2 * u * t * cy + t * t * y2;
            const spread = 1 + t * 0.45;
            const jitter = (rand() - 0.5) * 0.65;
            if (i === 0) ctx.moveTo(px, py + off * spread + jitter);
            else ctx.lineTo(px, py + off * spread + jitter);
        }
        ctx.stroke();
    }
    ctx.restore();
}

/** 宣纸纤维肌理 */
function drawPaperTexture(ctx, x, y, w, h, seed, fiberCount, alphaScale = 1) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.lineCap = "round";
    for (let i = 0; i < fiberCount; i++) {
        const fx = x + rand() * w;
        const fy = y + rand() * h;
        const len = 5 + rand() * 22;
        const ang = (rand() - 0.5) * Math.PI * 0.7 + (rand() < 0.28 ? Math.PI * 0.5 : 0);
        const mx = fx + Math.cos(ang + 0.2) * len * 0.5;
        const my = fy + Math.sin(ang + 0.2) * len * 0.5;
        const ex = fx + Math.cos(ang) * len;
        const ey = fy + Math.sin(ang) * len;
        const isDark = rand() > 0.34;
        ctx.strokeStyle = isDark
            ? `rgba(104,88,66,${(0.024 + rand() * 0.035) * alphaScale})`
            : `rgba(255,252,244,${(0.10 + rand() * 0.10) * alphaScale})`;
        ctx.lineWidth = 0.5 + rand() * 0.75;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
    }
    const speckCount = Math.round(fiberCount * 0.42);
    for (let i = 0; i < speckCount; i++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        const r = 0.4 + rand() * 1.15;
        ctx.fillStyle = `rgba(88,72,54,${(0.028 + rand() * 0.036) * alphaScale})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 极淡画册折痕 */
function drawPaperFold(ctx, cardX, cardY, cardW, cardH) {
    const midX = cardX + cardW * 0.5;
    const g = ctx.createLinearGradient(midX - 14, 0, midX + 14, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.47, "rgba(88,72,52,.018)");
    g.addColorStop(0.51, "rgba(255,252,244,.075)");
    g.addColorStop(0.56, "rgba(88,72,52,.01)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(midX - 14, cardY, 28, cardH);
}

/** 连绵写意山水层 */
function drawPaintedMountain(ctx, w, h, baseY, amp, freq, phase, colorRgb, topAlpha, fadeDepth, crestAlpha = 0, biasFn = null) {
    const step = 10;
    const pts = [];
    for (let px = -step; px <= w + step * 2; px += step) {
        const t = Math.max(0, Math.min(1, px / w));
        const h1 = Math.sin(t * Math.PI * freq + phase);
        const h2 = Math.sin(t * Math.PI * freq * 2.13 + phase * 1.65 + 0.7);
        const h3 = Math.sin(t * Math.PI * freq * 4.4 + phase * 0.55 + 1.2);
        const ridge = Math.pow(Math.max(0, h1 * 0.5 + 0.5), 1.38) * 0.62 +
            (h2 * 0.5 + 0.5) * 0.26 +
            (h3 * 0.5 + 0.5) * 0.12;
        const env = biasFn ? biasFn(t) : (0.52 + 0.48 * Math.sin(t * Math.PI));
        pts.push([px, baseY - ridge * amp * env]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-step, h);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(w + step * 2, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(h, baseY + fadeDepth));
    grad.addColorStop(0, `rgba(${colorRgb},${topAlpha})`);
    grad.addColorStop(0.48, `rgba(${colorRgb},${(topAlpha * 0.5).toFixed(4)})`);
    grad.addColorStop(0.84, `rgba(${colorRgb},${(topAlpha * 0.14).toFixed(4)})`);
    grad.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = grad;
    ctx.fill();
    if (crestAlpha > 0) {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.strokeStyle = `rgba(${colorRgb},${crestAlpha})`;
        ctx.lineWidth = 1.25;
        ctx.lineJoin = "round";
        ctx.stroke();
    }
    ctx.restore();
}

/** 云岚雾带 */
function drawMistBand(ctx, w, y, height, colorRgb = "245,239,225", alpha = 0.5) {
    const g = ctx.createLinearGradient(0, y - height * 0.5, 0, y + height * 0.5);
    g.addColorStop(0, `rgba(${colorRgb},0)`);
    g.addColorStop(0.44, `rgba(${colorRgb},${alpha})`);
    g.addColorStop(0.64, `rgba(${colorRgb},${(alpha * 0.72).toFixed(4)})`);
    g.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y - height * 0.5, w, height);
}

/** 远天轻鸿飞雁（两三笔极简墨痕） */
function drawDistantBirds(ctx, x, y, count = 3) {
    ctx.save();
    ctx.strokeStyle = "rgba(42,38,32,.36)";
    ctx.lineCap = "round";
    const offsets = [[0, 0, 8], [18, -9, 6.5], [34, 4, 5.5], [-16, 8, 5]];
    for (let i = 0; i < Math.min(count, offsets.length); i++) {
        const [ox, oy, s] = offsets[i];
        ctx.lineWidth = 1.15 - i * 0.12;
        ctx.beginPath();
        ctx.moveTo(x + ox - s, y + oy + s * 0.25);
        ctx.quadraticCurveTo(x + ox - s * 0.35, y + oy - s * 0.45, x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + s * 0.35, y + oy - s * 0.45, x + ox + s, y + oy + s * 0.25);
        ctx.stroke();
    }
    ctx.restore();
}

/** 远江一叶轻舟（淡墨写意，点出山水灵气） */
function drawTinyBoat(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(42,40,36,.32)";
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(0, 5.5, 17, -1);
    ctx.quadraticCurveTo(4, 2, -16, 0);
    ctx.fill();
    // 舟篷与渔翁淡影
    ctx.beginPath();
    ctx.arc(-2, -1.5, 3.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "rgba(42,40,36,.28)";
    ctx.beginPath();
    ctx.arc(6, -3.8, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(42,40,36,.22)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-22, 4.5);
    ctx.quadraticCurveTo(0, 5.2, 22, 4);
    ctx.stroke();
    ctx.restore();
}

/** 一片毛笔水墨竹叶 */
function drawBambooLeaf(ctx, x, y, angle, len, width, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.28, -width, len, width * 0.12);
    ctx.quadraticCurveTo(len * 0.34, width * 0.78, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
}

/** 左侧坡石墨竹 */
function drawLeftRockAndBamboo(ctx, cardX, cardY, cardW, cardH) {
    ctx.save();
    ctx.translate(cardX, cardY);

    drawInkSplash(ctx, 26, cardH - 36, 92, 70, "46,54,52", 0.16, 809, 7, 8, 0.22);

    ctx.lineCap = "round";
    const stalks = [
        { pts: [[18, cardH + 6], [29, cardH - 68], [44, cardH - 142], [62, cardH - 208]], a: 0.26, w: 2.9 },
        { pts: [[-2, cardH + 4], [11, cardH - 54], [24, cardH - 118], [35, cardH - 168]], a: 0.16, w: 2.0 },
    ];
    for (const s of stalks) {
        for (let i = 0; i < s.pts.length - 1; i++) {
            const [x1, y1] = s.pts[i];
            const [x2, y2] = s.pts[i + 1];
            ctx.strokeStyle = `rgba(28,42,36,${Math.max(0.08, s.a - i * 0.032)})`;
            ctx.lineWidth = Math.max(1.0, s.w - i * 0.45);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(22,34,28,${Math.max(0.09, s.a + 0.04 - i * 0.03)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x2 - 3.5, y2 - 0.8);
            ctx.lineTo(x2 + 3.5, y2 + 0.8);
            ctx.stroke();
        }
    }

    const leaves = [
        [29, cardH - 68, -0.52, 44, 4.6, "rgba(24,42,34,.24)"],
        [29, cardH - 68, -0.16, 38, 3.9, "rgba(34,54,44,.18)"],
        [29, cardH - 68, -1.04, 32, 3.5, "rgba(24,42,34,.15)"],
        [44, cardH - 142, -0.34, 48, 4.7, "rgba(24,42,34,.20)"],
        [44, cardH - 142, -0.82, 36, 3.9, "rgba(34,54,44,.15)"],
        [44, cardH - 142, 0.12, 30, 3.3, "rgba(24,42,34,.12)"],
        [24, cardH - 118, -0.68, 38, 3.9, "rgba(42,58,52,.14)"],
        [24, cardH - 118, -0.22, 30, 3.2, "rgba(42,58,52,.11)"],
        [62, cardH - 208, -0.45, 36, 3.7, "rgba(30,46,38,.14)"],
        [62, cardH - 208, -0.95, 28, 3.0, "rgba(30,46,38,.10)"],
    ];
    for (const l of leaves) drawBambooLeaf(ctx, ...l);
    ctx.restore();
}

/** 整幅山水长卷底（外画布铺满山河云烟，让山水画成为真正主角） */
export function drawInkBackdrop(ctx, W, H) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, INK_PALETTE.bgTop);
    bgGrad.addColorStop(0.55, "#e2d7c2");
    bgGrad.addColorStop(1, INK_PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 远天淡墨云气与泼墨晕染
    drawInkSplash(ctx, W * 0.08, H * 0.16, W * 0.34, H * 0.46, "46,66,76", 0.24, 11, 8, 14, -0.2);
    drawInkSplash(ctx, W * 0.90, H * 0.16, W * 0.30, H * 0.42, "108,92,70", 0.16, 23, 7, 10, 0.22);
    drawInkSplash(ctx, W * 0.92, H * 0.82, W * 0.38, H * 0.46, "28,44,42", 0.24, 37, 8, 16, 0.14);
    drawInkSplash(ctx, W * 0.12, H * 0.86, W * 0.30, H * 0.38, "48,66,72", 0.19, 67, 7, 12, 0.1);

    // 满幅三层云山 + 雾带
    drawPaintedMountain(ctx, W, H, H * 0.62, H * 0.42, 2.0, 0.3, "62,80,88", 0.18, H * 0.28, 0.09);
    drawMistBand(ctx, W, H * 0.68, H * 0.22, "236,227,210", 0.50);
    drawPaintedMountain(ctx, W, H, H * 0.80, H * 0.36, 2.6, 1.7, "44,58,60", 0.21, H * 0.22, 0.11);
    drawMistBand(ctx, W, H * 0.88, H * 0.16, "228,218,198", 0.38);
    drawPaintedMountain(ctx, W, H, H * 0.98, H * 0.24, 3.4, 3.05, "28,34,32", 0.22, H * 0.12, 0.12);

    // 古宣四周暗角
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(58,44,28,.18)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    drawPaperTexture(ctx, 0, 0, W, H, 1024, Math.min(680, Math.round((W * H) / 1050)), 1.0);
}

/** 圆角成绩单画芯：山水画卷先行铺陈，随后覆以极轻柔的宣纸云岚遮罩托字 */
export function drawInkCardDecor(ctx, cardX, cardY, cardW, cardH, cardR = 16, assets = {}) {
    ctx.save();
    roundPath(ctx, cardX, cardY, cardW, cardH, cardR);
    ctx.clip();

    // 1. 宣纸底色（上部天际留白，下部暖润）
    const sheet = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    sheet.addColorStop(0, "#f9f3e6");
    sheet.addColorStop(0.45, "#f3ecdc");
    sheet.addColorStop(1, "#e8dec8");
    ctx.fillStyle = sheet;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // 2. 先铺「山水画卷」：远山、云岚、中峰、江舟、飞雁、墨竹、六朝松
    drawInkSplash(ctx, cardX + cardW * 0.08, cardY + cardH * 0.08, cardW * 0.28, cardH * 0.42, "48,74,84", 0.13, 101, 7, 10, -0.18);
    drawInkSplash(ctx, cardX + cardW * 0.90, cardY + cardH * 0.14, cardW * 0.26, cardH * 0.36, "104,88,68", 0.095, 211, 6, 7, 0.22);

    ctx.save();
    ctx.translate(cardX, cardY);
    // 左高右伏、层峦叠嶂的散点山水
    drawPaintedMountain(
        ctx, cardW, cardH, cardH * 0.66, Math.min(205, cardH * 0.50), 1.9, 0.65,
        "68,90,98", 0.18, cardH * 0.28, 0.11,
        t => 0.35 + 0.65 * Math.pow(Math.sin(t * Math.PI * 0.92 + 0.15), 0.9)
    );
    drawMistBand(ctx, cardW, cardH * 0.68, cardH * 0.24, "245,239,225", 0.58);

    // 中景青墨山岭（右侧起峰，呼应六朝松）
    drawPaintedMountain(
        ctx, cardW, cardH, cardH * 0.80, Math.min(165, cardH * 0.40), 2.35, 1.85,
        "44,64,66", 0.22, cardH * 0.24, 0.12,
        t => 0.28 + 0.72 * (t > 0.45 ? (t - 0.45) / 0.55 * 0.75 + 0.25 : 0.38)
    );
    drawMistBand(ctx, cardW, cardH * 0.84, cardH * 0.20, "240,233,218", 0.52);

    // 远江轻舟与飞雁
    drawDistantBirds(ctx, cardW * 0.71, cardH * 0.22, 3);
    drawTinyBoat(ctx, cardW * 0.24, cardH * 0.81, 0.95);

    // 近景低坡
    drawPaintedMountain(
        ctx, cardW, cardH, cardH + 2, Math.min(92, cardH * 0.22), 3.1, 3.0,
        "32,42,38", 0.20, cardH * 0.14, 0.10
    );
    ctx.restore();

    // 左下坡石墨竹
    drawLeftRockAndBamboo(ctx, cardX, cardY, cardW, cardH);

    // 右下东南大学六朝松（金石拓片般融入山水烟岚）
    if (assets.pineImg) {
        const pineH = Math.min(220, cardH * 0.54);
        const aspect = assets.pineImg.naturalWidth && assets.pineImg.naturalHeight
            ? assets.pineImg.naturalWidth / assets.pineImg.naturalHeight
            : 228 / 385;
        const pineW = pineH * aspect;
        const px = cardX + cardW - pineW - 28;
        const py = cardY + cardH - pineH + 16;
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.25;
        ctx.drawImage(assets.pineImg, px, py, pineW, pineH);
        ctx.restore();
    }

    // 3. 宣纸墨韵柔雾遮罩（仅轻薄托住数据区中心，四周山水依然清朗可见）
    const veil = ctx.createRadialGradient(
        cardX + cardW * 0.44, cardY + cardH * 0.48, cardW * 0.10,
        cardX + cardW * 0.48, cardY + cardH * 0.50, cardW * 0.56
    );
    veil.addColorStop(0, "rgba(249,244,233,.48)");
    veil.addColorStop(0.58, "rgba(249,244,233,.28)");
    veil.addColorStop(1, "rgba(249,244,233,.04)");
    ctx.fillStyle = veil;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // 画册微折痕 + 宣纸纤维肌理
    drawPaperFold(ctx, cardX, cardY, cardW, cardH);
    drawPaperTexture(ctx, cardX, cardY, cardW, cardH, 2048, Math.min(580, Math.round((cardW * cardH) / 1350)), 0.85);

    // 顶部飞白毛笔横扫饰带（朱砂起笔，松绿与黛墨过渡）
    drawDryBrushSweep(
        ctx,
        cardX + 18, cardY + 5,
        cardX + cardW * 0.34, cardY + 1,
        cardX + cardW * 0.72, cardY + 6,
        3.6, "28,52,46", 0.34, 911
    );
    const topBar = ctx.createLinearGradient(cardX, 0, cardX + cardW * 0.44, 0);
    topBar.addColorStop(0, "rgba(180,52,36,.78)");
    topBar.addColorStop(0.32, "rgba(20,63,50,.58)");
    topBar.addColorStop(1, "rgba(20,63,50,0)");
    ctx.fillStyle = topBar;
    ctx.fillRect(cardX, cardY, cardW * 0.44, 3.0);

    // 顶缘极微暖白高光
    const rim = ctx.createLinearGradient(0, cardY, 0, cardY + 26);
    rim.addColorStop(0, "rgba(255,253,248,.46)");
    rim.addColorStop(1, "rgba(255,253,248,0)");
    ctx.fillStyle = rim;
    ctx.fillRect(cardX, cardY + 3.0, cardW, 23);

    ctx.restore();
}

/** 圆角双线画框 */
export function drawInkFrame(ctx, cardX, cardY, cardW, cardH, cardR = 16) {
    ctx.save();
    roundPath(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, cardR);
    ctx.strokeStyle = "rgba(38,32,25,.24)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const ins = 5.5;
    roundPath(ctx, cardX + ins, cardY + ins, cardW - ins * 2, cardH - ins * 2, Math.max(4, cardR - ins));
    ctx.strokeStyle = "rgba(38,32,25,.11)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
}

/** 毛笔飞白分隔线 */
export function drawInkRule(ctx, x1, x2, y, alpha = 0.28) {
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, `rgba(38,32,26,${(alpha * 0.14).toFixed(3)})`);
    grad.addColorStop(0.08, `rgba(38,32,26,${alpha.toFixed(3)})`);
    grad.addColorStop(0.50, `rgba(38,32,26,${(alpha * 1.15).toFixed(3)})`);
    grad.addColorStop(0.92, `rgba(38,32,26,${alpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(38,32,26,${(alpha * 0.14).toFixed(3)})`);

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineCap = "round";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x1, y + 0.2);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y - 0.35, x2, y + 0.15);
    ctx.stroke();

    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(x1 + 14, y + 0.85);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y + 0.35, x2 - 20, y + 0.75);
    ctx.stroke();
    ctx.restore();
}

/** 竖式/方形朱砂印章 */
export function drawSealStamp(ctx, cx, cy, size, label = "佳绩", vertical = false) {
    const w = vertical ? Math.round(size * 0.74) : size;
    const h = vertical ? Math.round(size * 1.24) : size;
    const x = cx - w / 2;
    const y = cy - h / 2;
    ctx.save();
    ctx.shadowColor = "rgba(120,30,20,.24)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    roundPath(ctx, x, y, w, h, 3);
    ctx.fillStyle = INK_PALETTE.seal;
    ctx.fill();
    ctx.restore();

    ctx.save();
    const rand = mulberry32(4207 + label.length * 37);
    for (let i = 0; i < 18; i++) {
        ctx.fillStyle = "rgba(249,244,234,.36)";
        ctx.fillRect(x + rand() * w, y + rand() * h, 0.95, 0.95);
    }
    ctx.fillStyle = "#fcf8f0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const kai = '"STKaiti","KaiTi","Kaiti SC","DFKai-SB","Noto Serif SC",serif';
    if (label.length === 1) {
        ctx.font = `700 ${Math.round(size * 0.64)}px ${kai}`;
        ctx.fillText(label, cx, cy + 0.5);
    } else if (vertical) {
        const fs = Math.round(w * 0.68);
        ctx.font = `700 ${fs}px ${kai}`;
        const step = h / (label.length + 0.35);
        for (let i = 0; i < label.length; i++) {
            ctx.fillText(label[i], cx, y + step * (i + 0.68));
        }
    } else {
        ctx.font = `700 ${Math.round(size * 0.42)}px ${kai}`;
        ctx.fillText(label[0], cx, cy - size * 0.21);
        ctx.fillText(label[1], cx, cy + size * 0.22);
    }
    ctx.restore();
}
