import { useState, useEffect, useCallback } from "react";

const SYSTEM_PROMPT = `Você é um psicólogo de performance especializado em traders, com formação em neurociência comportamental e psicologia cognitiva. Seu papel é analisar o estado mental de um trader experiente (14 anos) que possui conhecimento técnico avançado mas sofre de padrões psicológicos autodestrutivos específicos: fusão de identidade com resultado, intolerância à perda, euforia pós-ganho que leva a overtrading, e autossabotagem quando próximo de objetivos importantes.

Sua análise deve ser:
- Direta e sem condescendência (ele é experiente e inteligente)
- Baseada em neurociência real (sistema límbico, córtex pré-frontal, dopamina, aversão à perda, viés de confirmação)
- Específica para o contexto de trading em mercados futuros
- Orientada a processo, nunca a resultado financeiro
- Honesta mesmo quando o veredito for negativo

Nunca seja genérico. Sempre conecte a análise aos dados específicos fornecidos nas respostas.`;

const STORAGE_KEY = "trading_diary_v1";
const API_KEY_STORAGE = "trading_diary_apikey";

// ── Storage ──────────────────────────────────────────────────────────────────
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { sessions: [] };
  } catch {
    return { sessions: [] };
  }
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Storage error", e);
  }
}

function loadApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || "";
}

function saveApiKey(key) {
  localStorage.setItem(API_KEY_STORAGE, key);
}

// ── API ───────────────────────────────────────────────────────────────────────
async function callAI(userPrompt, apiKey) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Erro HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text || "Erro na análise.";
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function now() { return new Date().toISOString(); }

function fmtDate(iso) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function avg(arr) {
  return arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1) : "—";
}

// ── Questions ─────────────────────────────────────────────────────────────────
const PRE_QUESTIONS = [
  { id: "sleep_hours", label: "Horas de sono esta noite", type: "number", min: 0, max: 12, placeholder: "Ex: 7" },
  { id: "sleep_quality", label: "Qualidade do sono (1–10)", type: "slider", min: 1, max: 10 },
  { id: "stress", label: "Nível de estresse geral hoje (1–10)", type: "slider", min: 1, max: 10 },
  { id: "emotion", label: "Estado emocional predominante agora", type: "select", options: ["neutro", "ansioso", "eufórico", "frustrado", "cansado"] },
  { id: "motivation", label: "Motivação para operar hoje", type: "select", options: ["processo", "recuperar perda", "bater meta", "tédio", "oportunidade clara"] },
  { id: "external_event", label: "Evento externo afetando foco? (descreva ou deixe em branco)", type: "text", placeholder: "Problema pessoal, trabalho…" },
  { id: "last_session", label: "Última sessão foi:", type: "select", options: ["positiva", "negativa", "zero / não operei"] },
  { id: "last_feeling", label: "Como me sinto em relação à última sessão agora", type: "text", placeholder: "Ex: ainda incomodado, já superei…" },
  { id: "has_plan", label: "Tenho plano escrito para hoje?", type: "select", options: ["sim", "não"] },
  { id: "plan_detail", label: "Se sim — ativo / horário / stop máximo diário", type: "text", placeholder: "Ex: US30, NY open, -$150 stop" },
  { id: "macro_today", label: "Dado macroeconômico relevante hoje?", type: "select", options: ["sim", "não"] },
  { id: "macro_strategy", label: "Se sim — tenho estratégia específica para ele?", type: "text", placeholder: "Ex: Payroll — operar só após 30min" },
  { id: "urgency", label: "Urgência que sinto para ganhar hoje (1–10)", type: "slider", min: 1, max: 10 },
  { id: "accept_zero", label: "Consigo aceitar encerrar o dia no zero hoje?", type: "select", options: ["sim", "não", "talvez"] },
];

const POST_QUESTIONS = [
  { id: "result", label: "Resultado do dia", type: "select", options: ["positivo", "negativo", "zero"] },
  { id: "num_ops", label: "Número de operações realizadas", type: "number", min: 0, max: 50, placeholder: "Ex: 3" },
  { id: "respected_stop", label: "Respeitou o stop máximo diário?", type: "select", options: ["sim", "não"] },
  { id: "respected_plan_ops", label: "Respeitou o número máximo de operações planejadas?", type: "select", options: ["sim", "não", "não tinha plano"] },
  { id: "out_of_plan", label: "Houve operação fora do plano?", type: "select", options: ["não", "sim"] },
  { id: "out_of_plan_trigger", label: "Se sim — qual foi o gatilho?", type: "text", placeholder: "Ex: euforia após ganho, FOMO…" },
  { id: "urgency_during", label: "Sentiu urgência/euforia durante a sessão?", type: "select", options: ["não", "sim"] },
  { id: "stops_exec", label: "Executou stops sem hesitar?", type: "select", options: ["sempre", "às vezes", "não"] },
  { id: "emotional_close", label: "Como encerrou emocionalmente (1–10, 10 = neutro total)", type: "slider", min: 1, max: 10 },
  { id: "hardest_moment", label: "Qual foi o momento mais difícil da sessão?", type: "text", placeholder: "Descreva brevemente…" },
  { id: "would_do_diff", label: "O que faria diferente?", type: "text", placeholder: "Reflexão honesta…" },
];

// ── Components ────────────────────────────────────────────────────────────────
function Slider({ min, max, value, onChange }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ fontSize: 11, color: "#6b7280", width: 12 }}>{min}</span>
      <input type="range" min={min} max={max} value={value}
        onChange={e => onChange(e.target.value)}
        style={{ flex: 1, accentColor: "#f59e0b" }} />
      <span style={{ fontSize: 11, color: "#6b7280", width: 12 }}>{max}</span>
      <span style={{ width: 28, textAlign: "center", color: "#f59e0b", fontWeight: "bold", fontSize: 14 }}>{value}</span>
    </div>
  );
}

const fieldStyle = {
  width: "100%", background: "#111827", border: "1px solid #374151",
  color: "#f3f4f6", borderRadius: 6, padding: "8px 12px", fontSize: 13,
  outline: "none", fontFamily: "inherit",
};

function FormField({ q, value, onChange }) {
  if (q.type === "slider") return <Slider min={q.min} max={q.max} value={value || q.min} onChange={onChange} />;
  if (q.type === "select") return (
    <select value={value || ""} onChange={e => onChange(e.target.value)} style={fieldStyle}>
      <option value="">— selecionar —</option>
      {q.options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
  if (q.type === "number") return (
    <input type="number" min={q.min} max={q.max} placeholder={q.placeholder}
      value={value || ""} onChange={e => onChange(e.target.value)} style={fieldStyle} />
  );
  return (
    <input type="text" placeholder={q.placeholder} value={value || ""}
      onChange={e => onChange(e.target.value)} style={fieldStyle} />
  );
}

function AIBox({ content, loading }) {
  if (loading) return (
    <div style={{ border: "1px solid #92400e", background: "rgba(120,53,15,0.1)", borderRadius: 8, padding: 16, marginTop: 16, display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ width: 8, height: 8, background: "#f59e0b", borderRadius: "50%", animation: "pulse 1s infinite" }} />
      <span style={{ color: "#f59e0b", fontSize: 13 }}>Analisando padrões comportamentais…</span>
    </div>
  );
  if (!content) return null;
  return (
    <div style={{ border: "1px solid rgba(180,120,30,0.4)", background: "rgba(120,53,15,0.1)", borderRadius: 8, padding: 16, marginTop: 16 }}>
      <div style={{ fontSize: 11, color: "#b45309", marginBottom: 8, textTransform: "uppercase", letterSpacing: 2 }}>▶ Análise Comportamental</div>
      <pre style={{ color: "#e5e7eb", fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.7, fontFamily: "inherit" }}>{content}</pre>
    </div>
  );
}

function ScoreBar({ label, value, color = "amber" }) {
  const pct = Math.min(100, (parseFloat(value) / (color === "amber" || color === "green" || color === "blue" ? 10 : 100)) * 100);
  const clr = color === "green" ? "#34d399" : color === "blue" ? "#93c5fd" : "#fbbf24";
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
        <span style={{ color: "#9ca3af" }}>{label}</span>
        <span style={{ color: clr, fontWeight: "bold" }}>{value}</span>
      </div>
      <div style={{ height: 6, background: "#1f2937", borderRadius: 4, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: clr, borderRadius: 4, transition: "width 0.7s" }} />
      </div>
    </div>
  );
}

const card = { border: "1px solid #1f2937", borderRadius: 8, padding: 16, background: "rgba(17,24,39,0.4)", marginBottom: 12 };
const btnPrimary = {
  width: "100%", background: "#f59e0b", color: "#000", fontWeight: "bold",
  padding: "12px 0", borderRadius: 8, border: "none", cursor: "pointer",
  fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontFamily: "inherit",
};

// ── API Key Setup ─────────────────────────────────────────────────────────────
function ApiKeySetup({ onSave }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);

  const test = async () => {
    if (!key.startsWith("sk-ant-")) { setError("Chave inválida. Deve começar com sk-ant-"); return; }
    setTesting(true); setError("");
    try {
      await callAI("Responda apenas: OK", key);
      saveApiKey(key);
      onSave(key);
    } catch (e) {
      setError("Chave inválida ou sem créditos: " + e.message);
    }
    setTesting(false);
  };

  return (
    <div style={{ minHeight: "100vh", background: "#030712", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ maxWidth: 480, width: "100%" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ color: "#f59e0b", fontSize: 11, textTransform: "uppercase", letterSpacing: 3, marginBottom: 8 }}>Trading Psychology OS</div>
          <h1 style={{ color: "#fff", fontSize: 24, fontWeight: "bold", marginBottom: 8 }}>Configuração Inicial</h1>
          <p style={{ color: "#6b7280", fontSize: 13, lineHeight: 1.6 }}>
            Para usar as análises de IA, você precisa de uma chave da API da Anthropic.<br />
            A chave é salva <strong style={{ color: "#9ca3af" }}>somente no seu navegador</strong> — nunca é enviada a terceiros.
          </p>
        </div>

        <div style={card}>
          <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 16, lineHeight: 1.7 }}>
            <strong style={{ color: "#d1d5db" }}>Como obter sua chave gratuita:</strong><br />
            1. Acesse <a href="https://console.anthropic.com" target="_blank" rel="noreferrer" style={{ color: "#f59e0b" }}>console.anthropic.com</a><br />
            2. Crie uma conta (gratuita)<br />
            3. Vá em <strong style={{ color: "#d1d5db" }}>API Keys → Create Key</strong><br />
            4. Cole a chave abaixo<br />
            <span style={{ color: "#10b981", marginTop: 4, display: "block" }}>✓ Você recebe $5 de crédito gratuito — suficiente para centenas de análises</span>
          </div>

          <input
            type="password"
            placeholder="sk-ant-api03-..."
            value={key}
            onChange={e => setKey(e.target.value)}
            style={{ ...fieldStyle, marginBottom: 12 }}
          />

          {error && <div style={{ color: "#f87171", fontSize: 12, marginBottom: 12 }}>{error}</div>}

          <button onClick={test} disabled={testing || !key} style={{ ...btnPrimary, opacity: testing || !key ? 0.5 : 1 }}>
            {testing ? "Verificando…" : "Salvar e Testar Chave"}
          </button>
        </div>

        <p style={{ color: "#4b5563", fontSize: 11, textAlign: "center", marginTop: 12 }}>
          Sua chave fica salva no localStorage do navegador. Não compartilhe com ninguém.
        </p>
      </div>
    </div>
  );
}

// ── Pre-Session ───────────────────────────────────────────────────────────────
function PreSession({ onComplete, apiKey }) {
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const set = (id, val) => setAnswers(p => ({ ...p, [id]: val }));

  const submit = async () => {
    setLoading(true); setError("");
    const prompt = `PRÉ-SESSÃO — ${fmtDate(now())}

${PRE_QUESTIONS.map(q => `${q.label}: ${answers[q.id] || "(não respondido)"}`).join("\n")}

Responda em formato estruturado:

SCORE DE HABILITAÇÃO: [0-100]
VEREDITO: [HABILITADO / CONDICIONAL / NÃO HABILITADO]
BRIEFING COMPORTAMENTAL:
[3-5 linhas diretas sobre o estado atual e o que isso significa para a sessão de hoje]
PRINCIPAL RISCO DO DIA:
[1 parágrafo específico sobre o maior risco comportamental baseado nas respostas]
RESTRIÇÕES (se CONDICIONAL):
[liste restrições específicas ou escreva "nenhuma" se HABILITADO]`;

    try {
      const text = await callAI(prompt, apiKey);
      const scoreMatch = text.match(/SCORE.*?:\s*(\d+)/i);
      const score = scoreMatch ? parseInt(scoreMatch[1]) : 50;
      const verdictMatch = text.match(/VEREDITO.*?:\s*(HABILITADO|CONDICIONAL|NÃO HABILITADO)/i);
      const verdict = verdictMatch ? verdictMatch[1] : "CONDICIONAL";
      setResult({ text, score, verdict });
      onComplete({ answers, aiAnalysis: text, score, verdict, timestamp: now(), type: "pre" });
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const vColor = result?.verdict === "HABILITADO" ? "#34d399" : result?.verdict === "NÃO HABILITADO" ? "#f87171" : "#fbbf24";
  const vIcon = result?.verdict === "HABILITADO" ? "🟢" : result?.verdict === "NÃO HABILITADO" ? "🔴" : "🟡";

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: "#b45309", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Módulo 01</div>
        <h2 style={{ color: "#fff", fontSize: 22, fontWeight: "bold" }}>Checklist Pré-Sessão</h2>
        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>Avaliação de habilitação baseada em neurociência comportamental</p>
      </div>

      {!result ? (
        <div>
          {PRE_QUESTIONS.map((q, i) => (
            <div key={q.id} style={card}>
              <label style={{ display: "block", fontSize: 13, color: "#d1d5db", marginBottom: 8 }}>
                <span style={{ color: "#92400e", fontSize: 11, marginRight: 8 }}>{String(i + 1).padStart(2, "0")}</span>
                {q.label}
              </label>
              <FormField q={q} value={answers[q.id]} onChange={v => set(q.id, v)} />
            </div>
          ))}
          {error && <div style={{ color: "#f87171", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "rgba(248,113,113,0.1)", borderRadius: 6 }}>{error}</div>}
          <button onClick={submit} disabled={loading} style={{ ...btnPrimary, opacity: loading ? 0.5 : 1 }}>
            {loading ? "Analisando…" : "Analisar Estado → Gerar Veredito"}
          </button>
          {loading && <AIBox loading />}
        </div>
      ) : (
        <div>
          <div style={{ border: `1px solid ${vColor}40`, borderRadius: 8, padding: 20, marginBottom: 16, background: "rgba(17,24,39,0.6)" }}>
            <div style={{ fontSize: 28, marginBottom: 4 }}>{vIcon}</div>
            <div style={{ fontSize: 22, fontWeight: "bold", color: vColor }}>{result.verdict}</div>
            <div style={{ color: "#9ca3af", fontSize: 13, marginTop: 4 }}>Score de Habilitação: <strong style={{ color: "#fff" }}>{result.score}/100</strong></div>
          </div>
          <div style={{ height: 8, background: "#1f2937", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
            <div style={{ height: "100%", width: `${result.score}%`, background: result.score >= 70 ? "#34d399" : result.score >= 45 ? "#fbbf24" : "#f87171", borderRadius: 4, transition: "width 1s" }} />
          </div>
          <AIBox content={result.text} />
          <button onClick={() => setResult(null)} style={{ marginTop: 12, fontSize: 12, color: "#6b7280", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>
            ← Refazer checklist
          </button>
        </div>
      )}
    </div>
  );
}

// ── Post-Session ──────────────────────────────────────────────────────────────
function PostSession({ sessions, onComplete, apiKey }) {
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const set = (id, val) => setAnswers(p => ({ ...p, [id]: val }));

  const lastPre = [...sessions].reverse().find(s => s.type === "pre");
  const recent = sessions.slice(-5).filter(s => s.type === "post");

  const submit = async () => {
    setLoading(true); setError("");
    const historyStr = recent.length
      ? `\nSESSÕES RECENTES PARA CORRELAÇÃO:\n${recent.map(s =>
        `- ${fmtDate(s.timestamp)}: resultado=${s.answers?.result}, stop_respeitado=${s.answers?.respected_stop}, exec_emocional=${s.answers?.emotional_close}`
      ).join("\n")}` : "";

    const prompt = `PÓS-SESSÃO — ${fmtDate(now())}

${POST_QUESTIONS.map(q => `${q.label}: ${answers[q.id] || "(não respondido)"}`).join("\n")}
${lastPre ? `\nCHECKLIST PRÉ-SESSÃO DE HOJE:\n${lastPre.aiAnalysis?.substring(0, 400)}` : ""}
${historyStr}

Responda em formato estruturado:

MENTAL SCORECARD: [0-100]
(qualidade de PROCESSO, independente do resultado financeiro)

ANÁLISE COMPORTAMENTAL DA SESSÃO:
[3-4 parágrafos diretos analisando os padrões observados nas respostas]

CORRELAÇÃO COM PADRÕES ANTERIORES:
[O que este resultado confirma ou contradiz nos dados históricos?]

INSIGHT PRINCIPAL DO DIA:
[1 insight específico, acionável, baseado nos dados]

DIRETRIZ PARA PRÓXIMA SESSÃO:
[1 instrução concreta e específica]`;

    try {
      const text = await callAI(prompt, apiKey);
      const scoreMatch = text.match(/MENTAL SCORECARD.*?:\s*(\d+)/i);
      const score = scoreMatch ? parseInt(scoreMatch[1]) : 50;
      setResult({ text, score });
      onComplete({ answers, aiAnalysis: text, score, timestamp: now(), type: "post" });
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: "#b45309", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Módulo 02</div>
        <h2 style={{ color: "#fff", fontSize: 22, fontWeight: "bold" }}>Feedback Pós-Sessão</h2>
        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>Diagnóstico comportamental e mental scorecard</p>
      </div>

      {!result ? (
        <div>
          {POST_QUESTIONS.map((q, i) => (
            <div key={q.id} style={card}>
              <label style={{ display: "block", fontSize: 13, color: "#d1d5db", marginBottom: 8 }}>
                <span style={{ color: "#92400e", fontSize: 11, marginRight: 8 }}>{String(i + 1).padStart(2, "0")}</span>
                {q.label}
              </label>
              <FormField q={q} value={answers[q.id]} onChange={v => set(q.id, v)} />
            </div>
          ))}
          {error && <div style={{ color: "#f87171", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "rgba(248,113,113,0.1)", borderRadius: 6 }}>{error}</div>}
          <button onClick={submit} disabled={loading} style={{ ...btnPrimary, opacity: loading ? 0.5 : 1 }}>
            {loading ? "Gerando scorecard…" : "Gerar Mental Scorecard → Diagnóstico"}
          </button>
          {loading && <AIBox loading />}
        </div>
      ) : (
        <div>
          <div style={{ border: "1px solid #1d4ed8", borderRadius: 8, padding: 20, marginBottom: 16, background: "rgba(17,24,39,0.6)" }}>
            <div style={{ fontSize: 11, color: "#60a5fa", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Mental Scorecard</div>
            <div style={{ fontSize: 32, fontWeight: "bold", color: "#93c5fd" }}>{result.score}<span style={{ fontSize: 16, color: "#6b7280" }}>/100</span></div>
          </div>
          <div style={{ height: 8, background: "#1f2937", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
            <div style={{ height: "100%", width: `${result.score}%`, background: result.score >= 70 ? "#34d399" : result.score >= 45 ? "#fbbf24" : "#f87171", borderRadius: 4, transition: "width 1s" }} />
          </div>
          <AIBox content={result.text} />
          <button onClick={() => setResult(null)} style={{ marginTop: 12, fontSize: 12, color: "#6b7280", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>
            ← Refazer feedback
          </button>
        </div>
      )}
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
function Dashboard({ sessions }) {
  const preSessions = sessions.filter(s => s.type === "pre");
  const postSessions = sessions.filter(s => s.type === "post");
  const avgPreScore = avg(preSessions.map(s => s.score).filter(Boolean));
  const avgPostScore = avg(postSessions.map(s => s.score).filter(Boolean));
  const stopRate = postSessions.length
    ? Math.round((postSessions.filter(s => s.answers?.respected_stop === "sim").length / postSessions.length) * 100) : 0;

  let streak = 0;
  const sorted = [...postSessions].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  for (const s of sorted) { if (s.answers?.respected_stop === "sim") streak++; else break; }

  const resultCounts = { positivo: 0, negativo: 0, zero: 0 };
  postSessions.forEach(s => { if (s.answers?.result) resultCounts[s.answers.result]++; });

  const chartData = sessions.slice(-20).map(s => ({
    date: new Date(s.timestamp).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
    score: s.score || 0, type: s.type,
  }));

  const urgencyAvg = avg(preSessions.map(s => parseInt(s.answers?.urgency)).filter(Boolean));
  const stressAvg = avg(preSessions.map(s => parseInt(s.answers?.stress)).filter(Boolean));
  const sleepAvg = avg(preSessions.map(s => parseInt(s.answers?.sleep_quality)).filter(Boolean));
  const neutralAvg = avg(postSessions.map(s => parseInt(s.answers?.emotional_close)).filter(Boolean));

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: "#b45309", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Módulo 03</div>
        <h2 style={{ color: "#fff", fontSize: 22, fontWeight: "bold" }}>Dashboard Comportamental</h2>
        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>{sessions.length} registros · {preSessions.length} pré · {postSessions.length} pós</p>
      </div>

      {sessions.length === 0 ? (
        <div style={{ ...card, textAlign: "center", padding: 48, color: "#4b5563" }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📊</div>
          <div>Nenhum dado ainda. Complete o Módulo 01 para começar.</div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 24 }}>
            {[
              { label: "Score Médio Pré", value: avgPreScore, color: "#fbbf24" },
              { label: "Mental Scorecard Médio", value: avgPostScore, color: "#93c5fd" },
              { label: "Taxa Stop Respeitado", value: `${stopRate}%`, color: "#34d399" },
              { label: "Streak Processo", value: `${streak} dias`, color: "#fbbf24" },
            ].map(k => (
              <div key={k.label} style={card}>
                <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 4 }}>{k.label}</div>
                <div style={{ fontSize: 22, fontWeight: "bold", color: k.color }}>{k.value}</div>
              </div>
            ))}
          </div>

          {chartData.length > 1 && (
            <div style={{ ...card }}>
              <div style={{ fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 2, marginBottom: 12 }}>Evolução de Scores</div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 96 }}>
                {chartData.map((d, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
                    <div style={{
                      width: "100%", borderRadius: 3,
                      background: d.type === "pre" ? "rgba(245,158,11,0.7)" : "rgba(96,165,250,0.7)",
                      height: `${(d.score / 100) * 80}px`,
                    }} title={`${d.date}: ${d.score}`} />
                    <span style={{ fontSize: 9, color: "#374151", marginTop: 3 }}>{d.date}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 16, marginTop: 8, fontSize: 11, color: "#6b7280" }}>
                <span><span style={{ display: "inline-block", width: 8, height: 8, background: "#f59e0b", borderRadius: 2, marginRight: 4 }} />Pré</span>
                <span><span style={{ display: "inline-block", width: 8, height: 8, background: "#60a5fa", borderRadius: 2, marginRight: 4 }} />Pós</span>
              </div>
            </div>
          )}

          {postSessions.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div style={card}>
                <div style={{ fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 2, marginBottom: 12 }}>Resultados</div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span style={{ color: "#34d399" }}>Positivo</span><span>{resultCounts.positivo}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span style={{ color: "#f87171" }}>Negativo</span><span>{resultCounts.negativo}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ color: "#9ca3af" }}>Zero</span><span>{resultCounts.zero}</span></div>
              </div>
              <div style={card}>
                <div style={{ fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 2, marginBottom: 12 }}>Estado Médio</div>
                <ScoreBar label="Qualidade Sono" value={sleepAvg} color="green" />
                <ScoreBar label="Baixo Estresse" value={(10 - parseFloat(stressAvg || 5)).toFixed(1)} color="amber" />
                <ScoreBar label="Neutralidade" value={neutralAvg} color="blue" />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── History ───────────────────────────────────────────────────────────────────
function History({ sessions, onExport }) {
  const [expanded, setExpanded] = useState(null);
  const sorted = [...sessions].reverse();

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div style={{ marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 11, color: "#b45309", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Histórico</div>
          <h2 style={{ color: "#fff", fontSize: 22, fontWeight: "bold" }}>Todos os Registros</h2>
        </div>
        <button onClick={onExport} style={{ fontSize: 12, border: "1px solid #374151", color: "#9ca3af", background: "none", padding: "8px 12px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit" }}>
          ↓ Exportar JSON
        </button>
      </div>

      {sorted.length === 0 ? (
        <div style={{ ...card, textAlign: "center", padding: 48, color: "#4b5563" }}>Nenhum registro ainda.</div>
      ) : (
        <div>
          {sorted.map((s, i) => {
            const isExpanded = expanded === i;
            const isPre = s.type === "pre";
            return (
              <div key={i} style={{ ...card, cursor: "pointer" }}>
                <div onClick={() => setExpanded(isExpanded ? null : i)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 4, background: isPre ? "rgba(120,53,15,0.4)" : "rgba(30,58,138,0.4)", color: isPre ? "#fbbf24" : "#93c5fd" }}>
                      {isPre ? "PRÉ" : "PÓS"}
                    </span>
                    <span style={{ fontSize: 13, color: "#d1d5db" }}>{fmtDate(s.timestamp)}</span>
                    {s.score && <span style={{ fontSize: 11, color: "#6b7280" }}>score: {s.score}</span>}
                    {!isPre && s.answers?.result && (
                      <span style={{ fontSize: 11, color: s.answers.result === "positivo" ? "#34d399" : s.answers.result === "negativo" ? "#f87171" : "#9ca3af" }}>
                        {s.answers.result}
                      </span>
                    )}
                  </div>
                  <span style={{ color: "#6b7280", fontSize: 11 }}>{isExpanded ? "▲" : "▼"}</span>
                </div>
                {isExpanded && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #1f2937" }}>
                    {s.aiAnalysis && <pre style={{ color: "#9ca3af", fontSize: 12, whiteSpace: "pre-wrap", lineHeight: 1.6, fontFamily: "inherit", marginBottom: 12 }}>{s.aiAnalysis}</pre>}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      {Object.entries(s.answers || {}).map(([k, v]) => (
                        <div key={k} style={{ fontSize: 11 }}>
                          <span style={{ color: "#4b5563" }}>{k}: </span>
                          <span style={{ color: "#9ca3af" }}>{v || "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Diagnostic ────────────────────────────────────────────────────────────────
function Diagnostic({ sessions, apiKey }) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const postSessions = sessions.filter(s => s.type === "post");
  const eligible = postSessions.length >= 10;

  const generate = async () => {
    setLoading(true); setError("");
    const last10 = postSessions.slice(-10);
    const prompt = `DIAGNÓSTICO ACUMULADO — ${fmtDate(now())}
Baseado nas últimas 10 sessões registradas:

${last10.map((s, i) => `Sessão ${i + 1} — ${fmtDate(s.timestamp)}
${Object.entries(s.answers || {}).map(([k, v]) => `  ${k}: ${v}`).join("\n")}
Score processo: ${s.score}`).join("\n\n")}

Gere um relatório completo:

PADRÕES COMPORTAMENTAIS IDENTIFICADOS:
[análise profunda dos padrões recorrentes]

PRINCIPAIS GATILHOS DE AUTOSSABOTAGEM:
[liste e descreva os gatilhos mapeados com frequência]

EVOLUÇÃO REAL vs BASELINE INICIAL:
[o trader melhorou, piorou ou está estagnado nos padrões identificados?]

RECOMENDAÇÃO PERSONALIZADA:
[ação concreta e específica para as próximas sessões, baseada nos dados]`;

    try {
      const text = await callAI(prompt, apiKey);
      setReport(text);
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: "#b45309", textTransform: "uppercase", letterSpacing: 2, marginBottom: 4 }}>Módulo Σ</div>
        <h2 style={{ color: "#fff", fontSize: 22, fontWeight: "bold" }}>Diagnóstico Acumulado</h2>
        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>Análise de padrões após cada 10 sessões</p>
      </div>

      <div style={card}>
        <div style={{ fontSize: 13, color: "#9ca3af" }}>Pós-sessões registradas: <strong style={{ color: "#fff" }}>{postSessions.length}</strong></div>
        <div style={{ fontSize: 11, color: "#4b5563", marginTop: 4 }}>Diagnóstico disponível a cada 10 sessões completas.</div>
        <div style={{ marginTop: 10, height: 6, background: "#111827", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ height: "100%", background: "#b45309", borderRadius: 4, width: `${Math.min(100, (postSessions.length % 10) * 10)}%` }} />
        </div>
      </div>

      {!eligible ? (
        <div style={{ textAlign: "center", color: "#4b5563", fontSize: 13, padding: 24 }}>
          Ainda {10 - (postSessions.length % 10)} sessões para o próximo diagnóstico.
        </div>
      ) : (
        <button onClick={generate} disabled={loading} style={{ ...btnPrimary, opacity: loading ? 0.5 : 1, marginBottom: 16 }}>
          {loading ? "Gerando diagnóstico…" : "Gerar Diagnóstico das Últimas 10 Sessões"}
        </button>
      )}

      {error && <div style={{ color: "#f87171", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "rgba(248,113,113,0.1)", borderRadius: 6 }}>{error}</div>}
      <AIBox content={report} loading={loading && !report} />
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: "pre", label: "Pré-Sessão", short: "01" },
  { id: "post", label: "Pós-Sessão", short: "02" },
  { id: "dashboard", label: "Dashboard", short: "03" },
  { id: "history", label: "Histórico", short: "04" },
  { id: "diagnostic", label: "Diagnóstico", short: "Σ" },
];

export default function App() {
  const [tab, setTab] = useState("pre");
  const [data, setData] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  useEffect(() => {
    setData(loadData());
    setApiKey(loadApiKey());
  }, []);

  const addSession = useCallback((session) => {
    setSaving(true);
    const updated = { sessions: [...(data?.sessions || []), session] };
    setData(updated);
    saveData(updated);
    setSaving(false);
    setSaveMsg("Sessão salva ✓");
    setTimeout(() => setSaveMsg(""), 2500);
  }, [data]);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `trading-diary-${new Date().toISOString().split("T")[0]}.json`; a.click();
  };

  if (!data) return (
    <div style={{ minHeight: "100vh", background: "#030712", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#f59e0b", fontSize: 13 }}>Carregando…</div>
    </div>
  );

  if (!apiKey) return <ApiKeySetup onSave={setApiKey} />;

  return (
    <div style={{ minHeight: "100vh", background: "#030712", color: "#f3f4f6", fontFamily: "'IBM Plex Mono', 'Courier New', monospace" }}>
      {/* Header */}
      <div style={{ borderBottom: "1px solid #111827", background: "rgba(3,7,18,0.9)", position: "sticky", top: 0, zIndex: 10 }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ color: "#f59e0b", fontSize: 11, textTransform: "uppercase", letterSpacing: 3 }}>Trading Psychology OS</div>
            <div style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>Diário Comportamental</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {saving && <span style={{ fontSize: 11, color: "#b45309" }}>salvando…</span>}
            {saveMsg && <span style={{ fontSize: 11, color: "#34d399" }}>{saveMsg}</span>}
            <button onClick={() => { if (confirm("Trocar API key?")) { localStorage.removeItem(API_KEY_STORAGE); setApiKey(""); } }}
              style={{ fontSize: 10, color: "#4b5563", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
              ⚙ key
            </button>
            <span style={{ fontSize: 11, color: "#4b5563" }}>{new Date().toLocaleDateString("pt-BR")}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ borderBottom: "1px solid #111827", background: "rgba(17,24,39,0.3)" }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 16px", display: "flex", overflowX: "auto" }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{
                padding: "12px 16px", fontSize: 11, fontFamily: "inherit", textTransform: "uppercase", letterSpacing: 1,
                whiteSpace: "nowrap", background: "none", border: "none", cursor: "pointer",
                borderBottom: tab === t.id ? "2px solid #f59e0b" : "2px solid transparent",
                color: tab === t.id ? "#fbbf24" : "#6b7280",
              }}>
              <span style={{ color: "#374151", marginRight: 4 }}>[{t.short}]</span> {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "32px 16px" }}>
        {tab === "pre" && <PreSession onComplete={s => { addSession(s); setTab("dashboard"); }} apiKey={apiKey} />}
        {tab === "post" && <PostSession sessions={data.sessions} onComplete={s => { addSession(s); setTab("dashboard"); }} apiKey={apiKey} />}
        {tab === "dashboard" && <Dashboard sessions={data.sessions} />}
        {tab === "history" && <History sessions={data.sessions} onExport={exportJSON} />}
        {tab === "diagnostic" && <Diagnostic sessions={data.sessions} apiKey={apiKey} />}
      </div>

      {/* Footer */}
      <div style={{ borderTop: "1px solid #0d1117", padding: "16px 0", textAlign: "center" }}>
        <span style={{ fontSize: 11, color: "#1f2937" }}>{data.sessions.length} registros · processo &gt; resultado</span>
      </div>
    </div>
  );
}
