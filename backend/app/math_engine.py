"""Sandboxed SymPy + NumPy mathematical verification and curve sampling."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any

import numpy as np
import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

ALLOWED_LOCALS: dict[str, Any] = {
    "x": sp.Symbol("x", real=True),
    "pi": sp.pi,
    "e": sp.E,
    "E": sp.E,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "asin": sp.asin,
    "acos": sp.acos,
    "atan": sp.atan,
    "sinh": sp.sinh,
    "cosh": sp.cosh,
    "tanh": sp.tanh,
    "exp": sp.exp,
    "log": sp.log,
    "ln": sp.log,
    "sqrt": sp.sqrt,
    "abs": sp.Abs,
    "Abs": sp.Abs,
}

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)


@dataclass
class PlotResult:
    expression_clean: str
    latex: str
    segments: list[list[list[float]]]
    roots: list[dict[str, Any]]
    extrema: list[dict[str, Any]]
    y_intercept: dict[str, Any] | None


def _sanitize_expression(raw: str) -> str:
    expr_str = raw.strip()
    if not expr_str or len(expr_str) > 250:
        raise ValueError("Expression must be between 1 and 250 characters.")
    if "__" in expr_str or any(tok in expr_str for tok in ("import", "exec", "eval", "open", "lambda")):
        raise ValueError("Unsafe token in mathematical expression.")
    # Strip leading "y =" or "f(x) ="
    expr_str = re.sub(r"^\s*(y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\))\s*=\s*", "", expr_str, flags=re.IGNORECASE)
    # Normalize unicode superscripts & minus
    expr_str = (
        expr_str.replace("−", "-")
        .replace("²", "**2")
        .replace("³", "**3")
        .replace("·", "*")
        .replace("×", "*")
    )
    return expr_str


SAFE_GLOBALS: dict[str, Any] = {
    "__builtins__": {},
    "Integer": sp.Integer,
    "Float": sp.Float,
    "Rational": sp.Rational,
    "Symbol": sp.Symbol,
}


def parse_safe_expr(raw: str) -> sp.Expr:
    cleaned = _sanitize_expression(raw)
    expr = parse_expr(
        cleaned,
        local_dict=ALLOWED_LOCALS,
        global_dict=SAFE_GLOBALS,
        transformations=TRANSFORMATIONS,
        evaluate=True,
    )
    free = expr.free_symbols - {ALLOWED_LOCALS["x"]}
    if free:
        raise ValueError(f"Expression must only use variable 'x'. Found: {sorted(str(s) for s in free)}")
    return expr


def sample_function(
    raw_expr: str,
    x_min: float = -6.0,
    x_max: float = 6.0,
    y_min: float = -6.0,
    y_max: float = 6.0,
    num_points: int = 320,
    mark_roots: bool = True,
    mark_extrema: bool = True,
) -> PlotResult:
    if x_min >= x_max or y_min >= y_max:
        raise ValueError("Invalid axis bounds: min must be less than max.")

    x_sym = ALLOWED_LOCALS["x"]
    expr = parse_safe_expr(raw_expr)
    fn = sp.lambdify(x_sym, expr, modules=["numpy"])

    xs = np.linspace(x_min, x_max, num_points)
    with np.errstate(all="ignore"):
        ys_raw = fn(xs)
        if np.ndim(ys_raw) == 0:
            ys = np.full_like(xs, float(ys_raw), dtype=float)
        else:
            ys = np.asarray(ys_raw, dtype=float)

    y_span = y_max - y_min
    jump_threshold = y_span * 1.6
    clip_pad = y_span * 0.35

    segments: list[list[list[float]]] = []
    current: list[list[float]] = []

    for i in range(len(xs)):
        xv = float(xs[i])
        yv = float(ys[i])
        in_range = math.isfinite(yv) and (y_min - clip_pad) <= yv <= (y_max + clip_pad)
        if not in_range:
            if len(current) >= 2:
                segments.append(current)
            current = []
            continue
        if current and abs(yv - current[-1][1]) > jump_threshold:
            if len(current) >= 2:
                segments.append(current)
            current = []
        current.append([round(xv, 4), round(yv, 4)])

    if len(current) >= 2:
        segments.append(current)

    if not segments:
        raise ValueError(f"Expression '{raw_expr}' has no real values within the given domain/range.")

    # Compute exact roots in [x_min, x_max]
    roots: list[dict[str, Any]] = []
    if mark_roots:
        try:
            sols = sp.solve(sp.Eq(expr, 0), x_sym)
            for s in sols[:8]:
                val = complex(s.evalf())
                if abs(val.imag) < 1e-7:
                    rx = round(float(val.real), 3)
                    if x_min <= rx <= x_max and y_min <= 0 <= y_max:
                        rx_disp = int(rx) if rx == int(rx) else rx
                        roots.append({"x": rx, "y": 0.0, "label": f"({rx_disp}, 0)"})
        except Exception:
            pass

    # Compute local extrema via symbolic derivative
    extrema: list[dict[str, Any]] = []
    if mark_extrema:
        try:
            deriv = sp.diff(expr, x_sym)
            crit = sp.solve(sp.Eq(deriv, 0), x_sym)
            for c in crit[:6]:
                cval = complex(c.evalf())
                if abs(cval.imag) < 1e-7:
                    ex = round(float(cval.real), 3)
                    ey_c = complex(expr.subs(x_sym, ex).evalf())
                    if abs(ey_c.imag) < 1e-7:
                        ey = round(float(ey_c.real), 3)
                        if x_min <= ex <= x_max and y_min <= ey <= y_max:
                            ex_d = int(ex) if ex == int(ex) else ex
                            ey_d = int(ey) if ey == int(ey) else ey
                            extrema.append({"x": ex, "y": ey, "label": f"({ex_d}, {ey_d})"})
        except Exception:
            pass

    # Y-intercept if inside bounds and not already in roots/extrema
    y_intercept: dict[str, Any] | None = None
    if x_min <= 0 <= x_max:
        try:
            y0_c = complex(expr.subs(x_sym, 0).evalf())
            if abs(y0_c.imag) < 1e-7:
                y0 = round(float(y0_c.real), 3)
                if y_min <= y0 <= y_max:
                    already = any(abs(p["x"]) < 1e-3 and abs(p["y"] - y0) < 1e-3 for p in (roots + extrema))
                    if not already:
                        y0_d = int(y0) if y0 == int(y0) else y0
                        y_intercept = {"x": 0.0, "y": y0, "label": f"(0, {y0_d})"}
        except Exception:
            pass

    return PlotResult(
        expression_clean=str(expr),
        latex=sp.latex(expr),
        segments=segments,
        roots=roots,
        extrema=extrema,
        y_intercept=y_intercept,
    )
