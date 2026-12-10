# StudyPal — AI Agentic Whiteboard

**StudyPal** is an AI-powered infinite interactive whiteboard that teaches, explains, visualizes, and solves STEM & technical topics directly on an editable canvas.

Instead of replying with walls of chat text, StudyPal's tool-calling AI agent plans visual explanations and progressively draws handwritten-style notes, shapes, persistently bound arrows, KaTeX equations, and SymPy-verified mathematical plots right on the board.

---

## Key Features

- **Real Tool-Calling AI Agent:** Uses structured function calling (`set_plan`, `add_text`, `add_shape`, `connect_elements`, `add_equation`, `plot_graph`, `add_annotation`, `clear_canvas`, `suggest_followups`) with real-time SSE streaming and instant cancellation.
- **Handwriting & Sketch Recognition:** Write an equation or sketch a diagram with the Pen tool (`P`), select it for the floating **`Explain with AI` / `Solve with AI` / `Voice`** menu, or simply speak/type — StudyPal visually reads your handwriting and solves or explains it step-by-step.
- **SymPy-Verified Math & Live Graphing:** Automatically computes exact roots, vertices/extrema, and discontinuity-split curves (`1/x`, `tan(x)`, `x² - 4`, sigmoid) rendered as animated SVG plots alongside editable KaTeX equations.
- **Voice Prompting (English & Arabic):** Built-in microphone button with real-time animated sound-wave bars, live speech preview, auto-send on finish, and backend Gemini audio STT fallback.
- **Handwritten Whiteboard Style & Premium Themes:** Handwritten marker typography (`Caveat` + `Patrick Hand` + hand-drawn shapes), **Pure Studio (White)**, **Aurora Crystal**, **Obsidian Pro**, **Midnight Crystal**, and an independent **Crystal Glass UI** frosted glass toggle.
- **Deep Dive & Follow-Up Suggestions:** One-click **`Deep Dive Everything`** button and contextual follow-up suggestions after every explanation.
- **Full Whiteboard Controls:** Infinite pan/zoom, undo/redo, color swatches, stroke thickness, bold/italic/underline/align formatting bar, **Focus Text** (top-left for English/LTR, top-right for Arabic/RTL), and one-click **2× PNG Export**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, `tldraw`, KaTeX, Zustand, Lucide React
- **Backend:** Python 3.12 (`uv`), FastAPI, Pydantic v2, `google-genai` (Google AI Studio) & OpenRouter (`httpx`), SymPy, NumPy

---

## Quick Start

### 1. Configure Environment
Copy `backend/.env.example` to `backend/.env` and add your API key:

```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

*(OpenRouter is also supported by setting `LLM_PROVIDER=openrouter` and `OPENROUTER_API_KEY`.)*

### 2. Start Backend (`http://127.0.0.1:8000`)
```bash
cd backend
uv sync
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Start Frontend (`http://localhost:5173`)
```bash
cd frontend
pnpm install
pnpm dev
```

Open `http://localhost:5173` in your browser.

---

## Running Tests

```bash
# Backend unit & math verification tests
cd backend && uv run pytest -v

# Frontend TypeScript & production build check
cd frontend && pnpm build
```
