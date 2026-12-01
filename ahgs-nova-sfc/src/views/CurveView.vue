<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { api, fetchInstances, fetchRecentSubmissions, getToken } from "../lib/api";
import { createRunStream } from "../lib/runStream";
import { FW_LABEL, MAINTENANCE_PAUSE_HINT, STATUS_ACTIVE, STATUS_LABEL, ERROR_CATEGORY, isViolationFlag, isReviewPendingFlag, REVIEW_PENDING_LABEL, STOP_REASON_KIND } from "../lib/constants";
import { store, toast, openHeurDrawer } from "../lib/store";
import { fmtObj, fmtTokens, fmtTime, fullName, isAscend, fullNum } from "../lib/format";
import LineChart from "../charts/LineChart.vue";
import BarChart from "../charts/BarChart.vue";
import { exportChartPng } from "../charts/exportChart";
import KeywordInsight from "../components/KeywordInsight.vue";
import CopyButton from "../components/CopyButton.vue";
import CodeBlock from "../components/CodeBlock.vue";
import Avatar from "../components/Avatar.vue";
import FwBadge from "../components/FwBadge.vue";
import EmptyState from "../components/EmptyState.vue";

const props = defineProps({ params: { type: URLSearchParams, default: () => new URLSearchParams() } });

/* 数据来源两种：
   - run:  /api/evolution/{id}/status + /results + /population（实时、可控、自动刷新）
   - submission: /api/submissions/{id} + /record（静态、含每代个体明细）
   路由名保持 curve，兼容旧链接 #/curve?id=xx */
const runs = ref([]);
const mySubs = ref([]);
const recent = ref([]);
const recentRuns = computed(() => runs.value.slice(0, 6));
const runSel = ref("");
const mineSel = ref("");
const recentSel = ref("");
const manualType = ref("submission");
const manualId = ref("");
const source = ref(null); // {type:'run'|'submission', id}
const state = ref("idle");
const loadErr = ref("");
const err401 = ref(false);

// run 模式
const status = ref({});
const results = ref(null);
const pop = ref(null);
const ctrlBusy = ref(false);
const ctrlAction = ref(""); // 正在执行的 ctrl 动作 / "instance"（保存实例），用于按钮文案切换
const savingPrompt = ref(false);
const ctrlErr = ref("");
const promptOpen = ref(false);
const promptText = ref("");
const promptIsCode = ref(false);
const promptState = ref("");
const monitorKeyOverride = ref(null);
let pollTimer = null;
let runsTimer = null; // 最近 Run 卡片轻量轮询

// submission 模式
const rec = ref(null);

// 我在各赛道的名次（用于“与自己最优对比”）
const myRanks = ref([]);
// 我在公开榜单中的条目（/api/ranking/{key} 按 user_id 联出）。
// /api/ranking/me 的条目缺 ranking_score 且名次可能滞后（2026-10-30 实测，同 MineView），
// 会导致“与自己最优对比”把 holdout 正常的赛道误标为「暂无有效排名分」，
// 故有效性/名次一律优先用公开榜单联出的条目，me 接口仅作兜底。
const ownRankMap = ref(new Map()); // problem_key -> 我在公开榜单的 entry
// 平台实例（含每次进化的完整配置，通过 run_id 关联到 Run）
const instances = ref([]);

/** 拉取我的任务列表（最近 Run 卡片 / Run 下拉 / 任务弹窗共用）。返回是否成功。 */
async function refreshRuns() {
    if (!getToken()) return false;
    try {
        const r = await api("/api/evolution/my");
        runs.value = r.runs ?? [];
        return true;
    } catch {
        return false; // 静默失败：卡片保持旧数据，等下次轮询
    }
}

onMounted(() => {
    const runP = props.params.get("run");
    const idP = props.params.get("id");
    // 优先并行拉取目标 Run / 提交，避免被下拉列表和全赛道排行榜串行阻塞
    if (runP) {
        source.value = { type: "run", id: Number(runP) };
        runSel.value = runP;
        state.value = "loading";
        loadRun();
    } else if (idP) {
        source.value = { type: "submission", id: idP };
        state.value = "loading";
        loadSubmission(idP);
    }

    refreshRuns();
    if (getToken()) {
        api("/api/submissions/my").then(r => (mySubs.value = r.submissions ?? [])).catch(() => {});
        api("/api/ranking/me").then(r => (myRanks.value = r.entries ?? [])).catch(() => {});
        fetchInstances().then(list => (instances.value = list)).catch(() => {});
        loadOwnBoardEntries();
    }
    fetchRecentSubmissions({ page: 1, pageSize: 50, sort: "time" })
        .then(r => (recent.value = r.submissions ?? []))
        .catch(() => {});

    // 最近 Run 卡片实时性：任务状态在服务器后台自行推进（排队→运行→评估→完成），
    // 仅挂载时拉一次会一直停在旧状态；轻量轮询（10s），页面不可见时跳过
    runsTimer = setInterval(() => {
        if (!document.hidden && getToken()) refreshRuns();
    }, 10000);
});

/** 从各赛道公开榜单联出我自己的条目（内置赛道才有公开榜，自定义赛道跳过走 me 兜底） */
async function loadOwnBoardEntries() {
    const myId = store.user?.id ?? null;
    if (myId == null) return;
    const lists = await Promise.all(
        store.problems.map(p => api("/api/ranking/" + p.key).then(r => r.entries ?? []).catch(() => []))
    );
    const own = new Map();
    store.problems.forEach((p, i) => {
        const mine = (lists[i] ?? []).find(e => e.user_id === myId);
        if (mine) own.set(p.key, mine);
    });
    ownRankMap.value = own;
}
onUnmounted(() => {
    if (pollTimer) clearInterval(pollTimer);
    if (runsTimer) clearInterval(runsTimer);
    runStream?.close();
});

function pickRun() {
    if (runSel.value) {
        mineSel.value = recentSel.value = "";
        loadSource("run", Number(runSel.value));
    }
}

/** 一键分析最近 Run */
function openRun(r) {
    runSel.value = String(r.run_id);
    mineSel.value = recentSel.value = "";
    loadSource("run", r.run_id);
}

function isCurrentRun(id) {
    return isRunMode.value && source.value?.id === id;
}

/* ---------- 我的任务弹窗（对齐官方 /my-tasks：后台任务状态一览 + 取消排队） ---------- */
const tasksOpen = ref(false);
const tasksTab = ref("active"); // active | completed | failed | violation
const tasksLoading = ref(false);
const tasksErr = ref("");
const cancelBusy = ref(0); // 正在取消排队的 run_id

/** 与官方一致的四组：进行中（queued/pending/running/paused/evaluating）、
 *  已完成、失败/停止（其余终态）、违规（review_flag 命中） */
const taskGroups = computed(() => {
    const active = [], completed = [], failed = [], violation = [];
    for (const r of runs.value) {
        if (STATUS_ACTIVE.has(r.status)) { active.push(r); continue; }
        if (isViolationFlag(r.review_flag)) { violation.push(r); continue; }
        if (r.status === "completed") completed.push(r);
        else failed.push(r);
    }
    const byNewest = a => a.slice().sort((x, y) => (Number(y.run_id) || 0) - (Number(x.run_id) || 0));
    return { active: byNewest(active), completed: byNewest(completed), failed: byNewest(failed), violation: byNewest(violation) };
});
const taskRows = computed(() => taskGroups.value[tasksTab.value] ?? []);
const activeTaskCount = computed(() => taskGroups.value.active.length);

/** 打开任务弹窗并刷新任务列表 */
async function openTasks() {
    tasksOpen.value = true;
    await refreshTasks();
}

async function refreshTasks() {
    tasksLoading.value = true;
    tasksErr.value = "";
    const ok = await refreshRuns();
    if (!ok) tasksErr.value = "任务加载失败，请重试。";
    tasksLoading.value = false;
}

/** 取消排队（DELETE /api/evolution/{id}/queue，仅 queued 可用） */
async function cancelTaskQueue(runId) {
    if (cancelBusy.value) return;
    cancelBusy.value = runId;
    try {
        await api(`/api/evolution/${runId}/queue`, { method: "DELETE" });
        toast(`任务 #${runId} 已取消排队`, "ok");
        await refreshTasks();
    } catch (e) {
        toast("取消排队失败：" + e.message, "err");
    } finally {
        cancelBusy.value = 0;
    }
}

/** 从任务列表打开该 Run 的实时监控 */
function openTaskRun(r) {
    tasksOpen.value = false;
    openRun(r);
}

function pickMine() {
    if (mineSel.value) {
        runSel.value = recentSel.value = "";
        loadSource("submission", mineSel.value);
    }
}

function pickRecent() {
    if (recentSel.value) {
        runSel.value = mineSel.value = "";
        loadSource("submission", recentSel.value);
    }
}

function goManual() {
    const id = String(manualId.value).trim();
    if (!id) {
        toast("请输入 ID", "err");
        return;
    }
    runSel.value = mineSel.value = recentSel.value = "";
    loadSource(manualType.value, manualType.value === "run" ? Number(id) : id);
}

function loadSource(type, id) {
    source.value = { type, id };
    state.value = "loading";
    loadErr.value = "";
    err401.value = false;
    results.value = null;
    pop.value = null;
    rec.value = null;
    status.value = {};
    resetRunStream();
    try {
        // 注意用 window.history：模板作用域内有同名 history 计算属性
        window.history.replaceState(null, "", type === "run" ? `#/curve?run=${id}` : `#/curve?id=${id}`);
    } catch { /* ignore */ }
    if (type === "run") loadRun();
    else loadSubmission(id);
}

/* ---------- run 模式 ---------- */
const isRunMode = computed(() => source.value?.type === "run");
const runProblemKey = computed(() => {
    const fromList = runs.value.find(r => r.run_id === source.value?.id)?.problem_key;
    return monitorKeyOverride.value ?? fromList ?? null;
});

async function loadRun() {
    try {
        status.value = await api(`/api/evolution/${source.value.id}/status`);
        await loadRunResults();
        state.value = "done";
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = setInterval(async () => {
            if (!source.value || source.value.type !== "run") return;
            try {
                const st = await api(`/api/evolution/${source.value.id}/status`);
                status.value = st;
                await loadRunResults();
                if (!STATUS_ACTIVE.has(st.status) && pollTimer) {
                    clearInterval(pollTimer);
                    pollTimer = null;
                    refreshRuns(); // 该 Run 到达终态：立刻刷新最近 Run 卡片的状态徽标
                }
            } catch { /* ignore */ }
        }, 3000);
    } catch (e) {
        state.value = "idle";
        loadErr.value = e.message;
        err401.value = e.status === 401;
    }
}

async function loadRunResults() {
    try {
        results.value = await api(`/api/evolution/${source.value.id}/results`);
    } catch { /* ignore */ }
    try {
        pop.value = await api(`/api/evolution/${source.value.id}/population`);
    } catch { /* ignore */ }
}

/* ---------- 实时输出流（官方 /api/evolution/{id}/stream：任务运行期间逐 token 展示 LLM 输出） ---------- */
const streamText = ref("");
const streamState = ref("idle"); // idle | connecting | live | reconnecting | ended
const streamBox = ref(null);
const streamOpen = ref(false); // 默认收起，点头部展开（官方 evo-llm-toggle 同交互）
let runStream = null;
let streamRunId = null;

/** 仅当监控的是进行中 Run 时建立流连接；终态/切走即断开（保留已收到的输出并标记结束） */
const streamTarget = computed(() =>
    source.value?.type === "run" && STATUS_ACTIVE.has(status.value.status) ? source.value.id : null);

function resetRunStream() {
    runStream?.close();
    runStream = null;
    streamRunId = null;
    streamText.value = "";
    streamState.value = "idle";
}

function startRunStream(runId) {
    if (streamRunId === runId && runStream) return;
    resetRunStream();
    streamRunId = runId;
    streamState.value = "connecting";
    runStream = createRunStream(runId, {
        onText: d => { streamText.value += d; },
        onState: s => { streamState.value = s; },
    });
}

watch(streamTarget, t => {
    if (t != null) startRunStream(t);
    else if (runStream) {
        // Run 到达终态：断开连接，保留已收到的输出，徽标转「已结束」
        runStream.close();
        runStream = null;
        streamRunId = null;
        streamState.value = "ended";
    }
});

/* 输出增长时贴底滚动 */
watch(streamText, () => {
    nextTick(() => {
        const el = streamBox.value;
        if (el) el.scrollTop = el.scrollHeight;
    });
});

const streamBadge = computed(() => {
    if (status.value.status === "paused") return { cls: "rs-idle", dot: "", label: "已暂停" };
    switch (streamState.value) {
        case "live": return { cls: "rs-live", dot: "dot-live", label: "实时输出中" };
        case "connecting": return { cls: "rs-warn", dot: "dot-warn", label: "连接中" };
        case "reconnecting": return { cls: "rs-warn", dot: "dot-warn", label: "重连中" };
        case "ended": return { cls: "rs-idle", dot: "", label: "已结束" };
        default: return { cls: "rs-idle", dot: "", label: "未连接" };
    }
});

const streamEmptyHint = computed(() => {
    if (status.value.status === "paused") return "任务已暂停，继续后恢复输出";
    switch (streamState.value) {
        case "reconnecting": return "连接中断，正在重连…";
        case "connecting": return "正在连接实时输出…";
        case "ended": return "本次输出已结束";
        default: return "等待模型输出…";
    }
});

const history = computed(() => results.value?.history ?? []);
const lastHistory = computed(() => history.value.at(-1) ?? {});
const hasVariance = computed(() => history.value.some(h => h.variance != null));
const bestHeur = computed(() => results.value?.best_heuristic ?? null);
const top3 = computed(() => lastHistory.value.top3 ?? []);
const tokenHistory = computed(() => results.value?.token_history ?? []);
const lastTok = computed(() => tokenHistory.value.at(-1) ?? {});
const popAsc = computed(() => isAscend(runProblemKey.value));
const popHeurs = computed(() =>
    (pop.value?.heuristics ?? []).slice().sort((a, b) => {
        const x = Number(a?.objective);
        const y = Number(b?.objective);
        if (!isFinite(x) && !isFinite(y)) return 0;
        if (!isFinite(x)) return 1;
        if (!isFinite(y)) return -1;
        return popAsc.value ? x - y : y - x;
    })
);
const popBest = computed(() => {
    const objs = popHeurs.value.map(h => Number(h?.objective)).filter(isFinite);
    return objs.length ? (popAsc.value ? Math.min(...objs) : Math.max(...objs)) : null;
});
const popBarItems = computed(() =>
    popHeurs.value.map((h, i) => ({
        label: String(i + 1),
        value: Number(h?.objective ?? 0),
        tip: h?.concept || `个体 ${i + 1}`,
    }))
);
const top3BarItems = computed(() =>
    top3.value.map((t, i) => ({
        label: "#" + (i + 1),
        value: Number(t.objective),
        tip: t.concept || `#${i + 1}`,
    }))
);
const genXFormat = x => "第" + Math.round(x) + "代";
const pt = (h, i, key) => ({
    x: h.generation ?? i,
    y: h[key],
    label: "第 " + (h.generation ?? i) + " 代",
});
// 方差数量级常远大于最优/均值，拆到独立坐标的单独图，避免压扁主曲线
const histSeries = computed(() => [
    { name: "最优", color: "#22d3ee", points: history.value.map((h, i) => pt(h, i, "best_objective")).filter(p => p.y != null) },
    { name: "均值", color: "#a78bfa", points: history.value.map((h, i) => pt(h, i, "avg_objective")).filter(p => p.y != null) },
]);
const varianceSeries = computed(() => [
    {
        name: "方差",
        color: "#fb7185",
        points: history.value.map((h, i) => pt(h, i, "variance")).filter(p => p.y != null),
    },
]);
const tokDeltaItems = computed(() =>
    tokenHistory.value.map((t, i) => ({
        label: String(t.generation ?? i),
        value: Math.max(0, (t.total_tokens ?? 0) - (i > 0 ? tokenHistory.value[i - 1].total_tokens ?? 0 : 0)),
        tip: `第 ${t.generation ?? i} 代消耗`,
    }))
);
const isActive = computed(() => STATUS_ACTIVE.has(status.value.status));

// 失败原因（官方 2026-10 起 failed 的 Run 携带 error_* 字段）
const failCategory = computed(() => {
    const c = status.value.error_category;
    return c ? (ERROR_CATEGORY[c] ?? c) : "";
});
const failDetail = computed(() => {
    if (status.value.error_message) return status.value.error_message;
    const ctx = status.value.error_context;
    if (ctx == null) return "";
    try {
        return JSON.stringify(ctx, null, 2);
    } catch {
        return String(ctx);
    }
});
const failAt = computed(() => {
    const t = status.value.error_occurred_at;
    return t ? fmtTime(t) : "";
});

const CTRL_MSG = {
    stop: "已停止",
    pause: "已暂停",
    resume: "已继续",
    submit: "当前最优已提交到排行榜",
};

async function ctrl(action) {
    if (!source.value || ctrlBusy.value) return;
    ctrlErr.value = "";
    ctrlBusy.value = true;
    ctrlAction.value = action;
    try {
        await api(`/api/evolution/${source.value.id}/${action}`, { method: "POST" });
        toast(CTRL_MSG[action] ?? "操作成功", "ok");
        try {
            status.value = await api(`/api/evolution/${source.value.id}/status`);
        } catch { /* ignore */ }
        loadRunResults();
        refreshRuns(); // 暂停/继续/停止/提交改变任务状态：最近 Run 卡片即时同步
    } catch (e) {
        ctrlErr.value = (action === "submit" ? "提交失败：" : "操作失败：") + e.message;
        toast(ctrlErr.value, "err");
    } finally {
        ctrlBusy.value = false;
        ctrlAction.value = "";
    }
}

/** 官方 2026-10-23 起 queued（排队中）的 Run 可取消排队 */
async function cancelQueue() {
    if (!source.value || ctrlBusy.value) return;
    ctrlErr.value = "";
    ctrlBusy.value = true;
    ctrlAction.value = "cancelQueue";
    try {
        await api(`/api/evolution/${source.value.id}/queue`, { method: "DELETE" });
        toast("已取消排队", "ok");
        try {
            status.value = await api(`/api/evolution/${source.value.id}/status`);
        } catch { /* ignore */ }
        refreshRuns(); // 取消排队后卡片状态即时同步
    } catch (e) {
        ctrlErr.value = "操作失败：" + e.message;
        toast(ctrlErr.value, "err");
    } finally {
        ctrlBusy.value = false;
        ctrlAction.value = "";
    }
}

async function saveInstance() {
    if (ctrlBusy.value) return;
    ctrlErr.value = "";
    ctrlBusy.value = true;
    ctrlAction.value = "instance";
    try {
        const snapshot = pop.value?.heuristics
            ? [{
                generation: pop.value.generation ?? 0,
                heuristics: (pop.value.heuristics ?? []).map(h => {
                    const feats = h.features ?? h.feature ?? [];
                    return {
                        concept: h.concept,
                        algorithm: h.algorithm,
                        features: feats,
                        feature: feats,
                        objective: h.objective == null || h.objective === Infinity ? null : h.objective,
                    };
                }),
                memory: pop.value.memory ?? { positive_features: [], negative_features: [] },
            }]
            : [];
        const name = `实例_${runProblemKey.value ?? "unknown"}_${new Date().toLocaleString("zh-CN").replace(/[/: ]/g, "-")}`;
        await api("/api/instances", {
            method: "POST",
            body: {
                name,
                framework_type: "custom",
                problem_key: runProblemKey.value,
                config: { note: "从进化分析页保存" },
                run_id: source.value.id,
                population_snapshot: snapshot,
            },
        });
        toast(`实例已保存：${name}`, "ok");
    } catch (e) {
        ctrlErr.value = e.message;
    } finally {
        ctrlBusy.value = false;
        ctrlAction.value = "";
    }
}

watch(promptOpen, async open => {
    if (!open || !source.value) return;
    promptState.value = "";
    try {
        const p = await api(`/api/evolution/${source.value.id}/prompt`);
        promptIsCode.value = p.framework_code != null;
        promptText.value = promptIsCode.value ? p.framework_code : JSON.stringify(p.components ?? {}, null, 2);
    } catch (e) {
        promptText.value = "加载失败：" + e.message;
    }
});

async function savePrompt() {
    if (savingPrompt.value) return;
    savingPrompt.value = true;
    try {
        const body = promptIsCode.value
            ? { framework_code: promptText.value }
            : { components: JSON.parse(promptText.value) };
        await api(`/api/evolution/${source.value.id}/prompt`, { method: "POST", body });
        promptState.value = "✔ 已保存";
        toast("提示词已保存", "ok");
    } catch (e) {
        promptState.value = "✘ " + e.message;
    } finally {
        savingPrompt.value = false;
    }
}

function showHeur(h, i) {
    openHeurDrawer(h, pop.value?.generation ?? "?", i);
}

/* ---------- submission 模式 ---------- */
const inst = computed(() => rec.value?.instance ?? null);
const sub = computed(() => rec.value?.submission ?? {});
const cfg = computed(() => inst.value?.config ?? {});
const asc = computed(() => cfg.value.ascend !== false);
const gens = computed(() =>
    (inst.value?.population_snapshot ?? [])
        .slice()
        .sort((a, b) => (a.generation ?? 0) - (b.generation ?? 0))
        .map(g => ({
            ...g,
            heuristics: (g.heuristics ?? []).map(h => ({
                ...h,
                features: h.features ?? h.feature ?? [],
            })),
        }))
);
const genStats = computed(() =>
    gens.value.map(g => {
        const objs = (g.heuristics ?? []).map(h => Number(h?.objective)).filter(isFinite);
        return {
            n: objs.length,
            best: objs.length ? (asc.value ? Math.min(...objs) : Math.max(...objs)) : null,
            avg: objs.length ? objs.reduce((a, b) => a + b, 0) / objs.length : null,
            worst: objs.length ? (asc.value ? Math.max(...objs) : Math.min(...objs)) : null,
            tok: tokOf(g.token_usage),
        };
    })
);

function tokOf(t) {
    if (t == null) return null;
    if (typeof t === "number") return t;
    if (typeof t === "object") return t.total_tokens ?? t.total ?? t.tokens ?? null;
    return null;
}

const gensWithHeurs = computed(() =>
    gens.value.map((g, gi) => ({
        ...g,
        sorted: (g.heuristics ?? []).slice().sort((a, b) => {
            const x = Number(a?.objective);
            const y = Number(b?.objective);
            if (!isFinite(x) && !isFinite(y)) return 0;
            if (!isFinite(x)) return 1;
            if (!isFinite(y)) return -1;
            return asc.value ? x - y : y - x;
        }),
        _gi: gi,
    }))
);
const mainSeries = computed(() => [
    { name: "每代最优", color: "#22d3ee", points: bestPts.value },
    { name: "每代平均", color: "#a78bfa", dashed: true, points: avgPts.value },
]);
const bestPts = computed(() =>
    genStats.value
        .map((s, i) => ({
            x: gens.value[i].generation ?? i,
            y: s.best,
            label: "第 " + (gens.value[i].generation ?? i) + " 代",
        }))
        .filter(p => p.y != null)
);
const avgPts = computed(() =>
    genStats.value
        .map((s, i) => ({
            x: gens.value[i].generation ?? i,
            y: s.avg,
            label: "第 " + (gens.value[i].generation ?? i) + " 代",
        }))
        .filter(p => p.y != null)
);
const heurCount = computed(() => genStats.value.reduce((a, s) => a + s.n, 0));
const firstBest = computed(() => bestPts.value[0]?.y ?? null);
const finalBest = computed(() => bestPts.value.at(-1)?.y ?? null);
const improve = computed(() => {
    const f = firstBest.value;
    const l = finalBest.value;
    if (f == null || l == null || f === 0) return null;
    return ((asc.value ? (f - l) / Math.abs(f) : (l - f) / Math.abs(f)) * 100);
});
const anyTok = computed(() => genStats.value.some(s => s.tok != null));
const tokTotal = computed(() => genStats.value.reduce((a, s) => a + (s.tok ?? 0), 0));
const tokBarItems = computed(() =>
    genStats.value.map((s, i) => ({
        label: String(gens.value[i].generation ?? i),
        value: s.tok ?? 0,
        tip: "第 " + (gens.value[i].generation ?? i) + " 代",
    }))
);
const subObjective = computed(() => sub.value.objective ?? finalBest.value);
const customCode = computed(() =>
    inst.value?.framework_type === "custom" ? (cfg.value.framework_code ?? "") : ""
);
const bestInd = computed(() => {
    const last = gensWithHeurs.value.at(-1);
    return last?.sorted?.[0] ? { ...last.sorted[0], generation: last.generation } : null;
});

async function loadSubmission(id) {
    try {
        rec.value = await api(`/api/submissions/${id}/record`);
        state.value = "done";
    } catch (e) {
        state.value = "idle";
        loadErr.value = e.message;
        err401.value = e.status === 401;
    }
}

/* ---------- 关键词洞察：features 与适应度的相关性 ---------- */
const kwIndividuals = computed(() => {
    if (!source.value) return [];
    if (source.value.type === "run") {
        return popHeurs.value
            .filter(h => h && isFinite(Number(h.objective)))
            .map(h => ({ objective: Number(h.objective), features: h.features ?? [] }));
    }
    return gensWithHeurs.value.flatMap(g =>
        g.sorted
            .filter(h => h && isFinite(Number(h.objective)))
            .map(h => ({ objective: Number(h.objective), features: h.features ?? [] }))
    );
});
const kwScope = computed(() => {
    if (source.value && source.value.type === "run") {
        return "当前代（第 " + (pop.value ? pop.value.generation : "?") + " 代 · " + kwIndividuals.value.length + " 个个体）";
    }
    return "全部 " + gens.value.length + " 代 · " + kwIndividuals.value.length + " 个个体";
});
const kwInsight = computed(() => {
    const inds = kwIndividuals.value.filter(x => (x.features ?? []).length > 0);
    if (inds.length < 3) return null;
    const overall = inds.reduce((a, x) => a + x.objective, 0) / inds.length;
    const kwAsc = source.value.type === "run" ? popAsc.value : asc.value;
    const map = new Map();
    for (const x of inds) {
        for (const f of new Set(x.features ?? [])) {
            if (!map.has(f)) map.set(f, { n: 0, sum: 0, best: null });
            const e = map.get(f);
            e.n += 1;
            e.sum += x.objective;
            if (e.best == null || (kwAsc ? x.objective < e.best : x.objective > e.best)) e.best = x.objective;
        }
    }
    const entries = [...map.entries()]
        .filter(([, e]) => e.n >= 2)
        .map(([name, e]) => {
            const avg = e.sum / e.n;
            const delta = kwAsc
                ? ((overall - avg) / Math.abs(overall || 1)) * 100
                : ((avg - overall) / Math.abs(overall || 1)) * 100;
            return { name, n: e.n, avg, best: e.best, overall, delta };
        });
    const good = entries.filter(e => e.delta >= 5).sort((a, b) => b.delta - a.delta).slice(0, 12);
    const bad = entries.filter(e => e.delta <= -5).sort((a, b) => a.delta - b.delta).slice(0, 12);
    return { good, bad };
});

// ===== 与个人最优对比 =====
const compareProblemKey = computed(() => {
    if (source.value?.type === "run") return runProblemKey.value;
    return sub.value.problem_key || inst.value?.problem_key || null;
});
const myRankEntry = computed(() => ownRankMap.value.get(compareProblemKey.value) ??
    myRanks.value.find(e => e.problem_key === compareProblemKey.value) ?? null);
const curObjective = computed(() => {
    if (source.value?.type === "run") {
        return status.value.best_objective ?? bestHeur.value?.objective ?? null;
    }
    return subObjective.value;
});
const mineCompare = computed(() => {
    const cur = curObjective.value;
    const entry = myRankEntry.value;
    if (cur == null || !isFinite(Number(cur)) || !entry) return null;
    // ranking_score 为 null = 新评估未通过（holdout 未过），没有有效排名分
    const myBest = Number(entry.ranking_score);
    if (!isFinite(myBest)) {
        return { failed: true, trainObj: entry.train_objective ?? null };
    }
    const asc = isAscend(compareProblemKey.value);
    const deltaPct = asc
        ? (Number(cur) - myBest) / Math.abs(myBest) * 100
        : (myBest - Number(cur)) / Math.abs(myBest) * 100;
    return {
        myBest,
        rank: entry.rank,
        cur: Number(cur),
        deltaPct,
        atBest: deltaPct <= 0.005,
        trainObj: entry.train_objective ?? null,
    };
});

// ===== 本次进化使用的配置选项 =====
const runInstance = computed(() => {
    if (source.value?.type !== "run") return null;
    return instances.value.find(i => Number(i.run_id) === Number(source.value.id)) ?? null;
});
const evoCfg = computed(() => {
    if (source.value?.type === "run") return runInstance.value?.config ?? null;
    return inst.value?.config ?? null;
});
// 展示用的配置行（统一两模式；值缺失显示 —）
const cfgRows = computed(() => {
    const c = evoCfg.value ?? {};
    const custom = (source.value?.type === "run" ? runInstance.value?.framework_type : inst.value?.framework_type) === "custom";
    const local = c.use_local_llm !== false;
    const rows = [
        { k: "框架类型", v: custom ? "自定义框架" : (FW_LABEL[c.framework_type] || c.framework_type || "—") },
        { k: "种群容量", v: c.population_size ?? "—" },
        { k: "进化代数", v: c.num_generations ?? "—" },
        { k: "突变数", v: c.num_mutation ?? "—" },
        { k: "杂交数", v: c.num_hybridization ?? "—" },
        { k: "反思数", v: c.num_reflection ?? "—" },
        { k: "策略更新数", v: c.num_policy_updates ?? "—" },
        { k: "进化方向", v: c.ascend === false ? "适应度越大越好" : "适应度越小越好" },
        { k: "模型来源", v: local ? "实验室本地 LLM" : "自有 API" },
        { k: "模型", v: c.llm_model || "—" },
        { k: "Base URL", v: c.llm_base_url || "—" },
        { k: "函数名", v: c.fun_name || "—" },
        { k: "函数参数个数", v: Array.isArray(c.fun_args) ? c.fun_args.length : "—" },
        { k: "返回值个数", v: Array.isArray(c.fun_return) ? c.fun_return.length : "—" },
    ];
    if (custom) {
        rows.push({ k: "框架文件", v: c.framework_filename || "framework.py" });
        if (c.framework_id) rows.push({ k: "framework_id", v: c.framework_id });
    }
    return rows;
});
// 长文本选项（问题描述覆盖等）——有值才显示
const overrideText = computed(() => evoCfg.value?.problem_override || "");
const hasOverride = computed(() => overrideText.value.trim().length > 0);

const problemLabel = computed(() => {
    if (source.value?.type === "run") return runProblemKey.value ?? "—";
    const pk = sub.value.problem_key || inst.value?.problem_key;
    return (store.problems.find(p => p.key === pk) || {}).name || pk || "—";
});

function statusName(s) {
    return STATUS_LABEL[s] ?? s ?? "—";
}

/** 秒数 → 人读时长（官方 2026-11-30 起 status 携带 elapsed/eta/avg_generation 秒数字段） */
function fmtDur(sec) {
    if (sec == null || !Number.isFinite(sec) || sec < 0) return "—";
    const s = Math.round(sec);
    if (s < 60) return s + " 秒";
    const m = Math.floor(s / 60);
    if (m < 60) return m + " 分 " + (s % 60) + " 秒";
    const h = Math.floor(m / 60);
    if (h < 24) return h + " 小时 " + (m % 60) + " 分";
    return Math.floor(h / 24) + " 天 " + (h % 24) + " 小时";
}

/** 失败 Run 的悬停原因（官方 2026-10 起 error_* 字段；列表未携带时为空） */
function runFailTitle(r) {
    if (r.status !== "failed") return "";
    const cat = r.error_category ? (ERROR_CATEGORY[r.error_category] ?? r.error_category) : "";
    return [cat, r.error_summary].filter(Boolean).join("：");
}

function genHint(g, gi) {
    const tok = genStats.value[gi]?.tok;
    return g.sorted.length + " 个个体" + (tok != null ? " · " + fmtTokens(tok) + " tokens" : "");
}

async function snapChart(ev, title, subtitle, slug) {
    const card = ev.currentTarget?.closest(".card");
    try {
        const tag = source.value ? `${source.value.type}_${source.value.id}` : "chart";
        await exportChartPng(card, {
            title,
            subtitle,
            filename: `NOVA_${tag}_${slug}_${new Date().toISOString().slice(0, 10)}.png`,
        });
        toast("图表已导出", "ok");
    } catch (e) {
        toast(e.message || "导出失败", "err");
    }
}
</script>

<template>
    <div>
        <div class="card">
            <h2>进化分析 <span class="tail">Run = 一次进化（实时监控）；提交 = 一次最优上报（含种群明细）
                    <button v-if="getToken()" class="btn small" style="margin-left: 8px"
                        title="我的进化任务状态一览（官方「我的任务」同款）" @click="openTasks">📋
                        我的任务<template v-if="activeTaskCount">（{{ activeTaskCount }} 进行中）</template></button></span></h2>
            <div class="picker-row">
                <select class="input" v-model="runSel" style="max-width: 300px" @change="pickRun">
                    <option value="">— 我的 Run（实时监控）—</option>
                    <option v-for="r in runs" :key="r.run_id" :value="String(r.run_id)">
                        Run #{{ r.run_id }} · {{ r.problem_key ?? "?" }} · {{ statusName(r.status) }} · {{
                            fmtObj(r.best_objective) }}
                    </option>
                </select>
                <select class="input" v-model="mineSel" style="max-width: 330px" @change="pickMine">
                    <option value="">— 我的提交 —</option>
                    <option v-for="s in mySubs" :key="s.id" :value="String(s.id)">#{{ s.id }} · {{ s.problem_name ||
                        s.problem_key }} · {{ fmtObj(s.objective) }} · {{ fmtTime(s.created_at) }}</option>
                </select>
                <select class="input" v-model="recentSel" style="max-width: 300px" @change="pickRecent">
                    <option value="">— 最近提交（全站）—</option>
                    <option v-for="s in recent" :key="s.id" :value="String(s.id)">#{{ s.id }} · {{ fullName(s) }} · {{
                        s.problem_name || s.problem_key }} · {{ fmtObj(s.objective) }}</option>
                </select>
            </div>
            <div class="picker-row" style="margin-top: 8px">
                <select class="input" v-model="manualType" style="max-width: 130px">
                    <option value="submission">提交 ID</option>
                    <option value="run">Run ID</option>
                </select>
                <input class="input" v-model="manualId" placeholder="输入 ID" style="max-width: 180px"
                    @keydown.enter="goManual" />
                <button class="btn primary" @click="goManual">分析</button>
                <span v-if="source" class="badge feature-badge">{{ source.type === 'run' ? 'Run #' + source.id + '（实时监控）'
                    : '提交 #' + source.id }}</span>
                <button v-if="isRunMode" class="btn small" style="margin-left: auto" :disabled="ctrlBusy" @click="saveInstance">{{ ctrlBusy && ctrlAction === 'instance' ? '⏳ 保存中…' : '💾 保存实例' }}</button>
            </div>
            <div v-if="recentRuns.length">
                <div class="mine-head"><span class="mine-title">🕒 最近 Run</span>
                    <span class="hint">我的最近 {{ recentRuns.length }} 次 · 点击卡片立即分析</span></div>
                <div class="recent-runs">
                    <button v-for="r in recentRuns" :key="r.run_id" class="recent-run"
                        :class="{ on: isCurrentRun(r.run_id) }" @click="openRun(r)">
                        <span class="rr-top">
                            <span class="rr-id mono">Run #{{ r.run_id }}</span>
                            <span class="badge" :class="'evo-st-' + r.status" :title="runFailTitle(r)">{{ statusName(r.status) }}</span>
                        </span>
                        <span class="rr-problem">{{ r.problem_key ?? "—" }}</span>
                        <span class="rr-best mono">最优 {{ fmtObj(r.best_objective) }}</span>
                    </button>
                </div>
            </div>
            <div class="error-banner" v-if="loadErr">{{ loadErr }}
                <div v-if="err401" style="margin-top: 8px"><button class="btn primary"
                        @click="store.loginModal = true">登录 / 注册</button></div>
            </div>
        </div>

        <div v-if="state === 'loading'" class="card">
            <div class="loading-row"><span class="spinner"></span>加载中…</div>
        </div>
        <div v-else-if="state === 'idle'" class="card">
            <EmptyState icon="🧬" desc="选择一个 Run 实时监控，或选择一个提交查看完整进化过程" />
        </div>

        <!-- ==================== Run 模式 ==================== -->
        <template v-else-if="isRunMode">
            <div class="card">
                <div class="picker-row">
                    <h2 style="margin: 0">实时监控 <span class="tail">Run #{{ source.id }}</span></h2>
                    <span class="badge" :class="'evo-st-' + status.status" style="margin-left: 12px">{{
                        statusName(status.status) }}</span>
                    <span class="chip-row" style="margin-left: auto">
                        <button class="btn small" :disabled="ctrlBusy || !isActive || status.status === 'queued'" @click="ctrl('pause')">{{ ctrlBusy && ctrlAction === 'pause' ? '⏳ 暂停中…' : '⏸ 暂停' }}</button>
                        <button class="btn small" :disabled="ctrlBusy || status.status !== 'paused'"
                            @click="ctrl('resume')">{{ ctrlBusy && ctrlAction === 'resume' ? '⏳ 恢复中…' : '▶ 继续' }}</button>
                        <button class="btn small danger" :disabled="ctrlBusy || !isActive || status.status === 'queued'" @click="ctrl('stop')">{{ ctrlBusy && ctrlAction === 'stop' ? '⏳ 停止中…' : '⏹ 停止' }}</button>
                        <button v-if="status.status === 'queued'" class="btn small danger" :disabled="ctrlBusy" @click="cancelQueue">{{ ctrlBusy && ctrlAction === 'cancelQueue' ? '⏳ 取消中…' : '✖ 取消排队' }}</button>
                        <button class="btn small" :disabled="ctrlBusy" @click="ctrl('submit')">{{ ctrlBusy && ctrlAction === 'submit' ? '⏳ 提交中…' : '🏆 提交最优' }}</button>
                        <button class="btn small" @click="promptOpen = !promptOpen">📝 提示词</button>
                    </span>
                </div>
                <div v-if="status.status === 'queued'" class="hint" style="margin-top: 8px">任务正在等待执行资源，可取消排队。</div>
                <div v-if="status.maintenance_paused" class="error-banner" style="margin-top: 8px">🛠
                    {{ MAINTENANCE_PAUSE_HINT }}</div>
                <div class="error-banner" v-if="ctrlErr" style="margin-top: 8px">{{ ctrlErr }}</div>
                <div class="error-banner" v-if="status.status === 'failed'" style="margin-top: 8px">
                    <span v-if="failCategory" class="badge src-api" style="margin-right: 6px">{{ failCategory }}</span><b>失败原因：</b>{{ status.error_summary || "进化失败，请展开查看完整错误" }}<span v-if="failAt" class="hint" style="margin-left: 8px">{{ failAt }}</span>
                    <details v-if="failDetail" style="margin-top: 6px">
                        <summary class="hint" style="cursor: pointer">展开完整错误</summary>
                        <pre class="mono"
                            style="max-height: 240px; overflow: auto; background: var(--code-bg); padding: 10px; border-radius: 8px; font-size: 12px; white-space: pre-wrap; word-break: break-all">{{
                                failDetail }}</pre>
                    </details>
                </div>
                <div class="notice-bar" v-if="status.stop_reason" style="margin-top: 8px">🛑
                    <b>{{ STOP_REASON_KIND[status.stop_reason_kind] ?? "停止说明" }}：</b>{{ status.stop_reason }}
                </div>
                <div class="grid cols-3" style="margin-top: 10px">
                    <div class="stat">
                        <div class="k">最优适应度</div>
                        <div class="v mono" :title="'完整值：' + fullNum(status.best_objective)">{{ fmtObj(status.best_objective) }}</div>
                        <div class="s">{{ popAsc ? "越小越好" : "越大越好" }} · {{ problemLabel }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">代数</div>
                        <div class="v mono">{{ status.current_generation ?? 0 }} / {{ status.total_generations ?? "—"
                            }}</div>
                        <div class="s">共 {{ history.length }} 代进化记录<template v-if="status.remaining_generations"> ·
                                剩余 {{ status.remaining_generations }} 代</template></div>
                    </div>
                    <div class="stat">
                        <div class="k">种群均值</div>
                        <div class="v mono">{{ fmtObj(lastHistory?.avg_objective) }}</div>
                        <div class="s">第 {{ lastHistory?.generation ?? "—" }} 代</div>
                    </div>
                    <div class="stat">
                        <div class="k">进度 {{ status.progress != null ? Math.round(status.progress * 100) + "%" : ""
                            }}</div>
                        <div class="progress-track" style="margin-top: 10px">
                            <div class="progress-fill"
                                :style="{ width: (status.progress != null ? Math.round(status.progress * 100) : 0) + '%' }">
                            </div>
                        </div>
                    </div>
                    <div class="stat">
                        <div class="k">已耗时</div>
                        <div class="v mono">{{ fmtDur(status.elapsed_seconds) }}</div>
                        <div class="s">预计剩余 {{ fmtDur(status.eta_seconds) }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">平均代耗时</div>
                        <div class="v mono">{{ fmtDur(status.avg_generation_seconds) }}</div>
                        <div class="s">依已完成代估算</div>
                    </div>
                </div>
                <div v-if="streamState !== 'idle' || streamText" class="run-stream"
                    :class="{ 'on-live': streamState === 'live' }">
                    <div class="run-stream-head" role="button" tabindex="0"
                        :title="streamOpen ? '收起实时输出' : '展开实时输出'" @click="streamOpen = !streamOpen"
                        @keydown.enter.prevent="streamOpen = !streamOpen">
                        <span class="stream-caret">{{ streamOpen ? "▾" : "▸" }}</span>
                        <span class="stream-dot" :class="streamBadge.dot"></span>
                        <b>实时输出</b>
                        <span class="badge" :class="streamBadge.cls">{{ streamBadge.label }}</span>
                        <span class="hint" style="margin-left: auto">{{ streamText ? streamText.length.toLocaleString() +
                            " 字符" : "" }}</span>
                        <span class="stream-actions" @click.stop>
                            <CopyButton v-if="streamText" :text="streamText" inline />
                        </span>
                    </div>
                    <pre v-show="streamOpen" ref="streamBox" class="run-stream-body mono">{{ streamText || streamEmptyHint }}</pre>
                </div>
                <div v-if="mineCompare" class="card vs-mine-card">
                    <span class="vs-mine-ico">🎯</span>
                    <span>与个人最优：</span>
                    <span class="mono" style="font-weight: 800" :title="'完整值：' + fullNum(mineCompare.cur)">{{ fmtObj(mineCompare.cur) }}</span>
                    <span class="hint">vs 我的最好</span>
                    <span class="mono" :title="'完整值：' + fullNum(mineCompare.myBest)">{{ fmtObj(mineCompare.myBest) }}</span>
                    <span v-if="mineCompare.failed" class="delta-down">🚫 该赛道暂无有效排名分（新评估未通过）</span>
                    <span v-else-if="mineCompare.atBest" class="delta-up">🏆 已达个人最优（当前第 {{ mineCompare.rank }} 名）</span>
                    <span v-else class="delta-down">距个人最优 +{{ mineCompare.deltaPct.toFixed(2) }}%（当前第 {{ mineCompare.rank }} 名）</span>
                </div>
                <div v-if="promptOpen" style="margin-top: 12px">
                    <div class="field">
                        <label>{{ promptIsCode ? "框架代码（framework_code）" : "提示词组件（components JSON）" }}</label>
                        <textarea v-model="promptText" spellcheck="false" class="input mono" rows="8"></textarea>
                    </div>
                    <button class="btn small primary" :disabled="savingPrompt" @click="savePrompt">{{ savingPrompt ? '⏳ 保存中…' : '保存提示词' }}</button>
                    <span class="hint" style="margin-left: 8px">{{ promptState || "修改将注入下一代的进化提示" }}</span>
                </div>
            </div>

            <div v-if="evoCfg" class="card">
                <h2>⚙ 进化配置 <span class="tail">本次运行使用的选项</span></h2>
                <div class="grid cols-2">
                    <div>
                        <div class="kv" v-for="r in cfgRows.slice(0, 8)" :key="r.k"><span class="k">{{ r.k }}</span><span
                                class="mono" :title="String(r.v)">{{ r.v }}</span></div>
                    </div>
                    <div>
                        <div class="kv" v-for="r in cfgRows.slice(8)" :key="r.k"><span class="k">{{ r.k }}</span><span
                                class="mono" :title="String(r.v)">{{ r.v }}</span></div>
                        <div class="field" style="margin-top: 8px" v-if="hasOverride">
                            <label>问题描述覆盖（problem_override）</label>
                            <p class="drawer-text" style="max-height: 96px; overflow-y: auto">{{ overrideText }}</p>
                        </div>
                    </div>
                </div>
            </div>

            <KeywordInsight v-if="kwInsight" :insight="kwInsight" :scope="kwScope" :ascend="popAsc" />
            <div v-if="bestHeur" class="card">
                <h2>最优算法 <span class="tail">第 {{ bestHeur.generation ?? "?" }} 代 · 适应度 {{ fmtObj(bestHeur.objective)
                    }}</span></h2>
                <p class="drawer-text" style="margin-bottom: 8px">{{ bestHeur.concept || "（无描述）" }}</p>
                <CodeBlock v-if="bestHeur.algorithm" :code="bestHeur.algorithm" max-height="320px" />
            </div>

            <div v-if="popHeurs.length" class="card">
                <h2>当代种群 <span class="tail">第 {{ pop?.generation ?? "?" }} 代 · {{ popHeurs.length }} 个个体</span></h2>
                <div class="chart-box">
                    <BarChart :items="popBarItems" :height="140" />
                </div>
                <div class="pop-grid">
                    <button v-for="(h, i) in popHeurs" :key="i" class="pop-card" @click="showHeur(h, i)">
                        <div class="pop-card-head">
                            <span class="pop-rank">#{{ i + 1 }}</span>
                            <span class="pop-obj mono">{{ fmtObj(h.objective) }}</span>
                            <span v-if="popBest != null && Number(h.objective) === popBest" class="badge src-local">本代最优</span>
                        </div>
                        <span class="pop-concept">{{ h.concept || "（无描述）" }}</span>
                        <span class="pop-tags"><span v-for="f in (h.features ?? []).slice(0, 3)" :key="f"
                                class="badge feature-badge">{{ f }}</span></span>
                    </button>
                </div>
                <div v-if="pop && pop.memory" class="grid cols-2" style="margin-top: 10px">
                    <div class="field">
                        <label>CALM 正向记忆</label>
                        <div class="badge-row">
                            <span v-for="f in pop.memory.positive_features ?? []" :key="f" class="badge src-local">{{ f
                            }}</span>
                            <span v-if="!(pop.memory.positive_features ?? []).length" class="hint">无</span>
                        </div>
                    </div>
                    <div class="field">
                        <label>CALM 负向记忆</label>
                        <div class="badge-row">
                            <span v-for="f in pop.memory.negative_features ?? []" :key="f" class="badge src-api">{{ f
                            }}</span>
                            <span v-if="!(pop.memory.negative_features ?? []).length" class="hint">无</span>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="top3.length" class="card">
                <h2>前三算法适应度 <span class="tail">第 {{ lastHistory?.generation ?? "?" }} 代</span></h2>
                <div class="chart-box">
                    <BarChart :items="top3BarItems" />
                </div>
            </div>

            <div class="card">
                <h2>历代最优 / 均值 <span class="tail">{{ problemLabel }} · Run #{{ source.id }} <button class="btn-snap"
                            title="导出图表为高清 PNG"
                            @click="snapChart($event, '历代最优 / 均值', `${problemLabel} · Run #${source.id}`, 'fitness')">📷 导出</button></span></h2>
                <div class="legend">
                    <span><span class="dot" style="background: #22d3ee"></span>最优</span>
                    <span><span class="dot" style="background: #a78bfa"></span>均值</span>
                </div>
                <div class="chart-box">
                    <LineChart :series="histSeries" y-label="适应度" :x-format="genXFormat" />
                </div>
            </div>

            <div v-if="hasVariance" class="card">
                <h2>历代方差 <span class="tail">独立坐标 · 方差数量级大，与上图分开看 <button class="btn-snap"
                            title="导出图表为高清 PNG"
                            @click="snapChart($event, '历代方差', `${problemLabel} · Run #${source.id}`, 'variance')">📷 导出</button></span></h2>
                <div class="legend">
                    <span><span class="dot" style="background: #fb7185"></span>方差</span>
                </div>
                <div class="chart-box">
                    <LineChart :series="varianceSeries" y-label="方差" :x-format="genXFormat" />
                </div>
            </div>

            <div v-if="tokenHistory.length" class="card">
                <h2>Token 消耗 <span class="tail">Run #{{ source.id }} <button class="btn-snap"
                            title="导出图表为高清 PNG"
                            @click="snapChart($event, '每代 Token 消耗', `${problemLabel} · Run #${source.id}`, 'tokens')">📷 导出</button></span></h2>
                <div class="grid cols-3">
                    <div class="stat">
                        <div class="k">累计输入</div>
                        <div class="v mono" style="font-size: 18px">{{ fmtTokens(lastTok.prompt_tokens) }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">累计输出</div>
                        <div class="v mono" style="font-size: 18px">{{ fmtTokens(lastTok.completion_tokens) }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">累计总量</div>
                        <div class="v mono" style="font-size: 18px">{{ fmtTokens(lastTok.total_tokens) }}</div>
                    </div>
                </div>
                <div class="chart-box" style="margin-top: 10px">
                    <BarChart :items="tokDeltaItems" />
                </div>
            </div>
            <div v-else class="card">
                <div class="hint">暂无 token 用量数据（新进化接入 LLM usage 后生成）。</div>
            </div>
        </template>

        <!-- ==================== 提交模式 ==================== -->
        <template v-else-if="rec">
            <div v-if="!rec.instance" class="card">
                <div class="error-banner">该提交未关联进化任务（实例），因此没有种群快照，无法绘制曲线。</div>
                <p class="hint">通常原因：发起这次进化的前端在启动时没有创建实例（旧版缺陷，现已修复）。历史遗留提交可在「进化」页打开对应 Run，点「保存实例」补建后重新提交。</p>
            </div>
            <template v-else>
                <div class="grid cols-4">
                    <div class="stat">
                        <div class="k">最终最优适应度</div>
                        <div class="v mono" :title="'完整值：' + fullNum(subObjective)">{{ fmtObj(subObjective) }}</div>
                        <div class="s">{{ asc ? "越小越好" : "越大越好" }} · {{ problemLabel }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">相对首代提升</div>
                        <div class="v mono">{{ improve == null ? "—" : improve.toFixed(2) + "%" }}</div>
                        <div class="s">{{ firstBest != null ? "首代最优 " + fmtObj(firstBest) : "" }}</div>
                    </div>
                    <div class="stat">
                        <div class="k">进化代数 / 个体</div>
                        <div class="v mono">{{ gens.length }} <small
                                style="font-size: 14px; color: var(--text-faint)">代</small> / {{ heurCount }}</div>
                        <div class="s">种群快照统计</div>
                    </div>
                    <div class="stat">
                        <div class="k">总 token</div>
                        <div class="v mono">{{ anyTok ? fmtTokens(tokTotal) : "—" }}</div>
                        <div class="s">{{ sub.llm_model || "" }}</div>
                    </div>
                </div>
                <div v-if="mineCompare" class="card vs-mine-card">
                    <span class="vs-mine-ico">🎯</span>
                    <span>与个人最优：</span>
                    <span class="mono" style="font-weight: 800" :title="'完整值：' + fullNum(mineCompare.cur)">{{ fmtObj(mineCompare.cur) }}</span>
                    <span class="hint">vs 我的最好</span>
                    <span class="mono" :title="'完整值：' + fullNum(mineCompare.myBest)">{{ fmtObj(mineCompare.myBest) }}</span>
                    <span v-if="mineCompare.failed" class="delta-down">🚫 该赛道暂无有效排名分（新评估未通过）</span>
                    <span v-else-if="mineCompare.atBest" class="delta-up">🏆 已达个人最优（当前第 {{ mineCompare.rank }} 名）</span>
                    <span v-else class="delta-down">距个人最优 +{{ mineCompare.deltaPct.toFixed(2) }}%（当前第 {{ mineCompare.rank }} 名）</span>
                    <span v-if="mineCompare.legacy" class="badge feature-badge"
                        title="该成绩沿用旧版评估，未通过新数据复核">旧成绩</span>
                    <span v-if="mineCompare.trainObj != null" class="hint">新训练集成绩 {{ fmtObj(mineCompare.trainObj) }}</span>
                </div>
                <div class="grid cols-2">
                    <div class="card">
                        <h2>每代适应度曲线 <span class="tail">{{ problemLabel }} · 提交 #{{ source.id }} <button class="btn-snap"
                                    title="导出图表为高清 PNG"
                                    @click="snapChart($event, '每代适应度曲线', `${problemLabel} · 提交 #${source.id}`, 'fitness')">📷 导出</button></span></h2>
                        <div class="legend"><span><span class="dot" style="background: #22d3ee"></span>每代最优</span><span><span
                                class="dot" style="background: #a78bfa"></span>每代平均</span></div>
                        <div class="chart-box">
                            <LineChart :series="mainSeries" y-label="适应度" :x-format="genXFormat" />
                        </div>
                    </div>
                    <div class="card">
                        <h2>提交信息</h2>
                        <div class="user-cell" style="margin-bottom: 10px"><Avatar :user="sub" />
                            <div class="u-name"><span class="u-main">{{ fullName(sub) }}</span><span class="u-sub mono">{{
                                sub.username ?? "" }}</span></div>
                        </div>
                        <div class="kv"><span class="k">实例名称</span><span>{{ inst.name ?? "—" }}</span></div>
                        <div class="grid cols-2" style="margin: 6px 0">
                            <div>
                                <div class="kv" v-for="r in cfgRows.slice(0, 7)" :key="r.k"><span class="k">{{ r.k
                                    }}</span><span class="mono" :title="String(r.v)">{{ r.v }}</span></div>
                            </div>
                            <div>
                                <div class="kv" v-for="r in cfgRows.slice(7)" :key="r.k"><span class="k">{{ r.k
                                    }}</span><span class="mono" :title="String(r.v)">{{ r.v }}</span></div>
                                <div class="kv" v-if="customCode"><span class="k">框架文件</span><span class="mono">{{
                                    cfg.framework_filename || "framework.py" }}</span></div>
                            </div>
                        </div>
                        <div class="field" style="margin-top: 10px">
                            <label>启发式思想</label>
                            <p class="drawer-text">{{ sub.concept ?? "—" }}</p>
                        </div>
                        <div class="field">
                            <label>关键词组</label>
                            <div class="badge-row">
                                <span v-for="f in sub.features ?? []" :key="f" class="badge feature-badge">{{ f }}</span>
                                <span v-if="!(sub.features ?? []).length" class="hint">无</span>
                            </div>
                        </div>
                    </div>
                </div>
                <KeywordInsight v-if="kwInsight" :insight="kwInsight" :scope="kwScope" :ascend="asc" />
                <div v-if="bestInd" class="card">
                    <h2>最优算法 <span class="tail">第 {{ bestInd.generation ?? "?" }} 代 · 适应度 {{ fmtObj(bestInd.objective)
                        }}</span></h2>
                    <p class="drawer-text" style="margin-bottom: 8px">{{ bestInd.concept || "（无描述）" }}</p>
                    <CodeBlock v-if="bestInd.algorithm" :code="bestInd.algorithm" max-height="320px" />
                </div>
                <div v-if="tokBarItems.length" class="card">
                    <h2>每代 token 消耗 <span class="tail">{{ problemLabel }} · 提交 #{{ source.id }} <button class="btn-snap"
                                title="导出图表为高清 PNG"
                                @click="snapChart($event, '每代 Token 消耗', `${problemLabel} · 提交 #${source.id}`, 'tokens')">📷 导出</button></span></h2>
                    <div class="chart-box">
                        <BarChart :items="tokBarItems" />
                    </div>
                </div>
                <div class="card">
                    <h2>种群明细 <span class="tail">{{ gens.length }} 代 · 共 {{ heurCount }} 个启发式个体</span></h2>
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>代数</th>
                                    <th class="num">个体数</th>
                                    <th class="num">最优</th>
                                    <th class="num">平均</th>
                                    <th class="num">最差</th>
                                    <th class="num">token</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="(s, i) in genStats" :key="i">
                                    <td class="mono">{{ gens[i].generation ?? i }}</td>
                                    <td class="num mono">{{ s.n }}</td>
                                    <td class="num mono">{{ fmtObj(s.best) }}</td>
                                    <td class="num mono hint">{{ fmtObj(s.avg) }}</td>
                                    <td class="num mono hint">{{ fmtObj(s.worst) }}</td>
                                    <td class="num mono">{{ s.tok != null ? fmtTokens(s.tok) : "—" }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <template v-for="(g, gi) in gensWithHeurs" :key="gi">
                        <div class="mine-head"><span class="mine-title">第 {{ g.generation ?? gi }} 代种群</span>
                            <span class="hint">{{ genHint(g, gi) }}</span></div>
                        <div class="pop-grid" style="margin-top: 6px">
                            <div v-for="(h, hi) in g.sorted" :key="hi" class="pop-card static">
                                <div class="pop-card-head">
                                    <span class="pop-rank">#{{ hi + 1 }}</span>
                                    <span class="pop-obj mono">{{ fmtObj(h.objective) }}</span>
                                    <span v-if="genStats[gi] && genStats[gi].best != null && Number(h.objective) === genStats[gi].best" class="badge src-local">本代最优</span>
                                </div>
                                <div class="pop-concept" style="min-height: 0">{{ h.concept || "（无描述）" }}</div>
                                <div class="pop-tags">
                                    <span v-for="f in h.features ?? []" :key="f" class="badge feature-badge">{{ f }}</span>
                                    <span v-if="!(h.features ?? []).length" class="hint">无关键词</span>
                                </div>
                                <details v-if="h.algorithm" class="alg-details">
                                    <summary>算法代码</summary>
                                    <CodeBlock :code="h.algorithm" />
                                </details>
                            </div>
                        </div>
                    </template>
                    <div v-if="customCode" class="field">
                        <label>框架源码（framework.py）</label>
                        <CodeBlock :code="customCode" />
                    </div>
                </div>
            </template>
        </template>

        <!-- 我的任务弹窗（对齐官方 /my-tasks） -->
        <div v-if="tasksOpen" class="modal-mask" @click.self="tasksOpen = false">
            <div class="modal" role="dialog" aria-modal="true" style="max-width: 800px; width: 94vw">
                <h3 style="display: flex; align-items: center; justify-content: space-between">📋 我的任务
                    <button class="btn small" @click="tasksOpen = false">✕ 关闭</button></h3>
                <div class="hint" style="margin-bottom: 10px">进化任务在服务器后台运行，关闭页面后仍会继续，登录同一账号即可随时找回。</div>
                <div class="chip-row" style="margin-bottom: 10px">
                    <button class="chip" :class="{ on: tasksTab === 'active' }" @click="tasksTab = 'active'">进行中（{{
                        taskGroups.active.length }}）</button>
                    <button class="chip" :class="{ on: tasksTab === 'completed' }" @click="tasksTab = 'completed'">已完成（{{
                        taskGroups.completed.length }}）</button>
                    <button class="chip" :class="{ on: tasksTab === 'failed' }" @click="tasksTab = 'failed'">失败 / 停止（{{
                        taskGroups.failed.length }}）</button>
                    <button class="chip" :class="{ on: tasksTab === 'violation' }" @click="tasksTab = 'violation'">违规（{{
                        taskGroups.violation.length }}）</button>
                    <button class="chip" style="margin-left: auto" :disabled="tasksLoading" @click="refreshTasks">{{
                        tasksLoading ? "⏳ 刷新中…" : "⟳ 刷新" }}</button>
                </div>
                <div v-if="tasksErr" class="error-banner">{{ tasksErr }}</div>
                <div v-if="tasksLoading && !runs.length" class="loading-row"><span class="spinner"></span>加载中…</div>
                <EmptyState v-else-if="!taskRows.length" icon="🗒️" :desc="tasksTab === 'violation' ? '暂无违规记录' : '暂无任务'" />
                <div v-else class="table-wrap" style="max-height: 56vh; overflow: auto">
                    <table>
                        <thead>
                            <tr>
                                <th>问题</th>
                                <th>状态</th>
                                <th class="num">进度</th>
                                <th class="num">最优目标</th>
                                <th>创建时间</th>
                                <th>操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="r in taskRows" :key="r.run_id" class="clickable-row" title="点击打开实时监控"
                                @click="openTaskRun(r)">
                                <td>{{ r.problem_name || r.problem_key || "—" }}<span v-if="isViolationFlag(r.review_flag)"
                                        class="badge src-api" style="margin-left: 6px"
                                        :title="r.review_reason || '该任务涉及违规记录'">⚠ 违规</span><span
                                        v-if="isReviewPendingFlag(r.review_flag)" class="badge src-local"
                                        style="margin-left: 6px"
                                        :title="r.review_reason || REVIEW_PENDING_LABEL[(r.review_flag ?? '').trim()]?.title">待复核，暂不入榜</span></td>
                                <td><span class="badge" :class="'evo-st-' + r.status" :title="runFailTitle(r)">{{
                                    statusName(r.status) }}</span><span v-if="r.maintenance_paused"
                                        class="badge feature-badge" style="margin-left: 6px"
                                        :title="MAINTENANCE_PAUSE_HINT">🛠 维护暂停</span></td>
                                <td class="num mono">{{ r.current_generation != null && r.total_generations ?
                                    r.current_generation + " / " + r.total_generations : "—" }}</td>
                                <td class="num mono">{{ fmtObj(r.best_objective) }}</td>
                                <td class="mono hint">{{ r.created_at ? fmtTime(r.created_at) : "—" }}</td>
                                <td>
                                    <span class="chip-row" style="gap: 6px">
                                        <button v-if="r.status === 'queued'" class="btn small danger"
                                            :disabled="cancelBusy === r.run_id" @click.stop="cancelTaskQueue(r.run_id)">{{
                                            cancelBusy === r.run_id ? "⏳ 取消中…" : "✖ 取消排队" }}</button>
                                        <button class="btn small" @click.stop="openTaskRun(r)">监控 →</button>
                                    </span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>
</template>
