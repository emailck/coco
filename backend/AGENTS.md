# backend DOX

## Purpose
- `backend` is the Fastify/Prisma service for auth, invite codes, creative sessions, story generation, transcription, TTS, and LAN mobile testing.

## Ownership
- Owns backend source, Prisma schema and migrations, backend scripts, local server logs, and backend runtime documentation.

## Local Contracts
- Keep `.env` as the source of truth for backend runtime configuration during local testing.
- Stable backend startup must allow `.env` to override stale Windows system environment variables.
- `scripts/run_backend_with_logs.cmd` must keep `DOTENV_CONFIG_OVERRIDE=true`; otherwise global `OPENAI_*` variables can override the Codex-compatible key and cause `401 INVALID_API_KEY`.
- Story generation should use the OpenAI provider when configured correctly; fallback output is only a degradation path, not proof that generation is healthy.
- Local faster-whisper transcription uses a warmed worker by default; keep `backend/README.md` current when changing worker, model, timeout, or fallback behavior.

## Work Guidance
- Prefer `npm run dev:stable` for LAN/mobile testing so port cleanup, TypeScript build, background startup, and health check run consistently.
- After changing OpenAI/Codex model configuration or startup scripts, verify logs show `upstream responded` with status `200` and `using openai provider`.
- Do not print full API keys in logs, docs, or terminal summaries.

## Verification
- `npm run build:ts`
- `npm run dev:stable`
- `npm run health`

## Child DOX Index
