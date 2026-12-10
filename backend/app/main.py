"""FastAPI entry point for StudyPal AI Agentic Whiteboard."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=True)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.agent import cancellation_registry, get_available_provider, run_agent_sse

app = FastAPI(title="StudyPal AI Whiteboard", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AgentRunRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=2000)
    model: str | None = Field(default=None)
    existing_elements: list[dict[str, Any]] = Field(default_factory=list)
    history: list[dict[str, str]] = Field(default_factory=list)
    canvas_image_base64: str | None = Field(default=None, max_length=8_000_000)
    has_selection: bool = Field(default=False)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    provider, default_model = get_available_provider()
    return {
        "status": "ok",
        "provider": provider,
        "default_model": default_model,
        "key_configured": provider != "none",
    }


@app.post("/api/agent/run")
async def run_agent(req: AgentRunRequest) -> StreamingResponse:
    return StreamingResponse(
        run_agent_sse(
            prompt=req.prompt,
            model_override=req.model,
            existing_elements=req.existing_elements,
            history=req.history,
            canvas_image_base64=req.canvas_image_base64,
            has_selection=req.has_selection,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/agent/cancel/{run_id}")
async def cancel_run(run_id: str) -> dict[str, Any]:
    cancelled = cancellation_registry.cancel(run_id)
    return {"run_id": run_id, "cancelled": cancelled}


@app.post("/api/voice/transcribe")
async def transcribe_audio(audio: UploadFile = File(...)) -> dict[str, Any]:
    """Transcribe recorded microphone audio (WebM/WAV/OGG) via Google AI Studio Gemini multimodal STT."""
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Voice STT requires GEMINI_API_KEY configured on backend.")
    raw = await audio.read()
    if not raw or len(raw) < 200:
        return {"text": ""}
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio clip too large.")

    mime = (audio.content_type or "audio/webm").split(";")[0].strip()
    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(base_url="https://generativelanguage.googleapis.com"),
    )
    resp = await client.aio.models.generate_content(
        model=model,
        contents=[
            types.Part.from_bytes(data=raw, mime_type=mime),
            types.Part.from_text(
                text="Transcribe the user's speech accurately in the exact language spoken (English, Arabic, etc.). Return ONLY the raw spoken transcript text with zero preamble, timestamps, or quotes."
            ),
        ],
    )
    transcript = (resp.text or "").strip().strip('"').strip("'")
    return {"text": transcript}
