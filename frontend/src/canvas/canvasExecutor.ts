import {
  createBindingId,
  createShapeId,
  Editor,
  TLShapeId,
  toRichText,
} from 'tldraw';
import { ACCENT_MAP, isRtlText } from './shapes/palette';
import type { CanvasOp } from '@/types/agent';

/**
 * Progressive Canvas Executor:
 * - Translates validated backend CanvasOps into natively editable tldraw shapes + bound arrows
 * - Supports expressive geo shapes (oval, cloud, diamond, hexagon, trapezoid, star, triangle, ellipse)
 * - Supports LTR (top-left) and Arabic/RTL (top-right) focus-on-first-text camera flow
 */
export class CanvasExecutor {
  private editor: Editor;
  private appliedOps = new Set<string>();
  private queue: CanvasOp[] = [];
  private processing = false;
  private cancelled = false;
  private skipMode = false;
  private userCameraOverride = false;
  private firstTextShapeId: TLShapeId | null = null;
  private onQueueStateChange?: (busy: boolean) => void;

  constructor(editor: Editor, onQueueStateChange?: (busy: boolean) => void) {
    this.editor = editor;
    this.onQueueStateChange = onQueueStateChange;
  }

  public setUserCameraOverride(overridden: boolean) {
    this.userCameraOverride = overridden;
  }

  public resetForNewRun() {
    this.cancelled = false;
    this.skipMode = false;
    this.userCameraOverride = false;
    this.firstTextShapeId = null;
    this.editor.markHistoryStoppingPoint('ai-run');
  }

  public skipAnimations() {
    this.skipMode = true;
  }

  public stop() {
    this.cancelled = true;
    this.queue = [];
    this.onQueueStateChange?.(false);
  }

  public enqueue(op: CanvasOp) {
    if (this.appliedOps.has(op.op_id)) return;
    this.appliedOps.add(op.op_id);
    this.queue.push(op);
    if (!this.processing) {
      void this.drain();
    }
  }

  /**
   * Focus the board on the first text element while keeping the whole board symmetrically framed:
   * - English / LTR -> anchors first text cleanly at TOP-LEFT corner, scaling zoom gently if diagram is wide
   * - Arabic / RTL  -> anchors first text cleanly at TOP-RIGHT corner, scaling zoom gently if diagram is wide
   */
  public focusFirstText(rightPanelOpen: boolean) {
    const shapes = this.editor.getCurrentPageShapes();
    if (!shapes.length) return;

    const target =
      (this.firstTextShapeId && this.editor.getShape(this.firstTextShapeId)) ||
      shapes.find((s) => s.type === 'text-card' || s.type === 'text') ||
      shapes[0];
    if (!target) return;

    const bounds = this.editor.getShapePageBounds(target.id);
    if (!bounds) return;

    let minX = Infinity;
    let maxX = -Infinity;
    for (const s of shapes) {
      const b = this.editor.getShapePageBounds(s.id);
      if (!b) continue;
      minX = Math.min(minX, b.minX);
      maxX = Math.max(maxX, b.maxX);
    }

    const props = target.props as Record<string, unknown>;
    const rawText = String(props.text || props.title || '');
    const rtl = isRtlText(rawText);

    const screenBounds = this.editor.getViewportScreenBounds();
    const topMargin = 118;
    const leftMargin = 88;
    const rightMargin = rightPanelOpen ? 396 : 56;
    const availW = Math.max(320, screenBounds.w - leftMargin - rightMargin);
    const totalW = Number.isFinite(minX) && maxX > minX ? maxX - minX : bounds.w;
    const zoom = Math.max(0.55, Math.min(1.0, (availW - 24) / Math.max(1, totalW)));

    if (rtl) {
      const desiredScreenRight = screenBounds.w - rightMargin;
      const anchorMaxX = Math.max(bounds.maxX, Number.isFinite(maxX) ? maxX : bounds.maxX);
      const camX = desiredScreenRight / zoom - anchorMaxX;
      const camY = topMargin / zoom - bounds.minY;
      this.editor.setCamera({ x: camX, y: camY, z: zoom }, { animation: { duration: 420 } });
    } else {
      const anchorMinX = Math.min(bounds.minX, Number.isFinite(minX) ? minX : bounds.minX);
      const camX = leftMargin / zoom - anchorMinX;
      const camY = topMargin / zoom - bounds.minY;
      this.editor.setCamera({ x: camX, y: camY, z: zoom }, { animation: { duration: 420 } });
    }
  }

  public focusElementIds(ids: string[]) {
    if (!ids.length) return;
    const shapeIds = ids
      .map((id) => createShapeId(id))
      .filter((sid) => Boolean(this.editor.getShape(sid)));
    if (!shapeIds.length) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const sid of shapeIds) {
      const b = this.editor.getShapePageBounds(sid);
      if (!b) continue;
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    if (!Number.isFinite(minX)) return;
    this.editor.zoomToBounds(
      { x: minX - 80, y: minY - 80, w: maxX - minX + 160, h: maxY - minY + 160 },
      { animation: { duration: 420 }, targetZoom: 0.95 }
    );
  }

  public fitAllWithPadding(rightPanelOpen = true) {
    const shapes = this.editor.getCurrentPageShapes();
    if (!shapes.length) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of shapes) {
      const b = this.editor.getShapePageBounds(s.id);
      if (!b) continue;
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    if (!Number.isFinite(minX)) return;
    const contentW = maxX - minX;
    const contentH = maxY - minY;
    const padRight = rightPanelOpen ? Math.max(300, contentW * 0.36) : 90;
    this.editor.zoomToBounds(
      {
        x: minX - 96,
        y: minY - 76,
        w: contentW + 96 + padRight,
        h: contentH + 170,
      },
      { animation: { duration: 460 }, targetZoom: 0.95 }
    );
  }

  public extractSummary(): Array<{ id: string; type: string; label: string; x: number; y: number; w: number; h: number }> {
    const shapes = this.editor.getCurrentPageShapes();
    return shapes.slice(0, 40).map((s) => {
      const rawId = s.id.replace(/^shape:/, '');
      const b = this.editor.getShapePageBounds(s.id);
      const props = s.props as Record<string, unknown>;
      const label = String(props.title || props.text || props.latex || '').slice(0, 50);
      return {
        id: rawId,
        type: s.type,
        label,
        x: Math.round(b?.x ?? s.x),
        y: Math.round(b?.y ?? s.y),
        w: Math.round(b?.w ?? 120),
        h: Math.round(b?.h ?? 60),
      };
    });
  }

  private async drain() {
    this.processing = true;
    this.onQueueStateChange?.(true);

    while (this.queue.length > 0 && !this.cancelled) {
      const op = this.queue.shift()!;
      try {
        await this.applyOp(op);
      } catch (err) {
        console.warn('[CanvasExecutor] failed to apply op:', op.op_type, err);
      }
      if (!this.skipMode && !this.cancelled) {
        const pace = op.op_type === 'connect_elements' ? 70 : op.op_type === 'create_shape' ? 90 : 140;
        await sleep(pace);
      }
    }

    this.processing = false;
    this.onQueueStateChange?.(false);
  }

  private async applyOp(op: CanvasOp) {
    const p = op.payload;

    if (op.op_type === 'clear_canvas') {
      const allIds = this.editor.getCurrentPageShapes().map((s) => s.id);
      if (allIds.length) {
        this.editor.deleteShapes(allIds);
      }
      this.firstTextShapeId = null;
      return;
    }

    if (op.op_type === 'create_text') {
      const sid = createShapeId(String(p.id));
      const fullText = String(p.text ?? '');
      const initialText = this.skipMode ? fullText : fullText.slice(0, Math.min(8, fullText.length));
      const isFirstText = !this.firstTextShapeId;
      if (isFirstText) this.firstTextShapeId = sid;

      this.upsertShape(sid, {
        id: sid,
        type: 'text-card',
        x: Number(p.x ?? 80),
        y: Number(p.y ?? 60),
        props: {
          w: Number(p.width ?? 380),
          h: Number(p.height ?? 90),
          text: initialText,
          title: String(p.title ?? ''),
          kind: String(p.kind ?? 'body'),
          color: String(p.color ?? 'indigo'),
          textColor: '#0F172A',
          bold: p.kind === 'title',
          italic: false,
          underline: false,
          fontSize: 'm',
          align: 'auto',
        },
      });

      if (isFirstText && !this.userCameraOverride) {
        this.focusFirstText(true);
      } else {
        this.maybeAutoFollow(sid, op.camera_focus);
      }

      if (!this.skipMode && fullText.length > initialText.length) {
        const steps = Math.min(20, Math.max(6, Math.ceil(fullText.length / 18)));
        const stepMs = Math.max(18, Math.min(32, Math.floor((op.animation?.duration_ms ?? 520) / steps)));
        for (let i = 1; i <= steps; i++) {
          if (this.cancelled || this.skipMode) break;
          const end = Math.ceil((fullText.length * i) / steps);
          this.editor.store.mergeRemoteChanges(() => {
            if (this.editor.getShape(sid)) {
              this.editor.updateShape({
                id: sid,
                type: 'text-card',
                props: { text: fullText.slice(0, end) },
              });
            }
          });
          await sleep(stepMs);
        }
        this.editor.store.mergeRemoteChanges(() => {
          if (this.editor.getShape(sid)) {
            this.editor.updateShape({
              id: sid,
              type: 'text-card',
              props: { text: fullText },
            });
          }
        });
      }
      return;
    }

    if (op.op_type === 'create_shape') {
      const sid = createShapeId(String(p.id));
      const color = ACCENT_MAP[String(p.color ?? 'blue')]?.tldrawColor ?? 'blue';
      const geoMap: Record<string, string> = {
        rectangle: 'rectangle',
        rounded: 'rectangle',
        ellipse: 'ellipse',
        oval: 'oval',
        diamond: 'diamond',
        cloud: 'cloud',
        hexagon: 'hexagon',
        triangle: 'triangle',
        trapezoid: 'trapezoid',
        star: 'star',
      };
      const geo = geoMap[String(p.shape ?? 'rounded')] ?? 'rectangle';
      const label = String(p.label ?? '');

      this.upsertShape(sid, {
        id: sid,
        type: 'geo',
        x: Number(p.x ?? 400),
        y: Number(p.y ?? 260),
        props: {
          geo,
          w: Number(p.width ?? 150),
          h: Number(p.height ?? 78),
          color,
          fill: String(p.fill ?? 'semi'),
          dash: 'draw',
          size: 'm',
          font: 'draw',
          align: 'middle',
          verticalAlign: 'middle',
          richText: toRichText(label),
        },
      });
      this.maybeAutoFollow(sid, op.camera_focus);
      return;
    }

    if (op.op_type === 'connect_elements') {
      const aid = createShapeId(String(p.id));
      const srcId = createShapeId(String(p.source_id));
      const tgtId = createShapeId(String(p.target_id));
      const srcBounds = this.editor.getShapePageBounds(srcId);
      const tgtBounds = this.editor.getShapePageBounds(tgtId);
      if (!srcBounds || !tgtBounds) return;

      const color = ACCENT_MAP[String(p.color ?? 'slate')]?.tldrawColor ?? 'black';
      const startPt = { x: srcBounds.midX, y: srcBounds.midY };
      const endPt = { x: tgtBounds.midX, y: tgtBounds.midY };

      this.upsertShape(aid, {
        id: aid,
        type: 'arrow',
        x: startPt.x,
        y: startPt.y,
        props: {
          color,
          dash: p.dashed ? 'dashed' : 'draw',
          size: 's',
          font: 'draw',
          arrowheadStart: 'none',
          arrowheadEnd: 'arrow',
          start: { x: 0, y: 0 },
          end: { x: endPt.x - startPt.x, y: endPt.y - startPt.y },
          text: String(p.label ?? ''),
        },
      });

      const bStart = createBindingId(`${String(p.id)}_start`);
      const bEnd = createBindingId(`${String(p.id)}_end`);
      this.editor.createBindings([
        {
          id: bStart,
          type: 'arrow',
          fromId: aid,
          toId: srcId,
          props: {
            terminal: 'start',
            normalizedAnchor: { x: 0.5, y: 0.5 },
            isExact: false,
            isPrecise: false,
          },
        },
        {
          id: bEnd,
          type: 'arrow',
          fromId: aid,
          toId: tgtId,
          props: {
            terminal: 'end',
            normalizedAnchor: { x: 0.5, y: 0.5 },
            isExact: false,
            isPrecise: false,
          },
        },
      ]);
      return;
    }

    if (op.op_type === 'create_equation') {
      const sid = createShapeId(String(p.id));
      this.upsertShape(sid, {
        id: sid,
        type: 'math-equation',
        x: Number(p.x ?? 80),
        y: Number(p.y ?? 260),
        props: {
          w: Number(p.width ?? 400),
          h: Number(p.height ?? 124),
          latex: String(p.latex ?? ''),
          title: String(p.title ?? 'Equation'),
          annotation: String(p.annotation ?? ''),
          color: String(p.color ?? 'violet'),
        },
      });
      this.maybeAutoFollow(sid, op.camera_focus);
      return;
    }

    if (op.op_type === 'create_graph') {
      const sid = createShapeId(String(p.id));
      this.upsertShape(sid, {
        id: sid,
        type: 'function-graph',
        x: Number(p.x ?? 540),
        y: Number(p.y ?? 160),
        props: {
          w: Number(p.width ?? 480),
          h: Number(p.height ?? 350),
          title: String(p.title ?? 'Graph'),
          xMin: Number(p.xMin ?? -6),
          xMax: Number(p.xMax ?? 6),
          yMin: Number(p.yMin ?? -6),
          yMax: Number(p.yMax ?? 6),
          xLabel: String(p.xLabel ?? 'x'),
          yLabel: String(p.yLabel ?? 'y'),
          curvesJson: JSON.stringify(p.curves ?? []),
          markersJson: JSON.stringify(p.markers ?? []),
          color: String(p.color ?? 'indigo'),
        },
      });
      this.maybeAutoFollow(sid, op.camera_focus);
      return;
    }

    if (op.op_type === 'create_annotation') {
      const sid = createShapeId(String(p.id));
      const color = ACCENT_MAP[String(p.color ?? 'amber')]?.tldrawColor ?? 'yellow';
      this.upsertShape(sid, {
        id: sid,
        type: 'note',
        x: Number(p.x ?? 520),
        y: Number(p.y ?? 420),
        props: {
          color,
          size: 's',
          font: 'draw',
          richText: toRichText(String(p.text ?? '')),
        },
      });
      this.maybeAutoFollow(sid, op.camera_focus);
    }
  }

  private upsertShape(sid: TLShapeId, shapePartial: Record<string, unknown>) {
    if (this.editor.getShape(sid)) {
      this.editor.updateShape(shapePartial as never);
    } else {
      this.editor.createShape(shapePartial as never);
    }
  }

  private maybeAutoFollow(sid: TLShapeId, focus?: boolean) {
    if (!focus || this.userCameraOverride) return;
    const b = this.editor.getShapePageBounds(sid);
    if (!b) return;
    const vp = this.editor.getViewportPageBounds();
    const margin = 80;
    const inside =
      b.minX >= vp.minX + margin &&
      b.maxX <= vp.maxX - 380 &&
      b.minY >= vp.minY + margin &&
      b.maxY <= vp.maxY - 120;
    if (!inside) {
      this.editor.centerOnPoint(
        { x: b.midX + 120, y: b.midY },
        { animation: { duration: 360 } }
      );
    }
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
