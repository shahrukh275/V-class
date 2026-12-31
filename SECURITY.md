# Security policy

## Reporting

Open a private security advisory on GitHub, or email the repository owner. Please do not file a public issue
for a vulnerability that affects a running classroom.

## What is protected today

| Boundary | How |
|---|---|
| Teacher controls | `x-vclass-token`, or a loopback peer with a same-origin request (`http-guards.mjs`) — three gates, not one |
| Student stream | Deny by default; a share ticket cookie minted by `/open`, re-checked on every heartbeat; revocation ends open streams |
| Share links | Independent random room name, Argon2id password hash for new shares (old scrypt hashes still verify), optional expiry, revocation, 8 attempts per share+peer per 5 minutes |
| Classroom isolation | One publisher per room (lease), ordered events, replay from a snapshot |
| AI service | Loopback only; the teacher's browser reaches it through a same-origin proxy |
| Hardware report | Loopback only (`403` for a student's phone) |
| Files | The static server refuses any path outside the build root |
| Desktop runtime | One Rust server; no Electron/Node renderer (ADR-048), so browser-process hardening is the browser's own sandbox |

## Known gaps

- **No accounts and no teacher password.** Anyone at the keyboard of the teacher's machine is the teacher.
  Voice is not authentication.
- **The publisher lease trusts the id a client sends.** It protects cooperating pages, not an attacker.
- **The installer is unsigned**, so integrity rests on HTTPS and the GitHub account.
- **No dependency or secret scanning in CI yet** (no Dependabot config, no CodeQL, no SBOM artifact).
- Voice and AI output are treated as untrusted input: commands are declarative registry entries and no AI
  output can execute code. That rule must not be relaxed.
