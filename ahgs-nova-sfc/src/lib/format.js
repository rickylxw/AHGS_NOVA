/* ============ AHGS NOVA · 格式化与通用工具 ============ */
import { store, toast } from "./store";

export function fmtObj(x) {
    return x == null || !isFinite(Number(x)) ? "—" : Number(x).toFixed(4);
}

export function fmtTokens(n) {
    if (n == null || isNaN(n)) return "—";
    n = Number(n);
    if (n >= 1e8) return (n / 1e8).toFixed(2) + "亿";
    if (n >= 1e4) return (n / 1e4).toFixed(1) + "万";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return String(n);
}

/** 服务器返回不带时区标记的 UTC 时间，补 Z 解析 */
export function parseServerTime(iso) {
    if (!iso) return null;
    const s = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : iso + "Z";
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
}

export function fmtTime(iso) {
    const d = parseServerTime(iso);
    if (!d) return iso || "—";
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return "刚刚";
    if (diff < 3600) return Math.floor(diff / 60) + " 分钟前";
    if (diff < 86400) return Math.floor(diff / 3600) + " 小时前";
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + " 天前";
    return d.toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function fullName(e) {
    return (e && (e.display_name || e.username)) || "—";
}

/** 导出文件名时间戳（本地时间，精确到秒），如 20261217_153045 —— 不含冒号，Windows 文件名安全 */
export function fileStamp(d = new Date()) {
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function downloadText(filename, text, mime = "text/csv;charset=utf-8") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: mime }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** 下载本地生成的二进制 Blob（如 Canvas 导出的图片），流程同 downloadText */
export function downloadBlob(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** 复制文本：优先 Clipboard API，不可用/失败时回退 execCommand（非安全上下文）；resolve 为是否成功 */
export function copyText(text) {
    const finish = ok => {
        toast(ok ? "已复制到剪贴板" : "复制失败", ok ? "ok" : "err");
        return ok;
    };
    const p = (navigator.clipboard && navigator.clipboard.writeText)
        ? navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text))
        : Promise.resolve(legacyCopy(text));
    return p.then(finish);
}

function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
        ok = document.execCommand("copy");
    } catch {
        ok = false;
    }
    document.body.removeChild(ta);
    return ok;
}

export function isAscend(problemKey) {
    const p = (store.problems || []).find(p => p.key === problemKey);
    return !p || p.ascend !== false;
}

/** 完整精度原始数值（悬停提示用）：fmtObj 只显示 4 位小数，这里保留全部有效位 */
export function fullNum(x) {
    const n = Number(x);
    return x == null || x === "" || !isFinite(n) ? "—" : String(n);
}
