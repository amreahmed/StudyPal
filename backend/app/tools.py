"""Validated whiteboard tools and deterministic spatial placement for the MVP AI Agent."""

from __future__ import annotations

import re
import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.math_engine import sample_function

SemanticColor = Literal["indigo", "violet", "blue", "emerald", "amber", "rose", "cyan", "slate"]


# ---------------------------------------------------------------------------
# Tool Input Schemas (Flat, Gemini & OpenRouter JSON-Schema compatible)
# ---------------------------------------------------------------------------

class SetPlanInput(BaseModel):
    steps: list[str] = Field(
        ...,
        min_length=1,
        max_length=8,
        description="Ordered concise plan steps (3-6 steps) shown to the user while building the whiteboard.",
    )


class AddTextInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Stable unique slug ID, e.g. 'title_nn' or 'overview_text'.")
    text: str = Field(..., min_length=1, max_length=1200, description="Text content to render on the canvas.")
    kind: Literal["title", "heading", "body", "callout"] = Field(
        default="body",
        description="Typography hierarchy: 'title' for top banner, 'heading' for section header, 'body' for concise notes/bullets, 'callout' for key takeaway box.",
    )
    title: str | None = Field(default=None, max_length=120, description="Optional card header (used for 'callout' or 'body').")
    x: float | None = Field(default=None, description="Canvas X coordinate (omit for smart auto-placement).")
    y: float | None = Field(default=None, description="Canvas Y coordinate (omit for smart auto-placement).")
    width: float = Field(default=380.0, ge=100.0, le=900.0, description="Width in canvas units.")
    color: SemanticColor = Field(default="indigo", description="Accent color theme.")


class AddShapeInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Stable unique slug ID, e.g. 'in_1', 'dns', 'lb', 'db'.")
    shape: Literal[
        "rectangle",
        "ellipse",
        "diamond",
        "rounded",
        "cloud",
        "hexagon",
        "oval",
        "triangle",
        "trapezoid",
        "star",
    ] = Field(
        default="rounded",
        description="Expressive shape kind: 'ellipse'/'oval' for neurons/users, 'cloud' for DNS/internet/external, 'diamond' for load balancer/decision, 'hexagon' for API/service, 'trapezoid' for database/storage, 'rounded'/'rectangle' for blocks.",
    )
    label: str = Field(default="", max_length=120, description="Short centered label inside the shape (e.g. 'x₁', 'Browser', 'API Server').")
    x: float = Field(..., description="Canvas X coordinate (top-left).")
    y: float = Field(..., description="Canvas Y coordinate (top-left).")
    width: float = Field(default=150.0, ge=48.0, le=600.0, description="Shape width.")
    height: float = Field(default=76.0, ge=48.0, le=400.0, description="Shape height.")
    color: SemanticColor = Field(default="blue", description="Semantic accent color.")
    fill: Literal["none", "semi", "solid"] = Field(default="semi", description="Shape fill style.")


class ConnectElementsInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Unique connector ID, e.g. 'edge_in1_h1'.")
    source_id: str = Field(..., min_length=1, max_length=64, description="ID of an already-created source element.")
    target_id: str = Field(..., min_length=1, max_length=64, description="ID of an already-created target element.")
    label: str = Field(default="", max_length=60, description="Optional concise label on the arrow (e.g. 'w₁₁', 'bias b', 'ReLU').")
    color: SemanticColor = Field(default="slate", description="Arrow color.")
    dashed: bool = Field(default=False, description="True for dashed connector.")


class AddEquationInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Unique equation ID, e.g. 'eq_quadratic'.")
    latex: str = Field(..., min_length=1, max_length=500, description="Valid LaTeX math string (without surrounding $$), e.g. 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'.")
    title: str | None = Field(default=None, max_length=100, description="Short equation label, e.g. 'Weighted Sum & Activation' or 'Quadratic Formula'.")
    annotation: str | None = Field(default=None, max_length=240, description="One-line plain-English explanation below the equation.")
    x: float | None = Field(default=None, description="Canvas X coordinate.")
    y: float | None = Field(default=None, description="Canvas Y coordinate.")
    width: float = Field(default=400.0, ge=240.0, le=700.0, description="Card width.")
    color: SemanticColor = Field(default="violet", description="Accent color.")


class PlotGraphInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Unique graph ID, e.g. 'graph_parabola'.")
    title: str = Field(..., min_length=1, max_length=120, description="Graph title, e.g. 'y = x² - 4'.")
    expression: str = Field(..., min_length=1, max_length=200, description="Primary math function in variable x, e.g. 'x**2 - 4' or '1 / (1 + exp(-x))'.")
    expression_label: str | None = Field(default=None, max_length=60, description="Legend label for primary curve.")
    second_expression: str | None = Field(default=None, max_length=200, description="Optional second function in x to overlay (e.g. derivative '2*x').")
    second_label: str | None = Field(default=None, max_length=60, description="Legend label for second curve.")
    x_min: float = Field(default=-6.0, description="Minimum X axis value.")
    x_max: float = Field(default=6.0, description="Maximum X axis value.")
    y_min: float = Field(default=-6.0, description="Minimum Y axis value.")
    y_max: float = Field(default=6.0, description="Maximum Y axis value.")
    x_label: str = Field(default="x", max_length=32)
    y_label: str = Field(default="y", max_length=32)
    mark_roots: bool = Field(default=True, description="Automatically compute and mark real x-intercepts via SymPy.")
    mark_extrema: bool = Field(default=True, description="Automatically compute and mark vertex/local extrema via SymPy.")
    x: float | None = Field(default=None, description="Canvas X coordinate.")
    y: float | None = Field(default=None, description="Canvas Y coordinate.")
    width: float = Field(default=480.0, ge=320.0, le=720.0)
    height: float = Field(default=350.0, ge=260.0, le=560.0)
    color: SemanticColor = Field(default="indigo")


class AddAnnotationInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, description="Unique annotation ID.")
    text: str = Field(..., min_length=1, max_length=280, description="Short sticky note or highlight callout text.")
    color: SemanticColor = Field(default="amber", description="Sticky note color.")
    near_element_id: str | None = Field(default=None, max_length=64, description="Optional element ID to place this note neatly beside.")
    x: float | None = Field(default=None)
    y: float | None = Field(default=None)


class ClearCanvasInput(BaseModel):
    reason: str = Field(default="Starting fresh explanation", max_length=120)


class SuggestFollowupsInput(BaseModel):
    suggestions: list[str] = Field(
        ...,
        min_length=2,
        max_length=4,
        description="3-4 specific, compelling deep-dive follow-up prompts tailored to what was just explained on the whiteboard.",
    )


# ---------------------------------------------------------------------------
# Spatial & Execution Session State
# ---------------------------------------------------------------------------

def _normalize_id(raw_id: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_id.strip())
    if not slug:
        slug = uuid.uuid4().hex[:8]
    return slug if slug.startswith("el_") else f"el_{slug}"


def _estimate_text_height(text: str, kind: str, width: float, has_title: bool) -> float:
    if kind == "title":
        return 68.0
    if kind == "heading":
        return 34.0
    chars_per_line = max(24, int((width - 36) / 8.0))
    lines = 0
    for paragraph in text.split("\n"):
        lines += max(1, (len(paragraph) + chars_per_line - 1) // chars_per_line)
    base = 30.0 + (24.0 if has_title else 0.0)
    return min(440.0, max(58.0, base + lines * 22.0))


@dataclass
class Box:
    x: float
    y: float
    w: float
    h: float
    is_shape: bool = False


@dataclass
class BoardSession:
    run_id: str
    seq: int = 0
    boxes: dict[str, Box] = field(default_factory=dict)
    id_aliases: dict[str, str] = field(default_factory=dict)
    shape_y_shift: float = 0.0
    run_y_offset: float = 0.0

    def next_op_id(self) -> str:
        self.seq += 1
        return f"{self.run_id}:{self.seq:04d}"

    def register_box(self, raw_id: str, canonical_id: str, box: Box) -> None:
        self.boxes[canonical_id] = box
        self.id_aliases[raw_id] = canonical_id
        self.id_aliases[canonical_id] = canonical_id

    def resolve_id(self, raw_id: str) -> str | None:
        if raw_id in self.id_aliases:
            return self.id_aliases[raw_id]
        norm = _normalize_id(raw_id)
        if norm in self.boxes:
            return norm
        return None

    def _overlaps(self, a: Box, b: Box, pad: float = 16.0) -> bool:
        return not (
            a.x + a.w + pad <= b.x
            or b.x + b.w + pad <= a.x
            or a.y + a.h + pad <= b.y
            or b.y + b.h + pad <= a.y
        )

    def allocate(self, x: float | None, y: float | None, w: float, h: float, strict_xy: bool = False) -> tuple[float, float]:
        if x is not None and y is not None and strict_xy:
            cx = x
            cy = y + self.run_y_offset + self.shape_y_shift
            candidate = Box(cx, cy, w, h, is_shape=True)
            # 1. Never allow a diagram shape to overlap ANY text/equation/graph card
            for _ in range(12):
                hit_card = next((b for b in self.boxes.values() if not b.is_shape and self._overlaps(candidate, b, pad=28.0)), None)
                if not hit_card:
                    break
                needed_shift = (hit_card.y + hit_card.h + 36.0) - cy
                if needed_shift > 0:
                    self.shape_y_shift += needed_shift
                    cy += needed_shift
                    candidate = Box(cx, cy, w, h, is_shape=True)
                else:
                    break
            # 2. Guarantee generous horizontal gap (>= 135px) between shapes on the same row so arrows & labels always show clearly!
            for _ in range(12):
                too_close = next(
                    (
                        b
                        for b in self.boxes.values()
                        if b.is_shape
                        and abs(b.y - cy) < 85.0
                        and cx >= b.x - 10.0
                        and cx < b.x + b.w + 135.0
                    ),
                    None,
                )
                if not too_close:
                    break
                cx = too_close.x + too_close.w + 140.0
            return round(cx, 1), round(cy, 1)
        if x is None or y is None:
            if not self.boxes:
                cx, cy = 80.0, 60.0
            else:
                max_y = max(b.y + b.h for b in self.boxes.values())
                cx = 80.0 if x is None else x
                cy = (max_y + 36.0) if y is None else (y + self.run_y_offset)
        else:
            cx, cy = x, y + self.run_y_offset

        candidate = Box(cx, cy, w, h)
        # Gently push downward if overlapping existing card/graph
        for _ in range(24):
            hit = next((b for b in self.boxes.values() if self._overlaps(candidate, b, pad=18.0)), None)
            if not hit:
                break
            candidate = Box(candidate.x, hit.y + hit.h + 28.0, w, h)
        return round(candidate.x, 1), round(candidate.y, 1)


def execute_tool(
    name: str,
    raw_args: dict[str, Any],
    board: BoardSession,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[str] | None]:
    """
    Validate and execute a whiteboard tool.
    Returns (tool_observation_for_llm, canvas_ops_to_stream, optional_plan_steps).
    """
    if name == "set_plan":
        args = SetPlanInput.model_validate(raw_args)
        return {"ok": True, "steps_count": len(args.steps)}, [], args.steps

    if name == "clear_canvas":
        args = ClearCanvasInput.model_validate(raw_args)
        board.boxes.clear()
        board.id_aliases.clear()
        board.run_y_offset = 0.0
        board.shape_y_shift = 0.0
        op = {
            "op_id": board.next_op_id(),
            "op_type": "clear_canvas",
            "payload": {"reason": args.reason},
            "animation": {"style": "instant", "duration_ms": 0},
            "camera_focus": False,
        }
        return {"ok": True, "cleared": True}, [op], None

    if name == "add_text":
        args = AddTextInput.model_validate(raw_args)
        cid = _normalize_id(args.id)
        h = _estimate_text_height(args.text, args.kind, args.width, bool(args.title))
        x, y = board.allocate(args.x, args.y, args.width, h, strict_xy=False)
        board.register_box(args.id, cid, Box(x, y, args.width, h))
        op = {
            "op_id": board.next_op_id(),
            "op_type": "create_text",
            "payload": {
                "id": cid,
                "text": args.text,
                "kind": args.kind,
                "title": args.title or "",
                "x": x,
                "y": y,
                "width": args.width,
                "height": h,
                "color": args.color,
            },
            "animation": {"style": "typewriter", "duration_ms": 550 if args.kind in ("title", "heading") else 750},
            "camera_focus": True,
        }
        return {"ok": True, "element_id": cid, "bounds": {"x": x, "y": y, "w": args.width, "h": h}}, [op], None

    if name == "add_shape":
        args = AddShapeInput.model_validate(raw_args)
        cid = _normalize_id(args.id)
        # Auto-size width & aspect ratio so labels NEVER split mid-word (e.g. "Brow-ser") or squish into skinny ovals
        label = args.label.strip()
        longest_word = max((len(tok) for tok in label.split()), default=0)
        min_w_from_word = longest_word * 13.5 + 54.0 if longest_word > 0 else 76.0
        min_w_from_text = min(240.0, len(label) * 10.5 + 48.0) if label else 76.0
        w = max(args.width, min_w_from_word, min_w_from_text, 76.0)
        h = max(args.height, 68.0)
        if args.shape in ("ellipse", "oval"):
            # Keep circles/ovals well-proportioned (never tall vertical noodles)
            w = max(w, h * 0.95)
            h = min(h, w * 1.05)
        elif args.shape == "diamond":
            w = max(w + 26.0, 150.0)
            h = max(h, 96.0)
        w = round(min(w, 600.0), 1)
        h = round(min(h, 400.0), 1)

        x, y = board.allocate(args.x, args.y, w, h, strict_xy=True)
        board.register_box(args.id, cid, Box(x, y, w, h, is_shape=True))
        op = {
            "op_id": board.next_op_id(),
            "op_type": "create_shape",
            "payload": {
                "id": cid,
                "shape": args.shape,
                "label": label,
                "x": x,
                "y": y,
                "width": w,
                "height": h,
                "color": args.color,
                "fill": args.fill,
            },
            "animation": {"style": "fade_scale", "duration_ms": 220},
            "camera_focus": True,
        }
        return {"ok": True, "element_id": cid, "bounds": {"x": x, "y": y, "w": w, "h": h}}, [op], None

    if name == "connect_elements":
        args = ConnectElementsInput.model_validate(raw_args)
        src = board.resolve_id(args.source_id)
        tgt = board.resolve_id(args.target_id)
        if not src or not tgt:
            missing = [k for k, v in ((args.source_id, src), (args.target_id, tgt)) if not v]
            return {
                "ok": False,
                "error": f"Unknown element ID(s): {missing}. Known IDs: {list(board.id_aliases.keys())[:20]}",
            }, [], None
        if src == tgt:
            return {"ok": False, "error": "source_id and target_id must be different elements."}, [], None
        cid = _normalize_id(args.id)
        op = {
            "op_id": board.next_op_id(),
            "op_type": "connect_elements",
            "payload": {
                "id": cid,
                "source_id": src,
                "target_id": tgt,
                "label": args.label,
                "color": args.color,
                "dashed": args.dashed,
            },
            "animation": {"style": "trace_connector", "duration_ms": 180},
            "camera_focus": False,
        }
        return {"ok": True, "element_id": cid, "source_id": src, "target_id": tgt}, [op], None

    if name == "add_equation":
        args = AddEquationInput.model_validate(raw_args)
        cid = _normalize_id(args.id)
        h = 138.0 if args.annotation else 108.0
        x, y = board.allocate(args.x, args.y, args.width, h, strict_xy=False)
        board.register_box(args.id, cid, Box(x, y, args.width, h))
        op = {
            "op_id": board.next_op_id(),
            "op_type": "create_equation",
            "payload": {
                "id": cid,
                "latex": args.latex,
                "title": args.title or "",
                "annotation": args.annotation or "",
                "x": x,
                "y": y,
                "width": args.width,
                "height": h,
                "color": args.color,
            },
            "animation": {"style": "fade_scale", "duration_ms": 280},
            "camera_focus": True,
        }
        return {"ok": True, "element_id": cid, "bounds": {"x": x, "y": y, "w": args.width, "h": h}}, [op], None

    if name == "plot_graph":
        args = PlotGraphInput.model_validate(raw_args)
        cid = _normalize_id(args.id)
        primary = sample_function(
            args.expression,
            x_min=args.x_min,
            x_max=args.x_max,
            y_min=args.y_min,
            y_max=args.y_max,
            mark_roots=args.mark_roots,
            mark_extrema=args.mark_extrema,
        )
        curves: list[dict[str, Any]] = [
            {
                "label": args.expression_label or f"y = {args.expression}",
                "color": args.color,
                "dashed": False,
                "segments": primary.segments,
            }
        ]
        if args.second_expression:
            secondary = sample_function(
                args.second_expression,
                x_min=args.x_min,
                x_max=args.x_max,
                y_min=args.y_min,
                y_max=args.y_max,
                mark_roots=False,
                mark_extrema=False,
            )
            curves.append(
                {
                    "label": args.second_label or f"g(x) = {args.second_expression}",
                    "color": "emerald",
                    "dashed": True,
                    "segments": secondary.segments,
                }
            )

        markers: list[dict[str, Any]] = []
        for r in primary.roots:
            markers.append({**r, "kind": "root", "color": "emerald"})
        for e in primary.extrema:
            markers.append({**e, "kind": "extremum", "color": "amber"})
        if primary.y_intercept:
            markers.append({**primary.y_intercept, "kind": "intercept", "color": "cyan"})

        x, y = board.allocate(args.x, args.y, args.width, args.height, strict_xy=False)
        board.register_box(args.id, cid, Box(x, y, args.width, args.height))
        op = {
            "op_id": board.next_op_id(),
            "op_type": "create_graph",
            "payload": {
                "id": cid,
                "title": args.title,
                "xMin": args.x_min,
                "xMax": args.x_max,
                "yMin": args.y_min,
                "yMax": args.y_max,
                "xLabel": args.x_label,
                "yLabel": args.y_label,
                "curves": curves,
                "markers": markers,
                "x": x,
                "y": y,
                "width": args.width,
                "height": args.height,
                "color": args.color,
            },
            "animation": {"style": "plot_curve", "duration_ms": 850},
            "camera_focus": True,
        }
        return {
            "ok": True,
            "element_id": cid,
            "verified_expression": primary.expression_clean,
            "verified_roots": primary.roots,
            "verified_extrema": primary.extrema,
            "bounds": {"x": x, "y": y, "w": args.width, "h": args.height},
        }, [op], None

    if name == "add_annotation":
        args = AddAnnotationInput.model_validate(raw_args)
        cid = _normalize_id(args.id)
        w, h = 215.0, 215.0
        tx, ty = args.x, args.y
        if args.near_element_id:
            ref = board.resolve_id(args.near_element_id)
            if ref and ref in board.boxes:
                b = board.boxes[ref]
                tx = b.x + b.w + 32.0
                ty = b.y
        x, y = board.allocate(tx, ty, w, h, strict_xy=False)
        board.register_box(args.id, cid, Box(x, y, w, h))
        op = {
            "op_id": board.next_op_id(),
            "op_type": "create_annotation",
            "payload": {
                "id": cid,
                "text": args.text,
                "color": args.color,
                "x": x,
                "y": y,
                "width": w,
                "height": h,
            },
            "animation": {"style": "fade_scale", "duration_ms": 240},
            "camera_focus": True,
        }
        return {"ok": True, "element_id": cid, "bounds": {"x": x, "y": y, "w": w, "h": h}}, [op], None

    if name == "suggest_followups":
        args = SuggestFollowupsInput.model_validate(raw_args)
        return {"ok": True, "suggestions": args.suggestions}, [], None

    return {"ok": False, "error": f"Unknown tool: {name}"}, [], None


TOOL_SPECS: list[tuple[str, str, type[BaseModel]]] = [
    ("set_plan", "Publish a concise 3-6 step plan to the user's assistant panel before drawing.", SetPlanInput),
    ("add_text", "Add a title, section heading, concise body note, or takeaway callout card on the whiteboard.", AddTextInput),
    ("add_shape", "Draw a labeled geometric shape (ellipse for neurons/nodes, rounded rectangle for blocks, diamond for decisions) at explicit coordinates.", AddShapeInput),
    ("connect_elements", "Draw a persistently bound labeled arrow connecting two existing canvas element IDs.", ConnectElementsInput),
    ("add_equation", "Render a crisp KaTeX mathematical equation card with optional title and one-line explanation.", AddEquationInput),
    ("plot_graph", "Plot a SymPy/NumPy-verified 2D mathematical function graph with axes, smooth curves, and automatically computed roots & extrema.", PlotGraphInput),
    ("add_annotation", "Place a compact sticky-note annotation on the whiteboard, optionally beside an existing element.", AddAnnotationInput),
    ("clear_canvas", "Clear all elements from the whiteboard before starting a brand-new diagram if requested.", ClearCanvasInput),
    ("suggest_followups", "Provide 3-4 tailored deep-dive follow-up suggestions shown as clickable buttons after your explanation finishes.", SuggestFollowupsInput),
]


def _sanitize_schema_for_gemini(schema: dict[str, Any]) -> dict[str, Any]:
    """Flatten Pydantic v2 JSON Schema so Gemini FunctionDeclaration accepts it cleanly."""
    defs = schema.get("$defs", {})

    def _clean(node: Any) -> Any:
        if not isinstance(node, dict):
            return node
        if "$ref" in node:
            ref_name = node["$ref"].split("/")[-1]
            return _clean(defs.get(ref_name, {"type": "string"}))
        if "anyOf" in node:
            non_null = [opt for opt in node["anyOf"] if opt.get("type") != "null"]
            chosen = _clean(non_null[0]) if non_null else {"type": "string"}
            if "description" in node and "description" not in chosen:
                chosen["description"] = node["description"]
            return chosen
        out: dict[str, Any] = {}
        for k, v in node.items():
            if k in ("$defs", "$schema", "title", "additionalProperties", "default"):
                continue
            if k == "properties" and isinstance(v, dict):
                out["properties"] = {pk: _clean(pv) for pk, pv in v.items()}
            elif k == "items":
                out["items"] = _clean(v)
            else:
                out[k] = v
        return out

    return _clean(schema)


def get_gemini_tool_declarations() -> list[dict[str, Any]]:
    decls = []
    for name, desc, model_cls in TOOL_SPECS:
        decls.append(
            {
                "name": name,
                "description": desc,
                "parameters": _sanitize_schema_for_gemini(model_cls.model_json_schema()),
            }
        )
    return decls


def get_openai_tool_definitions() -> list[dict[str, Any]]:
    defs = []
    for name, desc, model_cls in TOOL_SPECS:
        defs.append(
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": desc,
                    "parameters": model_cls.model_json_schema(),
                },
            }
        )
    return defs
