/* ============ AHGS NOVA · 响应式全局状态与全局动作 ============ */
import { reactive } from "vue";
import { LS } from "./constants";
import { getStoredUser } from "./api";

/** 成绩图导出风格的可选值：auto 跟随当前明暗主题（默认）/ light / dark / ink（水墨宣纸） */
const EXPORT_THEMES = new Set(["auto", "light", "dark", "ink"]);
const normExportTheme = t => (EXPORT_THEMES.has(t) ? t : "auto");

export const store = reactive({
    problems: [],
    theme: localStorage.getItem(LS.theme) || "dark",
    /** 成绩图导出风格（见 EXPORT_THEMES）：与 theme 一样记在 localStorage，各处下拉共用 */
    exportTheme: normExportTheme(localStorage.getItem(LS.exportTheme)),
    user: getStoredUser(),
    /** 登录/登出等会改变全局数据的动作 +1，强制重建路由视图 */
    viewVer: 0,
    /** 抽屉：{ comp, props } 或 null */
    drawer: null,
    loginModal: false,
    toasts: [],
});

let toastSeq = 0;

export function toast(msg, kind = "") {
    const id = ++toastSeq;
    store.toasts.push({ id, msg, kind });
    setTimeout(() => {
        const i = store.toasts.findIndex(t => t.id === id);
        if (i >= 0) store.toasts.splice(i, 1);
    }, 2600);
}

export function setSession(token, user) {
    if (token) localStorage.setItem(LS.token, token);
    if (user) {
        localStorage.setItem(LS.user, JSON.stringify(user));
        store.user = user;
    }
}

export function clearSession() {
    localStorage.removeItem(LS.token);
    localStorage.removeItem(LS.user);
    store.user = null;
}

/** 主动退出登录：清空会话并强制路由视图重建（受登录门控的页面会显示登录提示） */
export function logout() {
    clearSession();
    store.viewVer = (store.viewVer || 0) + 1;
}

/* ---------- 抽屉动作 ---------- */
export function openSubmissionDrawer(id) {
    store.drawer = { comp: "sub-detail", props: { sid: String(id) } };
}

export function openUserDrawer(uid) {
    store.drawer = { comp: "user-profile", props: { uid } };
}

export function openHeurDrawer(h, gen, idx) {
    store.drawer = { comp: "heur-detail", props: { h, gen, idx } };
}

export function closeDrawer() {
    store.drawer = null;
}

/* ---------- 主题 ---------- */
export function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(LS.theme, theme);
}

/* ---------- 成绩图导出风格（与主题同一套持久化：store + localStorage） ---------- */
export function setExportTheme(t) {
    store.exportTheme = normExportTheme(t);
    localStorage.setItem(LS.exportTheme, store.exportTheme);
}

// 其它标签页改写后实时跟进。storage 事件只在对端文档触发，这里不回写，不会形成回路；
// key 为 null 表示对端执行了 localStorage.clear()，一并回落默认值
window.addEventListener("storage", e => {
    if (e.key === LS.exportTheme || e.key === null) store.exportTheme = normExportTheme(e.newValue);
});
