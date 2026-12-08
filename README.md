> ⚠️ **Status: temporarily unavailable. "Security flaws were found in this project during review. Do not deploy it or use it with real credentials. It will be updated after the issues are fixed."
 
 SecureVault
 
A full-stack password manager built as my final year project at Babcock University. Users store site credentials in an encrypted vault, sign in with a master password plus an emailed one-time code, and get a security dashboard that flags weak, reused and known-breached passwords.

> **Status: academic prototype.** It demonstrates secure-design ideas, but it has not been audited. See [Security model and known limitations](#security-model-and-known-limitations) before using it for real credentials.
## Features

Authentication
- Registration and login with bcrypt-hashed master passwords
- Email one-time-code (OTP) second factor, valid 5 minutes, with a 30-second resend cooldown
- Account lockout after repeated failed logins (10-minute lock, with an alert email to the owner)
- Rate limiting on login (10 per 15 min per IP) and OTP endpoints (5 per 15 min per IP)
- JWT session tokens, with an inactivity timeout on the frontend (default 15 minutes)
- Password reset through email OTP

Vault
- Add, view, edit and delete credentials (site name, URL, username, password, icon)
- Passwords are encrypted at rest with **AES-256-GCM**, using a random IV per entry and an authentication tag
- Password strength scoring on save (and zxcvbn on the frontend)
- Strong-password generator

Security Center
- Overview and password-health report (weak / medium / strong)
- Breach check against a local dictionary of common leaked passwords
- Security event log (logins, OTP, lockouts, emergency access)
- Issue reporting

Backup and recovery
- Encrypted vault export and restore (AES-256-GCM)

Emergency access
- Owner nominates trusted contacts with a configurable waiting delay
- A contact requests access, the owner approves or declines, and the contact gets a limited emergency login

Account management
- Change email, username and master password; profile picture upload; delete account

 Architecture

┌────────────────────┐   HTTPS / JWT    ┌──────────────────────┐      ┌──────────────┐
│  securevault-      │ ───────────────▶ │  securevault-backend │ ───▶ │  PostgreSQL  │
│  frontend          │  CSRF token      │  Express REST API    │      │  users,      │
│  React + TS + Vite │ ◀─────────────── │  AES-256-GCM, bcrypt │      │  passwords,  │
└────────────────────┘                  │  OTP, rate limiting  │      │  events, ... │
                                        └──────────┬───────────┘      └──────────────┘
                                                   │
                                            Nodemailer (OTP, alerts)

| Layer | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite, Material UI, React Router, TanStack Query, Zustand, Yup, zxcvbn |
| Backend | Node.js, Express, `pg` / Sequelize, bcrypt, jsonwebtoken, speakeasy, express-rate-limit, Nodemailer, Multer |
| Database | PostgreSQL |
| Transport | HTTPS with a self-signed certificate for local development |

API overview

| Area | Base path | Examples |
|---|---|---|
| Auth | `/api/users` | `POST /register`, `/login`, `/verify-otp`, `/resend-otp`, `/password-reset/*` |
| Vault | `/api/users/passwords` | `POST /`, `GET /`, `GET /:id`, `PUT /:id`, `DELETE /:id` |
| Account | `/api/users` | `GET /profile`, `POST /change-email`, `/change-master-password`, `DELETE /delete` |
| Emergency | `/api/users/emergency-*` | contacts, access request, respond, emergency login |
| Backup | `/api/users/backup` | `GET /export`, `POST /restore` |
| Security | `/api/security` | `GET /overview`, `/events`, `/check-breaches`, `/password-health` |

Getting started

Prerequisites:Node.js 18+, PostgreSQL, an SMTP account for OTP emails.

bash
git clone https://github.com/DIADEM12/SecureVault.git
cd SecureVault

Backend
bash
cd securevault-backend
npm install
cp .env.example .env        # create this file (see below) and fill in your own values
# generate your own HTTPS dev certificate:
openssl req -x509 -newkey rsa:4096 -nodes -keyout server-key.pem -out server-cert.pem -days 365 -subj "/CN=localhost"
npm run dev

Environment variables:

| Variable | Purpose |
|---|---|
| `DB_USER`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, `DB_PORT` | PostgreSQL connection |
| `JWT_SECRET` | Signs session tokens (use a long random string) |
| `ENCRYPTION_KEY` | 32-byte key as 64 hex characters: `openssl rand -hex 32` |
| `OTP_SECRET` | Secret for OTP generation |
| `EMAIL_USER`, `EMAIL_PASS` | SMTP sender (use an app password) |
| `ADMIN_EMAIL` | Address that receives reported issues |

Frontend
bash
cd securevault-frontend
npm install
echo "REACT_APP_API_URL=https://localhost:3443" > .env
npm run dev                 # http://localhost:5173


---
Security model and known limitations

This section is deliberate. A security project should say what it does and does not protect against.

What it does protect against
- A stolen database dump: stored passwords are AES-256-GCM ciphertext, and master passwords are bcrypt hashes.
- Tampered ciphertext: GCM authentication tags make modification detectable.
- Online guessing: rate limiting, lockout and an OTP second factor.

What it does not do (yet)
- **It is not zero-knowledge.** Encryption and decryption happen on the server with one application-level key from `ENCRYPTION_KEY`. Anyone who controls the server and that key can read every vault. A true zero-knowledge design derives a per-user key from the master password on the client (for example with Argon2id or PBKDF2) so the server only ever stores ciphertext. Moving to that model is the main roadmap item.
- Breach checking uses a small local dictionary, not a live breach database. A k-anonymity lookup against Have I Been Pwned would replace it.
- Verbose debug logging is still in the code and must be removed or reduced before any real deployment.
- Session tokens, CSRF handling and CORS are configured for local development only.
- No automated tests and no independent security review.

Roadmap

- [ ] Client-side, per-user key derivation (zero-knowledge vault)
- [ ] Remove debug logging of sensitive values; structured, redacted logs
- [ ] Live breach checks via HIBP k-anonymity
- [ ] TOTP authenticator-app 2FA in addition to email OTP
- [ ] Automated tests and CI (unit tests for the crypto helpers, API tests)
- [ ] Threat model document (STRIDE) and dependency scanning

 Author
 
Diadem Oyelade · BSc Computer Science, Babcock University · [LinkedIn](https://linkedin.com/in/diadem1)
