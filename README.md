<div align="center">

# 🚀 ScopeSeed

### Clarity Before Creation.

[🌐 **OPEN SCOPESEED LIVE**](https://scopeseed.onrender.com/)

**AI-Powered Project Briefing and Requirement Clarification**

*Turn unclear project requests into structured briefs, actionable deliverables, and focused questions.*

[![Docker](https://img.shields.io/badge/Run%20with-Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#-installation-and-setup)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3-3776AB?logo=python&logoColor=white)](https://www.python.org/)

**Team CodeEncoders | Project Brief Review Hackathon**

</div>

---

## 📌 Table of Contents

- [Project Overview](#-project-overview)
- [Get Started](#-installation-and-setup)
- [Features](#-features)
- [Application Workflow](#-application-workflow)
- [Technology Stack](#-technology-stack)
- [Repository Structure](#-repository-structure)
- [Testing Guide](#-testing-guide)
- [Configuration](#-configuration)
- [Privacy and Limitations](#-privacy-and-limitations)

---

## 🌱 Project Overview

ScopeSeed is a project brief workspace for clients, freelancers, and developers. It helps teams move from an initial idea to a clearer understanding of the work before development begins.

Project requests can start with missing details, assumptions, or vague expectations. ScopeSeed helps organize the request into requirements, a project brief, deliverables, and clarification questions that the people involved can review and refine.

> **Our principle:** make project expectations easier to understand and discuss before work gets underway.

ScopeSeed was previously called **BriefReady**.

---

## 🚀 Installation and Setup

### Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) or Docker Engine with the Compose plugin
- Git
- Internet access for the first build

### Run the project in 3 steps

1. **Clone the repository:**

   ```sh
   git clone https://github.com/jagritiverma-dev/ScopeSeed.git
   cd ScopeSeed
   ```

2. **Build and start the app:**

   > ⚠️ The app can start without a `.env` file, but AI analysis and optional integrations need valid API credentials. Obtain test credentials privately and add them to a local `.env` file. Do not commit API keys or a `power.txt` file containing secrets.

   ```sh
   docker compose up --build
   ```

3. **Open the app:** visit [http://localhost:8080](http://localhost:8080).

The initial build can take a few minutes while Docker downloads dependencies and builds the images. Leave the terminal open while using the app; press **Ctrl+C** to stop it. No environment file or API key is required for the app to start.

<details>
<summary>Optional: run ScopeSeed in the background</summary>

```sh
docker compose up --build -d
```

Stop the background services with `docker compose down`.

</details>

### Demo accounts

Use `DemoPass123!` as the password for either account:

| Account | Email | Role |
| --- | --- | --- |
| Freelancer demo | `demo@scopeseed.com` | Freelancer / developer |
| Client demo | `client@scopeseed.com` | Client |

---

## ✨ Features

### Project clarification

- Turn a project request into structured analysis and clarification questions.
- Review requirements and develop an editable project brief.
- Organize deliverables and project details in a workspace.
- Support client and developer workflows with role-specific views.

### Input and collaboration tools

- Import source material and supported documents.
- Use voice transcription where the required container dependencies are available.
- Share client questions and review submitted answers.
- Save report versions in the browser for later reference.

### Account and history

- Register and sign in with demo or locally created accounts.
- Keep signed-in prompt history when using the server.
- Optionally connect PostgreSQL for persistent account and history storage.

AI analysis, SMS sign-in, email-based password reset, and persistent database storage depend on optional provider or database configuration.

---

## 🔄 Application Workflow

```mermaid
flowchart LR
    A[Project request] --> B[Analyze and clarify]
    B --> C[Review requirements]
    C --> D[Create project brief]
    D --> E[Organize deliverables]
    E --> F[Share and refine]
```

AI-generated analysis is intended to help users review a request. Teams should verify the output and agree on project expectations themselves.

---

## 🧰 Technology Stack

| Area | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router |
| Application API | Node.js |
| Source processing | Python, FastAPI, Uvicorn |
| Document handling | PDF and DOCX processing libraries |
| Web serving | Nginx |
| Local orchestration | Docker, Docker Compose |
| Optional persistence | PostgreSQL |
| Request analysis | Experiential Labs API (requires a key) |

---

## 🗂️ Repository Structure

| Path | Contents |
| --- | --- |
| `src/` | React and TypeScript frontend |
| `server/` | Node application API and Python source-processing API |
| `docker/` | Nginx configuration and container entrypoint |
| `docs/` | Project guides and technical documentation |
| `tests/` | Node test suite |
| `compose.yaml` | Local multi-service Docker setup |
| `Dockerfile` | Frontend build, API, web, and production targets |
| `.env.example` | Example configuration for optional integrations |

---

## 🧪 Testing Guide

### Suggested tester checks

1. Open the home page and browse the public pages.
2. Sign in with each demo account and check its workspace.
3. Try creating and editing a brief, requirements, and deliverables.
4. Review request analysis if an Experiential Labs key is configured.
5. Try source import, document handling, and voice transcription if they are in scope.

### Useful Docker commands

Run these from the repository folder:

```sh
docker compose ps                 # Check service status
docker compose logs -f            # Follow logs
docker compose down               # Stop services
docker compose build --no-cache   # Rebuild images from scratch
```

### Run project checks locally

Docker is the recommended setup for testers. For local development, install Node.js 24 or later and Python 3, then run:

```sh
npm ci
python -m venv .venv
```

Activate `.venv`, install Python dependencies with `python -m pip install -r requirements.txt`, then start the development app with `npm start`.

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

---

## ⚙️ Configuration

The Docker app starts without custom configuration. Optional services can be enabled with environment variables in a local `.env` file. Start from the example:

```sh
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`. Then set only the credentials needed for your test:

| Integration | Configuration |
| --- | --- |
| AI request analysis | `EXPERIENTIAL_LABS_API_KEY` |
| Persistent accounts and prompt history | PostgreSQL `DATABASE_URL` |
| SMS sign-in | Credentials for the selected `OTP_SMS_PROVIDER` (`textbee` or `httpsms`) |
| Password reset email | `RESEND_API_KEY` and `AUTH_EMAIL_FROM` |

Without PostgreSQL, accounts and prompt history use in-memory storage and are cleared when the API restarts. Keep `.env` private and never commit real credentials.

To change the local web port, set `APP_PORT` in `.env` (for example, `APP_PORT=8081`). Set `APP_ORIGIN` to the matching origin as well.

---

## 🔒 Privacy and Limitations

- When configured, request analysis sends submitted request text to Experiential Labs through the server. Text extracted from imported documents may be included.
- Voice recordings are sent to the local Python transcription service for processing.
- Use synthetic or approved test data. Avoid entering real client secrets or personal information.
- The API key stays on the server and is not built into the frontend image.
- AI analysis, SMS sign-in, email recovery, and database persistence are unavailable until their optional providers are configured.

---

<div align="center">

### 🌱 Clarity before creation.

**ScopeSeed — built by Team CodeEncoders**

</div>

## 🗺️ Project Architecture

![ScopeSeed project architecture diagram](docs/diagrams/scopeseed-architecture.png)
