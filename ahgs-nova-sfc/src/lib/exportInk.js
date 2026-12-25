/* ============ 成绩图导出 · 水墨主题（Canvas 手绘宣纸与山水点缀） ============ */

/** 墨分五色与丹青配色（亮色宣纸底，保证表格数据清晰可读） */
export const INK_PALETTE = {
    text: "#1e1b18",       // 焦墨 / 浓墨：主文字
    dim: "#544e46",        // 重墨：次要文字
    faint: "#8c8376",      // 淡墨：辅助与未参加
    accent: "#2c4f5f",     // 黛蓝 / 石青
    accent2: "#4b6b7c",    // 花青
    seal: "#b83b2a",       // 朱砂印泥
    good: "#2e6e58",       // 石绿 / 松绿
    bad: "#a63228",        // 绛红
    gold: "#9e6d24",       // 泥金 / 赭石（第 1 名）
    silver: "#505a64",     // 青灰墨（第 2 名）
    bronze: "#8c5535",     // 熟褐（第 3 名）
    border: "rgba(42,36,30,.24)",
    borderSoft: "rgba(42,36,30,.12)",
    rowLine: "rgba(42,36,30,.085)",
    card: "#f9f5ed",       // 素净宣纸
    card2: "#efe8da",      // 微暖熟宣
    bgTop: "#efe9dd",      // 画芯外底上（淡米宣）
    bgBottom: "#e4dbca",   // 画芯外底下（古宣）
};

export const INK_FW_THEME = {
    custom: ["#2d6452", "rgba(46,110,88,.085)"],
    ahg: ["#365568", "rgba(44,79,95,.085)"],
};

export const INK_PILL_BG = {
    1: "rgba(184,59,42,.08)",
    2: "rgba(80,90,100,.08)",
    3: "rgba(140,85,53,.08)",
    def: "rgba(44,79,95,.075)",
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

/** 叠加宣纸纤维与极淡墨晕斑点，避免大面积纯色发平 */
function drawPaperTexture(ctx, x, y, w, h, seed, fiberCount, alphaScale = 1) {
    const rand = mulberry32(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // 极细宣纸纤维
    ctx.lineCap = "round";
    for (let i = 0; i < fiberCount; i++) {
        const fx = x + rand() * w;
        const fy = y + rand() * h;
        const len = 4 + rand() * 18;
        const ang = (rand() - 0.5) * Math.PI * 0.5 + (rand() < 0.25 ? Math.PI * 0.5 : 0);
        const cx = fx + Math.cos(ang + 0.18) * len * 0.5;
        const cy = fy + Math.sin(ang + 0.18) * len * 0.5;
        const ex = fx + Math.cos(ang) * len;
        const ey = fy + Math.sin(ang) * len;
        const isDark = rand() > 0.35;
        ctx.strokeStyle = isDark
            ? `rgba(110,94,72,${(0.018 + rand() * 0.025) * alphaScale})`
            : `rgba(255,252,244,${(0.08 + rand() * 0.08) * alphaScale})`;
        ctx.lineWidth = 0.5 + rand() * 0.7;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();
    }

    // 零星极淡茶斑/纸浆颗粒
    const speckCount = Math.round(fiberCount * 0.35);
    for (let i = 0; i < speckCount; i++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        const r = 0.4 + rand() * 1.1;
        ctx.fillStyle = `rgba(92,78,60,${(0.022 + rand() * 0.03) * alphaScale})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

/** 绘制一层柔和远山剪影（底部自然化入云雾） */
function drawMountainLayer(ctx, w, h, baseY, amp, freq, phase, colorRgb, topAlpha, fadeDepth) {
    const step = 12;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let px = 0; px <= w + step; px += step) {
        const t = px / w;
        // 叠加不同频率形成连绵山峦与缓坡留白
        const ridge =
            Math.sin(t * Math.PI * freq + phase) * 0.58 +
            Math.sin(t * Math.PI * freq * 2.15 + phase * 1.7 + 0.8) * 0.28 +
            Math.sin(t * Math.PI * freq * 4.3 + phase * 0.6) * 0.14;
        const envelope = 0.55 + 0.45 * Math.sin(t * Math.PI);
        const py = baseY - (ridge * 0.5 + 0.5) * amp * envelope;
        ctx.lineTo(px, py);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(h, baseY + fadeDepth));
    grad.addColorStop(0, `rgba(${colorRgb},${topAlpha})`);
    grad.addColorStop(0.55, `rgba(${colorRgb},${(topAlpha * 0.45).toFixed(4)})`);
    grad.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
}

/** 外层画布背景：古宣纸底 + 晕染水汽 + 四角远山微露 */
export function drawInkBackdrop(ctx, W, H) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, INK_PALETTE.bgTop);
    bgGrad.addColorStop(0.5, "#ece5d8");
    bgGrad.addColorStop(1, INK_PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 淡墨水晕（替代现代风的青/紫霓虹光晕）
    const g1 = ctx.createRadialGradient(W * 0.12, H * 0.08, 0, W * 0.12, H * 0.08, W * 0.55);
    g1.addColorStop(0, "rgba(75,107,124,.09)");
    g1.addColorStop(1, "transparent");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.88, H * 0.92, 0, W * 0.88, H * 0.92, W * 0.52);
    g2.addColorStop(0, "rgba(110,92,70,.10)");
    g2.addColorStop(1, "transparent");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 远山微露于画幅下部（三层晕染，层次分明而留白舒朗）
    drawMountainLayer(ctx, W, H, H - 30, 118, 2.0, 0.55, "64,76,82", 0.095, 72);
    drawMountainLayer(ctx, W, H, H - 16, 86, 2.8, 1.9, "50,58,62", 0.115, 58);
    drawMountainLayer(ctx, W, H, H - 4, 52, 3.6, 3.25, "38,36,32", 0.125, 40);

    // 四周轻微做旧暗角
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.32, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(92,74,52,.075)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    drawPaperTexture(ctx, 0, 0, W, H, 1024, Math.min(520, Math.round((W * H) / 1400)), 0.9);
}

/** 一片毛笔水墨竹叶（中段饱满，两头尖收） */
function drawBambooLeaf(ctx, x, y, angle, len, width, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.32, -width, len, width * 0.1);
    ctx.quadraticCurveTo(len * 0.35, width * 0.72, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
}

/** 右上留白处的极淡墨竹剪影 */
function drawSubtleBamboo(ctx, cardX, cardY, cardW) {
    const startX = cardX + cardW - 22;
    const startY = cardY - 4;
    ctx.save();
    ctx.lineCap = "round";

    // 主枝（三节轻弧）
    const pts = [
        [startX + 18, startY + 2],
        [startX - 18, startY + 42],
        [startX - 58, startY + 86],
        [startX - 96, startY + 124],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        ctx.strokeStyle = `rgba(38,44,40,${0.14 - i * 0.022})`;
        ctx.lineWidth = 2.5 - i * 0.55;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // 竹节微顿
        ctx.strokeStyle = `rgba(38,44,40,${0.17 - i * 0.025})`;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(x2 - 3.5, y2 - 1.5);
        ctx.lineTo(x2 + 3.5, y2 + 1.5);
        ctx.stroke();
    }

    // 右上细枝
    ctx.strokeStyle = "rgba(38,44,40,.105)";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(pts[1][0], pts[1][1]);
    ctx.quadraticCurveTo(pts[1][0] - 46, pts[1][1] - 4, pts[1][0] - 92, pts[1][1] + 10);
    ctx.stroke();

    // 疏落竹叶（浓淡相间，自然垂落）
    const leaves = [
        [pts[1][0] - 6, pts[1][1] + 2, 2.55, 44, 4.8, "rgba(32,40,36,.135)"],
        [pts[1][0] - 6, pts[1][1] + 2, 2.88, 38, 4.2, "rgba(44,58,52,.105)"],
        [pts[1][0] - 6, pts[1][1] + 2, 2.18, 30, 3.6, "rgba(32,40,36,.095)"],
        [pts[2][0] - 2, pts[2][1], 2.68, 40, 4.4, "rgba(32,40,36,.115)"],
        [pts[2][0] - 2, pts[2][1], 2.34, 32, 3.7, "rgba(44,58,52,.088)"],
        [pts[1][0] - 72, pts[1][1] + 6, 2.95, 32, 3.5, "rgba(32,40,36,.085)"],
        [pts[1][0] - 72, pts[1][1] + 6, 2.58, 26, 3.0, "rgba(32,40,36,.072)"],
        [pts[0][0] - 2, pts[0][1] + 14, 1.88, 34, 3.8, "rgba(36,46,42,.082)"],
        [pts[0][0] - 2, pts[0][1] + 14, 2.22, 26, 3.1, "rgba(36,46,42,.065)"],
    ];
    for (const l of leaves) drawBambooLeaf(ctx, ...l);
    ctx.restore();
}

/** 卡片内部装饰：宣纸肌理、右上淡竹、右下远山、顶部朱砂黛墨双韵饰线 */
export function drawInkCardDecor(ctx, cardX, cardY, cardW, cardH) {
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cardX, cardY, cardW, cardH, 2);
    else ctx.rect(cardX, cardY, cardW, cardH);
    ctx.clip();

    // 卡片宣纸肌理
    drawPaperTexture(ctx, cardX, cardY, cardW, cardH, 2048, Math.min(480, Math.round((cardW * cardH) / 1600)), 0.72);

    // 极淡云雾山水落于卡片下部留白处（柔和晕染，不干扰数据阅读）
    ctx.save();
    ctx.translate(cardX, cardY);
    drawMountainLayer(ctx, cardW, cardH, cardH - 22, Math.min(96, cardH * 0.24), 2.3, 1.25, "54,68,74", 0.062, 52);
    drawMountainLayer(ctx, cardW, cardH, cardH - 6, Math.min(60, cardH * 0.15), 3.4, 3.05, "40,38,34", 0.052, 36);
    ctx.restore();

    // 右上淡墨竹枝
    drawSubtleBamboo(ctx, cardX, cardY, cardW);

    // 顶部细饰线：落于内框上方，朱砂点题后渐入黛墨再淡出
    const topBar = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    topBar.addColorStop(0, "rgba(184,59,42,.72)");
    topBar.addColorStop(0.16, "rgba(44,79,95,.62)");
    topBar.addColorStop(0.55, "rgba(30,27,24,.26)");
    topBar.addColorStop(1, "rgba(44,79,95,.04)");
    ctx.fillStyle = topBar;
    ctx.fillRect(cardX, cardY, cardW, 2.5);

    ctx.restore();
}

/** 传统双线画框 + 四角简洁折角线纹 */
export function drawInkFrame(ctx, cardX, cardY, cardW, cardH) {
    ctx.save();
    // 外框
    ctx.strokeStyle = "rgba(42,36,30,.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);

    // 内细框
    const ins = 5.5;
    ctx.strokeStyle = "rgba(42,36,30,.13)";
    ctx.lineWidth = 0.8;
    ctx.strokeRect(cardX + ins, cardY + ins, cardW - ins * 2, cardH - ins * 2);

    // 四角 L 形小折角（点到为止，古雅利落）
    const L = 12;
    ctx.strokeStyle = "rgba(42,36,30,.36)";
    ctx.lineWidth = 1.2;
    const corners = [
        [cardX + ins, cardY + ins, 1, 1],
        [cardX + cardW - ins, cardY + ins, -1, 1],
        [cardX + ins, cardY + cardH - ins, 1, -1],
        [cardX + cardW - ins, cardY + cardH - ins, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * L);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * L, cy);
        ctx.stroke();
    }
    ctx.restore();
}

/** 渐淡墨线分隔符（两头轻收，中间沉稳） */
export function drawInkRule(ctx, x1, x2, y, alpha = 0.24) {
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, `rgba(42,36,30,${(alpha * 0.35).toFixed(3)})`);
    grad.addColorStop(0.12, `rgba(42,36,30,${alpha.toFixed(3)})`);
    grad.addColorStop(0.88, `rgba(42,36,30,${alpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(42,36,30,${(alpha * 0.35).toFixed(3)})`);
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
}

/** 朱砂方印（页脚落款点睛） */
export function drawSealStamp(ctx, cx, cy, size, label = "佳绩") {
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.save();
    // 印底（微圆角朱红方印）
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, size, size, 2.5);
    else ctx.rect(x, y, size, size);
    ctx.fillStyle = INK_PALETTE.seal;
    ctx.fill();

    // 轻微斑驳印泥质感（细小白点）
    const rand = mulberry32(4207);
    for (let i = 0; i < 12; i++) {
        ctx.fillStyle = "rgba(249,245,237,.35)";
        ctx.fillRect(x + rand() * size, y + rand() * size, 0.9, 0.9);
    }

    // 印文
    ctx.fillStyle = "#f9f5ed";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const serif = '"STKaiti","KaiTi","Kaiti SC","Noto Serif SC","Songti SC","SimSun",serif';
    if (label.length === 1) {
        ctx.font = `700 ${Math.round(size * 0.62)}px ${serif}`;
        ctx.fillText(label, cx, cy + 0.5);
    } else {
        ctx.font = `700 ${Math.round(size * 0.42)}px ${serif}`;
        ctx.fillText(label[0], cx, cy - size * 0.2);
        ctx.fillText(label[1], cx, cy + size * 0.22);
    }
    ctx.restore();
}
