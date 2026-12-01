/**
 * 通用大模型客户端（OpenAI 兼容协议）
 * 彻底解耦 CloudBase 混元网关，支持接入任何兼容 OpenAI 规范的平台：
 * - DeepSeek (https://api.deepseek.com/v1)
 * - 阿里云通义千问 (https://dashscope.aliyuncs.com/compatible-mode/v1)
 * - 月之暗面 Kimi (https://api.moonshot.cn/v1)
 * - 智谱 GLM / OpenAI / 零一万物 / 本地 Ollama 等
 */
import { config } from '../config.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
  durationMs: number;
  /** 思考内容长度（如 DeepSeek-R1 / hy3 等推理模型） */
  reasoningLen: number;
  /** finish_reason：stop=正常 / length=max_tokens 被截断 */
  finishReason: string;
  reasoningTokens: number;
}

/** 标记「被 max_tokens 截断」的异常类 */
export class LlmTruncatedError extends Error {
  constructor(public reasoningTokens: number, public maxTokens: number) {
    super(
      `LLM 输出被 max_tokens=${maxTokens} 截断（其中推理占 ${reasoningTokens}），正文未产出。` +
        `建议调大 maxTokens 或改用非混合推理模型。`
    );
    this.name = 'LlmTruncatedError';
  }
}

export interface LlmRuntimeConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

let runtimeConfig: LlmRuntimeConfig = {
  baseUrl: config.llmBaseUrl || 'https://api.deepseek.com/v1',
  apiKey: config.llmApiKey || '',
  model: config.llmModel || 'deepseek-chat',
};

let loadedFromDb = false;

export async function getLlmConfig(): Promise<LlmRuntimeConfig> {
  if (!loadedFromDb) {
    try {
      const { pool } = await import('../db/client.js');
      const { rows } = await pool.query(
        `SELECT value FROM platform_config WHERE key = 'llm_config' LIMIT 1`
      );
      if (rows[0]?.value) {
        const v = rows[0].value;
        if (v.baseUrl) runtimeConfig.baseUrl = v.baseUrl;
        if (v.apiKey) runtimeConfig.apiKey = v.apiKey;
        if (v.model) runtimeConfig.model = v.model;
      }
    } catch {
      // 数据库未就绪或未建表时回退默认
    }
    loadedFromDb = true;
  }
  return runtimeConfig;
}

export function updateLlmRuntimeConfig(cfg: Partial<LlmRuntimeConfig>): void {
  if (cfg.baseUrl) runtimeConfig.baseUrl = cfg.baseUrl;
  if (cfg.apiKey !== undefined) runtimeConfig.apiKey = cfg.apiKey;
  if (cfg.model) runtimeConfig.model = cfg.model;
  loadedFromDb = true;
  probeCache = null; // 重置探活缓存
}

const getChatEndpoint = (baseUrl: string): string => {
  const base = baseUrl.replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
};

/**
 * 单轮/多轮补全
 */
export async function chatComplete(
  messages: ChatMessage[],
  opts: { timeoutMs?: number; maxTokens?: number; temperature?: number; customConfig?: Partial<LlmRuntimeConfig> } = {}
): Promise<ChatResult> {
  const t0 = Date.now();
  const maxTokens = opts.maxTokens ?? 3500;
  const curCfg = { ...(await getLlmConfig()), ...(opts.customConfig ?? {}) };
  const endpoint = getChatEndpoint(curCfg.baseUrl);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 60_000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (curCfg.apiKey) {
      headers['Authorization'] = `Bearer ${curCfg.apiKey}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: curCfg.model,
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: ac.signal,
    });

    const body = await res.text();
    if (!res.ok) {
      throw new Error(`LLM 请求失败 HTTP ${res.status}: ${body.slice(0, 300)}`);
    }

    const json = JSON.parse(body) as {
      choices?: {
        finish_reason?: string;
        message?: { content?: string; reasoning_content?: string };
      }[];
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        completion_tokens_details?: { reasoning_tokens?: number };
      };
    };

    const choice = json.choices?.[0];
    const finishReason = choice?.finish_reason ?? '';
    const reasoning = choice?.message?.reasoning_content ?? '';
    const reasoningTokens = json.usage?.completion_tokens_details?.reasoning_tokens ?? 0;
    const text = choice?.message?.content ?? '';

    // 推理模型预算耗尽截断保护
    if (finishReason === 'length') {
      throw new LlmTruncatedError(reasoningTokens || (text ? 0 : maxTokens), maxTokens);
    }

    if (!text) {
      throw new Error(
        `LLM 返回空响应（finish=${finishReason || 'unknown'}, 推理 ${reasoningTokens} token）：${body.slice(0, 200)}`
      );
    }

    return {
      text,
      tokensIn: json.usage?.prompt_tokens ?? 0,
      tokensOut: json.usage?.completion_tokens ?? 0,
      durationMs: Date.now() - t0,
      reasoningLen: reasoning.length,
      finishReason,
      reasoningTokens,
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ---- 探活（agent_ready）：内存缓存 5 分钟，失败缓存 30 秒防打爆 ---- */
let probeCache: { ok: boolean; at: number; err?: string } | null = null;
const PROBE_OK_TTL = 5 * 60_000;
const PROBE_FAIL_TTL = 30_000;

export async function probeLlm(force = false): Promise<{ ready: boolean; error?: string }> {
  const curCfg = await getLlmConfig();
  if (!curCfg.apiKey) {
    return { ready: false, error: '大模型 API Key 未配置（请在系统设置中配置或在 .env 中设置 LLM_API_KEY）' };
  }

  const ttl = probeCache?.ok ? PROBE_OK_TTL : PROBE_FAIL_TTL;
  if (!force && probeCache && Date.now() - probeCache.at < ttl) {
    return { ready: probeCache.ok, error: probeCache.err };
  }

  try {
    await chatComplete(
      [{ role: 'user', content: '回复两个字：在线' }],
      { timeoutMs: 15_000, maxTokens: 512, temperature: 0 }
    );
    probeCache = { ok: true, at: Date.now() };
    return { ready: true };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    probeCache = { ok: false, at: Date.now(), err };
    return { ready: false, error: err.slice(0, 160) };
  }
}
