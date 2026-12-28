# Changelog

All notable changes to `turnstile-edge-kit` will be documented in this file.

## [0.1.0] - 2026-12-28

### Added

- Initial release extracted from Open Vichar.
- Core fail-closed `verifyTurnstileToken`, `getTurnstilePublicConfig`, `parseAllowedHostnames`, `extractClientIp`, and `TURNSTILE_TEST_KEYS` (`turnstile-edge-kit`).
- Zero-dependency Hono helper `verifyHonoTurnstile` (`turnstile-edge-kit/hono`).
- Framework-agnostic React 18/19 `<TurnstileWidget />` and deduplicated `loadTurnstileScript()` (`turnstile-edge-kit/react`).
- GitHub Actions CI (Node 22/24 matrix), pure OIDC npm Trusted Publishing release workflow, and Project #3 sync.
