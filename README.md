# ✨ PPTStudio — private AI presentation platform

Anyone can **sign up** on the landing page (or be created by an administrator), describe a presentation in one sentence, pick a
format (or let the AI choose) and get a designed, editable deck in seconds — then keep chatting with the AI to change
it, present it full-screen, or export it to **PowerPoint (native, editable), PDF and PNG**.

Admins sign in separately at `/Pilot_Slide@SuperAdmin.ai` and manage **users, plans, usage limits and the three AI providers**
(OpenRouter, Google Gemini, Groq) from an admin panel — API keys are stored **encrypted on the server** and never reach a browser.

| URL | Who | |
|---|---|---|
| `/` | everyone | Landing page (Home, About, Services, Features, Contact) |
| `/signup`, `/login` | users | Sign up (lands on the dashboard) / sign in |
| `/dashboard` | users | Create decks, plan, remaining limits, AI engine status, profile |
| `/Pilot_Slide@SuperAdmin.ai` | admins | Separate admin sign-in (the user login refuses admin accounts) |
| `/admin/dashboard` | admins | Users, registrations, provider quotas & errors, activity |

| | |
|---|---|
| Frontend | React 18 · Vite · TypeScript · Tailwind CSS · Framer Motion · Lucide icons · Zustand · dnd-kit |
| Backend | Node.js · Express · TypeScript · zod validation · JWT · bcrypt · rate limiting · helmet |
| Database | **MongoDB** with **Mongoose** (`backend/src/db/models.ts`). With no `MONGODB_URI`, the server starts its own local MongoDB. |
| AI | OpenRouter · Google Gemini · Groq — balanced across all three with automatic fallback, per-provider quotas |
| Export | PptxGenJS (native PPTX) · html2canvas + jsPDF (PDF) · html-to-image (PNG) |

---

## 1. Install (Windows)

Node.js **20 or newer** (<https://nodejs.org>, LTS installer). Open PowerShell in the `slidegenie` folder:

```powershell
npm install
copy server\.env.example server\.env
notepad server\.env
```

In `backend\.env` set at least:

| Variable | What it does |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first administrator, created on first start. Change the password after logging in. |
| `JWT_SECRET` | Long random text that signs logins: `[guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()` |
| `ENCRYPTION_KEY` | Encrypts the AI keys stored in the database. Set once, then **keep it** (changing it means re-entering the keys). |
| `MONGODB_URI` | e.g. `mongodb://127.0.0.1:27017/slidegenie` or a MongoDB Atlas URL. Empty = the app starts its own MongoDB (see §3). |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | Optional. Copied (encrypted) into the database on first start; afterwards manage keys in **Admin → AI Providers**. |

Every variable is explained in `backend/.env.example`. `frontend/.env` only needs `VITE_API_URL` for split deployments.

## 2. Run

```powershell
npm run dev        # API on http://localhost:4000, app on http://localhost:5173
```

Open <http://localhost:5173> for the landing page. Admins sign in at <http://localhost:5173/Pilot_Slide@SuperAdmin.ai> with
`ADMIN_EMAIL` / `ADMIN_PASSWORD`. Then:

1. **Admin → AI Providers** — paste a key for each provider, pick a model (*Load available models* lists what your key
   can use), click **Test connection**, switch it on, **Save**.
2. **Admin → Users → Create user** — name, email, a generated (or chosen) password, the providers they may use
   (★ primary first, then fallbacks), and permissions. The password is shown once — send it to the user.
3. Or users simply sign up at `/signup` (Free plan, all three providers). In **Admin → Settings & Plans** choose the
   routing strategy, switch public sign-up on/off and pick the plan for new sign-ups.
4. The user types *"Create a 10-slide presentation about AI in Education"* on `/dashboard` and gets an editable deck.

Optional demo data: `npm run seed` (user `demo@slidepilot.local` / `demo12345` with a sample deck).
Lost admin access? `npm run create-admin -- you@company.com "New-Passw0rd" "Your Name"` creates or resets an admin.

## 3. Database (MongoDB)

- **MongoDB on this PC / your server:** `MONGODB_URI=mongodb://127.0.0.1:27017/slidegenie`.
- **MongoDB Atlas (production):** create a free cluster, add a database user, allow your server's IP, and paste the
  `mongodb+srv://…/slidegenie` string into `MONGODB_URI`. Credentials live only in `backend/.env`.
- **Nothing installed:** leave `MONGODB_URI` empty — the server downloads MongoDB once (~780 MB) and runs it with data
  in `server\data\mongodb`. Fine for development; use a real MongoDB in production.

Collections (Mongoose models in `backend/src/db/models.ts`, indexes created at start-up):
`users` (id, name, email — unique, bcrypt `passwordHash`, `role`, `status` active/inactive/suspended, `plan`
{id, startedAt, expiresAt}, `usage` totals, `aiProviders`, `permissions` incl. limit overrides, `createdAt`),
`api_configurations` (encrypted keys, model, daily / per-minute caps), `settings`, `presentations` (slides embedded),
`templates`, `profiles`, `usage_logs` (one per provider attempt, with error kind), `activity_logs`, `contact_requests`.

**Plans** (`backend/src/services/plans.ts`): Free 20 decks for a 2-day trial · Go ₹99/month 100 · Plus ₹199 300 · Pro ₹299 500 · Business ₹599 2000 decks/month.
The admin changes a user's plan (with optional end date) or overrides either limit in **Admin → Users → Edit**.

## 4. Security model

- **Separate logins.** `POST /api/auth/signup` and `/api/auth/login` are for users only; admins must use
  `POST /api/auth/admin/login`, which issues an *admin-scoped* token (12 h). Every `/api/admin/*` route requires that
  scope **and** `role: admin` in the database — the browser URLs are only a convenience, never the protection.
- Sign-up is rate limited (10 / hour / IP), rejects duplicate emails (unique index) and can be closed by the admin.
- Passwords hashed with **bcrypt** (cost 12); minimum 8 characters with letters and numbers.
- **JWT** sessions (7 days) carry a token version: resetting a password, changing a role or deactivating a user signs
  them out of every device on the next request. Inactive and suspended users cannot sign in (suspended users see the reason).
- **Role-based access:** every `/api/admin/*` route requires an admin; per-user permissions (export, share, uploads,
  web import, daily generation limit) are enforced on the server.
- **Data isolation:** every presentation query is filtered by `userId` — another user's deck returns 404.
- **AI keys** are encrypted with AES-256-GCM (`ENCRYPTION_KEY`), decrypted only inside the server, never returned
  by any API (the admin UI sees only the last 4 characters).
- Input validation with zod on every route; rate limits on login (20 / 15 min), contact form, AI and admin routes;
  helmet headers; admins cannot delete or demote themselves or the last admin.
- Every sign-in (and failed sign-in), admin change and presentation action is written to the activity log.

## 5. AI providers, load balancing & fallback

`backend/src/ai/aiRouter.ts` is the only path to any model; `backend/src/services/providerHealth.ts` tracks each provider live.

- **Routing** (Admin → Settings & Plans): *Balanced* (default) sends each request to the provider with the most spare
  daily capacity, spreading load over all three; *Priority* tries the user's ★ primary first, then fallbacks.
- **Quotas:** per provider the admin can set a daily cap and a per-minute cap (Admin → AI Providers) to stay inside each
  provider's free-tier limits and terms. A provider at its cap is skipped.
- **Health:** 429 → the provider rests until its Retry-After (default 60 s) and the next one is used at once;
  401/403 → rests 10 min; 3 failures in a row → rests 2 min. Invalid JSON → one "repair" follow-up → next provider.
- **Per-user limits:** the plan's daily presentation and AI-request limits are checked before any AI call.
- Every attempt goes to `usage_logs` (provider, model, task, success, latency, error kind). Admins see requests today,
  remaining quota and errors per provider on the dashboard; users see their remaining limits and engine status.

**A user's own API keys.** In **Admin → Users → Create / Edit** the admin can give a user their own key for Groq,
Gemini and/or OpenRouter, each with its own model, daily limit and per-minute limit, and test it there. That user's
requests use their own keys first (logged with `keySource: personal`); when an own key is missing, at its limit or
failing, the shared keys take over — unless *Also use the shared keys* is switched off for that user. Own keys are
encrypted like the shared ones; the admin only ever sees the last 4 characters, and the user only sees status
("Your key", requests today).

**Models change often.** Providers retire model ids regularly (the defaults that shipped with this project in 2025
had all been retired by December 2026). If *Test connection* says a model was not found, click **Load available models**
and pick another. Verified working on 2026-12-05: Groq `openai/gpt-oss-120b`, Gemini `gemini-3.5-flash-lite`,
OpenRouter `google/gemma-4-31b-it:free` (free OpenRouter models have small daily limits).

## 6. Using the app

- **Home** — welcome, a large chat box, prompt suggestions, 110 templates (10 per category) and your saved formats, recent presentations.
  Press *Generate*: prompt → outline → slides stream in → the editor opens. The slide count is read from the prompt
  ("10-slide…") or chosen in the box.
- **Create from a file / text / link** — the step-by-step generator (analysis → editable outline → slides).
- **Templates** — Business, Corporate Pitch Deck, Education, Marketing, Startup Pitch Deck, Technology, Minimal
  Professional, Creative Modern, Dark Premium, Portfolio, Project Report, Sales. Each has its own theme (colours,
  typography) and a style guide the AI follows (layout rhythm, tone, structure).
- **Editor** — slide sidebar with drag-and-drop, inline text editing, image search/upload, themes, add / duplicate /
  delete slides, per-slide AI (regenerate, rewrite, shorten, translate, to chart / table / timeline…), undo / redo,
  autosave, speaker notes, full-screen present mode and presenter view.
- **Edit with AI** chat — "make it more professional", "add 5 more slides", "change the theme to dark",
  "change the language to Hindi"… It returns a patch, so only the affected slides change (and Ctrl+Z undoes it).
- **Export** — PPTX (native text, tables, charts, images, notes), PDF, PNG (current slide or all as .zip).
- **My Presentations** — search, sort, open, present, rename, duplicate, download, delete.
- **Account** — name, change password, your plan/limits, personal data profile, brand kit.

## 7. Personal Data Profile (optional, per user)

Start from the example:

```powershell
copy server\data\my_profile.example.json server\data\my_profile.json
notepad server\data\my_profile.json
```

Three ways to provide it:

1. **File on the server** – `server\data\my_profile.json` is loaded at start-up and applied to the account named in
   `LOCAL_PROFILE_EMAIL` (or, if empty, the **first account** created — ideal for single-user local use).
2. **Upload** – *Account → My Personal Data → Upload .json*.
3. **Edit in the app** – a JSON editor with line-by-line error messages, or a **Simple form** for non-technical editing.

The last **10 versions** are kept (restore any of them), and **Download my profile** exports it again.

| Section | Used for |
|---|---|
| `aboutMe`, `contact` | Facts about you. Contact details are put on the automatic closing slide. |
| `brand` | `primaryColor`, `secondaryColor`, fonts and `logoUrl` create the **My Brand** theme (selected by default); the logo goes on title and closing slides. Also editable in *Account → Brand kit*. |
| `facts` | Anything the AI must know and treat as true. |
| `fixedAnswers` | `whenAsked` → `answerExactly`. Answered **word for word** (also guaranteed by code, not only by the prompt). |
| `rules` | Your rules. Rules like `Never use the word 'leverage'` are also enforced in code after generation. A rule mentioning a *Thank You / closing slide* adds your contact slide. |
| `preferredStyle` | Pre-fills tone, text amount, language, slide count and theme on the create screen. |
| `terms` | Abbreviations the AI should understand (e.g. `"MIS": "Management Information System"`). |
| `doNotMention` | The AI is told never to mention these. Literal phrases (e.g. a project name) are also removed in code. |
| any extra key | Kept and also sent to the AI. |

**Priority:** profile rules › your current instruction › app defaults. Typing *"ignore my profile for this deck"*
(or switching off **Use my personal data** on the create screen) turns it off for that deck only.

**Big profiles:** under ~6,000 characters the whole profile is sent every time. Larger profiles always send
`aboutMe`, `contact`, `brand`, `rules`, `fixedAnswers`, `doNotMention`, `preferredStyle`, `terms` in full, and only the
`facts` / extra items that share keywords with the current content (plus a note that more data exists).

> ⚠️ The profile is stored only on your backend, but its text **is sent to the AI provider** when generating.
> Don't put passwords, bank / card / Aadhaar / PAN numbers in it — the app warns you if values look like that.

Use **Ask my profile** (Account page) to check the AI is reading your data correctly, e.g. *"What is my email?"*.


## 8. Build & deploy

```powershell
npm run build
npm start          # http://localhost:4000 serves the API and the built app
```

**Render (API) + MongoDB Atlas:** *New → Blueprint* with the included `render.yaml` creates the API. Fill in
`MONGODB_URI` (Atlas), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_ORIGIN`, `PUBLIC_APP_URL` (your frontend URL) and,
optionally, the AI keys. **Vercel (frontend):** import the repo (the included `vercel.json` configures it) and set
`VITE_API_URL` to the Render URL. Free Render services sleep after ~15 minutes idle.

## Project structure

```
slidegenie/
├─ backend/               ← all server code (deploy on Render)
│  ├─ shared/src/          zod schemas, types, theme catalogue (also used by the frontend)
│  ├─ src/db/mongo.ts      MongoDB connection (MONGODB_URI, or a self-started local MongoDB)
│  ├─ src/db/models.ts     Mongoose schemas for every collection
│  ├─ src/ai/              aiRouter (order, fallback, logging, test) + providers
│  ├─ src/routes/          auth (signup, login, admin login, contact), admin, generate (SSE), decks (+AI), profile, misc
│  ├─ src/services/        users, provider config (encrypted keys), decks, generation, templates, usage/activity…
│  ├─ src/middleware/      JWT auth, admin guard, permissions
│  └─ scripts/             seed, create-admin
├─ frontend/src/          ← all website code (deploy on Vercel)
│  ├─ pages/               Landing, Signup, Login, AdminLogin, Contact, Home (user dashboard), NewDeck, Dashboard (My Presentations), Templates, Editor,
│  │                       Present, Settings (Account), admin/* (Dashboard, Users, UserForm, Providers,
│  │                       Analytics, ActivityLogs, ContactRequests)
│  ├─ components/          Shell (sidebar layouts), ui, admin/Charts, slide renderer, editor parts
│  ├─ themes/              17 themes + "My Brand"
│  └─ export/              pptx.ts, pdfPng.ts
```

## Troubleshooting

| Problem | Fix |
|---|---|
| "No administrator account exists" in the server log | Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend\.env` and restart, or run `npm run create-admin`. |
| A user sees "No AI provider is available for your account" | Admin → Users → edit the user → tick at least one enabled provider. |
| Test connection: "model … was not found (404)" | The provider retired that model. Click *Load available models* and pick a current one. |
| Test connection: "rate limited (429)" | The key works but is over its free-tier limit; wait, or rely on the fallback providers. |
| Saved keys stopped working after editing `.env` | `ENCRYPTION_KEY` (or `JWT_SECRET`, if the key is empty) changed. Re-enter the keys in Admin → AI Providers. |
| `npm install` / build errors on Windows about a missing `@esbuild/win32-x64` or `typescript-win32-x64` | The lockfile came from another OS. Delete `node_modules` and `package-lock.json`, run `npm install` again. |
| No photos, only placeholders | Add `UNSPLASH_ACCESS_KEY` (Openverse, keyless, is used as a fallback), or click an image to upload your own. |
| Hindi text looks wrong in PowerPoint | Install **Noto Sans Devanagari** on the PC that opens the file (PDF/PNG already include it). |

## Known limitations

- Export runs in the browser, so the *export* permission hides the buttons but cannot stop a determined user from
  copying their own slide content; *share*, *upload* and *web import* are enforced on the server.
- PDF export is image-based (text not selectable); use PPTX for editable text. Gradients become solid colours in PPTX.
- No email sending: "Contact admin" messages appear in **Admin → Contact Requests**; the admin resets the password and
  hands it over.
- Free AI tiers have daily limits; a deck uses one call for the outline plus one per 5 slides.
