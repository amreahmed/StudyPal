"""Automated verification of MVP math engine, tool validation, and SSE execution pipeline."""

from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.math_engine import sample_function
from app.tools import BoardSession, execute_tool, get_gemini_tool_declarations


def test_sympy_quadratic_verification():
    res = sample_function("y = x² - 4", x_min=-5, x_max=5, y_min=-6, y_max=8)
    root_xs = sorted(r["x"] for r in res.roots)
    assert root_xs == [-2.0, 2.0]
    assert len(res.extrema) == 1
    assert res.extrema[0]["x"] == 0.0 and res.extrema[0]["y"] == -4.0
    assert len(res.segments) == 1
    assert len(res.segments[0]) > 50


def test_sympy_asymptote_discontinuity_split():
    res = sample_function("1/x", x_min=-5, x_max=5, y_min=-5, y_max=5)
    assert len(res.segments) == 2


def test_sympy_rejects_unsafe_expression():
    with pytest.raises(ValueError):
        sample_function("__import__('os').system('echo hi')")


def test_neural_network_tool_chain_and_bindings():
    board = BoardSession(run_id="run_test_nn")
    obs, _, plan = execute_tool("set_plan", {"steps": ["Title", "Draw neurons", "Connect weights", "Equation"]}, board)
    assert obs["ok"] is True and plan and len(plan) == 4

    obs_t, ops_t, _ = execute_tool("add_text", {"id": "title_nn", "text": "Neural Networks", "kind": "title"}, board)
    assert obs_t["ok"] and ops_t[0]["op_type"] == "create_text"

    obs_n1, ops_n1, _ = execute_tool(
        "add_shape", {"id": "in_1", "shape": "ellipse", "label": "x₁", "x": 580, "y": 200, "width": 76, "height": 76}, board
    )
    obs_n2, ops_n2, _ = execute_tool(
        "add_shape", {"id": "h_1", "shape": "ellipse", "label": "h₁", "x": 790, "y": 200, "width": 76, "height": 76}, board
    )
    assert obs_n1["ok"] and obs_n2["ok"]

    obs_c, ops_c, _ = execute_tool(
        "connect_elements", {"id": "w11", "source_id": "in_1", "target_id": "h_1", "label": "w₁₁"}, board
    )
    assert obs_c["ok"]
    assert ops_c[0]["op_type"] == "connect_elements"
    assert ops_c[0]["payload"]["source_id"] == "el_in_1"
    assert ops_c[0]["payload"]["target_id"] == "el_h_1"

    # Reject unknown element ID cleanly
    bad_obs, bad_ops, _ = execute_tool(
        "connect_elements", {"id": "bad", "source_id": "missing_node", "target_id": "h_1"}, board
    )
    assert bad_obs["ok"] is False and bad_ops == []


def test_quadratic_plot_tool_output():
    board = BoardSession(run_id="run_test_quad")
    obs, ops, _ = execute_tool(
        "plot_graph",
        {
            "id": "graph_quad",
            "title": "y = x² - 4",
            "expression": "x**2 - 4",
            "x_min": -5,
            "x_max": 5,
            "y_min": -6,
            "y_max": 8,
            "mark_roots": True,
            "mark_extrema": True,
        },
        board,
    )
    assert obs["ok"] is True
    assert len(obs["verified_roots"]) == 2
    assert obs["verified_extrema"][0]["y"] == -4.0
    assert ops[0]["op_type"] == "create_graph"
    assert len(ops[0]["payload"]["markers"]) >= 3


def test_gemini_tool_declarations_have_no_refs_or_anyof():
    decls = get_gemini_tool_declarations()
    assert len(decls) == 9
    raw = str(decls)
    assert "$ref" not in raw
    assert "$defs" not in raw
    assert "anyOf" not in raw


@pytest.mark.asyncio
async def test_health_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r = await client.get("/api/health")
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "ok"
