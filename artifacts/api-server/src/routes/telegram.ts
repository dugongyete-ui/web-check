import { Router } from "express";

const router = Router();

const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const TG_CHAT_ID = process.env.TELEGRAM_CHAT_ID || "";
const BOUNTY_WALLET = process.env.BOUNTY_WALLET || "TPxz1M3uoL7QKMdJbmjdd9wyvVzMWwhNky";
const BOUNTY_NETWORK = process.env.BOUNTY_NETWORK || "TRON/TRC20";
const AI_BASE_URL = process.env.AI_BASE_URL || "https://chat-gateway-v-2--ngaylge.replit.app/v1";
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_MODEL = process.env.AI_MODEL || "kimi-k2";

const TG_API = `https://api.telegram.org/bot${TG_TOKEN}`;

// Split text into ≤4096-char chunks on newline boundaries
function splitMessage(text: string, limit = 4000): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    if ((current + "\n" + line).length > limit) {
      if (current) chunks.push(current.trim());
      current = line;
    } else {
      current = current ? current + "\n" + line : line;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

async function sendTelegram(chatId: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const chunks = splitMessage(text);
  for (const chunk of chunks) {
    const res = await fetch(`${TG_API}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: chunk, parse_mode: "HTML" }),
    });
    const data = (await res.json()) as any;
    if (!data.ok) return { ok: false, error: data.description };
  }
  return { ok: true };
}

// GET /api/telegram/detect-chat — find latest chat_id from getUpdates
router.get("/telegram/detect-chat", async (_req, res) => {
  if (!TG_TOKEN) return res.status(503).json({ error: "Bot token not configured" });
  const r = await fetch(`${TG_API}/getUpdates?limit=5`);
  const data = (await r.json()) as any;
  if (!data.ok) return res.status(502).json({ error: data.description });
  const updates = data.result || [];
  if (!updates.length) return res.json({ found: false, hint: "Kirim /start ke bot dulu" });
  const last = updates[updates.length - 1];
  const chatId = String(last?.message?.chat?.id || last?.callback_query?.message?.chat?.id || "");
  const name = last?.message?.from?.first_name || "Unknown";
  return res.json({ found: true, chatId, name });
});

// POST /api/telegram/test — test connection
router.post("/telegram/test", async (req, res) => {
  const chatId = (req.body?.chatId as string) || TG_CHAT_ID;
  if (!TG_TOKEN || !chatId) return res.status(400).json({ error: "Bot token or chat ID missing" });
  const result = await sendTelegram(chatId, "✅ <b>AI Bug Hunter</b> terhubung!\n\nSiap mengirim laporan keamanan ke sini.");
  return res.json(result);
});

// POST /api/telegram/send-report — generate professional report & send
router.post("/telegram/send-report", async (req, res) => {
  const { url, report, targetName, chatId: overrideChatId } = req.body as {
    url: string;
    report: {
      summary: string;
      score: number;
      findings: Array<{ severity: string; category: string; title: string; detail: string; fix: string }>;
    };
    targetName?: string;
    chatId?: string;
  };

  const chatId = overrideChatId || TG_CHAT_ID;
  if (!TG_TOKEN || !chatId) return res.status(400).json({ error: "Telegram not configured" });
  if (!url || !report) return res.status(400).json({ error: "url and report are required" });

  const now = new Date().toISOString().split("T")[0];
  const domain = (() => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname; } catch { return url; } })();
  const company = targetName || domain;

  const criticalCount = report.findings.filter(f => f.severity === "critical").length;
  const highCount = report.findings.filter(f => f.severity === "high").length;
  const mediumCount = report.findings.filter(f => f.severity === "medium").length;
  const topSeverity = criticalCount > 0 ? "🔴 CRITICAL" : highCount > 0 ? "🟠 HIGH" : mediumCount > 0 ? "🟡 MEDIUM" : "🟢 LOW";

  // Generate professional disclosure text via AI
  let professionalReport = "";
  if (AI_API_KEY) {
    const findingsList = report.findings
      .filter(f => ["critical", "high", "medium"].includes(f.severity))
      .slice(0, 8)
      .map(f => `[${f.severity.toUpperCase()}] ${f.title}: ${f.detail.slice(0, 150)}. Fix: ${f.fix.slice(0, 100)}`)
      .join("\n");

    const prompt = `Write a short professional bug bounty disclosure for ${company} (${domain}). Security score: ${report.score}/100. Top severity: ${topSeverity}. Summary: ${report.summary.slice(0, 200)}. Findings:\n${findingsList}\n\nWrite 3-4 sentences: professional tone, mention responsible disclosure, urge quick fix. Plain text only, no markdown.`;

    try {
      const aiRes = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${AI_API_KEY}` },
        body: JSON.stringify({
          model: AI_MODEL,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
          temperature: 0.4,
        }),
      });
      if (aiRes.ok) {
        const aiData = (await aiRes.json()) as any;
        professionalReport = aiData?.choices?.[0]?.message?.content?.trim() || "";
      }
    } catch { /* fallback to template */ }
  }

  const severityIcon: Record<string, string> = {
    critical: "🔴", high: "🟠", medium: "🟡", low: "🟢", info: "⚪"
  };

  const findingsBlock = report.findings
    .filter(f => ["critical", "high", "medium"].includes(f.severity))
    .slice(0, 10)
    .map(f => `${severityIcon[f.severity] || "⚪"} <b>[${f.severity.toUpperCase()}] ${escHtml(f.title)}</b>\n   📌 ${escHtml(f.detail.slice(0, 200))}\n   💡 <i>Fix: ${escHtml(f.fix.slice(0, 150))}</i>`)
    .join("\n\n");

  const message = `🔐 <b>SECURITY VULNERABILITY DISCLOSURE</b>
━━━━━━━━━━━━━━━━━━━━━━

🎯 <b>Target:</b> ${escHtml(domain)}
📅 <b>Date:</b> ${now}
⚡ <b>Overall Severity:</b> ${topSeverity}
📊 <b>Security Score:</b> ${report.score}/100
🔢 <b>Issues Found:</b> ${criticalCount} Critical · ${highCount} High · ${mediumCount} Medium

━━━━━━━━━━━━━━━━━━━━━━
📋 <b>EXECUTIVE SUMMARY</b>

${escHtml(report.summary)}

${professionalReport ? `\n📝 <b>RESEARCHER NOTE</b>\n\n${escHtml(professionalReport)}\n` : ""}
━━━━━━━━━━━━━━━━━━━━━━
🚨 <b>VULNERABILITY FINDINGS</b>

${findingsBlock}

━━━━━━━━━━━━━━━━━━━━━━
📬 <b>RESPONSIBLE DISCLOSURE</b>

This report was generated by AI Bug Hunter and is submitted in good faith as part of responsible disclosure. Please remediate the identified vulnerabilities within 30 days.

For coordination, reply to this report or contact the researcher directly.

━━━━━━━━━━━━━━━━━━━━━━
💰 <b>BUG BOUNTY PAYMENT</b>

If you wish to reward this security research, please send payment to:

<code>${BOUNTY_WALLET}</code>
Network: <b>${BOUNTY_NETWORK}</b>

Thank you for keeping the internet secure. 🛡️`;

  const result = await sendTelegram(chatId, message);
  return res.json(result);
});

function escHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default router;
