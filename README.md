# Friday AI — Perplexity-style AI Search Engine

> Ask anything. Get answers synthesized from the live web — not hallucinated from training data.

Friday is a full-stack AI search assistant built from scratch. It performs real-time web searches, streams answers token-by-token, and maintains conversation history — all behind a clean, dark-mode interface inspired by tools like Perplexity AI.

---

## What it does

- **Real-time web search** — every query hits the live web via Tavily Search API before the model sees it
- **Streaming answers** — responses stream token-by-token using Server-Sent Events (SSE), no waiting for the full response
- **Follow-up questions** — the model suggests 3 contextual follow-ups after every answer, clickable to continue the thread
- **Source citations** — every answer links back to the exact web pages used to generate it
- **Conversation history** — signed-in users get full history saved and restored across sessions
- **Guest mode** — try the product without signing up; history is session-only
- **OAuth authentication** — Google and GitHub login via Supabase Auth

---

## Tech Stack

### Frontend
| Tech | Purpose |
|---|---|
| React + TypeScript | UI framework |
| Bun | Runtime + bundler |
| React Router v6 | Client-side routing |
| Supabase JS | Auth client (Google/GitHub OAuth) |
| Fetch API | SSE streaming from backend |

### Backend
| Tech | Purpose |
|---|---|
| Express + TypeScript | HTTP server |
| Bun | Runtime |
| Vercel AI SDK | Streaming LLM integration |
| Gemini 2.5 Flash | Language model (via Google AI SDK) |
| Tavily Search API | Real-time web search |
| Prisma ORM | Database access layer |
| PostgreSQL (Supabase) | Persistent storage |
| Supabase Auth | JWT verification middleware |

---

## Architecture

```
User Query
    │
    ▼
Frontend (React)
    │  POST /Friday_ask
    ▼
Backend (Express + Bun)
    │
    ├── Tavily Search API ──► Live web results
    │
    ├── Gemini 2.5 Flash ──► Streaming answer (SSE)
    │
    └── PostgreSQL (Supabase) ──► Save conversation + messages
    │
    ▼
Frontend parses SSE stream
    │
    ├── Renders answer token by token
    ├── Displays source pills
    └── Shows follow-up question chips
```

---

## Project Structure

```
friday/
├── backend/
│   ├── index.ts          # Express routes (ask, follow-up, conversations)
│   ├── middleware.ts      # JWT auth middleware (Supabase token verification)
│   ├── prompt.ts          # System prompt + answer template
│   ├── db.ts              # Prisma client singleton
│   ├── client.ts          # Supabase admin client
│   └── prisma/
│       └── schema.prisma  # DB schema (User, Conversation, Message)
│
└── frontend/
    └── src/
        ├── pages/
        │   ├── Auth.tsx       # Login page (Google, GitHub, Guest)
        │   └── Dashboard.tsx  # Main search interface
        ├── lib/
        │   └── client.ts      # Supabase client init
        └── App.tsx            # Routes
```

---

## Key Engineering Decisions

**Why SSE over WebSockets?**
SSE is unidirectional (server → client) which is exactly what streaming LLM responses need. Simpler to implement, works over standard HTTP, no handshake overhead.

**Why Tavily over direct Google Search?**
Tavily returns structured, clean content ready for LLM consumption — no scraping, no rate-limit complexity, and it handles JS-rendered pages automatically.

**Why Gemini 2.5 Flash?**
Speed-to-quality ratio. Flash gives near-instant first token on streaming responses which matters for perceived performance in a search product.

**Why Bun over Node.js?**
Bun's native `fetch`, faster startup, and built-in TypeScript support made it a good fit for both frontend bundling and backend runtime.

---

## Local Setup

### Prerequisites
- Bun installed (`curl -fsSL https://bun.sh/install | bash`)
- Supabase project (free tier works)
- Google AI API key (Gemini)
- Tavily API key

### Backend

```bash
cd backend
bun install
```

Create `backend/.env`:
```env
DATABASE_URL=your_supabase_postgres_url
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_key
TAVILY_API_KEY=your_tavily_key
JWT_SECRET=your_jwt_secret
```

```bash
bunx prisma migrate dev
bun run src/index.ts
```

### Frontend

```bash
cd frontend
bun install
bun run dev
```

Create `frontend/.env`:
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

---

## API Reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/conversation` | Required | List all conversations for user |
| `GET` | `/conversation/:id` | Required | Get single conversation with messages |
| `POST` | `/Friday_ask` | Optional | First query — creates conversation, streams answer |
| `POST` | `/Friday_ask/follow_up` | Required | Follow-up query within existing conversation |
| `DELETE` | `/conversation/:id` | Required | Delete a conversation |

### Streaming Response Format

The `/Friday_ask` endpoint streams raw text followed by structured tags:

```
<streamed answer tokens>
<SOURCES>[{"url":"...","title":"..."}]</SOURCES>
<CONVERSATION_ID>uuid</CONVERSATION_ID>
```

---

## Database Schema

```prisma
model User {
  id            String         @id @default(uuid())
  email         String         @unique
  provider      AuthProvider
  name          String
  supabaseId    String?
  createdAt     DateTime       @default(now())
  conversations Conversation[]
}

model Conversation {
  id        String    @id @default(uuid())
  title     String?
  userId    String
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  user      User      @relation(fields: [userId], references: [id])
  messages  Message[]
}

model Message {
  id             String       @id @default(uuid())
  content        String
  role           MessageRole
  sources        String?
  conversationId String
  createdAt      DateTime     @default(now())
}
```

---

## Features Roadmap

- [ ] Deploy to Vercel + Railway
- [ ] Markdown rendering in answers
- [ ] Image search results
- [ ] Share conversation via public link
- [ ] Rate limiting per user
- [ ] Mobile responsive layout

---

## Author

**Shivadatta** — Full-Stack Developer  
B.Tech CSE (AI & ML), KITSW — 2026  
100xDevs Full-Stack Engineering Cohort

[GitHub](https://github.com/DeshiniShivadatta) · [LinkedIn](https://linkedin.com/in/your-profile)

---

> Built to learn. Designed to ship.
