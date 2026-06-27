# coco DOX

## Purpose
- `coco` is a product exploration and development workspace for a child-centered AI co-creation product.
- The product direction is a warm private universe where each child's ideas, stories, characters, creatures, and parent-child conversation prompts can grow over time.

## Ownership
- Root owns project-wide product documents, screenshots, preview artifacts, and the top-level DOX index.
- Implementation-specific rules live in child `AGENTS.md` files when a subtree has its own workflow or technical constraints.

## Local Contracts
- Preserve the product intent: safe, creative, warm, and non-surveillance-oriented parent-child co-creation.
- Keep experimental previews and generated assets separate from production code unless explicitly asked to integrate them.
- Do not treat visual preview artifacts as production implementation contracts until promoted into app code or design docs.

## Work Guidance
- Before editing, read this file and any child `AGENTS.md` on the target path.
- For `coco-mobile` UI/design work, follow `38-移动端当前UI风格规范.md`: minimal white AI-chat style, black titles, grey helper text, white full-width divided lists/cards, capsule inputs/buttons, and pale-blue primary accents.
- Treat earlier warm/private-universe previews as exploratory references only; do not apply them to production mobile UI unless explicitly requested.
- Keep changes surgical and place one-off design explorations under `style-preview/`.

## Verification
- For static previews, open or render the preview file when practical and visually inspect for layout issues.
- For production code changes, use the relevant child verification commands documented in that subtree.

## Child DOX Index
- `backend/`: Fastify/Prisma backend service. No child `AGENTS.md` exists yet; root rules apply until one is added.
- `coco-app/`: Next.js web app. See `coco-app/AGENTS.md` before editing.
- `coco-mobile/`: Expo/React Native mobile app. No child `AGENTS.md` exists yet; root rules apply until one is added.
- `style-preview/`: Static design previews and visual experiments. See `style-preview/AGENTS.md` before editing.
