# AriaPlay

AriaPlay is an English, Steam-like free game launcher built with **Rust + Tauri v2**, **React/Vite/Tailwind**, and a **Rust Axum VPS backend**. It includes authentication, email and phone verification codes, a free game store, a library, friends with live presence, and an administrator panel for publishing game packages.

## Features

- **English LTR interface:** a dark glassmorphism UI with Inter fonts, a custom title bar, store, library, friends, settings, and admin views.
- **Free game catalog:** five starter games with cover art, search, genre filters, details, and direct `.exe` downloads.
- **Account security:** username/email/phone login, Argon2 password hashing, and six-digit email/SMS verification codes.
- **Friends and live presence:** friend requests, game invitations, and WebSocket updates for online status and “Now Playing.”
- **Admin-only publishing:** administrators can create games and upload `.exe`, `.zip`, or `.msi` packages to the VPS.
- **Windows desktop core:** the Tauri backend downloads, installs, launches, monitors, and uninstalls game executables.
- **Windows server packaging:** helper scripts for starting `AriaPlay-Server.exe` and opening firewall port 8080.

## Project structure

```text
├── client/                       # React/Vite/Tailwind frontend
│   ├── src/                      # English launcher UI and API client
│   └── src-tauri/                # Rust Tauri v2 desktop core
├── server/                       # Rust Axum + SQLite + WebSocket VPS backend
├── preview-server/               # Local API/WebSocket and SPA preview server
├── server-windows/               # Windows server start/firewall helpers
├── github-actions/
│   └── build-windows.yml         # Backup copy of the Windows build workflow
├── .github/workflows/
│   └── build-windows.yml         # Workflow executed by GitHub Actions
├── ariaplay-preview.html         # Self-contained interactive HTML preview
├── build-windows.bat             # One-click Windows client build
├── build-windows.ps1             # PowerShell Windows client build
└── deploy-vps.sh                 # Docker-based VPS deployment helper
```

## Try the preview

### Self-contained HTML

Open **`ariaplay-preview.html`** directly in a modern browser. The file contains the English interface, logo, and optimized cover images as embedded data, so it does not require a local web server.

### Live application preview

From the repository root:

```bash
npm install --prefix client
npm run build --prefix client
npm install --prefix preview-server
cd preview-server
PORT=5173 SERVE_CLIENT=true npm start
```

Then open `http://localhost:5173`. The preview server serves the SPA, API, and WebSocket endpoint together.

Demo accounts:

| Role | Username | Password |
| --- | --- | --- |
| Administrator | `admin` | `Admin1234!` |
| Player | `sara_gamer` | `Player1234!` |

In development mode, `/api/auth/send-otp` returns the verification code as `dev_otp` for local testing. Registration uses the `email_code` and `phone_code` fields.

## Configure the VPS backend

Copy the environment template and set your own secrets:

```bash
cp server/.env.example server/.env
```

Important settings include:

- `SMTP_ENABLED=true` plus the SMTP host, user, password, and sender for real email codes.
- `SMS_PROVIDER=kavenegar`, `smsir`, `ghasedak`, or `webhook`, together with the corresponding provider credentials.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `JWT_SECRET` for your own deployment.
- `DEV_MODE=false` after local testing is complete.

You can deploy with Docker Compose:

```bash
./deploy-vps.sh
# or, after configuring server/.env:
docker compose up -d --build
```

The default server port is `8080`. Add the VPS address in the launcher under **VPS Settings**, then use **Test VPS Connection**. Do not use the demo administrator password on a public server.

To run the backend directly with Rust:

```bash
cd server
cargo run --release
```

## Build Windows `.exe` files

### Option 1: GitHub Actions (recommended)

The workflow is named **Build AriaPlay Windows EXE (Client + Server)** and runs on `windows-latest`.

1. Open the repository on GitHub and go to **Actions**.
2. Select **Build AriaPlay Windows EXE (Client + Server)**.
3. Choose **Run workflow** and start it. You can also push a tag beginning with `v`, such as `v0.1.0`, to build and publish a release.
4. Open the completed workflow run and scroll to **Artifacts**:
   - **`AriaPlay-Client-Windows-EXE`** — the Tauri client installer/portable executable files.
   - **`AriaPlay-Server-Windows-EXE`** — `AriaPlay-Server.exe`, the environment template, Windows helper scripts, and `AriaPlay-Server-Windows.zip`.
5. Download and extract the artifacts you need.

The complete dual-job workflow is included at `github-actions/build-windows.yml`. It must be copied to `.github/workflows/build-windows.yml` and committed for GitHub Actions to recognize it. This PR leaves the existing `.github` workflow unchanged because the current GitHub App cannot update workflow files without `workflows` permission; until that copy is made, only the pre-existing client-only workflow is available and the server artifact is not produced. If your Git integration cannot update `.github/workflows/`, copy the backup file’s contents to that path through the GitHub web interface, commit it, and then run the workflow.

### Option 2: Build on your Windows computer

Install [Node.js](https://nodejs.org), [Rust](https://rustup.rs), and the Visual Studio C++ Build Tools. Then either double-click `build-windows.bat` or run:

```powershell
powershell -ExecutionPolicy Bypass -File build-windows.ps1
```

The resulting files are written to `dist-windows\`.

## Verification

The frontend production build completes with TypeScript checks enabled. The preview API has been exercised for SPA assets, login, OTP registration, admin authorization, game publishing and `.exe` upload/download, friends, and WebSocket presence. Windows executables are compiled by GitHub Actions because the Linux development sandbox does not include a Windows Rust toolchain.
