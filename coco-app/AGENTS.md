<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Purpose
- `coco-app` is the Next.js web client for the coco product.

## Ownership
- Owns web app routes, React components, proxy/auth UI flows, and web-specific styling.

## Local Contracts
- Keep the web UI aligned with `../38-移动端当前UI风格规范.md`: minimal white AI-chat style, black titles, grey helper text, white divided lists/cards, capsule inputs/buttons, and pale-blue primary accents.
- Do not reintroduce the older warm gradient, large purple/violet/fuchsia accents, brown/orange tags, or dark promotional panels unless explicitly creating an isolated experiment outside production routes.
- Public web routes must keep auth/session cookies HttpOnly and same-site, avoid exposing backend URLs or secrets to client bundles, and keep security headers in `next.config.ts` when changing routing or deployment behavior.
- Web audio capture requires `Permissions-Policy: microphone=(self)`; do not globally disable microphone access while recording UI is enabled.
- Story segment “点心” likes in the web app must go through server-side route handlers or server actions that call backend APIs with HttpOnly auth cookies; do not call the backend directly from client components.
- Password recovery UI currently lives at `/forgot-password` as a support-guidance page; do not imply automated reset exists until backend reset/email flows are implemented.

## Work Guidance
- Read the relevant guide in `node_modules/next/dist/docs/` before editing Next.js routes, layouts, CSS, forms, or client/server component boundaries.
- Keep UI changes surgical and prefer Tailwind utility classes already used in the app.

## Verification
- Run `npm run lint` after web UI/code changes.
- Run `npm run build` when route, server component, or production styling behavior changes.

## Child DOX Index


