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
- Upstream story-generation system prompts must enforce a child-safety floor without over-sanitizing: keep wild imagination and playful tension while blocking sexual content, graphic violence, gore, horror, self-harm instructions, hate, bullying, profanity, drugs/alcohol, illegal danger, or other content unsuitable for children.
- Story generation supports both OpenAI-compatible and Anthropic Messages API upstreams; keep provider selection docs current when changing `STORY_AI_PROVIDER`, `OPENAI_*`, or `ANTHROPIC_*`.
- Photo-assisted story generation stores image messages through `/media/upload-image`; follow-up text or voice can pass `photoMessageIds`, and image understanding must prefer OpenAI-compatible vision because Anthropic fallback is not wired for image payloads here.
- Account-level AI upstream preferences are stored in `User.aiUpstreamJson`; empty URL/key/model fields must fall back to backend `.env` defaults instead of overriding them.
- Account-level story defaults are stored in `User.storyPreferenceJson`; new creative sessions use these defaults unless the request supplies a style, and existing sessions keep their own `configJson`.
- User likes for AI-generated story segments are stored in `GeneratedItemLike` and exposed through `/generated-items/:id/like` plus `/likes`; keep them account-scoped and verify generated items belong to the authenticated user before mutation.
- Continuing an existing creative session must pass that session's recent messages and generated story results into story generation so follow-up input expands the same story instead of starting over.
- Existing-session text continuation and voice continuation expose NDJSON streaming endpoints; keep streaming API docs current when changing event names, fallback behavior, or non-streaming exceptions.
- Speech transcription must use remote HTTP APIs only; do not add local model, Python worker, ffmpeg, or process-spawn dependencies.
- OpenAI-compatible transcription and Azure Fast Transcription REST are the supported providers; keep `backend/README.md` current when changing endpoints, models, timeouts, provider order, or fallback behavior.
- Public deployment defaults must keep backend bound to `127.0.0.1` behind a reverse proxy, use a strong non-default `ADMIN_API_KEY`, keep API responses `no-store`, and avoid returning local upload paths to clients.
- Container deployments must mount persistent storage for both the SQLite database and `uploads/`; the provided Docker image uses `/data` for both.
- Upload size variables describe decoded file bytes; the HTTP body limit must cover Base64 expansion plus JSON overhead and reject contradictory startup configuration.
- Rate limiting must use Fastify `request.ip`; never trust forwarded IP headers outside Fastify `trustProxy` handling.
- Keep `/health` dependency-free for liveness and `/ready` dependent on database, writable upload storage, and transcription API configuration.
- New files stay in `UPLOADS_DIR/.pending` until their `Message.mediaUrl` row is created, then move atomically to the upload root. Roll back uncommitted files; cleanup must recover referenced pending files and only age-delete unreferenced files inside `UPLOADS_DIR`.
- Maintenance commands that depend on backend configuration must load `.env` with override semantics before importing Prisma or other environment-bound modules.
- In production, account/request-level custom AI upstream URLs are disabled unless `ALLOW_CUSTOM_AI_UPSTREAMS=true`; if enabled, only HTTPS non-local upstream URLs are accepted.

## Work Guidance
- Prefer `npm run dev:stable` for LAN/mobile testing so port cleanup, TypeScript build, background startup, and health check run consistently.
- After changing OpenAI/Codex model configuration or startup scripts, verify logs show `upstream responded` with status `200` and `using openai provider`.
- Do not print full API keys in logs, docs, or terminal summaries.

## Verification
- `npm run build:ts`
- `npm test`
- `npm run dev:stable`
- `npm run health`

## Child DOX Index
