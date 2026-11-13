<script setup>
import { computed } from "vue";
import { niceTicks, fmtTick } from "./ticks";

const props = defineProps({
    /** [{ name, color, points: [{x, y, label}], dashed }] */
    series: { type: Array, default: () => [] },
    width: { type: Number, default: 780 },
    height: { type: Number, default: 300 },
    yLabel: { type: String, default: "" },
    xFormat: { type: Function, default: null },
    emptyIcon: { type: String, default: "📈" },
    emptyText: { type: String, default: "暂无可绘制的数据点" },
});

const pad = { l: 58, r: 18, t: 14, b: 34 };

const allPoints = computed(() =>
    props.series.flatMap(s => (s.points || []).filter(p => isFinite(p.x) && isFinite(p.y)))
);
const hasData = computed(() => allPoints.value.length > 0);

const scale = computed(() => {
    if (!hasData.value) return null;
    const pts = allPoints.value;
    const ys = pts.map(p => p.y);
    const { ticks, lo, hi } = niceTicks(Math.min(...ys), Math.max(...ys));
    let xlo = Math.min(...pts.map(p => p.x));
    let xhi = Math.max(...pts.map(p => p.x));
    if (xlo === xhi) {
        xlo -= 1;
        xhi += 1;
    }
    const xpad = (xhi - xlo) * 0.02;
    xlo -= xpad;
    xhi += xpad;
    const X = x => pad.l + ((x - xlo) / (xhi - xlo)) * (props.width - pad.l - pad.r);
    const Y = y => pad.t + ((hi - y) / (hi - lo)) * (props.height - pad.t - pad.b);
    return { ticks, X, Y, xlo, xhi };
});

const yTicks = computed(() =>
    scale.value
        ? scale.value.ticks.map(t => ({ v: t, label: fmtTick(t), y: scale.value.Y(t) }))
        : []
);

const xTicks = computed(() => {
    if (!scale.value) return [];
    const { X, xlo, xhi } = scale.value;
    const pts = allPoints.value;
    const rawMin = Math.min(...pts.map(p => p.x));
    const rawMax = Math.max(...pts.map(p => p.x));
    // 当横轴为小数点数较少（如代数 1..5）且使用格式化器时，按整数刻度步进并去重，避免出现重复的「第1代 第1代」
    const allInt = pts.every(p => Number.isInteger(p.x));
    if (allInt && rawMax - rawMin <= 12 && rawMax >= rawMin) {
        const step = Math.max(1, Math.ceil((rawMax - rawMin) / 8));
        const out = [];
        for (let x = rawMin; x <= rawMax; x += step) {
            out.push({ x: X(x), label: props.xFormat ? props.xFormat(x) : fmtTick(x) });
        }
        return out;
    }
    const nx = Math.min(8, Math.max(2, Math.round((props.width - pad.l - pad.r) / 90)));
    const out = [];
    const seen = new Set();
    for (let i = 0; i <= nx; i++) {
        const x = xlo + ((xhi - xlo) * i) / nx;
        const label = props.xFormat ? props.xFormat(x) : fmtTick(x);
        if (props.xFormat && seen.has(label)) continue;
        seen.add(label);
        out.push({ x: X(x), label });
    }
    return out;
});

const areaGradId = `lineg-${Math.random().toString(36).slice(2, 9)}`;

const drawnSeries = computed(() => {
    if (!scale.value) return [];
    const { X, Y } = scale.value;
    const baseY = props.height - pad.b;
    return props.series
        .map((s, idx) => {
            const pv = (s.points || []).filter(p => isFinite(p.x) && isFinite(p.y));
            if (!pv.length) return null;
            const d = pv.map((p, i) => (i ? "L" : "M") + X(p.x).toFixed(1) + " " + Y(p.y).toFixed(1)).join(" ");
            const area =
                idx === 0 && !s.dashed && pv.length > 1
                    ? `${d} L${X(pv.at(-1).x).toFixed(1)} ${baseY} L${X(pv[0].x).toFixed(1)} ${baseY} Z`
                    : "";
            return {
                color: s.color,
                d,
                area,
                dashed: !!s.dashed,
                dots: pv.map(p => ({
                    cx: X(p.x).toFixed(1),
                    cy: Y(p.y).toFixed(1),
                    tip: (p.label ?? p.x) + "：" + fmtTick(p.y) + (p.y != null && String(p.y) !== fmtTick(p.y) ? "（完整值 " + String(p.y) + "）" : ""),
                })),
            };
        })
        .filter(Boolean);
});
</script>

<template>
    <div v-if="!hasData" class="empty">
        <div class="ico">{{ emptyIcon }}</div>{{ emptyText }}
    </div>
    <svg v-else :viewBox="`0 0 ${width} ${height}`" role="img" style="color: var(--text)">
        <defs v-if="drawnSeries[0]?.area">
            <linearGradient :id="areaGradId" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" :stop-color="drawnSeries[0].color" stop-opacity=".18" />
                <stop offset="100%" :stop-color="drawnSeries[0].color" stop-opacity="0" />
            </linearGradient>
        </defs>
        <template v-for="t in yTicks" :key="'gy' + t.v">
            <line :x1="pad.l" :y1="t.y" :x2="width - pad.r" :y2="t.y" stroke="currentColor" stroke-opacity=".1"
                stroke-width="1" />
            <text class="axis-text" :x="pad.l - 8" :y="t.y + 3.5" text-anchor="end">{{ t.label }}</text>
        </template>
        <text v-for="(t, i) in xTicks" :key="'gx' + i" class="axis-text" :x="t.x" :y="height - 10"
            text-anchor="middle">{{ t.label }}</text>
        <text v-if="yLabel" class="axis-text" :transform="`rotate(-90 14 ${height / 2})`" x="14" :y="height / 2"
            text-anchor="middle">{{ yLabel }}</text>
        <path v-if="drawnSeries[0]?.area" :d="drawnSeries[0].area" :fill="`url(#${areaGradId})`" />
        <template v-for="(s, si) in drawnSeries" :key="'s' + si">
            <path :d="s.d" fill="none" :stroke="s.color" stroke-width="2.2"
                :stroke-dasharray="s.dashed ? '5 4' : undefined" stroke-linejoin="round" stroke-linecap="round"
                opacity=".95" />
            <g v-for="(dot, di) in s.dots" :key="di">
                <circle :cx="dot.cx" :cy="dot.cy" r="3.2" :fill="s.color" />
                <circle :cx="dot.cx" :cy="dot.cy" r="8" fill="transparent">
                    <title>{{ dot.tip }}</title>
                </circle>
            </g>
        </template>
    </svg>
</template>
