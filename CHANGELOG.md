# Changelog

All notable changes to `turnstile-edge-kit` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-30

### Changed

- Rewrote `README.md` with complete entrypoint matrix, full API reference tables, failure-code reference, security best practices, and standalone examples.
- Replaced project-specific test fixtures with generic RFC 2606 example domains (`app.example.com`, `admin.example.com`).
- Removed external project-board automation workflow so the repository remains fully standalone.

## [0.1.0] - 2026-12-28

### Added

- Initial standalone release.
- Core fail-closed `verifyTurnstileToken`, `getTurnstilePublicConfig`, `parseAllowedHostnames`, `extractClientIp`, and `TURNSTILE_TEST_KEYS` (`turnstile-edge-kit`).
- Zero-dependency Hono helper `verifyHonoTurnstile` (`turnstile-edge-kit/hono`).
- Framework-agnostic React 18/19 `<TurnstileWidget />` and deduplicated `loadTurnstileScript()` (`turnstile-edge-kit/react`).
- GitHub Actions CI (Node 22/24 matrix) and OIDC npm Trusted Publishing release workflow.
