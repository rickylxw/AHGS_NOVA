/* ============ 成绩图导出 · 水墨主题（Canvas 手绘泼墨晕染、山水与圆角宣纸画芯） ============ */

/** 墨分五色与丹青配色（宣纸亮色底，兼顾水墨层次与表格清晰度） */
export const INK_PALETTE = {
    text: "#1d1915",       // 焦墨 / 浓墨：主文字
    dim: "#4e473e",        // 重墨：次要文字
    faint: "#847a6c",      // 淡墨：辅助与未参加
    accent: "#284d5e",     // 黛蓝 / 石青
    accent2: "#466879",    // 花青
    seal: "#b63626",       // 朱砂印泥
    good: "#266651",       // 石绿 / 松绿
    bad: "#a02d24",        // 绛红
    gold: "#96651e",       // 泥金 / 赭石（第 1 名）
    silver: "#4b5560",     // 青灰墨（第 2 名）
    bronze: "#874f2f",     // 熟褐（第 3 名）
    border: "rgba(42,34,26,.20)",
    borderSoft: "rgba(42,34,26,.10)",
    rowLine: "rgba(42,34,26,.075)",
    card: "#f9f4ea",       // 素净温润宣纸
    card2: "#efe7d7",      // 微暖熟宣
    bgTop: "#ede5d5",      // 外画底（古宣淡米）
    bgBottom: "#ddd3bf",   // 外画底（沉香宣）
};

export const INK_FW_THEME = {
    custom: ["#255e4b", "rgba(38,102,81,.095)"],
    ahg: ["#2f5164", "rgba(40,77,94,.095)"],
};

export const INK_PILL_BG = {
    1: "rgba(182,54,38,.095)",
    2: "rgba(75,85,96,.095)",
    3: "rgba(135,79,47,.095)",
    def: "rgba(40,77,94,.085)",
};

/** 固定种子的伪随机（每次导出画面构图稳定自然） */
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

/** 湿画法泼墨晕染：多瓣偏心半透明墨团叠加，模拟墨色在生宣上自然渗开 */
function drawInkBloom(ctx, cx, cy, rx, ry, rgb, alpha, seed, lobes = 5, angle = 0) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // 主体软晕
    for (let i = 0; i < lobes; i++) {
        const ox = (rand() - 0.5) * rx * 0.55;
        const oy = (rand() - 0.5) * ry * 0.55;
        const lrx = rx * (0.52 + rand() * 0.52);
        const lry = ry * (0.48 + rand() * 0.5);
        const la = alpha * (0.48 + rand() * 0.52);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(1, lry / lrx);
        const g = ctx.createRadialGradient(0, 0, lrx * 0.08, 0, 0, lrx);
        g.addColorStop(0, `rgba(${rgb},${(la * 0.92).toFixed(4)})`);
        g.addColorStop(0.55, `rgba(${rgb},${(la * 0.48).toFixed(4)})`);
        // 轻微水渍回边（宣纸边缘积墨感）
        g.addColorStop(0.84, `rgba(${rgb},${(la * 0.28).toFixed(4)})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, lrx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 淡墨水痕外环
    ctx.save();
    ctx.scale(1, ry / rx);
    const ring = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx * 1.06);
    ring.addColorStop(0, `rgba(${rgb},0)`);
    ring.addColorStop(0.76, `rgba(${rgb},${(alpha * 0.14).toFixed(4)})`);
    ring.addColorStop(0.92, `rgba(${rgb},${(alpha * 0.22).toFixed(4)})`);
    ring.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
}

/** 叠加宣纸纤维与轻微纸浆颗粒，避免底色发平 */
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
        const len = 5 + rand() * 20;
        const ang = (rand() - 0.5) * Math.PI * 0.65 + (rand() < 0.28 ? Math.PI * 0.5 : 0);
        const cx = fx + Math.cos(ang + 0.2) * len * 0.5;
        const cy = fy + Math.sin(ang + 0.2) * len * 0.5;
        const ex = fx + Math.cos(ang) * len;
        const ey = fy + Math.sin(ang) * len;
        const isDark = rand() > 0.34;
        ctx.strokeStyle = isDark
            ? `rgba(104,88,66,${(0.022 + rand() * 0.032) * alphaScale})`
            : `rgba(255,252,244,${(0.09 + rand() * 0.1) * alphaScale})`;
        ctx.lineWidth = 0.5 + rand() * 0.75;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();
    }

    const speckCount = Math.round(fiberCount * 0.4);
    for (let i = 0; i < speckCount; i++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        const r = 0.4 + rand() * 1.15;
        ctx.fillStyle = `rgba(88,72,54,${(0.028 + rand() * 0.035) * alphaScale})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 绘制一层手绘感山水：峰峦起伏 + 山脊微勾淡墨线 + 底部化入云岚 */
function drawPaintedMountain(ctx, w, h, baseY, amp, freq, phase, colorRgb, topAlpha, fadeDepth, crestAlpha = 0) {
    const step = 10;
    const pts = [];
    for (let px = -step; px <= w + step * 2; px += step) {
        const t = px / w;
        // 混合高低频谐波并轻微尖化峰顶，呈现中国画山势
        const h1 = Math.sin(t * Math.PI * freq + phase);
        const h2 = Math.sin(t * Math.PI * freq * 2.13 + phase * 1.65 + 0.7);
        const h3 = Math.sin(t * Math.PI * freq * 4.4 + phase * 0.55 + 1.2);
        const ridge = Math.pow(Math.max(0, h1 * 0.5 + 0.5), 1.35) * 0.62 +
            (h2 * 0.5 + 0.5) * 0.26 +
            (h3 * 0.5 + 0.5) * 0.12;
        const envelope = 0.48 + 0.52 * Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
        const py = baseY - ridge * amp * envelope;
        pts.push([px, py]);
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-step, h);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(w + step * 2, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(h, baseY + fadeDepth));
    grad.addColorStop(0, `rgba(${colorRgb},${topAlpha})`);
    grad.addColorStop(0.5, `rgba(${colorRgb},${(topAlpha * 0.46).toFixed(4)})`);
    grad.addColorStop(0.86, `rgba(${colorRgb},${(topAlpha * 0.14).toFixed(4)})`);
    grad.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = grad;
    ctx.fill();

    // 淡墨勾勒山脊线（增强笔意与层次，不再发平）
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

/** 柔雾云带（夹在前后山峦之间，拉出纵深感） */
function drawMistBand(ctx, w, y, height, colorRgb = "244,238,226", alpha = 0.46) {
    const g = ctx.createLinearGradient(0, y - height * 0.5, 0, y + height * 0.5);
    g.addColorStop(0, `rgba(${colorRgb},0)`);
    g.addColorStop(0.42, `rgba(${colorRgb},${alpha})`);
    g.addColorStop(0.62, `rgba(${colorRgb},${(alpha * 0.72).toFixed(4)})`);
    g.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y - height * 0.5, w, height);
}

/** 外层画布背景：泼墨晕染宣纸 + 层次云山 */
export function drawInkBackdrop(ctx, W, H) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, INK_PALETTE.bgTop);
    bgGrad.addColorStop(0.48, "#e9e0cf");
    bgGrad.addColorStop(1, INK_PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 泼墨晕染：左上花青冷韵、右下松烟暖墨、中部淡赭渗色
    drawInkBloom(ctx, W * 0.08, H * 0.14, W * 0.34, H * 0.48, "56,82,94", 0.20, 11, 6, -0.22);
    drawInkBloom(ctx, W * 0.22, H * 0.04, W * 0.22, H * 0.26, "118,104,84", 0.11, 23, 5, 0.35);
    drawInkBloom(ctx, W * 0.92, H * 0.82, W * 0.36, H * 0.46, "44,42,38", 0.18, 37, 6, 0.18);
    drawInkBloom(ctx, W * 0.78, H * 0.12, W * 0.26, H * 0.32, "128,110,86", 0.10, 53, 5, -0.4);
    drawInkBloom(ctx, W * 0.14, H * 0.88, W * 0.28, H * 0.34, "72,88,92", 0.14, 67, 5, 0.12);

    // 三层山水 + 雾带留白
    drawPaintedMountain(ctx, W, H, H - 36, 138, 1.9, 0.4, "68,84,92", 0.13, 84, 0.075);
    drawMistBand(ctx, W, H - 56, 62, "238,231,216", 0.38);
    drawPaintedMountain(ctx, W, H, H - 18, 98, 2.65, 1.75, "50,58,62", 0.16, 66, 0.095);
    drawMistBand(ctx, W, H - 28, 36, "232,223,206", 0.28);
    drawPaintedMountain(ctx, W, H, H - 2, 58, 3.5, 3.1, "34,32,28", 0.17, 42, 0.11);

    // 四周轻微古宣暗角
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(74,58,40,.13)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    drawPaperTexture(ctx, 0, 0, W, H, 1024, Math.min(620, Math.round((W * H) / 1150)), 1.0);
}

/** 一片毛笔水墨竹叶（起笔略顿、行笔饱满、收锋尖细） */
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

/** 右上双枝写意墨竹（前浓后淡，形成前后空间纵深） */
function drawPaintingBamboo(ctx, cardX, cardY, cardW) {
    ctx.save();
    ctx.lineCap = "round";

    // 后景淡竹（花青灰墨，烘托远近层次）
    const bx = cardX + cardW - 68;
    const by = cardY - 6;
    const backPts = [
        [bx, by],
        [bx - 28, by + 48],
        [bx - 52, by + 102],
        [bx - 70, by + 150],
    ];
    for (let i = 0; i < backPts.length - 1; i++) {
        const [x1, y1] = backPts[i];
        const [x2, y2] = backPts[i + 1];
        ctx.strokeStyle = `rgba(60,76,78,${0.085 - i * 0.015})`;
        ctx.lineWidth = 2.0 - i * 0.45;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
    const backLeaves = [
        [backPts[1][0], backPts[1][1], 2.48, 38, 4.0, "rgba(58,76,76,.075)"],
        [backPts[1][0], backPts[1][1], 2.86, 32, 3.5, "rgba(58,76,76,.062)"],
        [backPts[2][0], backPts[2][1], 2.25, 30, 3.2, "rgba(58,76,76,.055)"],
    ];
    for (const l of backLeaves) drawBambooLeaf(ctx, ...l);

    // 前景主竹（浓淡有致）
    const sx = cardX + cardW - 14;
    const sy = cardY - 6;
    const pts = [
        [sx + 16, sy + 2],
        [sx - 20, sy + 44],
        [sx - 64, sy + 92],
        [sx - 104, sy + 132],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        ctx.strokeStyle = `rgba(34,42,36,${0.17 - i * 0.028})`;
        ctx.lineWidth = 2.8 - i * 0.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // 竹节双顿
        ctx.strokeStyle = `rgba(30,36,32,${0.21 - i * 0.032})`;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(x2 - 4, y2 - 1.6);
        ctx.lineTo(x2 + 4, y2 + 1.6);
        ctx.stroke();
    }

    // 侧细枝
    ctx.strokeStyle = "rgba(34,42,36,.12)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pts[1][0], pts[1][1]);
    ctx.quadraticCurveTo(pts[1][0] - 48, pts[1][1] - 4, pts[1][0] - 96, pts[1][1] + 12);
    ctx.stroke();

    const leaves = [
        [pts[1][0] - 6, pts[1][1] + 2, 2.52, 48, 5.2, "rgba(28,36,32,.16)"],
        [pts[1][0] - 6, pts[1][1] + 2, 2.88, 40, 4.4, "rgba(38,52,46,.13)"],
        [pts[1][0] - 6, pts[1][1] + 2, 2.15, 32, 3.8, "rgba(28,36,32,.11)"],
        [pts[2][0] - 2, pts[2][1], 2.66, 44, 4.6, "rgba(28,36,32,.14)"],
        [pts[2][0] - 2, pts[2][1], 2.30, 34, 3.8, "rgba(38,52,46,.105)"],
        [pts[2][0] - 2, pts[2][1], 2.98, 28, 3.2, "rgba(28,36,32,.085)"],
        [pts[1][0] - 74, pts[1][1] + 7, 2.92, 34, 3.8, "rgba(28,36,32,.105)"],
        [pts[1][0] - 74, pts[1][1] + 7, 2.55, 28, 3.2, "rgba(28,36,32,.085)"],
        [pts[0][0] - 2, pts[0][1] + 14, 1.88, 36, 4.0, "rgba(32,44,38,.105)"],
        [pts[0][0] - 2, pts[0][1] + 14, 2.24, 28, 3.2, "rgba(32,44,38,.082)"],
    ];
    for (const l of leaves) drawBambooLeaf(ctx, ...l);
    ctx.restore();
}

/** 圆角卡片内部装饰：宣纸肌理、角隅泼墨晕染、双层云山、双枝墨竹、顶部温润朱砂黛墨晕带 */
export function drawInkCardDecor(ctx, cardX, cardY, cardW, cardH, cardR = 16) {
    ctx.save();
    roundPath(ctx, cardX, cardY, cardW, cardH, cardR);
    ctx.clip();

    // 柔和温润宣纸底渐变（微带纸面受光层次）
    const sheet = ctx.createLinearGradient(cardX, cardY, cardX + cardW * 0.6, cardY + cardH);
    sheet.addColorStop(0, "#fcf9f2");
    sheet.addColorStop(0.55, INK_PALETTE.card);
    sheet.addColorStop(1, "#f3ecde");
    ctx.fillStyle = sheet;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // 卡片内部极轻的泼墨晕开（留白舒朗，数据区保持明亮）
    drawInkBloom(ctx, cardX + cardW * 0.06, cardY + cardH * 0.06, cardW * 0.28, cardH * 0.42, "62,88,100", 0.075, 101, 5, -0.2);
    drawInkBloom(ctx, cardX + cardW * 0.94, cardY + cardH * 0.14, cardW * 0.24, cardH * 0.36, "94,82,66", 0.055, 211, 5, 0.25);
    drawInkBloom(ctx, cardX + cardW * 0.88, cardY + cardH * 0.92, cardW * 0.34, cardH * 0.44, "54,66,72", 0.07, 307, 6, 0.1);
    drawInkBloom(ctx, cardX + cardW * 0.10, cardY + cardH * 0.94, cardW * 0.26, cardH * 0.32, "128,106,80", 0.055, 409, 5, -0.15);

    // 宣纸纤维
    drawPaperTexture(ctx, cardX, cardY, cardW, cardH, 2048, Math.min(540, Math.round((cardW * cardH) / 1400)), 0.78);

    // 卡片下部云雾山水
    ctx.save();
    ctx.translate(cardX, cardY);
    drawPaintedMountain(ctx, cardW, cardH, cardH - 28, Math.min(108, cardH * 0.27), 2.15, 1.1, "58,76,84", 0.078, 56, 0.045);
    drawMistBand(ctx, cardW, cardH - 42, 42, "249,244,234", 0.45);
    drawPaintedMountain(ctx, cardW, cardH, cardH - 8, Math.min(64, cardH * 0.16), 3.3, 2.95, "40,38,34", 0.068, 38, 0.042);
    ctx.restore();

    // 右上双枝写意墨竹
    drawPaintingBamboo(ctx, cardX, cardY, cardW);

    // 顶部细柔笔韵饰带（朱砂点起 → 黛青 → 淡墨 → 隐入纸色）
    const topBar = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    topBar.addColorStop(0, "rgba(182,54,38,.78)");
    topBar.addColorStop(0.18, "rgba(40,77,94,.66)");
    topBar.addColorStop(0.55, "rgba(34,30,26,.28)");
    topBar.addColorStop(1, "rgba(40,77,94,0)");
    ctx.fillStyle = topBar;
    ctx.fillRect(cardX, cardY, cardW, 3.5);

    // 顶缘极微暖白高光（Material 式微浮雕纸面立体感）
    const rim = ctx.createLinearGradient(0, cardY, 0, cardY + 28);
    rim.addColorStop(0, "rgba(255,253,248,.48)");
    rim.addColorStop(1, "rgba(255,253,248,0)");
    ctx.fillStyle = rim;
    ctx.fillRect(cardX, cardY + 3.5, cardW, 24.5);

    ctx.restore();
}

/** 圆角双线画框（融合现代圆角卡片与传统装裱双线韵味） */
export function drawInkFrame(ctx, cardX, cardY, cardW, cardH, cardR = 16) {
    ctx.save();
    // 外圆角墨线
    roundPath(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, cardR);
    ctx.strokeStyle = "rgba(42,34,26,.24)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 内缩细圆角线
    const ins = 5.5;
    roundPath(ctx, cardX + ins, cardY + ins, cardW - ins * 2, cardH - ins * 2, Math.max(4, cardR - ins));
    ctx.strokeStyle = "rgba(42,34,26,.11)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
}

/** 渐淡毛笔墨线分隔符（微带行笔粗细起伏，两头自然提笔收锋） */
export function drawInkRule(ctx, x1, x2, y, alpha = 0.24) {
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, `rgba(38,32,26,${(alpha * 0.18).toFixed(3)})`);
    grad.addColorStop(0.10, `rgba(38,32,26,${alpha.toFixed(3)})`);
    grad.addColorStop(0.50, `rgba(38,32,26,${(alpha * 1.12).toFixed(3)})`);
    grad.addColorStop(0.90, `rgba(38,32,26,${(alpha * 0.92).toFixed(3)})`);
    grad.addColorStop(1, `rgba(38,32,26,${(alpha * 0.18).toFixed(3)})`);

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineCap = "round";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x1, y + 0.2);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y - 0.35, x2, y + 0.15);
    ctx.stroke();

    // 极细枯笔副线增加手绘温度
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x1 + 12, y + 0.8);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y + 0.35, x2 - 18, y + 0.7);
    ctx.stroke();
    ctx.restore();
}

/** 朱砂方印（轻微斑驳石刻印泥质感） */
export function drawSealStamp(ctx, cx, cy, size, label = "佳绩") {
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.save();
    ctx.shadowColor = "rgba(120,30,20,.22)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    roundPath(ctx, x, y, size, size, 3.5);
    ctx.fillStyle = INK_PALETTE.seal;
    ctx.fill();
    ctx.restore();

    ctx.save();
    const rand = mulberry32(4207);
    for (let i = 0; i < 16; i++) {
        ctx.fillStyle = "rgba(249,244,234,.36)";
        ctx.fillRect(x + rand() * size, y + rand() * size, 0.95, 0.95);
    }
    ctx.fillStyle = "#fcf8f0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const kai = '"STKaiti","KaiTi","Kaiti SC","DFKai-SB","Noto Serif SC",serif';
    if (label.length === 1) {
        ctx.font = `700 ${Math.round(size * 0.64)}px ${kai}`;
        ctx.fillText(label, cx, cy + 0.5);
    } else {
        ctx.font = `700 ${Math.round(size * 0.42)}px ${kai}`;
        ctx.fillText(label[0], cx, cy - size * 0.21);
        ctx.fillText(label[1], cx, cy + size * 0.22);
    }
    ctx.restore();
}
