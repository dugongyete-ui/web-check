import { Router } from "express";

// Must be set before any HTTPS requests — disables TLS cert verification for the AI gateway
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const router = Router();

const AI_BASE_URL = process.env.AI_BASE_URL || "https://chat-gateway-v-2--ngaylge.replit.app/v1";
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_MODEL = process.env.AI_MODEL || "kimi-k2";

// System prompt tightly matched to actual web-check scan data structure
const SYSTEM_PROMPT = `You are a professional web security analyst producing bug bounty reports.
Analyze the provided web scan data and return a structured JSON security report.

Return ONLY valid JSON (no markdown, no explanation, no code fences):
{"summary":"concise paragraph covering overall posture","score":75,"findings":[{"severity":"critical|high|medium|low|info","category":"Headers|SSL|TLS|DNS|Email|Cookies|Ports|WAF|Reputation|Other","title":"short descriptive title","detail":"technical explanation with actual impact","fix":"concrete remediation steps"}]}

SCORING (0-100, 100 = perfect security):
- Start at 100, deduct per finding: critical=-20, high=-12, medium=-6, low=-3, info=-1 (min 0)

SEVERITY GUIDE (use bug bounty standards, not theoretical risk):
- critical: no HTTPS at all, site on major blocklist, active malware detected
- high: missing HSTS on HTTPS site, missing DMARC (email spoofing risk), outdated TLS (1.0/1.1), sensitive admin ports open (22/3389/8080), no WAF on site handling user data
- medium: missing CSP, missing X-Frame-Options, missing X-Content-Type-Options, missing SPF, missing security.txt, cookies without Secure/HttpOnly flags, server version disclosure, domain expiring soon
- low: missing Referrer-Policy, DNSSEC not enabled, weak cipher suites, missing Subresource Integrity
- info: carbon footprint, CDN provider, CMS detected, mail provider identified

CATEGORY GUIDE:
- Headers: HTTP security headers (CSP, X-Frame-Options, X-Content-Type-Options, HSTS, Referrer-Policy, Permissions-Policy)
- SSL: certificate validity, expiry, issuer trust
- TLS: protocol version, cipher strength (TLS 1.0/1.1 = high severity)
- DNS: DNS records, DNSSEC, nameserver configuration
- Email: SPF, DMARC, DKIM records
- Cookies: cookie security flags
- Ports: unusual open ports, exposed admin interfaces
- WAF: web application firewall presence/absence
- Reputation: blocklist appearances, threat intelligence
- Other: security.txt, redirects, server disclosure

IMPORTANT: Only report what is clearly missing or wrong from the actual scan data. Do not invent findings. If a value is "MISSING" or null, that is a real finding. If data was unavailable (not scanned), note it as info severity only.`;

router.post("/ai-security-report", async (req, res) => {
  try {
    const { url, data } = req.body as { url: string; data: Record<string, any> };

    if (!url || !data) {
      return res.status(400).json({ error: "url and data are required" });
    }

    if (!AI_API_KEY) {
      return res.status(503).json({ error: "AI service not configured" });
    }

    const scanSummary = buildScanSummary(url, data);

    const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Analyze the security posture of: ${url}\n\n${scanSummary}`,
          },
        ],
        max_tokens: 3000,
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(502).json({ error: `AI service error: ${err}` });
    }

    const result = (await response.json()) as any;
    const content = result?.choices?.[0]?.message?.content || "";

    let parsed: any;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    } catch {
      return res.status(502).json({ error: "AI returned malformed response", raw: content });
    }

    return res.json(parsed);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Internal error" });
  }
});

// Build structured scan summary — keys match actual web-check job IDs (kebab-case)
function buildScanSummary(url: string, data: Record<string, any>): string {
  const lines: string[] = [`=== WEB SECURITY SCAN REPORT ===`, `Target: ${url}`, `Scanned: ${new Date().toISOString()}`, ""];

  const section = (title: string, content: string) => {
    lines.push(`[${title}]`);
    lines.push(content);
    lines.push("");
  };

  // --- SSL Certificate ---
  const ssl = data["ssl"];
  if (ssl) {
    section("SSL Certificate", [
      `Valid: ${ssl.isValid ?? "unknown"}`,
      `Expires: ${ssl.valid_to || "unknown"}`,
      `Issuer: ${ssl.issuer?.O || ssl.issuer?.CN || "unknown"}`,
      `Subject: ${ssl.subject?.CN || "unknown"}`,
      `Auth Error: ${ssl.authError || "none"}`,
    ].join(", "));
  } else {
    section("SSL Certificate", "NOT AVAILABLE — site may not serve HTTPS");
  }

  // --- TLS Connection (actual protocol/cipher) ---
  const tls = data["tls-connection"];
  if (tls && !tls.error) {
    section("TLS Connection", [
      `Protocol: ${tls.protocol || "unknown"}`,
      `Cipher: ${tls.cipher?.name || "unknown"}`,
      `Standard Cipher: ${tls.cipher?.standardName || "unknown"}`,
    ].join(", "));
  }

  // --- TLS Labs grade ---
  const tlsLabs = data["tls-labs"];
  if (tlsLabs && !tlsLabs.error) {
    const ep = tlsLabs.endpoints?.[0];
    if (ep) {
      section("TLS Labs Analysis", [
        `Grade: ${ep.grade || "unknown"}`,
        `Forward Secrecy: ${ep.details?.forwardSecrecy ?? "unknown"}`,
        `POODLE: ${ep.details?.poodle ?? "unknown"}`,
        `Heartbleed: ${ep.details?.heartbleed ?? "unknown"}`,
      ].join(", "));
    }
  }

  // --- HTTP Security Headers ---
  const headers = data["headers"];
  if (headers) {
    const h = headers.headers || headers;
    const secHeaders = [
      "content-security-policy",
      "x-frame-options",
      "x-content-type-options",
      "strict-transport-security",
      "referrer-policy",
      "permissions-policy",
      "x-xss-protection",
      "server",
      "x-powered-by",
      "access-control-allow-origin",
    ];
    section("HTTP Security Headers",
      secHeaders.map(k => `${k}: ${h[k] || "MISSING"}`).join("\n")
    );
  } else {
    section("HTTP Security Headers", "NOT AVAILABLE — could not fetch headers");
  }

  // --- HTTP Security check results ---
  const httpSec = data["http-security"];
  if (httpSec && !httpSec.error) {
    const flags = Object.entries(httpSec)
      .filter(([, v]) => typeof v === "boolean")
      .map(([k, v]) => `${k}: ${v ? "enabled" : "MISSING"}`)
      .join(", ");
    if (flags) section("HTTP Security Flags", flags);
  }

  // --- HSTS ---
  const hsts = data["hsts"];
  if (hsts) {
    section("HSTS", [
      `Compatible: ${hsts.isCompatible ?? hsts.isHstsEnabled ?? "unknown"}`,
      `Header: ${hsts.header || "MISSING"}`,
      `Message: ${hsts.message || ""}`,
    ].join(", "));
  }

  // --- DNS Records ---
  const dns = data["dns"];
  if (dns) {
    const parts: string[] = [];
    if (dns.A?.length) parts.push(`A records: ${dns.A.slice(0, 5).join(", ")}`);
    if (dns.AAAA?.length) parts.push(`AAAA: ${dns.AAAA.slice(0, 3).join(", ")}`);
    if (dns.MX?.length) parts.push(`MX: ${dns.MX.map((m: any) => m.exchange).slice(0, 3).join(", ")}`);
    if (dns.NS?.length) parts.push(`NS: ${dns.NS.slice(0, 4).join(", ")}`);
    if (dns.TXT?.length) {
      const flat = dns.TXT.flat().join(" ");
      parts.push(`SPF: ${flat.includes("v=spf1") ? "PRESENT" : "MISSING"}`);
      parts.push(`DMARC in DNS TXT: ${flat.includes("v=DMARC1") ? "PRESENT" : "MISSING"}`);
    }
    section("DNS Records", parts.join("\n") || "No records found");
  }

  // --- DNS Security (DNSSEC) ---
  const dnssec = data["dnssec"];
  if (dnssec) {
    const enabled = dnssec.isSupported || dnssec.isDnssecEnabled || dnssec.res?.isSupported || false;
    section("DNSSEC", `Enabled: ${enabled}`);
  }

  // --- DNS Server info ---
  const dnsServer = data["dns-server"];
  if (dnsServer && !dnsServer.error) {
    section("DNS Server", `Provider: ${dnsServer.dns || dnsServer.provider || JSON.stringify(dnsServer).slice(0, 100)}`);
  }

  // --- Email Security (mail-config) — SPF, DMARC, DKIM ---
  const mailConfig = data["mail-config"];
  if (mailConfig) {
    const parts: string[] = [];
    if (mailConfig.spf !== undefined) {
      parts.push(`SPF: ${mailConfig.spf ? "PRESENT" : "MISSING"}`);
    }
    if (mailConfig.dmarc !== undefined) {
      parts.push(`DMARC: ${mailConfig.dmarc?.policy ? `PRESENT (policy: ${mailConfig.dmarc.policy})` : "MISSING"}`);
    }
    if (mailConfig.dkim !== undefined) {
      parts.push(`DKIM: ${Array.isArray(mailConfig.dkim) && mailConfig.dkim.length > 0 ? `PRESENT (${mailConfig.dkim.length} selectors)` : "MISSING"}`);
    }
    if (mailConfig.mailProvider) parts.push(`Mail Provider: ${mailConfig.mailProvider}`);
    if (mailConfig.mxRecords?.length) parts.push(`MX: ${mailConfig.mxRecords.slice(0, 3).join(", ")}`);
    section("Email Security (SPF/DMARC/DKIM)", parts.join("\n") || "Not available");
  }

  // --- TXT Records ---
  const txtRecords = data["txt-records"];
  if (txtRecords && !txtRecords.error) {
    const flat = Array.isArray(txtRecords) ? txtRecords.flat().join(" ") : JSON.stringify(txtRecords).slice(0, 300);
    section("TXT Records", flat.slice(0, 500));
  }

  // --- Cookies ---
  const cookies = data["cookies"];
  if (cookies && Array.isArray(cookies) && cookies.length > 0) {
    section("Cookies", cookies.slice(0, 5).map((c: any) =>
      `${c.name}: Secure=${c.secure ?? "NO"}, HttpOnly=${c.httpOnly ?? "NO"}, SameSite=${c.sameSite || "MISSING"}`
    ).join("\n"));
  } else if (cookies !== undefined) {
    section("Cookies", "No cookies set by server");
  }

  // --- Open Ports ---
  const ports = data["ports"];
  if (ports) {
    const open = Object.entries(ports)
      .filter(([, s]) => s === "open")
      .map(([p]) => p);
    section("Open Ports", open.length
      ? `OPEN: ${open.join(", ")}`
      : "No unusual ports detected"
    );
  }

  // --- Firewall / WAF ---
  const firewall = data["firewall"];
  if (firewall) {
    section("WAF / Firewall",
      firewall.hasWaf
        ? `WAF DETECTED: ${firewall.waf || "unknown provider"}`
        : "NO WAF DETECTED — site has no application firewall"
    );
  }

  // --- Security.txt ---
  const secTxt = data["security-txt"];
  if (secTxt !== undefined) {
    const present = secTxt?.isPresent || (typeof secTxt === "string" && secTxt.length > 10 && !secTxt.includes("<html"));
    section("Security.txt", present ? "PRESENT — responsible disclosure contact available" : "MISSING — no responsible disclosure policy");
  }

  // --- Tech Stack ---
  const techStack = data["tech-stack"];
  if (techStack && Array.isArray(techStack) && techStack.length > 0) {
    section("Tech Stack Detected", techStack
      .slice(0, 10)
      .map((t: any) => `${t.name}${t.version ? ` v${t.version}` : ""}${t.confidence ? ` (${t.confidence}% confidence)` : ""}`)
      .join(", ")
    );
  }

  // --- Block Lists / Reputation ---
  const blockLists = data["block-lists"];
  if (blockLists) {
    const blocked = Object.entries(blockLists)
      .filter(([, v]: any) => v?.isBlocked === true || v === true)
      .map(([k]) => k);
    section("Blocklist / Reputation",
      blocked.length
        ? `BLOCKED on: ${blocked.join(", ")}`
        : "Not found on any major blocklist"
    );
  }

  // --- Threats ---
  const threats = data["threats"];
  if (threats && !threats.error) {
    section("Threat Intelligence", JSON.stringify(threats).slice(0, 300));
  }

  // --- Subdomains ---
  const subdomains = data["subdomains"];
  if (subdomains && Array.isArray(subdomains) && subdomains.length > 0) {
    section("Subdomains Found", `Count: ${subdomains.length}, Examples: ${subdomains.slice(0, 8).join(", ")}`);
  }

  // --- Redirects ---
  const redirects = data["redirects"];
  if (redirects && Array.isArray(redirects) && redirects.length > 0) {
    const chain = redirects.map((r: any) => `${r.url || r} [${r.status || ""}]`).join(" → ");
    section("Redirect Chain", chain.slice(0, 400));
  }

  // --- WHOIS ---
  const whois = data["whois"];
  if (whois) {
    const d = whois.registrationData || whois;
    const parts: string[] = [];
    if (d.registrar) parts.push(`Registrar: ${d.registrar}`);
    if (d.creationDate) parts.push(`Created: ${d.creationDate}`);
    if (d.expirationDate) parts.push(`Expires: ${d.expirationDate}`);
    if (d.registrantOrganization) parts.push(`Org: ${d.registrantOrganization}`);
    if (parts.length) section("WHOIS", parts.join(", "));
  }

  // --- Server Status ---
  const status = data["status"];
  if (status) {
    section("Server Status", `Code: ${status.statusCode || "unknown"}, Reachable: ${!status.error}`);
  }

  return lines.join("\n");
}

export default router;
