/* Run 实时输出流客户端（官方 2026-11-30 起 GET /api/evolution/{id}/stream）。
 *
 * 协议：响应体为 SSE 风格分帧——帧之间以空行（\n\n）分隔，帧内取 "data: " 开头的行
 * 解析 JSON。事件类型：
 *   - hello  {stream}        握手：游标归零（seq=0）、采用服务端下发的流 id；
 *   - llm_token {text, seq}  模型增量输出，text 追加到正文；
 *   - plain                  仅推进游标（官方客户端同样忽略其内容）；
 *   - done                   流结束（服务端随后关闭连接）。
 * 任何携带数值 seq 的事件都会推进游标（seq = 事件 seq + 1）；重连时以
 * after_seq=游标 & stream=流 id 续传，断线退避重连 1s 起步、5s 封顶；
 * HTTP 401/404 视为流终止（任务不存在 / 无权查看）。任务完成后服务端
 * 不回放历史缓冲（仅返回 done），因此该流仅对进行中的任务有意义。
 *
 * 说明：这里不走 api()（它整体 JSON.parse 且无法流式消费 body），
 * 但同样经 apiBase()/getToken() 获得同源代理与鉴权头，语义一致。
 */
import { apiBase, getToken } from "./api.js";

export function createRunStream(runId, { onText, onState } = {}) {
    let closed = false;
    let ctrl = null;
    let retryTimer = null;
    let attempt = 0;
    let gen = 0;        // 连接代数：旧连接的读循环让位于新连接
    let seq = 0;        // 游标：已消费到的最大事件 seq + 1（hello 归零）
    let streamKey = ""; // hello 下发的服务端流 id，重连时原样回传

    const emit = s => { if (!closed) onState?.(s); };

    function scheduleRetry() {
        if (closed) return;
        attempt += 1;
        emit("reconnecting");
        retryTimer = setTimeout(connect, Math.min(1000 * attempt, 5000));
    }

    async function connect() {
        if (closed) return;
        const myGen = ++gen;
        ctrl?.abort();
        ctrl = new AbortController();
        emit(attempt === 0 ? "connecting" : "reconnecting");
        try {
            const qs = new URLSearchParams({ after_seq: String(seq), stream: streamKey });
            const res = await fetch(`${apiBase()}/api/evolution/${runId}/stream?${qs.toString()}`, {
                headers: getToken() ? { Authorization: "Bearer " + getToken() } : {},
                signal: ctrl.signal,
            });
            if (closed || myGen !== gen) return;
            if (!res.ok || !res.body) {
                // 401 未登录 / 404 任务不存在或流已关闭：不再重试
                if (res.status === 401 || res.status === 404) {
                    closed = true;
                    emit("ended");
                    return;
                }
                throw new Error("stream unavailable");
            }
            attempt = 0;
            emit("live");
            const reader = res.body.getReader();
            const dec = new TextDecoder();
            let buf = "";
            for (;;) {
                const { done, value } = await reader.read();
                if (closed || myGen !== gen) return;
                if (done) break;
                buf += dec.decode(value, { stream: true });
                let idx;
                while ((idx = buf.indexOf("\n\n")) !== -1) {
                    const frame = buf.slice(0, idx);
                    buf = buf.slice(idx + 2);
                    const line = frame.split("\n").find(l => l.startsWith("data: "));
                    if (!line) continue;
                    let ev;
                    try { ev = JSON.parse(line.slice(6)); } catch { continue; }
                    if (typeof ev.seq === "number") seq = ev.seq + 1;
                    if (ev.type === "hello") {
                        seq = 0;
                        streamKey = ev.stream ?? "";
                    } else if (ev.type === "llm_token") {
                        if (ev.text) onText?.(ev.text);
                    } else if (ev.type === "done") {
                        closed = true;
                        emit("ended");
                        ctrl.abort();
                        return;
                    }
                }
            }
            // 服务端断开但未发 done：视为连接中断，退避重连续传
            scheduleRetry();
        } catch (e) {
            if (closed || myGen !== gen || e?.name === "AbortError") return;
            scheduleRetry();
        }
    }

    connect();

    return {
        close() {
            closed = true;
            gen += 1;
            if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
            ctrl?.abort();
        },
    };
}
