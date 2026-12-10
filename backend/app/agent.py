"""Real tool-calling AI Agent Orchestrator (Gemini primary + OpenRouter fallback) with SSE streaming."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import uuid
from collections.abc import AsyncIterator
from typing import Any

import httpx
from google import genai
from google.genai import types
from pydantic import ValidationError

from app.tools import (
    BoardSession,
    Box,
    execute_tool,
    get_gemini_tool_declarations,
    get_openai_tool_definitions,
)

SYSTEM_PROMPT = """You are StudyPal, an expert visual educator and AI agent operating an infinite interactive whiteboard.
Your goal is to teach and explain concepts VISUALLY by calling whiteboard tools directly — never just replying with a wall of chat text.

STRICT WORKFLOW:
1. First, call `set_plan` with 3 to 5 concise steps describing how you will construct the visual explanation on the canvas.
2. Build the explanation progressively using the whiteboard tools (`add_text`, `add_shape`, `connect_elements`, `add_equation`, `plot_graph`, `add_annotation`).
   - Start with a clean `title` (`add_text` with `kind="title"`, `x=80, y=50, width=760`).
   - Add a concise 1-2 line overview (`add_text` with `kind="body"` or `"callout"`, `x=80, y=135, width=540`).
   - Leave generous vertical breathing room (place diagrams starting at `y=260` or lower so they NEVER touch the overview box above!).
   - ALWAYS use **expressive varied shapes** (`oval` for Browser/User/Endpoints, `cloud` for DNS/Internet, `diamond` for Load Balancer/Decision/Router, `hexagon` for API Server/Microservice, `trapezoid` for Database/Storage, `ellipse` for Neurons) AND **ALWAYS connect sequential diagram nodes with `connect_elements` labeled arrows**!
   - For **Architecture / Flow Diagrams** (e.g. HTTP request flow):
     * Space nodes horizontally with generous **`310px` center-to-center** spacing (`x=80, 390, 700, 1010, 1320` at `y=270`, width `160`, height `86`) so the connecting arrows have wide visible shafts and crisp arrowheads!
     * Keep arrow labels ultra-concise (1–2 words max, e.g. `"DNS"`, `"Route"`, `"Forward"`, `"SQL"`) so they never wrap awkwardly or hide the arrow shaft.
     * ALWAYS call `connect_elements` between every consecutive node in the flow!
   - For **Arabic or RTL requests**: Write all titles, labels, and notes in Arabic cleanly; the canvas automatically aligns RTL!
   - For **Neural Networks or Technical Diagrams**:
     * Use `add_shape` with `shape="ellipse"` (e.g. `width=76, height=76`) for neurons arranged in clean vertical columns!
       Example layout:
       - Column 1 (Input layer, color="blue"): heading `add_text(kind="heading", x=555, y=135, width=150, text="Input Layer")`, neurons at `x=580`, `y=195, 305, 415` (labels `x₁`, `x₂`, `x₃`).
       - Column 2 (Hidden layer, color="violet"): heading at `x=760, y=95, width=160`, neurons at `x=790`, `y=155, 260, 365, 470` (labels `h₁`, `h₂`, `h₃`, `h₄`).
       - Column 3 (Output layer, color="emerald"): heading at `x=975, y=195, width=160`, neurons at `x=1000`, `y=255, 365` (labels `ŷ₁`, `ŷ₂`).
     * Connect layers using `connect_elements` with clean labels on representative connections (e.g. `w₁₁`, `w₁₂`, `+ b`) so the diagram stays crisp and readable (6–10 clean arrows).
     * Add the core equation using `add_equation` (e.g. `z = \\sum_i w_i x_i + b,\\quad a = \\sigma(z)`), and optionally `plot_graph` for sigmoid `1 / (1 + exp(-x))`!
   - IMPORTANT PERFORMANCE TIP: You MAY emit multiple parallel tool calls in a single response (for example, call `add_shape` for all neurons in a layer at once, then call `connect_elements` for all arrows in the next turn) so the whiteboard builds swiftly and completely!
   - For **Mathematics & Function Plotting** (e.g., quadratic equations, calculus, physics):
     * Add clean `add_equation` cards (standard form, quadratic formula, factored form).
     * ALWAYS use `plot_graph` for actual mathematical curves (the backend verifies roots and vertex via SymPy!). Choose sensible axis bounds (`x_min=-5, x_max=5, y_min=-6, y_max=8` for `x**2 - 4`) and set `mark_roots=true, mark_extrema=true`.
     * Connect key equations or annotations to the graph using `connect_elements` or `add_annotation`.
3. ALWAYS call `suggest_followups` right before (or together with) your final summary with 3-4 specific, high-value deep-dive follow-up prompts tailored to what you just drew (for example, worked numerical examples, mathematical derivations, edge cases, or diving into a specific component).
4. When the user requests a **DEEP DIVE** (or clicks "Deep Dive Everything"), go truly deep and comprehensive:
   - Break down EVERY core mechanism step-by-step on the canvas using multiple well-spaced visual sections.
   - Include concrete worked numerical examples (e.g., exact input numbers, weight multiplications, loss calculation, gradient update), formal KaTeX equations, supporting plots (`plot_graph`), and crisp callouts explaining *why* each step matters!
5. After all visual tools succeed, write a concise, clear walkthrough in chat referencing what you drew on the whiteboard.

RULES:
- Use short, clean, memorable element IDs (e.g. `title_1`, `in_1`, `h_1`, `out_1`, `eq_1`, `graph_1`).
- Only call `connect_elements` with `source_id` and `target_id` that you ALREADY created in this run (or that exist in the current canvas summary).
- Keep every text box concise and scannable (bullet points, short phrases).
- HANDWRITING & SKETCH RECOGNITION: When an image of the user's whiteboard/handwriting is attached, carefully read EVERY handwritten equation, number, word (English or Arabic), or rough sketch in the image first.
  * Start by displaying what you recognized cleanly (using `add_equation` for handwritten math or `add_text(kind="callout", title="Recognized Handwriting")` for handwritten notes/diagrams).
  * If the user asks to **SOLVE** it (or wrote a math/physics problem like `x² - 4 = 0`, `2x + 5 = 13`, an integral, or derivative), solve it step-by-step on the whiteboard with clean `add_equation` cards and `plot_graph` where helpful!
  * If the user asks to **EXPLAIN** it, break down the handwritten concept visually with diagrams, equations, and clear annotations.
"""


class CancellationRegistry:
    def __init__(self) -> None:
        self._events: dict[str, asyncio.Event] = {}

    def create(self, run_id: str) -> asyncio.Event:
        ev = asyncio.Event()
        self._events[run_id] = ev
        return ev

    def cancel(self, run_id: str) -> bool:
        ev = self._events.get(run_id)
        if ev:
            ev.set()
            return True
        return False

    def cleanup(self, run_id: str) -> None:
        self._events.pop(run_id, None)


cancellation_registry = CancellationRegistry()


def _sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _human_tool_label(name: str, args: dict[str, Any]) -> str:
    if name == "set_plan":
        return "Planning visual explanation..."
    if name == "add_text":
        kind = args.get("kind", "text")
        preview = str(args.get("title") or args.get("text") or "")[:36]
        return f"Writing {kind}: {preview}"
    if name == "add_shape":
        return f"Drawing {args.get('shape', 'shape')}: {args.get('label') or args.get('id', '')}"
    if name == "connect_elements":
        lbl = f" ({args['label']})" if args.get("label") else ""
        return f"Connecting {args.get('source_id', '')} → {args.get('target_id', '')}{lbl}"
    if name == "add_equation":
        return f"Rendering equation: {args.get('title') or args.get('id', '')}"
    if name == "plot_graph":
        return f"Plotting graph: {args.get('title') or args.get('expression', '')}"
    if name == "add_annotation":
        return f"Adding note: {str(args.get('text', ''))[:32]}"
    if name == "clear_canvas":
        return "Clearing canvas..."
    return f"Running {name}..."


def _seed_board_from_summary(board: BoardSession, existing_elements: list[dict[str, Any]]) -> None:
    max_y = 0.0
    for el in existing_elements:
        cid = str(el.get("id", ""))
        if not cid:
            continue
        bx = float(el.get("x", 0))
        by = float(el.get("y", 0))
        bw = float(el.get("w", 120))
        bh = float(el.get("h", 60))
        box = Box(x=bx, y=by, w=bw, h=bh, is_shape=(el.get("type") == "geo"))
        board.register_box(cid, cid, box)
        max_y = max(max_y, by + bh)
    # Place any brand-new explanation cleanly below existing board content so shapes never scatter into old diagrams
    if existing_elements and max_y > 0:
        board.run_y_offset = round(max_y + 110.0, 1)


def get_available_provider() -> tuple[str, str]:
    """Return (provider_name, default_model) based on configured env keys."""
    forced = os.getenv("LLM_PROVIDER", "").strip().lower()
    if forced == "openrouter" and os.getenv("OPENROUTER_API_KEY"):
        return "openrouter", os.getenv("OPENROUTER_MODEL", "nvidia/nemotron-3.5-lightning:free")
    if forced == "gemini" and (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")):
        return "gemini", os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    if os.getenv("OPENROUTER_API_KEY"):
        return "openrouter", os.getenv("OPENROUTER_MODEL", "nvidia/nemotron-3.5-lightning:free")
    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or ""
    if gemini_key:
        return "gemini", os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    return "none", ""


def _decode_canvas_image(raw_b64: str | None) -> tuple[bytes, str] | None:
    if not raw_b64:
        return None
    s = raw_b64.strip()
    mime = "image/png"
    if s.startswith("data:"):
        header, _, b64_part = s.partition(",")
        if ";base64" in header and ":" in header:
            mime = header.split(":", 1)[1].split(";", 1)[0] or "image/png"
        s = b64_part
    try:
        data = base64.b64decode(s, validate=False)
        if len(data) < 64:
            return None
        return data, mime
    except Exception:
        return None


async def run_agent_sse(
    prompt: str,
    model_override: str | None = None,
    existing_elements: list[dict[str, Any]] | None = None,
    history: list[dict[str, str]] | None = None,
    canvas_image_base64: str | None = None,
    has_selection: bool = False,
) -> AsyncIterator[str]:
    run_id = f"run_{uuid.uuid4().hex[:10]}"
    cancel_event = cancellation_registry.create(run_id)
    provider, default_model = get_available_provider()
    model = model_override or default_model

    if provider == "none":
        yield _sse(
            "error",
            {
                "run_id": run_id,
                "code": "MISSING_API_KEY",
                "message": "No LLM API key configured. Set GEMINI_API_KEY or OPENROUTER_API_KEY on the backend.",
            },
        )
        cancellation_registry.cleanup(run_id)
        return

    board = BoardSession(run_id=run_id)
    if existing_elements:
        _seed_board_from_summary(board, existing_elements)

    decoded_img = _decode_canvas_image(canvas_image_base64)

    yield _sse("run_started", {"run_id": run_id, "provider": provider, "model": model})
    yield _sse(
        "status",
        {
            "run_id": run_id,
            "stage": "analyzing",
            "label": "Reading handwriting & canvas..." if decoded_img else "Analyzing request...",
        },
    )

    try:
        if provider == "gemini":
            async for chunk in _run_gemini_loop(
                run_id=run_id,
                model=model,
                prompt=prompt,
                existing_elements=existing_elements or [],
                history=history or [],
                board=board,
                cancel_event=cancel_event,
                canvas_image=decoded_img,
                has_selection=has_selection,
            ):
                yield chunk
        else:
            async for chunk in _run_openrouter_loop(
                run_id=run_id,
                model=model,
                prompt=prompt,
                existing_elements=existing_elements or [],
                history=history or [],
                board=board,
                cancel_event=cancel_event,
                canvas_image=decoded_img,
                has_selection=has_selection,
            ):
                yield chunk
    except asyncio.CancelledError:
        yield _sse("cancelled", {"run_id": run_id, "reason": "Client disconnected"})
    except Exception as exc:
        yield _sse("error", {"run_id": run_id, "code": "AGENT_ERROR", "message": str(exc)})
    finally:
        cancellation_registry.cleanup(run_id)


def _format_user_message(
    prompt: str,
    existing_elements: list[dict[str, Any]],
    has_image: bool = False,
    has_selection: bool = False,
) -> str:
    img_note = ""
    if has_image:
        scope = "the user's SELECTED handwriting/elements" if has_selection else "the current whiteboard (including user handwriting/drawings)"
        img_note = f"An image of {scope} is attached. Read any handwritten equations, text, or sketches carefully and work directly with them.\n\n"
    if not existing_elements:
        return f"{img_note}Canvas is currently empty.\n\nUser request: {prompt}"
    brief = [
        {"id": e.get("id"), "type": e.get("type"), "label": str(e.get("label", ""))[:40], "x": e.get("x"), "y": e.get("y")}
        for e in existing_elements[:30]
    ]
    return (
        f"{img_note}Current canvas has {len(existing_elements)} elements:\n"
        f"{json.dumps(brief, ensure_ascii=False)}\n\n"
        f"User request: {prompt}"
    )


async def _run_gemini_loop(
    run_id: str,
    model: str,
    prompt: str,
    existing_elements: list[dict[str, Any]],
    history: list[dict[str, str]],
    board: BoardSession,
    cancel_event: asyncio.Event,
    canvas_image: tuple[bytes, str] | None = None,
    has_selection: bool = False,
) -> AsyncIterator[str]:
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or ""
    # Always use official Google AI Studio endpoint so stale OS proxy env vars never interfere
    http_opts = types.HttpOptions(base_url="https://generativelanguage.googleapis.com")
    client = genai.Client(api_key=api_key, http_options=http_opts)
    tool_decls = [types.FunctionDeclaration(**d) for d in get_gemini_tool_declarations()]
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT,
        tools=[types.Tool(function_declarations=tool_decls)],
        temperature=0.25,
    )

    contents: list[types.Content] = []
    for msg in history[-6:]:
        role = "user" if msg.get("role") == "user" else "model"
        text = msg.get("content", "").strip()
        if text:
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))

    user_parts: list[types.Part] = []
    if canvas_image:
        img_bytes, img_mime = canvas_image
        user_parts.append(types.Part.from_bytes(data=img_bytes, mime_type=img_mime))
    user_parts.append(
        types.Part.from_text(
            text=_format_user_message(
                prompt,
                existing_elements,
                has_image=bool(canvas_image),
                has_selection=has_selection,
            )
        )
    )
    contents.append(types.Content(role="user", parts=user_parts))

    plan_steps: list[dict[str, str]] = []
    completed_tools = 0

    for step_idx in range(1, 24):
        if cancel_event.is_set():
            yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
            return

        if step_idx == 1:
            yield _sse("status", {"run_id": run_id, "stage": "planning", "label": "Planning explanation..."})

        response = await client.aio.models.generate_content(
            model=model,
            contents=contents,
            config=config,
        )

        if cancel_event.is_set():
            yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
            return

        candidate = response.candidates[0] if response.candidates else None
        if not candidate or not candidate.content or not candidate.content.parts:
            break

        # Preserve model turn verbatim (keeps thought_signature intact for Gemini 2.5!)
        contents.append(candidate.content)

        function_calls: list[types.FunctionCall] = []
        text_chunks: list[str] = []

        for part in candidate.content.parts:
            if getattr(part, "thought", False):
                continue
            if part.function_call:
                function_calls.append(part.function_call)
            elif part.text:
                text_chunks.append(part.text)

        if text_chunks:
            full_text = "".join(text_chunks)
            yield _sse("status", {"run_id": run_id, "stage": "explaining", "label": "Explaining..."})
            # Stream text smoothly in small chunks for responsive UI
            chunk_size = 24
            for i in range(0, len(full_text), chunk_size):
                if cancel_event.is_set():
                    yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                    return
                yield _sse("text_delta", {"run_id": run_id, "delta": full_text[i : i + chunk_size]})
                await asyncio.sleep(0.012)

        if not function_calls:
            break

        # Execute each tool call and collect FunctionResponse parts
        response_parts: list[types.Part] = []
        for fc in function_calls:
            if cancel_event.is_set():
                yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                return

            tool_call_id = getattr(fc, "id", None) or f"tc_{uuid.uuid4().hex[:8]}"
            tool_name = fc.name or ""
            raw_args = dict(fc.args) if fc.args else {}
            display_label = _human_tool_label(tool_name, raw_args)

            yield _sse("status", {"run_id": run_id, "stage": "executing", "label": display_label})
            yield _sse(
                "tool_start",
                {
                    "run_id": run_id,
                    "tool_call_id": tool_call_id,
                    "tool_name": tool_name,
                    "label": display_label,
                },
            )

            try:
                obs, canvas_ops, new_plan = execute_tool(tool_name, raw_args, board)
            except (ValidationError, ValueError) as ve:
                obs = {"ok": False, "error": str(ve)}
                canvas_ops = []
                new_plan = None

            if new_plan:
                plan_steps = [{"title": s, "status": "in_progress" if idx == 0 else "pending"} for idx, s in enumerate(new_plan)]
                yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

            if tool_name == "suggest_followups" and obs.get("ok"):
                yield _sse("suggestions", {"run_id": run_id, "items": obs.get("suggestions", [])})

            affected_ids: list[str] = []
            for op in canvas_ops:
                if cancel_event.is_set():
                    yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                    return
                el_id = op.get("payload", {}).get("id")
                if el_id:
                    affected_ids.append(el_id)
                yield _sse("canvas_op", {"run_id": run_id, **op})

            if obs.get("ok"):
                completed_tools += 1
                # Advance plan visual progress smoothly
                if plan_steps and tool_name != "set_plan":
                    done_count = min(len(plan_steps), max(1, completed_tools // 2))
                    for idx, st in enumerate(plan_steps):
                        st["status"] = "completed" if idx < done_count else ("in_progress" if idx == done_count else "pending")
                    yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

                yield _sse(
                    "tool_done",
                    {
                        "run_id": run_id,
                        "tool_call_id": tool_call_id,
                        "tool_name": tool_name,
                        "label": display_label,
                        "element_ids": affected_ids,
                        "ok": True,
                    },
                )
            else:
                yield _sse(
                    "tool_done",
                    {
                        "run_id": run_id,
                        "tool_call_id": tool_call_id,
                        "tool_name": tool_name,
                        "label": display_label,
                        "element_ids": [],
                        "ok": False,
                        "error": obs.get("error", "Tool validation error"),
                    },
                )

            response_parts.append(
                types.Part.from_function_response(
                    name=tool_name,
                    response=obs,
                )
            )

        contents.append(types.Content(role="user", parts=response_parts))

    if plan_steps:
        for st in plan_steps:
            st["status"] = "completed"
        yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

    yield _sse("done", {"run_id": run_id, "elements_count": len(board.boxes)})


async def _run_openrouter_loop(
    run_id: str,
    model: str,
    prompt: str,
    existing_elements: list[dict[str, Any]],
    history: list[dict[str, str]],
    board: BoardSession,
    cancel_event: asyncio.Event,
    canvas_image: tuple[bytes, str] | None = None,
    has_selection: bool = False,
) -> AsyncIterator[str]:
    api_key = os.getenv("OPENROUTER_API_KEY", "")
    tools = get_openai_tool_definitions()
    messages: list[dict[str, Any]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    for msg in history[-6:]:
        if msg.get("content"):
            messages.append({"role": msg.get("role", "user"), "content": msg["content"]})

    user_text = _format_user_message(
        prompt, existing_elements, has_image=bool(canvas_image), has_selection=has_selection
    )
    if canvas_image:
        img_bytes, img_mime = canvas_image
        b64 = base64.b64encode(img_bytes).decode("ascii")
        messages.append(
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": f"data:{img_mime};base64,{b64}"}},
                    {"type": "text", "text": user_text},
                ],
            }
        )
    else:
        messages.append({"role": "user", "content": user_text})

    plan_steps: list[dict[str, str]] = []
    completed_tools = 0

    fallback_free_models = [
        "nvidia/nemotron-3.5-lightning:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
    ]
    active_model = model

    async with httpx.AsyncClient(timeout=90.0) as client:
        for step_idx in range(1, 24):
            if cancel_event.is_set():
                yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                return
            if step_idx == 1:
                yield _sse("status", {"run_id": run_id, "stage": "planning", "label": "Planning explanation..."})

            resp: httpx.Response | None = None
            candidate_models = [active_model] + [m for m in fallback_free_models if m != active_model] if ":free" in active_model else [active_model]
            for attempt, try_model in enumerate(candidate_models):
                resp = await client.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "HTTP-Referer": "http://localhost:5173",
                        "X-Title": "StudyPal AI Whiteboard",
                    },
                    json={
                        "model": try_model,
                        "messages": messages,
                        "tools": tools,
                        "tool_choice": "auto",
                        "parallel_tool_calls": True,
                        "temperature": 0.25,
                    },
                )
                if resp.status_code == 429 and attempt < len(candidate_models) - 1:
                    yield _sse("status", {"run_id": run_id, "stage": "executing", "label": "Rate limit hit — switching backup model..."})
                    await asyncio.sleep(1.2)
                    continue
                active_model = try_model
                break

            assert resp is not None
            resp.raise_for_status()
            data = resp.json()
            choice_msg = data["choices"][0]["message"]
            messages.append(choice_msg)

            content_text = choice_msg.get("content") or ""
            if content_text:
                yield _sse("status", {"run_id": run_id, "stage": "explaining", "label": "Explaining..."})
                for i in range(0, len(content_text), 24):
                    if cancel_event.is_set():
                        yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                        return
                    yield _sse("text_delta", {"run_id": run_id, "delta": content_text[i : i + 24]})
                    await asyncio.sleep(0.012)

            tool_calls = choice_msg.get("tool_calls") or []
            if not tool_calls:
                break

            for tc in tool_calls:
                if cancel_event.is_set():
                    yield _sse("cancelled", {"run_id": run_id, "reason": "Stopped by user"})
                    return
                tc_id = tc.get("id") or f"tc_{uuid.uuid4().hex[:8]}"
                fn = tc.get("function", {})
                tool_name = fn.get("name", "")
                try:
                    raw_args = json.loads(fn.get("arguments") or "{}")
                except json.JSONDecodeError:
                    raw_args = {}

                display_label = _human_tool_label(tool_name, raw_args)
                yield _sse("status", {"run_id": run_id, "stage": "executing", "label": display_label})
                yield _sse("tool_start", {"run_id": run_id, "tool_call_id": tc_id, "tool_name": tool_name, "label": display_label})

                try:
                    obs, canvas_ops, new_plan = execute_tool(tool_name, raw_args, board)
                except (ValidationError, ValueError) as ve:
                    obs = {"ok": False, "error": str(ve)}
                    canvas_ops = []
                    new_plan = None

                if new_plan:
                    plan_steps = [{"title": s, "status": "in_progress" if idx == 0 else "pending"} for idx, s in enumerate(new_plan)]
                    yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

                affected_ids = []
                for op in canvas_ops:
                    el_id = op.get("payload", {}).get("id")
                    if el_id:
                        affected_ids.append(el_id)
                    yield _sse("canvas_op", {"run_id": run_id, **op})

                if obs.get("ok"):
                    completed_tools += 1
                    if plan_steps and tool_name != "set_plan":
                        done_count = min(len(plan_steps), max(1, completed_tools // 2))
                        for idx, st in enumerate(plan_steps):
                            st["status"] = "completed" if idx < done_count else ("in_progress" if idx == done_count else "pending")
                        yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

                yield _sse(
                    "tool_done",
                    {
                        "run_id": run_id,
                        "tool_call_id": tc_id,
                        "tool_name": tool_name,
                        "label": display_label,
                        "element_ids": affected_ids,
                        "ok": bool(obs.get("ok")),
                        "error": None if obs.get("ok") else obs.get("error"),
                    },
                )
                messages.append({"role": "tool", "tool_call_id": tc_id, "content": json.dumps(obs)})

    if plan_steps:
        for st in plan_steps:
            st["status"] = "completed"
        yield _sse("plan", {"run_id": run_id, "steps": plan_steps})

    yield _sse("done", {"run_id": run_id, "elements_count": len(board.boxes)})
