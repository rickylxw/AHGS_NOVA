/* ============ AHGS NOVA · 图表导出为高清主题 PNG ============ */
import { downloadBlob } from "../lib/format";

function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
}

/** 将图表容器内的 SVG（含可选 HTML 图例）渲染为带标题与主题卡片背景的高清 PNG 并下载 */
export async function exportChartPng(containerEl, { title = "图表", subtitle = "", legend = [], filename = "chart.png" } = {}) {
    if (!containerEl) throw new Error("未找到图表容器");
    const svg = containerEl.querySelector("svg");
    if (!svg) throw new Error("当前暂无可导出的图表");

    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim();
    const dark = (document.documentElement.getAttribute("data-theme") || "dark") !== "light";
    const P = {
        text: v("--text") || "#e8eeff",
        dim: v("--text-dim") || "#9aa8cc",
        faint: v("--text-faint") || "#67769c",
        border: v("--border-strong") || "rgba(148,178,255,.28)",
        card: v("--card") || "#0e1730",
        bgTop: v("--bg") || "#070b17",
        bgBottom: v("--bg-soft") || "#0b1224",
    };

    // 克隆 SVG 并内联所有计算样式（独立 SVG <img> 无法访问页面 CSS 与 var()）
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const vb = (clone.getAttribute("viewBox") || "").trim().split(/\s+/).map(Number);
    const svgW = vb.length === 4 && vb[2] > 0 ? vb[2] : (svg.getBoundingClientRect().width || 780);
    const svgH = vb.length === 4 && vb[3] > 0 ? vb[3] : (svg.getBoundingClientRect().height || 260);
    clone.setAttribute("width", String(svgW));
    clone.setAttribute("height", String(svgH));
    clone.style.color = P.text;

    for (const el of clone.querySelectorAll("*")) {
        const stroke = el.getAttribute("stroke");
        if (stroke === "currentColor") el.setAttribute("stroke", P.text);
        const fill = el.getAttribute("fill");
        if (fill === "currentColor") el.setAttribute("fill", P.text);
        if (el.classList?.contains("axis-text")) {
            el.setAttribute("fill", P.faint);
            el.setAttribute("font-size", "10.5");
            el.setAttribute("font-family", "Consolas, 'Courier New', monospace");
        }
        const st = el.getAttribute("style");
        if (st && st.includes("var(--text)")) {
            el.setAttribute("style", st.replace(/var\(--text\)/g, P.text));
        }
    }

    const svgStr = new XMLSerializer().serializeToString(clone);
    const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);
    const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("图表 SVG 渲染失败"));
        im.src = svgUrl;
    });

    // 若容器无传入 legend 且存在 HTML 图例（如 DonutChart），自动读取文本与颜色圆点
    let legItems = legend;
    if (!legItems.length) {
        const dots = [...containerEl.querySelectorAll(".legend > span")];
        legItems = dots
            .map(sp => {
                const dot = sp.querySelector(".dot");
                const color = dot ? getComputedStyle(dot).backgroundColor : P.dim;
                return { label: sp.textContent.trim(), color };
            })
            .filter(x => x.label);
    }

    const sans = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
    const mono = '"JetBrains Mono",Consolas,monospace';
    const F = {
        title: `700 18px ${sans}`,
        sub: `400 12.5px ${sans}`,
        leg: `500 12.5px ${sans}`,
        foot: `400 12px ${sans}`,
    };

    const isDonut = svgW <= 200 && legItems.length > 0;
    const drawSvgW = isDonut ? 180 : Math.max(720, svgW);
    const drawSvgH = Math.round((svgH / svgW) * drawSvgW);
    const PAD_X = 24;
    const cardW = isDonut ? Math.max(540, drawSvgW + 300) : drawSvgW + PAD_X * 2;
    const legRowH = !isDonut && legItems.length ? 26 : 0;
    const bodyH = isDonut ? Math.max(drawSvgH, legItems.length * 26 + 10) : drawSvgH;
    const cardH = 22 + 26 + legRowH + 10 + bodyH + 14 + 1 + 26 + 14;
    const M = 28;
    const W = cardW + M * 2;
    const H = cardH + M * 2;
    const dpr = 2;

    const cv = document.createElement("canvas");
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext("2d");
    ctx.scale(dpr, dpr);

    // 氛围背景
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, P.bgTop);
    bgGrad.addColorStop(1, P.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    const g1 = ctx.createRadialGradient(W * 0.15, H * 0.1, 0, W * 0.15, H * 0.1, W * 0.55);
    g1.addColorStop(0, dark ? "rgba(34,211,238,.12)" : "rgba(8,145,178,.08)");
    g1.addColorStop(1, "transparent");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const cardX = M;
    const cardY = M;
    ctx.save();
    ctx.shadowColor = dark ? "rgba(0,0,0,.5)" : "rgba(31,51,110,.15)";
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 12;
    rr(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fillStyle = P.card;
    ctx.fill();
    ctx.restore();

    ctx.save();
    rr(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.clip();
    const topBar = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    topBar.addColorStop(0, "#22d3ee");
    topBar.addColorStop(0.6, "#a78bfa");
    topBar.addColorStop(1, "#f472b6");
    ctx.fillStyle = topBar;
    ctx.fillRect(cardX, cardY, cardW, 3.5);
    ctx.restore();

    rr(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.strokeStyle = P.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = "middle";

    const cx0 = cardX + PAD_X;
    const headCY = cardY + 22 + 13;
    ctx.font = F.title;
    ctx.fillStyle = P.text;
    ctx.fillText(title, cx0, headCY);
    if (subtitle) {
        ctx.font = F.sub;
        ctx.fillStyle = P.faint;
        const sw = ctx.measureText(subtitle).width;
        ctx.fillText(subtitle, cardX + cardW - PAD_X - sw, headCY);
    }

    let contentTop = headCY + 13 + 10;
    if (isDonut) {
        const svgY = contentTop + (bodyH - drawSvgH) / 2;
        const svgX = cx0 + 16;
        ctx.drawImage(img, svgX, svgY, drawSvgW, drawSvgH);
        const lx = svgX + drawSvgW + 34;
        let ly = contentTop + (bodyH - legItems.length * 26) / 2 + 13;
        ctx.font = F.leg;
        for (const it of legItems) {
            ctx.beginPath();
            ctx.arc(lx + 5, ly, 5, 0, Math.PI * 2);
            ctx.fillStyle = it.color;
            ctx.fill();
            ctx.fillStyle = P.dim;
            ctx.fillText(it.label, lx + 16, ly);
            ly += 26;
        }
    } else {
        if (legItems.length) {
            let lx = cx0;
            const ly = contentTop + 10;
            ctx.font = F.leg;
            for (const it of legItems) {
                ctx.beginPath();
                ctx.arc(lx + 5, ly, 4.5, 0, Math.PI * 2);
                ctx.fillStyle = it.color;
                ctx.fill();
                ctx.fillStyle = P.dim;
                ctx.fillText(it.label, lx + 14, ly);
                lx += 14 + ctx.measureText(it.label).width + 18;
            }
            contentTop += legRowH;
        }
        ctx.drawImage(img, cx0, contentTop, drawSvgW, drawSvgH);
    }

    const footLineY = cardY + cardH - 14 - 26;
    ctx.strokeStyle = P.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx0, footLineY);
    ctx.lineTo(cardX + cardW - PAD_X, footLineY);
    ctx.stroke();

    const now = new Date();
    const ts = `${now.toLocaleDateString("zh-CN")} ${now.toLocaleTimeString("zh-CN", { hour12: false })}`;
    const footCY = footLineY + 18;
    ctx.font = `400 12px ${mono}`;
    ctx.fillStyle = P.faint;
    ctx.fillText(ts, cx0, footCY);
    ctx.font = F.foot;
    const brand = "AHGS NOVA · 图表快照";
    ctx.fillText(brand, cardX + cardW - PAD_X - ctx.measureText(brand).width, footCY);

    const blob = await new Promise(res => cv.toBlob(res, "image/png"));
    if (!blob) throw new Error("画布导出失败");
    downloadBlob(filename, blob);
}
