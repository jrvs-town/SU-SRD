/**
 * Error reporting for the Cloudflare Workers, and the endpoint that brings the
 * browser's errors into them: the SRD.town kit's `@srdtown/worker/errors`.
 *
 * Workers Issues is the error tracker. Every Worker turns on
 * `observability.issues` (`wrangler.jsonc`), which records an uncaught
 * exception, a failed invocation, a `5xx` and any `console.error`, with no SDK
 * and no wrapper; `upload_source_maps` points a Worker's own stacks at the
 * source. So a Worker reports a handled error by logging it (`reportError`),
 * with no module-scope initialisation (ADR-033 forbids I/O at module scope).
 *
 * Cloudflare has no browser error tracking, so the apps post their errors to
 * their own Worker (`handleErrorReport`, at `ERROR_REPORT_PATH`), which logs
 * each one as an `Error` so Issues groups it like a Worker's own. The kit
 * strips a page's query and hash from every URL in a report, clips each field,
 * and never lets a failing rate limiter turn a report into a `5xx`.
 */
export type { RateLimiter } from '@srdtown/worker/errors'
export { ERROR_REPORT_PATH, handleErrorReport, reportError } from '@srdtown/worker/errors'
