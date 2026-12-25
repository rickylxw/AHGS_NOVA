/* ============ 成绩图导出 · 水墨主题（泼墨晕染、飞白笔触、云山飞瀑、墨竹与东南大学六朝松） ============ */

/** 墨分五色与丹青配色（温润宣纸亮色底，兼顾水墨层次与数据可读性） */
export const INK_PALETTE = {
    text: "#1d1915",       // 焦墨 / 浓墨
    dim: "#4d463d",        // 重墨
    faint: "#83786a",      // 淡墨
    accent: "#284d5e",     // 黛蓝 / 石青
    accent2: "#466879",    // 花青
    seal: "#b63626",       // 朱砂印泥
    good: "#266651",       // 松绿 / 石绿
    bad: "#a02d24",        // 绛红
    gold: "#8d621e",       // 泥金 / 赭石（第 1 名）
    silver: "#4f565d",     // 青灰墨（第 2 名）
    bronze: "#854d2d",     // 熟褐（第 3 名）
    border: "rgba(42,34,26,.22)",
    borderSoft: "rgba(42,34,26,.11)",
    rowLine: "rgba(42,34,26,.10)",
    card: "#f6f0e3",       // 温润宣纸
    card2: "#ece3d1",      // 微暖熟宣
    bgTop: "#ebe2d1",      // 外画底（古宣淡米）
    bgBottom: "#d7ccb6",   // 外画底（沉香宣）
};

export const INK_FW_THEME = {
    custom: ["#255e4b", "rgba(38,102,81,.10)"],
    ahg: ["#2f5164", "rgba(40,77,94,.10)"],
};

export const INK_PILL_BG = {
    1: "rgba(182,54,38,.10)",
    2: "rgba(128,116,96,.12)",
    3: "rgba(154,102,62,.13)",
    def: "rgba(70,104,121,.11)",
};

/** 固定种子的伪随机（每次导出画面构图稳定、自然） */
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
        // 仅对跨源 http(s) URL 设置 crossOrigin，避免 Vite data URL / 本地资源被拦截
        if (/^https?:\/\//i.test(url)) im.crossOrigin = "anonymous";
        const timer = setTimeout(() => resolve(null), timeoutMs);
        im.onload = () => { clearTimeout(timer); resolve(im); };
        im.onerror = () => { clearTimeout(timer); resolve(null); };
        im.src = url;
    });
}

/** 泼墨晕染 + 飞溅墨点（浓淡渗化、边缘积墨与自然飞点） */
function drawInkSplash(ctx, cx, cy, rx, ry, rgb, alpha, seed, lobes = 7, dots = 12, angle = 0) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // 1. 多瓣偏心湿墨云团
    for (let i = 0; i < lobes; i++) {
        const ox = (rand() - 0.5) * rx * 0.72;
        const oy = (rand() - 0.5) * ry * 0.68;
        const lrx = rx * (0.42 + rand() * 0.56);
        const lry = ry * (0.40 + rand() * 0.52);
        const la = alpha * (0.42 + rand() * 0.58);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(1, lry / lrx);
        const g = ctx.createRadialGradient(0, 0, lrx * 0.06, 0, 0, lrx);
        g.addColorStop(0, `rgba(${rgb},${(la * 0.95).toFixed(4)})`);
        g.addColorStop(0.52, `rgba(${rgb},${(la * 0.45).toFixed(4)})`);
        // 水痕积墨回边
        g.addColorStop(0.84, `rgba(${rgb},${(la * 0.34).toFixed(4)})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, lrx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 2. 不规则浓墨核心
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.min(rx, ry) * 0.52);
    core.addColorStop(0, `rgba(${rgb},${(alpha * 0.68).toFixed(4)})`);
    core.addColorStop(0.65, `rgba(${rgb},${(alpha * 0.24).toFixed(4)})`);
    core.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(rx, ry) * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // 3. 边缘晕散墨点
    for (let i = 0; i < dots; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 0.58 + rand() * 0.72;
        const dx = Math.cos(a) * rx * dist;
        const dy = Math.sin(a) * ry * dist;
        const r = 1.0 + Math.pow(rand(), 2) * 5.2;
        const da = alpha * (0.45 + rand() * 0.75);
        ctx.fillStyle = `rgba(${rgb},${Math.min(0.6, da).toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

/** 飞白干笔扫墨（多股鬃毛轨迹、收笔枯白飞散 + 零星甩墨） */
function drawDryBrushSweep(ctx, x1, y1, cx, cy, x2, y2, baseWidth, rgb, alpha, seed) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.lineCap = "round";

    const strands = 9;
    for (let s = 0; s < strands; s++) {
        const off = (s / (strands - 1) - 0.5) * baseWidth * 0.92;
        const endFade = 0.58 + rand() * 0.42;
        const segs = 22;
        const sw = (baseWidth / strands) * (0.95 + rand() * 0.9);
        const sa = alpha * (0.35 + rand() * 0.65);

        ctx.strokeStyle = `rgba(${rgb},${sa.toFixed(4)})`;
        ctx.lineWidth = sw;
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
            const t = (i / segs) * endFade;
            const u = 1 - t;
            const px = u * u * x1 + 2 * u * t * cx + t * t * x2;
            const py = u * u * y1 + 2 * u * t * cy + t * t * y2;
            const spread = 1 + t * 0.45;
            const jitter = (rand() - 0.5) * 0.7;
            if (i === 0) ctx.moveTo(px, py + off * spread + jitter);
            else ctx.lineTo(px, py + off * spread + jitter);
        }
        ctx.stroke();
    }

    // 起笔处数点自然甩墨
    for (let i = 0; i < 6; i++) {
        const dx = x1 + (rand() - 0.3) * 48;
        const dy = y1 + (rand() - 0.4) * (baseWidth * 3.4);
        const r = 0.8 + rand() * 2.4;
        ctx.fillStyle = `rgba(${rgb},${(alpha * (0.4 + rand() * 0.55)).toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 叠加宣纸纤维、轻微斑驳茶渍与纸浆颗粒 */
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
            ? `rgba(104,88,66,${(0.025 + rand() * 0.036) * alphaScale})`
            : `rgba(255,252,244,${(0.10 + rand() * 0.11) * alphaScale})`;
        ctx.lineWidth = 0.5 + rand() * 0.8;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
    }

    const speckCount = Math.round(fiberCount * 0.45);
    for (let i = 0; i < speckCount; i++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        const r = 0.4 + rand() * 1.2;
        ctx.fillStyle = `rgba(88,72,54,${(0.03 + rand() * 0.04) * alphaScale})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 极淡画册中折痕（轻如蝉翼，不割裂表格阅读） */
function drawPaperFold(ctx, cardX, cardY, cardW, cardH) {
    const midX = cardX + cardW * 0.5;
    const g = ctx.createLinearGradient(midX - 14, 0, midX + 14, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.47, "rgba(88,72,52,.022)");
    g.addColorStop(0.51, "rgba(255,252,244,.085)");
    g.addColorStop(0.56, "rgba(88,72,52,.012)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(midX - 14, cardY, 28, cardH);
}

/** 手绘感山水层：峰峦起伏 + 山脊淡墨勾线 */
function drawPaintedMountain(ctx, w, h, baseY, amp, freq, phase, colorRgb, topAlpha, fadeDepth, crestAlpha = 0) {
    const step = 10;
    const pts = [];
    for (let px = -step; px <= w + step * 2; px += step) {
        const t = px / w;
        const h1 = Math.sin(t * Math.PI * freq + phase);
        const h2 = Math.sin(t * Math.PI * freq * 2.13 + phase * 1.65 + 0.7);
        const h3 = Math.sin(t * Math.PI * freq * 4.4 + phase * 0.55 + 1.2);
        const ridge = Math.pow(Math.max(0, h1 * 0.5 + 0.5), 1.38) * 0.62 +
            (h2 * 0.5 + 0.5) * 0.26 +
            (h3 * 0.5 + 0.5) * 0.12;
        const envelope = 0.48 + 0.52 * Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
        pts.push([px, baseY - ridge * amp * envelope]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-step, h);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(w + step * 2, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(h, baseY + fadeDepth));
    grad.addColorStop(0, `rgba(${colorRgb},${topAlpha})`);
    grad.addColorStop(0.5, `rgba(${colorRgb},${(topAlpha * 0.48).toFixed(4)})`);
    grad.addColorStop(0.86, `rgba(${colorRgb},${(topAlpha * 0.14).toFixed(4)})`);
    grad.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = grad;
    ctx.fill();
    if (crestAlpha > 0) {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.strokeStyle = `rgba(${colorRgb},${crestAlpha})`;
        ctx.lineWidth = 1.4;
        ctx.lineJoin = "round";
        ctx.stroke();
    }
    ctx.restore();
}

/** 柔雾云带 */
function drawMistBand(ctx, w, y, height, colorRgb = "246,240,227", alpha = 0.46) {
    const g = ctx.createLinearGradient(0, y - height * 0.5, 0, y + height * 0.5);
    g.addColorStop(0, `rgba(${colorRgb},0)`);
    g.addColorStop(0.42, `rgba(${colorRgb},${alpha})`);
    g.addColorStop(0.62, `rgba(${colorRgb},${(alpha * 0.72).toFixed(4)})`);
    g.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y - height * 0.5, w, height);
}

/** 右侧柔和云山剪影（自然晕散，无生硬几何边；为六朝松拓印留出舒朗呼吸空间） */
function drawRightMountainAndWaterfall(ctx, cardX, cardY, cardW, cardH) {
    ctx.save();
    ctx.translate(cardX, cardY);

    const rx = cardW;
    const ry = cardH;
    // 多层柔和泼墨峰峦
    drawInkSplash(ctx, rx - 46, ry - 96, 128, 122, "52,68,74", 0.16, 701, 8, 10, -0.22);
    drawInkSplash(ctx, rx - 118, ry - 40, 96, 68, "62,74,76", 0.11, 719, 6, 6, 0.15);

    // 淡墨山石轮廓（不规则手绘曲线，自然消融进云雾）
    ctx.beginPath();
    ctx.moveTo(rx + 12, ry + 12);
    ctx.lineTo(rx - 182, ry + 12);
    ctx.bezierCurveTo(rx - 156, ry - 26, rx - 134, ry - 48, rx - 108, ry - 72);
    ctx.bezierCurveTo(rx - 86, ry - 94, rx - 76, ry - 116, rx - 52, ry - 132);
    ctx.bezierCurveTo(rx - 36, ry - 158, rx - 20, ry - 184, rx + 12, ry - 210);
    ctx.closePath();
    const mg = ctx.createLinearGradient(rx - 165, ry - 190, rx, ry - 10);
    mg.addColorStop(0, "rgba(46,58,64,.16)");
    mg.addColorStop(0.5, "rgba(56,66,68,.11)");
    mg.addColorStop(1, "rgba(42,40,34,.04)");
    ctx.fillStyle = mg;
    ctx.fill();

    // 披麻皴法（轻勾山岩走势）
    ctx.strokeStyle = "rgba(38,44,42,.13)";
    ctx.lineWidth = 1.05;
    ctx.lineCap = "round";
    const strokes = [
        [rx - 18, ry - 172, rx - 46, ry - 126],
        [rx - 8, ry - 152, rx - 32, ry - 104],
        [rx - 44, ry - 112, rx - 78, ry - 72],
        [rx - 74, ry - 92, rx - 118, ry - 46],
    ];
    for (const [x1, y1, x2, y2] of strokes) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) * 0.5 + 5, (y1 + y2) * 0.5 - 4, x2, y2);
        ctx.stroke();
    }

    // 柔和雾霭漫过山腰（自然虚实，无生硬线条）
    drawInkSplash(ctx, rx - 62, ry - 26, 52, 22, "249,244,234", 0.56, 733, 5, 4, 0);
    drawInkSplash(ctx, rx - 104, ry - 56, 46, 20, "246,240,227", 0.42, 751, 4, 2, -0.15);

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

    drawInkSplash(ctx, 22, cardH - 36, 78, 62, "52,58,56", 0.14, 809, 6, 7, 0.25);

    ctx.lineCap = "round";
    const stalks = [
        { pts: [[18, cardH + 6], [28, cardH - 64], [42, cardH - 134], [58, cardH - 196]], a: 0.24, w: 2.8 },
        { pts: [[-2, cardH + 4], [10, cardH - 52], [22, cardH - 112], [32, cardH - 160]], a: 0.15, w: 2.0 },
    ];
    for (const s of stalks) {
        for (let i = 0; i < s.pts.length - 1; i++) {
            const [x1, y1] = s.pts[i];
            const [x2, y2] = s.pts[i + 1];
            ctx.strokeStyle = `rgba(34,44,36,${Math.max(0.08, s.a - i * 0.032)})`;
            ctx.lineWidth = Math.max(1.0, s.w - i * 0.45);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(28,36,30,${Math.max(0.09, s.a + 0.04 - i * 0.03)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x2 - 3.5, y2 - 0.8);
            ctx.lineTo(x2 + 3.5, y2 + 0.8);
            ctx.stroke();
        }
    }

    const leaves = [
        [28, cardH - 64, -0.55, 42, 4.5, "rgba(32,44,36,.22)"],
        [28, cardH - 64, -0.18, 36, 3.8, "rgba(42,56,46,.17)"],
        [28, cardH - 64, -1.05, 30, 3.4, "rgba(32,44,36,.14)"],
        [42, cardH - 134, -0.35, 46, 4.6, "rgba(30,42,34,.18)"],
        [42, cardH - 134, -0.82, 34, 3.8, "rgba(40,54,46,.14)"],
        [42, cardH - 134, 0.12, 28, 3.2, "rgba(30,42,34,.12)"],
        [22, cardH - 112, -0.68, 36, 3.8, "rgba(48,62,56,.13)"],
        [22, cardH - 112, -0.22, 28, 3.1, "rgba(48,62,56,.10)"],
        [58, cardH - 196, -0.45, 34, 3.6, "rgba(36,48,40,.13)"],
        [58, cardH - 196, -0.95, 26, 2.9, "rgba(36,48,40,.10)"],
    ];
    for (const l of leaves) drawBambooLeaf(ctx, ...l);

    ctx.restore();
}

/** 外层画布背景：泼墨飞溅宣纸 + 云山远黛 */
export function drawInkBackdrop(ctx, W, H) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, INK_PALETTE.bgTop);
    bgGrad.addColorStop(0.5, "#e5dac6");
    bgGrad.addColorStop(1, INK_PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 浓淡泼墨晕染 + 飞点
    drawInkSplash(ctx, W * 0.08, H * 0.16, W * 0.30, H * 0.44, "42,58,68", 0.24, 11, 8, 16, -0.22);
    drawInkSplash(ctx, W * 0.20, H * 0.05, W * 0.18, H * 0.24, "114,96,74", 0.13, 23, 6, 8, 0.35);
    drawInkSplash(ctx, W * 0.92, H * 0.80, W * 0.34, H * 0.44, "34,32,28", 0.23, 37, 8, 18, 0.16);
    drawInkSplash(ctx, W * 0.80, H * 0.10, W * 0.22, H * 0.28, "120,102,78", 0.12, 53, 6, 9, -0.35);
    drawInkSplash(ctx, W * 0.12, H * 0.88, W * 0.26, H * 0.34, "58,74,78", 0.17, 67, 7, 12, 0.12);

    // 三层山水 + 雾带
    drawPaintedMountain(ctx, W, H, H - 36, 138, 1.9, 0.4, "68,84,92", 0.14, 84, 0.08);
    drawMistBand(ctx, W, H - 56, 62, "236,227,210", 0.38);
    drawPaintedMountain(ctx, W, H, H - 18, 98, 2.65, 1.75, "50,58,62", 0.17, 66, 0.10);
    drawMistBand(ctx, W, H - 28, 36, "228,218,198", 0.28);
    drawPaintedMountain(ctx, W, H, H - 2, 58, 3.5, 3.1, "34,32,28", 0.18, 42, 0.11);

    // 古宣暗角
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(68,52,34,.16)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    drawPaperTexture(ctx, 0, 0, W, H, 1024, Math.min(640, Math.round((W * H) / 1100)), 1.0);
}

/** 圆角卡片内部装饰：宣纸肌理、中折痕、飞白扫墨、左竹右瀑、东南大学六朝松拓印 */
export function drawInkCardDecor(ctx, cardX, cardY, cardW, cardH, cardR = 16, assets = {}) {
    ctx.save();
    roundPath(ctx, cardX, cardY, cardW, cardH, cardR);
    ctx.clip();

    const sheet = ctx.createLinearGradient(cardX, cardY, cardX + cardW * 0.6, cardY + cardH);
    sheet.addColorStop(0, "#fbf6ec");
    sheet.addColorStop(0.55, INK_PALETTE.card);
    sheet.addColorStop(1, "#efe5d3");
    ctx.fillStyle = sheet;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // 四角轻量泼墨晕开
    drawInkSplash(ctx, cardX + cardW * 0.04, cardY + cardH * 0.06, cardW * 0.24, cardH * 0.36, "56,82,94", 0.085, 101, 6, 8, -0.18);
    drawInkSplash(ctx, cardX + cardW * 0.94, cardY + cardH * 0.14, cardW * 0.22, cardH * 0.32, "94,80,62", 0.065, 211, 6, 6, 0.24);
    drawInkSplash(ctx, cardX + cardW * 0.12, cardY + cardH * 0.94, cardW * 0.26, cardH * 0.32, "120,98,74", 0.06, 409, 5, 6, -0.12);

    // 中央画册微折痕 + 宣纸纤维
    drawPaperFold(ctx, cardX, cardY, cardW, cardH);
    drawPaperTexture(ctx, cardX, cardY, cardW, cardH, 2048, Math.min(580, Math.round((cardW * cardH) / 1350)), 0.85);

    // 下部远山云雾底
    ctx.save();
    ctx.translate(cardX, cardY);
    drawPaintedMountain(ctx, cardW, cardH, cardH - 30, Math.min(112, cardH * 0.28), 2.1, 1.0, "58,76,84", 0.085, 58, 0.05);
    drawMistBand(ctx, cardW, cardH - 42, 44, "246,240,227", 0.48);
    drawPaintedMountain(ctx, cardW, cardH, cardH - 8, Math.min(64, cardH * 0.16), 3.3, 2.95, "40,38,34", 0.072, 38, 0.042);
    ctx.restore();

    // 左坡石墨竹 & 右峰飞瀑
    drawLeftRockAndBamboo(ctx, cardX, cardY, cardW, cardH);
    drawRightMountainAndWaterfall(ctx, cardX, cardY, cardW, cardH);

    // 东南大学六朝松 SVG（正片叠底融入宣纸，呈现金石拓片般的古雅印迹）
    if (assets.pineImg) {
        const pineH = Math.min(205, cardH * 0.48);
        const aspect = assets.pineImg.naturalWidth && assets.pineImg.naturalHeight
            ? assets.pineImg.naturalWidth / assets.pineImg.naturalHeight
            : 228 / 385;
        const pineW = pineH * aspect;
        const px = cardX + cardW - pineW - 140;
        const py = cardY + cardH - pineH + 10;
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.19;
        ctx.drawImage(assets.pineImg, px, py, pineW, pineH);
        ctx.restore();
    }

    // 顶部飞白毛笔横扫饰带
    drawDryBrushSweep(
        ctx,
        cardX + 18, cardY + 5,
        cardX + cardW * 0.34, cardY + 1,
        cardX + cardW * 0.72, cardY + 6,
        3.6, "40,46,48", 0.34, 911
    );
    const topBar = ctx.createLinearGradient(cardX, 0, cardX + cardW * 0.42, 0);
    topBar.addColorStop(0, "rgba(182,54,38,.78)");
    topBar.addColorStop(0.32, "rgba(40,77,94,.58)");
    topBar.addColorStop(1, "rgba(40,77,94,0)");
    ctx.fillStyle = topBar;
    ctx.fillRect(cardX, cardY, cardW * 0.42, 3.2);

    // 顶缘极微暖白高光（Material 圆角微浮雕质感）
    const rim = ctx.createLinearGradient(0, cardY, 0, cardY + 26);
    rim.addColorStop(0, "rgba(255,253,248,.46)");
    rim.addColorStop(1, "rgba(255,253,248,0)");
    ctx.fillStyle = rim;
    ctx.fillRect(cardX, cardY + 3.2, cardW, 22.8);

    ctx.restore();
}

/** 圆角双线画框 */
export function drawInkFrame(ctx, cardX, cardY, cardW, cardH, cardR = 16) {
    ctx.save();
    roundPath(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, cardR);
    ctx.strokeStyle = "rgba(42,34,26,.24)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const ins = 5.5;
    roundPath(ctx, cardX + ins, cardY + ins, cardW - ins * 2, cardH - ins * 2, Math.max(4, cardR - ins));
    ctx.strokeStyle = "rgba(42,34,26,.11)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
}

/** 毛笔飞白分隔线（两头提笔收锋） */
export function drawInkRule(ctx, x1, x2, y, alpha = 0.28) {
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, `rgba(38,32,26,${(alpha * 0.16).toFixed(3)})`);
    grad.addColorStop(0.08, `rgba(38,32,26,${alpha.toFixed(3)})`);
    grad.addColorStop(0.50, `rgba(38,32,26,${(alpha * 1.15).toFixed(3)})`);
    grad.addColorStop(0.92, `rgba(38,32,26,${alpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(38,32,26,${(alpha * 0.16).toFixed(3)})`);

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineCap = "round";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x1, y + 0.2);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y - 0.35, x2, y + 0.15);
    ctx.stroke();

    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(x1 + 14, y + 0.85);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y + 0.35, x2 - 20, y + 0.75);
    ctx.stroke();
    ctx.restore();
}

/** 竖式/方形朱砂印章（轻微斑驳石刻印泥质感） */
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
