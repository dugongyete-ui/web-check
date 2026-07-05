---
name: AI Gateway Config
description: Custom AI gateway setup for web-check AI Bug Hunter feature
---

## Config
- Base URL: https://chat-gateway-v-2--ngaylge.replit.app/v1
- Working model: kimi-k2 (confirmed; qwen3.7-max/deepseek-chat cause internal errors)
- TLS: NODE_TLS_REJECT_UNAUTHORIZED=0 set in env AND explicitly in ai-security.ts
- response_format json_object NOT supported — causes 500
- System prompt must be SHORT — long prompts cause gateway internal error

**Why:** Gateway is a custom OpenAI-compatible proxy; not all OpenAI features work. kimi-k2 confirmed working 2026-07-05.

**How to apply:** If AI Bug Hunter stops working, check AI_MODEL env var via /proc/<pid>/environ. Test kimi-k2 with curl directly. If kimi-k2 fails, try command-a or chataibot-claude-haiku.
