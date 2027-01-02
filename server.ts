import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import {
  buildRealPaperHtml,
  type PaperAnnotationItem,
  type PaperConstructionItem,
  type PaperHandwritingLine,
  type PaperSolutionBeat,
} from "./paperHtmlBuilder.ts";
import {
  buildDirectPdfPaperHtml,
  clampQuestionCropBox,
  computeDirectPdfOverflowPlan,
  normalizeHighlightBox,
  type DirectPdfBeat,
  type DirectPdfCustomStroke,
  type DirectPdfDiagramCue,
  type DirectPdfDottedLine,
  type DirectPdfMcqElimination,
  type DirectPdfNormalizedHighlight,
  type DirectPdfStepMeta,
  type DirectPdfWritableZone,
} from "./directPdfHtmlBuilder.ts";
import {
  buildExamBoardPromptGuidance,
  detectExamBoardFromText,
  normalizeExamBoardId,
  normalizeInkPaletteId,
  normalizePaperArchetypeId,
  normalizeWritingStyleId,
  type ExamBoardId,
  type InkPaletteId,
  type PaperArchetypeId,
  type WritingStyleId,
} from "./src/data/examBoards.ts";
import {
  buildViralPaperHtml,
  type ViralBeatPhase,
  type ViralDiagramEdge,
  type ViralDiagramNode,
  type ViralGraphicBrace,
  type ViralGraphicCurve,
  type ViralGraphicKind,
  type ViralGraphicPoint,
  type ViralGraphicShadedRegion,
  type ViralPencilTone,
  type ViralPlannerBeat,
  type ViralQuestionHighlight,
  type ViralSubjectGraphic,
  type ViralWorkingLine,
} from "./viralPaperHtmlBuilder.ts";
import {
  buildSpokenExaminerNoteLine,
  computeHumanTutorPausesSec,
  normalizeTutorSpeechForTts,
} from "./serverTutorSpeech.ts";

const VIRAL_PLANNER_SYSTEM_INSTRUCTION = `You are a warm, unhurried master classroom tutor creating "Taped-Paper & Color-Pencil" educational explainer videos across ALL subjects (Mathematics, Physics, Chemistry, Biology, Economics, Computer Science, History, Literature, Languages).

TEACHING METHOD — ALWAYS FOLLOW THESE 4 HUMAN-TUTOR PHASES IN ORDER:
1. "understand" (1-2 beats — READ QUESTION LINE BY LINE + HINTS, NO WRITING SOLUTIONS YET): Read the printed problem calmly line by line, point out given numbers, units, command words, and helpful exam hints ("notice it says constant speed", "convert kPa to Pa"). Provide 2-4 exact short substrings from the question text in question_highlights (underline or circle with blue/orange/purple pencil) and a clear 1-line hook_text revealing the core intuition.
2. "plan" (1-2 beats): Present a crisp 2-4 step Strategy Checklist ("plan_steps", each 4-9 words, clear action verbs). Reveal them via reveal_plan_steps (0-based indices).
3. "solve" (4-8 atomic beats — 1 CALCULATION STEP PER BEAT): Teach visually by building a native subject_graphic stroke-by-stroke while writing ONE detailed calculation step per beat underneath!
   - NEVER skip intermediate math steps! Show formula recall -> substitution with explicit SI unit conversions -> intermediate arithmetic (e.g. 17^2 = 289, 460 x 289 = 132940) -> final rounded answer to correct significant figures.
   - Match spoken_narration 1-to-1 with ONLY what is written or drawn in THAT beat so writing never races ahead of speech!
   - Pick the BEST subject_graphic.kind for the subject:
     * "coordinate_graph" (Math, Calculus, Algebra, Functions, Economics supply/demand): curves (smooth/dashed), shaded_regions (e.g. I1, I2), labeled points with project_x/project_y & tick labels, curly braces, optional highlight_rect. All coordinates are normalized 0..100 (x left->right, y bottom->top).
     * "geometric_figure" (Geometry, Trig, Vectors): vertices as nodes (shape "point" or "circle"), segments/arrows as edges, shaded polygons as shaded_regions.
     * "force_or_circuit_diagram" (Physics, Mechanics, Circuits, Optics): blocks/masses/charges/components as nodes, force vectors/rays/currents as arrow edges.
     * "process_flowchart" (Biology pathways, Chemistry mechanisms, CS algorithms/trees, Logic): structured nodes ("box", "pill", "circle", "diamond") connected by directed edges (x 8..92, y 12..88, well-spaced with zero overlap!).
     * "timeline_sequence" (History, Literature plot, Evolution, Project phases): chronological milestone nodes along y=48 connected by edges.
     * "comparison_bar" (Data, Statistics, Geography, Economics comparisons): comparison nodes/bars with clean numeric labels.
   - Reveal pieces incrementally using reveal_graphic_ids (use "axes" first for coordinate_graph, then IDs of curves/points/shaded_regions/braces/nodes/edges/highlight_rect).
   - Switch pencil_tone semantically: "blue" (given/curve 1/concept A), "orange" (substitution/area 1/force/action), "purple" (key insight/area 2/shortcut), "black" (axes/main working), "green" (final verified answer).
   - Tick off each plan step LIVE using check_plan_step (0-based index into plan_steps) on the beat that completes that step!
   - Keep working_lines super clean & readable (1-3 short lines per beat, Unicode math or simple \\frac{a}{b}, \\sqrt{x}, x^2, I_1). Mark the final verified answer line with is_answer_box: true, keep_on_takeaway: true, tone: "green", and set celebrate: true on that beat.
4. "takeaway" (1 beat): Set clear_scratch_before: true so intermediate scratch lines fade out while keeping the graphic + green answer box pinned. Give 2 concise, reusable takeaway_bullets the student can apply to future exams.

SPOKEN NARRATION RULES:
- Every beat MUST have a natural, enthusiastic teacher voiceover in spoken_narration (1-2 crisp sentences, plain words TTS reads smoothly, NO raw LaTeX backslashes or markdown).
- Return strictly valid JSON matching the schema.`;

const VALID_VIRAL_TONES = new Set<ViralPencilTone>(["black", "blue", "orange", "purple", "green"]);
const VALID_VIRAL_PHASES = new Set<ViralBeatPhase>(["understand", "plan", "solve", "takeaway"]);
const VALID_VIRAL_GRAPHIC_KINDS = new Set<ViralGraphicKind>([
  "coordinate_graph",
  "geometric_figure",
  "force_or_circuit_diagram",
  "process_flowchart",
  "timeline_sequence",
  "comparison_bar",
  "none",
]);

function clamp0100(n: unknown, fallback = 50): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(100, Math.round(v * 10) / 10));
}

function sanitizeTone(raw: unknown, fallback: ViralPencilTone = "black"): ViralPencilTone {
  return typeof raw === "string" && VALID_VIRAL_TONES.has(raw as ViralPencilTone)
    ? (raw as ViralPencilTone)
    : fallback;
}

function sanitizeViralSubjectGraphic(raw: unknown): ViralSubjectGraphic | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Record<string, unknown>;
  const kind: ViralGraphicKind =
    typeof g.kind === "string" && VALID_VIRAL_GRAPHIC_KINDS.has(g.kind as ViralGraphicKind)
      ? (g.kind as ViralGraphicKind)
      : "coordinate_graph";
  if (kind === "none") return null;

  const curves: ViralGraphicCurve[] = Array.isArray(g.curves)
    ? g.curves
        .map((c: unknown, idx: number): ViralGraphicCurve | null => {
          if (!c || typeof c !== "object") return null;
          const obj = c as Record<string, unknown>;
          const pts = Array.isArray(obj.points)
            ? obj.points
                .map((p: unknown): [number, number] | null =>
                  Array.isArray(p) && p.length >= 2 ? [clamp0100(p[0], 0), clamp0100(p[1], 0)] : null
                )
                .filter((p): p is [number, number] => p !== null)
            : [];
          if (pts.length < 2) return null;
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `curve_${idx + 1}`,
            points: pts.slice(0, 24),
            tone: sanitizeTone(obj.tone, "blue"),
            smooth: obj.smooth !== false,
            dashed: Boolean(obj.dashed),
            label: typeof obj.label === "string" && obj.label.trim() ? obj.label.trim().slice(0, 40) : undefined,
          };
        })
        .filter((x): x is ViralGraphicCurve => x !== null)
    : [];

  const shaded_regions: ViralGraphicShadedRegion[] = Array.isArray(g.shaded_regions)
    ? g.shaded_regions
        .map((r: unknown, idx: number): ViralGraphicShadedRegion | null => {
          if (!r || typeof r !== "object") return null;
          const obj = r as Record<string, unknown>;
          const poly = Array.isArray(obj.polygon)
            ? obj.polygon
                .map((p: unknown): [number, number] | null =>
                  Array.isArray(p) && p.length >= 2 ? [clamp0100(p[0], 0), clamp0100(p[1], 0)] : null
                )
                .filter((p): p is [number, number] => p !== null)
            : [];
          if (poly.length < 3) return null;
          const lp =
            Array.isArray(obj.label_pos) && obj.label_pos.length >= 2
              ? ([clamp0100(obj.label_pos[0], 50), clamp0100(obj.label_pos[1], 50)] as [number, number])
              : undefined;
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `region_${idx + 1}`,
            polygon: poly.slice(0, 24),
            tone: sanitizeTone(obj.tone, idx % 2 === 0 ? "orange" : "purple"),
            label: typeof obj.label === "string" && obj.label.trim() ? obj.label.trim().slice(0, 32) : undefined,
            label_pos: lp,
          };
        })
        .filter((x): x is ViralGraphicShadedRegion => x !== null)
    : [];

  const points: ViralGraphicPoint[] = Array.isArray(g.points)
    ? g.points
        .map((p: unknown, idx: number): ViralGraphicPoint | null => {
          if (!p || typeof p !== "object") return null;
          const obj = p as Record<string, unknown>;
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `pt_${idx + 1}`,
            x: clamp0100(obj.x, 50),
            y: clamp0100(obj.y, 50),
            label: typeof obj.label === "string" && obj.label.trim() ? obj.label.trim().slice(0, 36) : undefined,
            tone: sanitizeTone(obj.tone, "black"),
            project_x: Boolean(obj.project_x),
            project_y: Boolean(obj.project_y),
            x_tick_label:
              typeof obj.x_tick_label === "string" && obj.x_tick_label.trim()
                ? obj.x_tick_label.trim().slice(0, 20)
                : undefined,
            y_tick_label:
              typeof obj.y_tick_label === "string" && obj.y_tick_label.trim()
                ? obj.y_tick_label.trim().slice(0, 20)
                : undefined,
          };
        })
        .filter((x): x is ViralGraphicPoint => x !== null)
    : [];

  const braces: ViralGraphicBrace[] = Array.isArray(g.braces)
    ? g.braces
        .map((b: unknown, idx: number): ViralGraphicBrace | null => {
          if (!b || typeof b !== "object") return null;
          const obj = b as Record<string, unknown>;
          const side =
            obj.side === "left" || obj.side === "bottom" || obj.side === "right" || obj.side === "top"
              ? obj.side
              : "bottom";
          const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 28) : "";
          if (!label) return null;
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `brace_${idx + 1}`,
            side,
            from: clamp0100(obj.from, 0),
            to: clamp0100(obj.to, 100),
            label,
            tone: sanitizeTone(obj.tone, "green"),
          };
        })
        .filter((x): x is ViralGraphicBrace => x !== null)
    : [];

  const nodes: ViralDiagramNode[] = Array.isArray(g.nodes)
    ? g.nodes
        .map((n: unknown, idx: number): ViralDiagramNode | null => {
          if (!n || typeof n !== "object") return null;
          const obj = n as Record<string, unknown>;
          const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 44) : "";
          if (!label) return null;
          const shape =
            obj.shape === "box" ||
            obj.shape === "circle" ||
            obj.shape === "pill" ||
            obj.shape === "diamond" ||
            obj.shape === "point"
              ? obj.shape
              : "box";
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `node_${idx + 1}`,
            x: clamp0100(obj.x, 20 + (idx % 4) * 20),
            y: clamp0100(obj.y, 45),
            w: Number.isFinite(Number(obj.w)) ? Math.max(8, Math.min(44, Number(obj.w))) : undefined,
            h: Number.isFinite(Number(obj.h)) ? Math.max(8, Math.min(34, Number(obj.h))) : undefined,
            shape,
            label,
            sublabel:
              typeof obj.sublabel === "string" && obj.sublabel.trim()
                ? obj.sublabel.trim().slice(0, 36)
                : undefined,
            tone: sanitizeTone(obj.tone, "blue"),
          };
        })
        .filter((x): x is ViralDiagramNode => x !== null)
    : [];

  const edges: ViralDiagramEdge[] = Array.isArray(g.edges)
    ? g.edges
        .map((e: unknown, idx: number): ViralDiagramEdge | null => {
          if (!e || typeof e !== "object") return null;
          const obj = e as Record<string, unknown>;
          return {
            id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : `edge_${idx + 1}`,
            from_x: clamp0100(obj.from_x, 20),
            from_y: clamp0100(obj.from_y, 50),
            to_x: clamp0100(obj.to_x, 80),
            to_y: clamp0100(obj.to_y, 50),
            label: typeof obj.label === "string" && obj.label.trim() ? obj.label.trim().slice(0, 32) : undefined,
            tone: sanitizeTone(obj.tone, "orange"),
            dashed: Boolean(obj.dashed),
            arrow: obj.arrow !== false,
            curve_offset: Number.isFinite(Number(obj.curve_offset))
              ? Math.max(-40, Math.min(40, Number(obj.curve_offset)))
              : undefined,
          };
        })
        .filter((x): x is ViralDiagramEdge => x !== null)
    : [];

  let highlight_rect: ViralSubjectGraphic["highlight_rect"] = undefined;
  if (g.highlight_rect && typeof g.highlight_rect === "object") {
    const hr = g.highlight_rect as Record<string, unknown>;
    highlight_rect = {
      x1: clamp0100(hr.x1, 0),
      y1: clamp0100(hr.y1, 0),
      x2: clamp0100(hr.x2, 80),
      y2: clamp0100(hr.y2, 80),
      tone: sanitizeTone(hr.tone, "green"),
    };
  }

  return {
    kind,
    title: typeof g.title === "string" && g.title.trim() ? g.title.trim().slice(0, 80) : undefined,
    x_label: typeof g.x_label === "string" && g.x_label.trim() ? g.x_label.trim().slice(0, 24) : undefined,
    y_label: typeof g.y_label === "string" && g.y_label.trim() ? g.y_label.trim().slice(0, 24) : undefined,
    curves,
    shaded_regions,
    points,
    braces,
    nodes,
    edges,
    highlight_rect,
  };
}

function sanitizeViralPlannerBeats(rawBeats: unknown, planCount: number): ViralPlannerBeat[] {
  if (!Array.isArray(rawBeats)) return [];
  const cleaned: ViralPlannerBeat[] = [];
  for (let i = 0; i < rawBeats.length; i++) {
    const item = rawBeats[i];
    if (!item || typeof item !== "object") continue;
    const b = item as Record<string, unknown>;
    const spoken = typeof b.spoken_narration === "string" ? b.spoken_narration.trim() : "";
    if (!spoken) continue;
    const phase: ViralBeatPhase =
      typeof b.phase === "string" && VALID_VIRAL_PHASES.has(b.phase as ViralBeatPhase)
        ? (b.phase as ViralBeatPhase)
        : i === 0
          ? "understand"
          : i === 1
            ? "plan"
            : i === rawBeats.length - 1
              ? "takeaway"
              : "solve";

    const highlights: ViralQuestionHighlight[] | undefined = Array.isArray(b.question_highlights)
      ? b.question_highlights
          .map((h: unknown): ViralQuestionHighlight | null => {
            if (!h || typeof h !== "object") return null;
            const ho = h as Record<string, unknown>;
            const sub = typeof ho.substring === "string" ? ho.substring.trim().slice(0, 80) : "";
            if (!sub) return null;
            return {
              substring: sub,
              style: ho.style === "circle" ? "circle" : "underline",
              tone: sanitizeTone(ho.tone, "orange"),
            };
          })
          .filter((x): x is ViralQuestionHighlight => x !== null)
      : undefined;

    const revealPlan = Array.isArray(b.reveal_plan_steps)
      ? b.reveal_plan_steps
          .map((n: unknown) => Math.floor(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 0 && n < Math.max(1, planCount))
      : undefined;

    const checkIdx =
      b.check_plan_step !== undefined && b.check_plan_step !== null && Number.isFinite(Number(b.check_plan_step))
        ? Math.max(0, Math.min(Math.max(0, planCount - 1), Math.floor(Number(b.check_plan_step))))
        : undefined;

    const revealGraphics = Array.isArray(b.reveal_graphic_ids)
      ? b.reveal_graphic_ids
          .map((s: unknown) => (typeof s === "string" ? s.trim().slice(0, 48) : ""))
          .filter(Boolean)
      : undefined;

    const workingLines: ViralWorkingLine[] | undefined = Array.isArray(b.working_lines)
      ? b.working_lines
          .map((wl: unknown): ViralWorkingLine | null => {
            if (!wl || typeof wl !== "object") return null;
            const w = wl as Record<string, unknown>;
            const text = typeof w.text === "string" ? w.text.trim().slice(0, 220) : "";
            if (!text) return null;
            return {
              text,
              tone: sanitizeTone(w.tone, sanitizeTone(b.pencil_tone, "black")),
              circle_prefix: Boolean(w.circle_prefix),
              is_answer_box: Boolean(w.is_answer_box),
              keep_on_takeaway: Boolean(w.keep_on_takeaway || w.is_answer_box),
            };
          })
          .filter((x): x is ViralWorkingLine => x !== null)
      : undefined;

    const takeaways = Array.isArray(b.takeaway_bullets)
      ? b.takeaway_bullets
          .map((s: unknown) => (typeof s === "string" ? s.trim().slice(0, 140) : ""))
          .filter(Boolean)
          .slice(0, 3)
      : undefined;

    cleaned.push({
      id: typeof b.id === "string" && b.id.trim() ? b.id.trim().slice(0, 32) : `beat_${i + 1}`,
      phase,
      spoken_narration: spoken,
      pencil_tone: sanitizeTone(b.pencil_tone, phase === "takeaway" ? "green" : "blue"),
      hook_text: typeof b.hook_text === "string" && b.hook_text.trim() ? b.hook_text.trim().slice(0, 140) : undefined,
      question_highlights: highlights && highlights.length > 0 ? highlights : undefined,
      reveal_plan_steps: revealPlan && revealPlan.length > 0 ? revealPlan : undefined,
      check_plan_step: checkIdx,
      reveal_graphic_ids: revealGraphics && revealGraphics.length > 0 ? revealGraphics : undefined,
      working_lines: workingLines && workingLines.length > 0 ? workingLines : undefined,
      clear_scratch_before: Boolean(b.clear_scratch_before),
      takeaway_bullets: takeaways && takeaways.length > 0 ? takeaways : undefined,
      celebrate: Boolean(b.celebrate),
    });
  }
  return cleaned;
}

const VIRAL_PLANNER_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short punchy lesson/question title (3-8 words)." },
    question_display_text: {
      type: "string",
      description: "Clean, well-formatted version of the question or problem statement shown on the taped paper card.",
    },
    visual_plan: { type: "string", description: "1-sentence summary of the visual graphic & teaching plan." },
    answer_summary: { type: "string", description: "Concise final answer or core conclusion." },
    plan_steps: {
      type: "array",
      items: { type: "string" },
      description: "2 to 4 crisp strategy checklist steps (4-9 words each).",
    },
    subject_graphic: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: [
            "coordinate_graph",
            "geometric_figure",
            "force_or_circuit_diagram",
            "process_flowchart",
            "timeline_sequence",
            "comparison_bar",
            "none",
          ],
        },
        title: { type: "string" },
        x_label: { type: "string" },
        y_label: { type: "string" },
        curves: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              points: { type: "array", items: { type: "array", items: { type: "number" } } },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
              smooth: { type: "boolean" },
              dashed: { type: "boolean" },
              label: { type: "string" },
            },
            required: ["id", "points", "tone"],
          },
        },
        shaded_regions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              polygon: { type: "array", items: { type: "array", items: { type: "number" } } },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
              label: { type: "string" },
              label_pos: { type: "array", items: { type: "number" } },
            },
            required: ["id", "polygon", "tone"],
          },
        },
        points: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              x: { type: "number" },
              y: { type: "number" },
              label: { type: "string" },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
              project_x: { type: "boolean" },
              project_y: { type: "boolean" },
              x_tick_label: { type: "string" },
              y_tick_label: { type: "string" },
            },
            required: ["id", "x", "y", "tone"],
          },
        },
        braces: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              side: { type: "string", enum: ["left", "bottom", "right", "top"] },
              from: { type: "number" },
              to: { type: "number" },
              label: { type: "string" },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
            },
            required: ["id", "side", "from", "to", "label", "tone"],
          },
        },
        nodes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              x: { type: "number" },
              y: { type: "number" },
              w: { type: "number" },
              h: { type: "number" },
              shape: { type: "string", enum: ["box", "circle", "pill", "diamond", "point"] },
              label: { type: "string" },
              sublabel: { type: "string" },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
            },
            required: ["id", "x", "y", "label", "tone"],
          },
        },
        edges: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              from_x: { type: "number" },
              from_y: { type: "number" },
              to_x: { type: "number" },
              to_y: { type: "number" },
              label: { type: "string" },
              tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
              dashed: { type: "boolean" },
              arrow: { type: "boolean" },
              curve_offset: { type: "number" },
            },
            required: ["id", "from_x", "from_y", "to_x", "to_y", "tone"],
          },
        },
        highlight_rect: {
          type: "object",
          properties: {
            x1: { type: "number" },
            y1: { type: "number" },
            x2: { type: "number" },
            y2: { type: "number" },
            tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
          },
          required: ["x1", "y1", "x2", "y2", "tone"],
        },
      },
      required: ["kind"],
    },
    beats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          phase: { type: "string", enum: ["understand", "plan", "solve", "takeaway"] },
          spoken_narration: { type: "string" },
          pencil_tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
          hook_text: { type: "string" },
          question_highlights: {
            type: "array",
            items: {
              type: "object",
              properties: {
                substring: { type: "string" },
                style: { type: "string", enum: ["underline", "circle"] },
                tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
              },
              required: ["substring", "style", "tone"],
            },
          },
          reveal_plan_steps: { type: "array", items: { type: "number" } },
          check_plan_step: { type: "number" },
          reveal_graphic_ids: { type: "array", items: { type: "string" } },
          working_lines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                tone: { type: "string", enum: ["black", "blue", "orange", "purple", "green"] },
                circle_prefix: { type: "boolean" },
                is_answer_box: { type: "boolean" },
                keep_on_takeaway: { type: "boolean" },
              },
              required: ["text"],
            },
          },
          clear_scratch_before: { type: "boolean" },
          takeaway_bullets: { type: "array", items: { type: "string" } },
          celebrate: { type: "boolean" },
        },
        required: ["id", "phase", "spoken_narration", "pencil_tone"],
      },
    },
  },
  required: ["title", "question_display_text", "plan_steps", "subject_graphic", "beats"],
};

async function generateViralPlannerScene(
  ai: GoogleGenAI,
  opts: {
    paperTitle: string;
    questionHeader: string;
    questionText: string;
    diagramDescription?: string;
    subject: string;
    aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
    narrationLanguage: string;
    personaGuidance: string;
    isRtl: boolean;
    targetBeatsHint?: string;
    modelChain: string[];
    croppedImageDataUrl?: string;
    croppedImageMime?: string;
    croppedImageBase64?: string;
    pageImageMime?: string;
    pageImageBase64?: string;
    examBoardGuidance?: string;
    examBoardBadge?: string;
    writingStyle?: WritingStyleId;
    inkPalette?: InkPaletteId;
    showMarkBadges?: boolean;
  }
) {
  const inputBlocks: Array<
    | { type: "image"; mime_type: string; data: string }
    | { type: "text"; text: string }
  > = [];

  if (opts.croppedImageBase64 && opts.croppedImageMime) {
    inputBlocks.push({
      type: "image",
      mime_type: opts.croppedImageMime,
      data: opts.croppedImageBase64,
    });
  } else if (opts.pageImageBase64 && opts.pageImageMime) {
    inputBlocks.push({
      type: "image",
      mime_type: opts.pageImageMime,
      data: opts.pageImageBase64,
    });
  }

  const promptText = [
    `Create a Viral Taped-Paper & Color-Pencil 4-Phase Planner Teaching video for this problem/topic.`,
    ``,
    `Paper / Lesson Title: ${opts.paperTitle}`,
    `Header: ${opts.questionHeader}`,
    `Subject: ${opts.subject}`,
    `Problem / Topic Text: ${opts.questionText.slice(0, 2600)}`,
    opts.diagramDescription ? `Original Diagram Notes: ${opts.diagramDescription}` : "",
    `Aspect Ratio: ${opts.aspectRatio} (graph paper canvas adapts automatically)`,
    `Narration Language: ${opts.narrationLanguage} (write ALL spoken_narration naturally in ${opts.narrationLanguage})`,
    opts.personaGuidance,
    opts.examBoardGuidance || "",
    `Target Pacing: ${opts.targetBeatsHint || "6 to 9 crisp beats covering understand -> plan -> solve (with live graphic drawing + plan tick-offs) -> takeaway."}`,
    `Remember: ALWAYS include a meaningful, visually accurate subject_graphic suited to "${opts.subject}" and check off every plan step during the solve phase!`,
  ]
    .filter(Boolean)
    .join("\n");

  inputBlocks.push({ type: "text", text: promptText });

  const { interaction, modelUsed } = await runPaperInteractionWithFallback(
    ai,
    opts.modelChain,
    (model) => ({
      model,
      system_instruction: VIRAL_PLANNER_SYSTEM_INSTRUCTION,
      input: inputBlocks.length === 1 ? promptText : inputBlocks,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: VIRAL_PLANNER_RESPONSE_SCHEMA,
      },
    })
  );

  const parsed = parseJsonPayload<{
    title?: unknown;
    question_display_text?: unknown;
    visual_plan?: unknown;
    answer_summary?: unknown;
    plan_steps?: unknown;
    subject_graphic?: unknown;
    beats?: unknown;
  }>(interaction.output_text);

  const planSteps = Array.isArray(parsed.plan_steps)
    ? parsed.plan_steps
        .map((s: unknown) => (typeof s === "string" ? s.trim().slice(0, 96) : ""))
        .filter(Boolean)
        .slice(0, 5)
    : [];
  const safePlanSteps =
    planSteps.length > 0
      ? planSteps
      : ["Identify what is given and asked", "Sketch the key visual relationship", "Compute and verify final answer"];

  const subjectGraphic = sanitizeViralSubjectGraphic(parsed.subject_graphic);
  const cleanBeats = sanitizeViralPlannerBeats(parsed.beats, safePlanSteps.length);

  if (cleanBeats.length === 0) {
    throw new Error("Gemini returned an empty viral planner storyboard. Please try generating again.");
  }

  const displayQuestion =
    typeof parsed.question_display_text === "string" && parsed.question_display_text.trim()
      ? parsed.question_display_text.trim().slice(0, 1200)
      : opts.questionText.slice(0, 1200);

  const compiledHtml = buildViralPaperHtml({
    paperTitle: opts.paperTitle,
    questionHeader: opts.questionHeader,
    questionText: displayQuestion,
    croppedQuestionImageDataUrl: opts.croppedImageDataUrl,
    subject: opts.subject,
    aspectRatio: opts.aspectRatio,
    isRtl: opts.isRtl,
    writingStyle: opts.writingStyle,
    inkPalette: opts.inkPalette,
    examBoardBadge: opts.examBoardBadge,
    showMarkBadges: opts.showMarkBadges,
    planSteps: safePlanSteps,
    subjectGraphic,
    beats: cleanBeats,
  });

  const narrationBeats = cleanBeats.map((b) =>
    normalizeTutorSpeechForTts(b.spoken_narration, opts.narrationLanguage)
  );
  const joinedNarration = narrationBeats.join(" ");
  const title =
    typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim().slice(0, 110)
      : opts.questionHeader;

  return {
    title,
    role: "derivation" as const,
    engine: "motion_html" as const,
    scene_type: "2d" as const,
    visual_engine: "manim_2d" as const,
    visual_plan:
      typeof parsed.visual_plan === "string" && parsed.visual_plan.trim()
        ? parsed.visual_plan.trim()
        : `Viral Taped-Paper 4-phase planner walkthrough (${safePlanSteps.length} strategy steps + live color-pencil ${subjectGraphic?.kind || "visual"}).`,
    answer_summary:
      typeof parsed.answer_summary === "string" ? parsed.answer_summary.trim() : "",
    narration: joinedNarration,
    narration_beats: narrationBeats,
    manim_code: compiledHtml,
    model_used: modelUsed,
    plan_data: {
      engine: "viral_paper" as const,
      question_display_text: displayQuestion,
      plan_steps: safePlanSteps,
      subject_graphic: subjectGraphic,
      beats: cleanBeats,
    },
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = "gemini-3.5-flash-lite";
const ECONOMY_PAPER_MODEL_ID = "gemini-2.5-flash-lite";
const BALANCED_PAPER_MODEL_ID = "gemini-3.1-flash-lite";
const TTS_MODEL_ID = "gemini-3.8-flash-lite-tts";
const TTS_VOICE_DESIGN_MODEL_ID = "gemini-3.8-flash-tts";

type PaperAiModelTier = "smart_auto" | "economy" | "balanced" | "high_accuracy";

function normalizePaperModelTier(raw: unknown): PaperAiModelTier {
  if (raw === "economy" || raw === "balanced" || raw === "high_accuracy" || raw === "smart_auto") {
    return raw;
  }
  return "smart_auto";
}

function resolvePaperModelChain(params: {
  tier: PaperAiModelTier;
  task: "parse_chunk" | "solve_question";
  difficulty?: "easy" | "medium" | "hard";
  hasDiagram?: boolean;
}): string[] {
  const { tier, task, difficulty, hasDiagram } = params;
  if (tier === "high_accuracy") {
    return [MODEL_ID];
  }
  if (tier === "economy") {
    return [ECONOMY_PAPER_MODEL_ID, MODEL_ID];
  }
  if (tier === "balanced") {
    return [BALANCED_PAPER_MODEL_ID, MODEL_ID];
  }
  // smart_auto: automatically pick cheapest model that fits the exact step & question complexity
  if (task === "parse_chunk") {
    return [ECONOMY_PAPER_MODEL_ID, MODEL_ID];
  }
  if (difficulty === "hard" || hasDiagram) {
    return [MODEL_ID];
  }
  if (difficulty === "easy") {
    return [ECONOMY_PAPER_MODEL_ID, MODEL_ID];
  }
  return [BALANCED_PAPER_MODEL_ID, MODEL_ID];
}

async function runPaperInteractionWithFallback(
  ai: GoogleGenAI,
  modelChain: string[],
  buildParams: (model: string) => Record<string, unknown>
) {
  let lastErr: unknown;
  for (let i = 0; i < modelChain.length; i++) {
    const model = modelChain[i];
    try {
      const params = { ...buildParams(model), stream: false as const };
      const interaction = await runWithRetry(() =>
        ai.interactions.create(
          params as unknown as Parameters<GoogleGenAI["interactions"]["create"]>[0] & {
            stream?: false;
          }
        )
      );
      return {
        interaction: interaction as { output_text?: string },
        modelUsed: model,
      };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isModelUnavailable =
        msg.includes("not found") ||
        msg.includes("not supported") ||
        msg.includes("invalid model") ||
        msg.includes("404") ||
        msg.includes("unsupported");
      if (i < modelChain.length - 1 && isModelUnavailable) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

type ServerSpeakerPersonaId =
  | "standard"
  | "ksa_muslim_male"
  | "ksa_muslim_female"
  | "native_accent_auto"
  | "urdu_pak_english"
  | "british_muslim"
  | "egyptian_english"
  | "custom";

function normalizeSpeakerPersona(raw: unknown): ServerSpeakerPersonaId {
  switch (raw) {
    case "ksa_muslim_male":
    case "ksa_muslim_female":
    case "native_accent_auto":
    case "urdu_pak_english":
    case "british_muslim":
    case "egyptian_english":
    case "custom":
      return raw;
    default:
      return "standard";
  }
}

function buildSpeakerPersonaStyle(
  persona: ServerSpeakerPersonaId,
  customPersona: string,
  narrationLanguage: string,
  rateRaw: string
): string {
  const lang = narrationLanguage && narrationLanguage.trim() ? narrationLanguage.trim() : "English";
  let paceClause = "Speak at a natural, clear, well-paced teaching rhythm.";
  if (rateRaw.startsWith("-")) {
    paceClause = "Speak slowly, patiently, and very clearly with gentle breathing pauses.";
  } else if (rateRaw.startsWith("+") && rateRaw !== "+0%") {
    paceClause = "Speak with crisp, energetic, slightly brisk pacing while staying crystal clear.";
  }

  switch (persona) {
    case "ksa_muslim_male":
      return `Warm, articulate, educated Saudi Arabian (KSA) Muslim male teacher speaking smooth, fluent ${lang} with a refined natural Gulf/Saudi cadence. Whenever any Arabic letter, Arabic script word, Quranic/Islamic expression, or Arabic name appears, pronounce it seamlessly with genuine native Saudi Arabic Makharij (distinct pharyngeal ح and ع, uvular ق and خ, emphatic ص ض ط ظ, and natural Madd/Shaddah) in one single consistent human voice without abrupt tone shifts. ${paceClause}`;
    case "ksa_muslim_female":
      return `Warm, gentle, educated Saudi Arabian (KSA) Muslim female teacher speaking smooth, fluent ${lang} with a refined natural Gulf/Saudi cadence. Whenever any Arabic letter, Arabic script word, Quranic/Islamic expression, or Arabic name appears, pronounce it seamlessly with genuine native Saudi Arabic Makharij (distinct pharyngeal ح and ع, uvular ق and خ, emphatic ص ض ط ظ, and natural Madd/Shaddah) in one single consistent human voice without abrupt tone shifts. ${paceClause}`;
    case "native_accent_auto":
      return `Authentic native ${lang} teacher speaking smooth, natural, idiomatic ${lang} with genuine local pronunciation and warmth. Pronounce every native alphabet letter, diacritic, technical term, and embedded cultural or foreign word authentically as a fluent native educator. ${paceClause}`;
    case "urdu_pak_english":
      return `Warm, articulate Pakistani Muslim educator speaking smooth, clear ${lang} with a refined educated South Asian cadence and authentic native pronunciation for Urdu and Arabic letters, Makharij, and Islamic terms. ${paceClause}`;
    case "british_muslim":
      return `Refined, warm British Muslim academic tutor speaking clear UK ${lang} who pronounces every Arabic letter, Quranic/Islamic phrase, and Arabic name seamlessly with authentic native Arabic Makharij in one consistent voice. ${paceClause}`;
    case "egyptian_english":
      return `Warm, engaging Egyptian bilingual scholar speaking smooth, fluent ${lang} with authentic native Arabic articulation for every Arabic letter, word, and expression. ${paceClause}`;
    case "custom": {
      const cleanedCustom = customPersona.trim().slice(0, 260);
      return cleanedCustom
        ? `${cleanedCustom}. Maintain one consistent, smooth human teacher voice in ${lang}, pronouncing any embedded native letters, diacritics, or foreign terms authentically. ${paceClause}`
        : `Clear, warm, natural native ${lang} educational tutor. ${paceClause}`;
    }
    default:
      return rateRaw.startsWith("-")
        ? "slow, patient, clearly articulated educational tutor with gentle pauses"
        : rateRaw.startsWith("+") && rateRaw !== "+0%"
          ? "energetic, crisp, slightly brisk educational tutor"
          : "clear, warm, well-paced educational tutor";
  }
}

function buildSpeakerPersonaScriptGuidance(
  persona: ServerSpeakerPersonaId,
  customPersona: string,
  narrationLanguage: string
): string {
  const lang = narrationLanguage && narrationLanguage.trim() ? narrationLanguage.trim() : "English";
  if (
    persona === "ksa_muslim_male" ||
    persona === "ksa_muslim_female" ||
    persona === "british_muslim" ||
    persona === "urdu_pak_english" ||
    persona === "egyptian_english"
  ) {
    const label =
      persona === "ksa_muslim_male" || persona === "ksa_muslim_female"
        ? "educated Saudi Arabian (KSA) Muslim teacher"
        : persona === "urdu_pak_english"
          ? "Pakistani / Urdu-English Muslim teacher"
          : persona === "british_muslim"
            ? "British Muslim academic tutor"
            : "Egyptian bilingual scholar";
    return `SPEAKER PERSONA (${label}): Write smooth, natural, warm spoken narration in ${lang}. CRITICAL FOR NATIVE PRONUNCIATION: Whenever any Arabic alphabet letter, Arabic word, Quranic/Islamic phrase, or Arabic name appears in the spoken narration, write it in authentic voweled Arabic script with full Tashkeel (حركات) right inside the sentence (for example: حَاء, عَيْن, خَاء, قَاف, السَّلَامُ عَلَيْكُمْ, بِسْمِ اللَّهِ) rather than rough English phonetic spellings, so the native speaker voice pronounces every Arabic letter with genuine Makharij seamlessly!`;
  }
  if (persona === "native_accent_auto") {
    return `SPEAKER PERSONA (Native Local Teacher for ${lang}): Write idiomatic, smooth, authentic native ${lang} speech. Preserve exact native scripts, diacritics, and vowel marks (Arabic Tashkeel, Urdu script, Devanagari, French/Spanish/German/Turkish accents, CJK/Kana) for all native letters and key terms so the voice pronounces them natively without anglicization.`;
  }
  if (persona === "custom" && customPersona.trim()) {
    return `SPEAKER PERSONA (${customPersona.trim().slice(0, 220)}): Match this speaker's natural phrasing and cultural warmth in ${lang}. Preserve exact native scripts and diacritics (such as Arabic Tashkeel or local accents) whenever native letters or terms are spoken so pronunciation sounds authentic and smooth.`;
  }
  return "";
}

function extractWavPcmInfo(wavBuf: Buffer): {
  pcm: Buffer;
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
} {
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  if (
    wavBuf.length >= 44 &&
    wavBuf.toString("ascii", 0, 4) === "RIFF" &&
    wavBuf.toString("ascii", 8, 12) === "WAVE"
  ) {
    let offset = 12;
    while (offset + 8 <= wavBuf.length) {
      const chunkId = wavBuf.toString("ascii", offset, offset + 4);
      const chunkSize = wavBuf.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      if (chunkId === "fmt " && chunkSize >= 16 && dataStart + 16 <= wavBuf.length) {
        numChannels = wavBuf.readUInt16LE(dataStart + 2) || 1;
        sampleRate = wavBuf.readUInt32LE(dataStart + 4) || 24000;
        bitsPerSample = wavBuf.readUInt16LE(dataStart + 14) || 16;
      } else if (chunkId === "data") {
        const safeEnd = Math.min(wavBuf.length, dataStart + chunkSize);
        return {
          pcm: wavBuf.subarray(dataStart, safeEnd),
          sampleRate,
          numChannels,
          bitsPerSample,
        };
      }
      offset = dataStart + chunkSize + (chunkSize % 2);
    }
    return { pcm: wavBuf.subarray(44), sampleRate, numChannels, bitsPerSample };
  }
  return { pcm: wavBuf, sampleRate, numChannels, bitsPerSample };
}

function concatWavBuffersWithPauses(
  wavBuffers: Buffer[],
  pauseSecPerBeat: number[]
): { wavBuffer: Buffer; beatDurationsMs: number[] } {
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  const pcmParts: Buffer[] = [];
  const beatDurationsMs: number[] = [];

  for (let i = 0; i < wavBuffers.length; i++) {
    const info = extractWavPcmInfo(wavBuffers[i]);
    if (i === 0) {
      sampleRate = info.sampleRate;
      numChannels = info.numChannels;
      bitsPerSample = info.bitsPerSample;
    }
    const bytesPerSample = Math.max(1, (bitsPerSample / 8) * numChannels);
    const bytesPerSec = sampleRate * bytesPerSample;
    const pauseSec = Math.max(0.05, pauseSecPerBeat[i] ?? 0.38);
    const silenceSamples = Math.round(sampleRate * pauseSec);
    const silenceBuf = Buffer.alloc(silenceSamples * bytesPerSample, 0);

    pcmParts.push(info.pcm, silenceBuf);
    const totalSec = (info.pcm.length + silenceBuf.length) / bytesPerSec;
    beatDurationsMs.push(Math.max(900, Math.round(totalSec * 1000)));
  }

  const combinedPcm = Buffer.concat(pcmParts);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + combinedPcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(combinedPcm.length, 40);

  return { wavBuffer: Buffer.concat([header, combinedPcm]), beatDurationsMs };
}

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioAiKey = "";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function getGeminiAudioClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAiKey = apiKey;
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAudioAi;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : 500;

  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("GEMINI_API_KEY is not configured") ||
    statusCode === 401 ||
    statusCode === 403
  ) {
    return {
      status: 403,
      message:
        "Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.",
    };
  }

  if (raw.includes("RESOURCE_EXHAUSTED") || statusCode === 429) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota exceeded. Please wait a moment and try again, or check your key in Settings > Secrets.",
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: raw || "An unexpected error occurred while contacting Gemini.",
  };
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET") ||
        msg.includes("fetch failed");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 800 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function parseJsonPayload<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? "").trim();
  if (!cleaned) {
    throw new Error("Gemini returned an empty response.");
  }
  // Strip accidental markdown code fences if ever returned
  const fencedMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : cleaned;
  return JSON.parse(candidate) as T;
}

const MOTION_HTML_RULES = `RULES FOR "motion_html" ENGINE (HTML5 / CSS3 / JS Motion Graphics):
1. Output ONE complete, self-contained HTML5 document starting with \`<!DOCTYPE html>\` and ending with \`</html>\` inside the \`manim_code\` field.
2. ZERO external dependencies: NEVER load external CDNs, Google Fonts, external scripts, or remote image URLs (works 100% offline in both sandboxed browser preview and headless Chromium). Use clean local/system fonts: \`'Noto Sans', 'Amiri', 'Segoe UI', system-ui, -apple-system, sans-serif\` and inline \`<svg>\` icons if helpful.
3. Full-viewport responsive canvas: set \`html, body { width: 100vw; height: 100vh; margin: 0; padding: 0; overflow: hidden; }\` with crisp layout proportioned for the requested Aspect Ratio:
   - "16:9": wide horizontal broadcast layout (use \`vmin\`/\`vw\`/\`vh\` or \`clamp(...)\` typography so it scales smoothly from preview box to 1280x720).
   - "9:16": vertical Shorts/Reels card stack with generous vertical spacing and large bold mobile-readable text.
   - "1:1": balanced centered square layout.
4. Broadcast-grade Motion Graphics Aesthetics:
   - Rich dark editorial or clean studio palette (e.g. deep slate \`#0B0F17\` / \`#0F172A\` with vivid accents \`#FF6B00\`, \`#38BDF8\`, \`#34D399\`, \`#FACC15\`, subtle radial glow gradients, crisp card borders, clean visual hierarchy).
   - Ideal for: Intros/Hooks, Vocabulary Flashcards (term + pronunciation + meaning + example), History Timelines, SaaS/Promo Feature Cards, Code Walkthrough Cards, Key Takeaway Recaps, and Kinetic Captions.
5. Synchronized Timing:
   - Embed smooth CSS \`@keyframes\` AND lightweight vanilla JS (\`setTimeout\` / staged class toggles) that pace the animated beats across the full estimated duration of the narration (e.g., ~2.5 words/sec -> distribute reveals from \`0s\` to \`duration\`).
   - Keep animations smooth, legible, and non-overlapping (fade/slide out old beat or highlight active card clearly).
6. RTL & Unicode Support (CRITICAL):
   - When the selected voice/narration language is Arabic or Urdu (or RTL is requested), ALWAYS set \`<html lang="ar" dir="rtl">\` (or \`lang="ur" dir="rtl"\`), use \`font-family: 'Noto Sans', 'Amiri', system-ui, sans-serif\`, and align cards/timelines naturally right-to-left.`;

const GENERATE_SYSTEM_INSTRUCTION = `You are an expert educational video scriptwriter and Hybrid Video Engine director combining Manim Community Edition (Manim CE v0.18+) Python animations AND self-contained HTML5/CSS3/JS Motion Graphics.

Your task is to generate synchronized outputs as strictly valid JSON: "engine" ("manim" or "motion_html"), "narration", and "manim_code" (containing Python code if engine is "manim", or a complete <!DOCTYPE html> document if engine is "motion_html").

RULES FOR "narration":
1. Write plain, engaging, natural spoken voiceover suitable for neural TTS in the requested Narration Language (default English).
2. NEVER include markdown formatting (no *, **, #, backticks, or bullet lists), stage directions (no [pause], (visual: ...), [music]), timestamps, or speaker labels (no "Narrator:").
3. Spell out math expressions, symbols, and abbreviations naturally as spoken words in the narration language.
4. PRONUNCIATION CLARITY: Whenever writing Arabic narration (or Arabic vocabulary words), include accurate full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة، تَنْوِين) so TTS pronounces every word accurately without guessing vowels. For Urdu/Hindi, use natural punctuation (commas, full stops) for clear teacher phrasing.
5. Match the requested target duration accurately assuming ~2.5 words per second:
   - Short (15-25s): roughly 40 to 60 words.
   - Medium (30-45s): roughly 75 to 110 words.
   - Long (45-60s): roughly 120 to 160 words.

RULES FOR "manim" ENGINE (when engine == "manim"):
1. Output complete, directly runnable Manim Community Edition Python code in "manim_code".
2. Begin with \`from manim import *\` (and \`import numpy as np\` if needed).
3. Define exactly ONE Scene class named \`GeneratedScene(Scene)\` implementing \`def construct(self):\`.
4. STRONGLY prefer \`Text(...)\` (with readable font_size like 28-44 and clean colors) and Manim geometric primitives (\`Polygon\`, \`RightAngle\`, \`Circle\`, \`Square\`, \`Rectangle\`, \`RoundedRectangle\`, \`Line\`, \`DashedLine\`, \`Arrow\`, \`Dot\`, \`Axes\`, \`NumberLine\`, \`VGroup\`, \`Brace\`, \`SurroundingRectangle\`, \`BarChart\`, \`Arc\`) instead of \`MathTex()\` or \`Tex()\` so rendering is fast and never fails due to LaTeX compilation issues. Use clean Unicode symbols inside \`Text()\` when helpful (e.g. "a² + b² = c²", "π", "→", "×", "÷", "√", "≤", "≥").
5. For non-Latin scripts (Arabic, Urdu, Hindi, Chinese, Japanese) inside \`Text(...)\`, pass \`font="Noto Sans"\` and keep lines concise.
6. Use reliable Manim CE animations (\`Write\`, \`Create\`, \`FadeIn\`, \`FadeOut\`, \`Transform\`, \`ReplacementTransform\`, \`GrowFromCenter\`, \`Indicate\`, \`Circumscribe\`, \`LaggedStart\`, \`self.play(obj.animate.shift(...))\`).
7. Respect Aspect Ratio frame bounds (16:9 ~14.2x8.0, 9:16 width <= 5.5, 1:1 ~8.0x8.0) and explicitly \`FadeOut\` previous groups before transitioning.
8. Include deliberate \`run_time=...\` values and \`self.wait(...)\` pauses matching the narration duration.
9. Never use deprecated ManimGL methods (\`ShowCreation\`, \`TextMobject\`, \`TexMobject\`, \`GraphScene\`).

${MOTION_HTML_RULES}`;

const GENERATE_LESSON_SYSTEM_INSTRUCTION = `You are a world-class educator (like an inspiring human tutor at a smart studio) and a senior Hybrid Video Engine architect combining Manim Community Edition (Manim CE v0.18+) 2D/3D animations AND modern HTML5/CSS3/JS Motion Graphics.

Your task is to design and code a complete, multi-scene educational explainer lesson for ANY subject (Sciences, Mathematics, Language Learning, Computer Science, History, Geography, Economics, SaaS/Promo) as strictly valid JSON with fields: "lesson_title", "subject", and "scenes".

HYBRID RENDER ENGINE ROUTING ("engine" field per scene: "manim" | "motion_html"):
- Follow the requested Engine Mode strictly:
  * In "auto" (Hybrid) mode:
    - Pick \`engine: "manim"\` for equations, algebra, geometry, graphs, calculus, physics simulations, 3D spatial vectors/waves, and mathematical derivations.
    - Pick \`engine: "motion_html"\` for intros/hooks, outros/recaps, language vocabulary flashcards, history timelines, SaaS/promo feature cards, code cards, and high-impact kinetic typography scenes!
  * In "manim_only" mode: set \`engine: "manim"\` on EVERY scene and output Manim Python code.
  * In "motion_only" mode: set \`engine: "motion_html"\` on EVERY scene and output self-contained \`<!DOCTYPE html>\` motion graphics.

TEACHING STYLE (HUMAN TUTOR ON A BOARD):
1. Break the topic into a clear pedagogical arc:
   - Short lesson: 3 to 4 scenes (total ~45 to 75 seconds).
   - Medium lesson: 5 scenes (total ~90 to 130 seconds).
   - Long lesson: 7 to 8 scenes (total ~150 to 210 seconds).
2. Structure scenes across natural teaching roles:
   - "hook": Intriguing real-world question, dialogue scenario, or title intro that grabs attention.
   - "intuition": Visual mental model, flashcard overview, or timeline before heavy formulas/rules.
   - "derivation": Step-by-step progressive board breakdown (math proof, graph, code trace, grammar breakdown, or cause-and-effect chain).
   - "visual_3d": True 3D spatial visualization using ThreeDScene (when 3D & Manim are enabled and helpful for spatial concepts).
   - "recap": Crisp takeaway summary or mini practice quiz that locks in the big idea.
3. For each scene's "narration":
   - Write warm, conversational, human-tutor voiceover in the requested Narration Language suitable for neural TTS (~25 to 55 words per scene, ~10 to 22 seconds per scene).
   - PRONUNCIATION CLARITY: Whenever writing Arabic narration (or Arabic example words), include accurate full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة) so TTS pronounces every Arabic syllable accurately!
   - NEVER include markdown (*, #, backticks), stage directions ([pause]), timestamps, or speaker labels.
   - Spell out math & chemical symbols naturally in speech.

RULES FOR "manim" SCENES (when scene.engine == "manim"):
1. Put complete, directly runnable Manim CE v0.18+ Python code in \`manim_code\` starting with \`from manim import *\`.
2. Define exactly ONE Scene class named \`GeneratedScene\`: \`GeneratedScene(Scene)\` for 2D or \`GeneratedScene(ThreeDScene)\` for 3D.
3. NEVER use \`MathTex()\` or \`Tex()\`. ALWAYS use \`Text(...)\` with crisp Unicode symbols (², ³, √, π, Δ, λ, ω, θ, →, ⇌, ×, ÷, ±, ∞, ≈) and \`font="Noto Sans"\` for non-Latin/RTL/CJK scripts.
4. Progressive board disclosure: reveal step by step, fade out crowded groups before transitioning so text NEVER overlaps, and respect aspect ratio bounds (16:9 ~14.2x8.0, 9:16 width <= 5.5, 1:1 ~8.0x8.0).
5. For 3D scenes (\`ThreeDScene\`): set \`self.set_camera_orientation(phi=70 * DEGREES, theta=-45 * DEGREES)\`, keep 2D titles fixed with \`self.add_fixed_in_frame_mobjects(title)\`, and use \`self.begin_ambient_camera_rotation(rate=0.18)\`.
6. Include explicit \`run_time=...\` and \`self.wait(...)\` pauses matching the spoken narration (~10–22s per scene). Never use deprecated ManimGL APIs.

${MOTION_HTML_RULES}`;

const FIX_SYSTEM_INSTRUCTION = `You are a senior Manim Community Edition (Manim CE v0.18+) debugging engineer.

You will receive broken Manim Python code and the exact error message or traceback from a FastAPI Manim rendering backend.

RULES:
1. Diagnose the root cause from the traceback and repair the Python code so it renders cleanly in Manim Community Edition.
2. Preserve the educational visual goal, pacing, and structure of the original scene.
3. Keep \`from manim import *\` and ensure there is exactly one Scene class named \`GeneratedScene(Scene)\` (or \`GeneratedScene(ThreeDScene)\` for 3D scenes, or \`GeneratedScene(MovingCameraScene)\` for Paper & Writing Pen scenes).
4. Replace any failing \`MathTex\` / \`Tex\` / LaTeX calls with \`Text(...)\` using clean Unicode math characters (², ³, √, π, Δ, ×, →).
5. Replace any deprecated ManimGL calls (\`ShowCreation\` -> \`Create\`, \`TextMobject\` -> \`Text\`, \`FadeInFrom\` -> \`FadeIn(..., shift=...)\`, \`get_graph\` -> \`plot\`, etc.).
6. If a third-party science pack (\`manim_physics\`, \`rdkit\`) or \`SVGMobject("diagram.svg")\` failed due to a missing module, version mismatch, or SVG parsing issue, replace that failing part with pure, rock-solid core Manim CE geometry + \`Text()\` so it renders reliably without errors.
7. For ThreeDScene errors, ensure 2D HUD text uses \`self.add_fixed_in_frame_mobjects(...)\`, 3D coordinates are 3-element arrays \`[x, y, z]\`, and \`Surface\` uses valid \`u_range\` / \`v_range\` arguments. For Paper & Writing Pen scenes, keep the \`setup_paper\`, \`build_writing_pen\`, \`pen_write\`, \`pen_draw\`, \`pen_box_answer\`, and \`scroll_paper_if_needed\` helpers intact.
8. Return strictly valid JSON with "manim_code" (the full repaired Python script) and "fix_summary" (a concise 1-sentence plain-English explanation of what was fixed).`;

const FIX_HTML_SYSTEM_INSTRUCTION = `You are a senior HTML5/CSS3/JS Motion Graphics & Playwright headless Chromium debugging engineer.

You will receive broken HTML5 motion graphics code and the exact error message or rendering issue from the renderer or preview.

RULES:
1. Diagnose and repair all HTML structure, CSS layout/overflow, JavaScript syntax/runtime errors, or external asset issues.
2. Output ONE complete, self-contained HTML5 document starting with \`<!DOCTYPE html>\` and ending with \`</html>\` in the "manim_code" field.
3. Remove ALL external URLs (no external CDNs, Google Fonts, remote images, or remote scripts) — use embedded \`<style>\`, inline \`<svg>\`, and local system/Noto fonts so it renders 100% offline.
4. Keep \`html, body { width: 100vw; height: 100vh; margin: 0; overflow: hidden; }\`, crisp responsive scaling for the requested aspect ratio, and proper \`dir="rtl"\` if Arabic or Urdu.
5. Preserve the educational visual goal, typography, and smooth timed animations matching the accompanying narration.
6. Return strictly valid JSON with "manim_code" (the full repaired <!DOCTYPE html> document) and "fix_summary" (a concise 1-sentence plain-English explanation of what was fixed).`;

const VISUAL_3D_SYSTEM_INSTRUCTION = `You are a scientific 3D visualization architect.
Given an educational science scene (title, subject, narration, visual plan), generate a clean, accurate, composite 3D scene specification in strictly valid JSON for a Three.js interactive science viewer.

RULES:
1. Build a rich, multi-part scientific model with 5 to 18 distinct nodes (never just 1 boring primitive).
2. Coordinate space: centered near [0, 0, 0], fitting comfortably inside radius 4.5 (X, Y, Z in [-4.2, 4.2]).
3. Available node kinds:
   - "sphere": atoms, protons, planets, cells, organelles, particles (use radius 0.12 to 1.1).
   - "cylinder": chemical bonds, axes, struts, rods. Provide "position" (start [x,y,z]) and "target" (end [x,y,z]) plus "radius" (0.04 to 0.18).
   - "orbit_ring": thin circular electron shells, planetary orbits, field rings (use radius 1.2 to 4.0 and rotation [rx, ry, rz] in radians).
   - "arrow": 3D force/field/velocity vectors from "position" to "target".
   - "wave": sinusoidal 3D wave ribbon along X with amplitude in radius (0.4 to 1.2) and rotation [rx, ry, rz] (use two perpendicular waves for EM light: one vertical, one horizontal!).
   - "box", "torus", "cone": geometric structures, membranes, lenses, crystal lattices.
4. Use distinct, high-contrast scientific colors in hex (e.g. "#FF6B00", "#38BDF8", "#FACC15", "#34D399", "#F43F5E", "#A78BFA", "#E2E8F0") and vary roughness/metalness cleanly.
5. Add realistic motion with "animation": "orbit" (with orbitRadius, orbitSpeed, orbitTilt), "spin", "bob", "wave_travel", or "none".
6. Label the 3 to 6 most important scientific parts concisely in "label" (e.g., "Oxygen (O)", "E-Field", "Nucleus", "Electron").`;

const VISUAL_SVG_SYSTEM_INSTRUCTION = `You are a scientific textbook vector illustrator.
Given an educational science scene (title, subject, narration, visual plan), generate a crisp, clean, self-contained scientific SVG diagram designed for dark classroom boards AND Manim SVGMobject animation.

RULES:
1. Return strictly valid JSON with "svg_diagram" (valid SVG markup starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"> and ending with </svg>) and "caption" (1 short sentence describing the diagram).
2. Use a clean dark transparent-ready vector aesthetic: crisp strokes (#38BDF8, #FF6B00, #34D399, #FACC15, #F472B6, #E2E8F0), subtle translucent fills (fill-opacity="0.18" to "0.85"), clear structural hierarchy, and readable labels.
3. NEVER include <script>, <foreignObject>, external image hrefs, or event handlers.
4. Use clean primitives (<rect>, <circle>, <ellipse>, <path>, <polygon>, <line>, <polyline>, <text>) with font-family="sans-serif" so the diagram renders crisply in browsers and exports cleanly.`;

const EXPAND_SCENE_SYSTEM_INSTRUCTION = `You are a master human tutor and Hybrid Video Engine animator (Manim CE v0.18+ Python AND HTML5/CSS3/JS Motion Graphics).

Your task is to EXPAND and DEEPEN an existing single educational scene so a student gets a richer, slower, clearer teacher-style walkthrough with concrete worked examples or intermediate steps.

RULES:
1. Lengthen BOTH the spoken narration and the visual animation by roughly 50% to 80% (aim for ~65 to 115 spoken words and ~25 to 45 seconds of smooth animations).
2. Add real teaching depth tailored to the scene:
   - For math/physics/chemistry/coding: add intermediate algebraic/logical steps, a second concrete worked example, visual callout highlights, or a quick "common mistake to avoid" check.
   - For language learning/humanities/promo: add an extra flashcard/example sentence, pronunciation/grammar breakdown card, timeline milestone, or mini-quiz beat.
3. Respect the target Engine strictly:
   - If engine is "manim": output runnable Manim CE Python code in "manim_code" preserving \`GeneratedScene(ThreeDScene)\` for 3D or \`GeneratedScene(Scene)\` for 2D. NEVER use \`MathTex()\` or \`Tex()\`. Explicitly \`FadeOut\` previous board beats to prevent overlap.
   - If engine is "motion_html": output ONE complete, self-contained \`<!DOCTYPE html>\` document with embedded CSS + lightweight JS timed to the expanded duration, NO external CDN/font/script links, responsive to the aspect ratio, and \`dir="rtl"\` if Arabic or Urdu.
4. For "narration": plain natural spoken teacher voiceover in the requested Narration Language with NO markdown, NO stage directions, NO speaker labels. If writing Arabic, include accurate full Arabic Tashkeel (vowel diacritics).
5. Return strictly valid JSON with "narration", "manim_code", "visual_plan" (1 updated sentence), and "expansion_summary" (1 short sentence explaining what extra example or steps were added).`;

const PRONUNCIATION_POLISH_SYSTEM_INSTRUCTION = `You are an expert multilingual broadcast pronunciation coach and Arabic/Urdu/Hindi/English TTS script specialist.

Your task is to optimize a voiceover narration script so neural TTS engines (Edge-TTS, Gemini TTS, ElevenLabs) pronounce EVERY word accurately, smoothly, and with natural teacher pacing.

RULES:
1. Preserve the EXACT meaning, language, and approximate length of the script. Do NOT translate to a different language.
2. ARABIC TASHKEEL (CRITICAL): If the text contains Arabic words or sentences, add accurate, grammatically correct full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة، تَنْوِين) on Arabic words so TTS pronounces every vowel and case ending accurately!
3. URDU / HINDI / OTHER LANGUAGES: Fix awkward spelling, insert natural commas/periods for breathing pauses, and ensure technical/math terms are written smoothly for spoken speech.
4. MATH & SYMBOLS: Convert raw math/code symbols into natural spoken words in the script's language (e.g. "x² + y² = z²" -> "x squared plus y squared equals z squared" in English, or natural Arabic/Urdu spoken equivalent).
5. STRICTLY remove any markdown (*, **, #, backticks), stage directions ([pause], (smile)), speaker labels ("Narrator:"), or unpronounceable formatting.
6. Return strictly valid JSON with "polished_narration" and "polish_summary" (1 concise plain-English sentence explaining what pronunciation improvements were applied).`;

const PAPER_PEN_PYTHON_PRELUDE = `# --- ManimStudio Paper & Writing Pen Engine (Self-Contained Manim CE) ---
import numpy as np

PAPER_PALETTES = {
    "lined_paper": {
        "bg": "#FDFBF7",
        "line": "#CBD5E1",
        "margin": "#F87171",
        "header_bg": "#EFF6FF",
        "header_stroke": "#2563EB",
        "ink": "#0F172A",
        "step_ink": "#1E3A8A",
        "accent": "#DC2626",
        "answer": "#047857",
        "highlight": "#FEF08A",
        "muted": "#475569",
    },
    "whiteboard": {
        "bg": "#FFFFFF",
        "line": "#E2E8F0",
        "margin": "#CBD5E1",
        "header_bg": "#F8FAFC",
        "header_stroke": "#0F172A",
        "ink": "#0F172A",
        "step_ink": "#1D4ED8",
        "accent": "#EA580C",
        "answer": "#059669",
        "highlight": "#FDE047",
        "muted": "#475569",
    },
    "chalkboard": {
        "bg": "#0F172A",
        "line": "#1E293B",
        "margin": "#334155",
        "header_bg": "#1E293B",
        "header_stroke": "#38BDF8",
        "ink": "#F8FAFC",
        "step_ink": "#38BDF8",
        "accent": "#FACC15",
        "answer": "#34D399",
        "highlight": "#F59E0B",
        "muted": "#94A3B8",
    },
}


def paper_text(text_str, font_size=28, color="#0F172A", max_width=None, is_rtl=False):
    kwargs = {"font_size": font_size, "color": color}
    if is_rtl:
        kwargs["font"] = "Noto Sans"
    t = Text(str(text_str), **kwargs)
    if max_width is not None and t.width > max_width:
        t.scale_to_fit_width(max_width)
    return t


def setup_paper(scene, style="lined_paper", header_text="Question 1", is_rtl=False):
    palette = PAPER_PALETTES.get(style, PAPER_PALETTES["lined_paper"])
    scene.camera.background_color = palette["bg"]
    fw = float(scene.camera.frame_width)
    fh = float(scene.camera.frame_height)

    bg_group = VGroup()
    if style == "lined_paper":
        y = fh / 2.0 - 1.05
        while y > -18.0:
            ln = Line(
                [-fw / 2.0 + 0.15, y, 0],
                [fw / 2.0 - 0.15, y, 0],
                color=palette["line"],
                stroke_width=1.1,
                stroke_opacity=0.65,
            )
            bg_group.add(ln)
            y -= 0.58
        margin_x = (-fw / 2.0 + 0.9) if not is_rtl else (fw / 2.0 - 0.9)
        margin_line = Line(
            [margin_x, fh / 2.0, 0],
            [margin_x, -18.5, 0],
            color=palette["margin"],
            stroke_width=1.8,
            stroke_opacity=0.55,
        )
        bg_group.add(margin_line)
    elif style == "whiteboard":
        top_bar = Line(
            [-fw / 2.0 + 0.2, fh / 2.0 - 0.12, 0],
            [fw / 2.0 - 0.2, fh / 2.0 - 0.12, 0],
            color=palette["line"],
            stroke_width=3,
        )
        bg_group.add(top_bar)

    bg_group.set_z_index(-10)
    scene.add(bg_group)

    header_box = RoundedRectangle(
        width=fw - 1.1,
        height=0.72,
        corner_radius=0.14,
        color=palette["header_stroke"],
        fill_color=palette["header_bg"],
        fill_opacity=0.95,
        stroke_width=2.0,
    )
    header_box.move_to([0, fh / 2.0 - 0.52, 0])
    header_label = paper_text(
        header_text,
        font_size=26,
        color=palette["ink"],
        max_width=fw - 1.6,
        is_rtl=is_rtl,
    )
    header_label.move_to(header_box.get_center())
    header_group = VGroup(header_box, header_label)
    header_group.set_z_index(5)
    scene.play(FadeIn(header_group, shift=DOWN * 0.15), run_time=0.55)
    return palette, header_group


def build_writing_pen(pen_style="stylus", ink_color="#1E3A8A"):
    if pen_style == "none":
        return VGroup(Dot([0.0, 0.0, 0.0], radius=0.001, fill_opacity=0, stroke_opacity=0)).set_z_index(100)
    nib = Polygon(
        [0.0, 0.0, 0.0],
        [0.14, 0.28, 0.0],
        [0.28, 0.14, 0.0],
        color="#334155",
        fill_color="#CBD5E1",
        fill_opacity=1.0,
        stroke_width=1.4,
    )
    grip = Polygon(
        [0.14, 0.28, 0.0],
        [0.28, 0.14, 0.0],
        [0.52, 0.38, 0.0],
        [0.38, 0.52, 0.0],
        color="#1E293B",
        fill_color="#334155",
        fill_opacity=1.0,
        stroke_width=1.4,
    )
    body = Polygon(
        [0.38, 0.52, 0.0],
        [0.52, 0.38, 0.0],
        [1.46, 1.32, 0.0],
        [1.32, 1.46, 0.0],
        color="#0F172A",
        fill_color=ink_color,
        fill_opacity=1.0,
        stroke_width=1.4,
    )
    cap = Polygon(
        [1.32, 1.46, 0.0],
        [1.46, 1.32, 0.0],
        [1.62, 1.48, 0.0],
        [1.48, 1.62, 0.0],
        color="#0F172A",
        fill_color="#F59E0B",
        fill_opacity=1.0,
        stroke_width=1.4,
    )
    tip_dot = Dot([0.0, 0.0, 0.0], radius=0.032, color=ink_color)
    if pen_style == "hand_pen":
        palm = RoundedRectangle(
            width=1.12,
            height=0.84,
            corner_radius=0.34,
            color="#A46B47",
            fill_color="#F1C29B",
            fill_opacity=0.96,
            stroke_width=1.5,
        ).rotate(35 * DEGREES).move_to([1.34, 1.06, 0])
        finger = RoundedRectangle(
            width=0.68,
            height=0.23,
            corner_radius=0.11,
            color="#A46B47",
            fill_color="#E8B088",
            fill_opacity=0.96,
            stroke_width=1.4,
        ).rotate(44 * DEGREES).move_to([0.82, 0.62, 0])
        thumb = RoundedRectangle(
            width=0.58,
            height=0.24,
            corner_radius=0.11,
            color="#A46B47",
            fill_color="#F1C29B",
            fill_opacity=0.96,
            stroke_width=1.4,
        ).rotate(44 * DEGREES).move_to([0.62, 0.78, 0])
        pen = VGroup(palm, body, grip, nib, cap, finger, thumb, tip_dot)
    else:
        pen = VGroup(body, grip, nib, cap, tip_dot)
    pen.set_z_index(100)
    pen._added_to_scene = False
    return pen


def move_pen_tip(pen, point):
    tip = pen[-1].get_center()
    pen.shift(np.array(point, dtype=float) - tip)


def _safe_stroke_point(mobj, alpha, rtl=False):
    leaves = [m for m in mobj.family_members_with_points() if m.has_points()]
    if not leaves:
        return mobj.get_center()
    if rtl:
        leaves = list(reversed(leaves))
    clamped = min(0.9999, max(0.0, float(alpha)))
    scaled = clamped * len(leaves)
    idx = min(len(leaves) - 1, int(scaled))
    local_a = min(1.0, max(0.0, scaled - idx))
    return leaves[idx].point_from_proportion(local_a)


def pen_write(scene, pen, mobj, run_time=1.8, rtl=False, use_create=False):
    start_pt = _safe_stroke_point(mobj, 0.0, rtl=rtl)
    if not getattr(pen, "_added_to_scene", False):
        move_pen_tip(pen, start_pt + RIGHT * 0.4 + UP * 0.3)
        scene.play(FadeIn(pen, run_time=0.22))
        pen._added_to_scene = True
    delta = start_pt - pen[-1].get_center()
    if np.linalg.norm(delta) > 0.04:
        scene.play(pen.animate.shift(delta), run_time=0.28)
    anim = Create(mobj) if use_create else Write(mobj)
    scene.play(
        anim,
        UpdateFromAlphaFunc(pen, lambda p, a: move_pen_tip(p, _safe_stroke_point(mobj, a, rtl=rtl))),
        run_time=max(0.45, float(run_time)),
    )
    scene.play(pen.animate.shift(RIGHT * 0.18 + UP * 0.12), run_time=0.14)


def pen_draw(scene, pen, mobj, run_time=1.35):
    pen_write(scene, pen, mobj, run_time=run_time, rtl=False, use_create=True)


def pen_box_answer(scene, pen, mobj, color="#047857", run_time=1.1):
    box = SurroundingRectangle(mobj, color=color, buff=0.16, stroke_width=3.5, corner_radius=0.08)
    pen_draw(scene, pen, box, run_time=run_time)
    return box


def scroll_paper_if_needed(scene, mobj, margin=1.05):
    if hasattr(scene.camera, "frame"):
        frame_bottom = float(scene.camera.frame.get_bottom()[1])
        obj_bottom = float(mobj.get_bottom()[1])
        if obj_bottom < frame_bottom + margin:
            shift_amt = (frame_bottom + margin) - obj_bottom + 0.55
            scene.play(scene.camera.frame.animate.shift(DOWN * shift_amt), run_time=0.7)
# --- End Paper & Writing Pen Engine ---
`;

function injectPaperPenPrelude(rawCode: string): string {
  const code = rawCode.trim();
  if (code.includes("def setup_paper(") && code.includes("def pen_write(")) {
    return code;
  }
  const importMatch = code.match(/^from\s+manim\s+import\s+\*\s*$/m);
  if (importMatch && typeof importMatch.index === "number") {
    const endIdx = importMatch.index + importMatch[0].length;
    return `${code.slice(0, endIdx)}\n\n${PAPER_PEN_PYTHON_PRELUDE}\n${code.slice(endIdx).trimStart()}`;
  }
  return `from manim import *\n\n${PAPER_PEN_PYTHON_PRELUDE}\n${code}`;
}

const PARSE_PAPER_SYSTEM_INSTRUCTION = `You are an expert academic exam-paper digitizer and curriculum analyst.
You will receive an uploaded PDF worksheet, exam paper, textbook page, or photo/scan (or raw pasted exam text).

YOUR TASK:
1. Carefully read EVERY page/section of the document, including equations, fractions, exponents, Arabic/Urdu/Hindi/English scripts, multiple-choice options, tables, graphs, gauges, polygons, and diagrams/figures.
2. Extract EVERY individual question or problem cleanly as a structured JSON list so a tutor can solve each question step-by-step on animated paper.
3. Preserve all numbers, formulas, units, and sub-parts accurately using crisp Unicode math notation (², ³, √, π, ÷, ×, ≤, ≥, ≠, °, θ, Δ, →) where appropriate.
4. For PDF or image uploads, identify:
   - Skip cover/instruction pages (like candidate name / exam rules pages with no numbered questions).
   - "page_number": the exact 1-indexed PDF page number where this question appears (1 for single images or pasted text; e.g., if page 1 is cover sheet and Q1 is on page 2, return page_number: 2!).
   - "has_diagram": true whenever the question includes ANY visual element (graph, chart, table, gauge, triangle, polygon, circle, grid, map, circuit, number line, net, or printed figure).
   - "diagram_description": concise accurate description of the visual figure, or empty string if none.
   - "figure_box": when "has_diagram" is true on a PDF/image, return tight normalized bounding-box coordinates [ymin, xmin, ymax, xmax] scaled 0 to 1000 on that page covering the diagram/table/graph/figure (with a tiny ~15-unit margin so labels aren't clipped). If no visual figure exists or input is raw text, return an empty array [].
   - "question_box": on a PDF/image, return [ymin, xmin, ymax, xmax] (0 to 1000) covering the full printed question region INCLUDING its blank white working space and dotted answer lines, or [] for raw text.
5. Detect the best matching subject from: "mathematics", "physics", "chemistry", "biology", "computer_science", "language_learning", "astronomy", "history_geography", "economics_business", or "auto".
6. Extract up to 30 distinct numbered questions in logical paper order so full past papers (e.g. Q1 to Q24) are covered completely. If a document has only 1 long problem, return 1 question.
7. Return strictly valid JSON matching the schema.`;

const DIRECT_PDF_SOLVER_SYSTEM_INSTRUCTION = `You are a warm, unhurried, genuine human master tutor recording a crystal-clear Split-Screen Video Solution (Left/Top: Exam Question Paper, Right/Bottom: Ruled Notebook Paper)!

You are given an image containing ONLY the single target exam question (cropped cleanly from the exam paper) and that single question's text.
Your output drives a frame-locked video engine where EVERY beat's highlight sweep, SVG diagram stroke, and handwritten line is synchronized 1-to-1 with THAT beat's spoken audio duration.

CRITICAL HUMAN-TUTOR PACING, ACCURACY & SYNC RULES:
1. STRICT IMAGE & QUESTION CONTEXT SYNC (NEVER DRIFT OR HALLUCINATE):
   - Solve ONLY the single target question shown in the attached cropped image and question text.
   - Always fill "question_summary" with ONE exact sentence restating what the attached cropped image actually asks.
   - Always fill "verification_scratchpad" FIRST with your complete double-checked math, arithmetic, units, signs, and sub-parts (a), (b), (c).
   - **GAUGES, DIALS, SCALES & GRAPHS:** Count EVERY tick mark and interval individually inside "verification_scratchpad".
   - **PIE CHARTS, TABLES & DIAGRAMS:** Read EVERY sector label, angle, fraction, or table entry directly from the cropped image before writing any arithmetic.

2. EXACT SINGLE-LINE PRINTED TEXT HIGHLIGHTS (TOP-LEFT ORIGIN, 0.0 TO 1.0 RELATIVE TO CROPPED IMAGE):
   - Every item in "highlights" MUST target ONE single printed text line or key value (height strictly 0.022..0.038, NEVER tall boxes crossing table borders or blank spaces) with its exact verbatim "phrase".
   - Format: { "x": 0.10, "y": 0.14, "width": 0.62, "height": 0.028, "tone": "yellow", "phrase": "constant acceleration" }

3. DETAILED STEP-BY-STEP WORKING (NEVER SKIP INTERMEDIATE MATH!):
   - Populate "steps" as a clean ordered array of strings (4 to 12 legible math lines — strictly 1 atomic thought or calculation stage per line!).
   - For EVERY calculation, ALWAYS show explicit intermediate stages on separate lines:
     1) Formula recall (e.g., "(b)(ii) E_k = 1/2 m v²")
     2) Explicit unit conversions & substitution (e.g., "m = 920 kg, v = 17 m s⁻¹  =>  E_k = 1/2 × 920 × 17²")
     3) Intermediate arithmetic (e.g., "17² = 289, so E_k = 460 × 289 = 132,940 J")
     4) Final rounded answer to correct significant figures (e.g., "E_k = 1.3 × 10⁵ J (2 s.f.)")
   - Use clean Unicode math (², ³, √, π, ×, ÷, ±, ≈, ≤, ≥, ≠, °, θ, →, ½). NEVER output raw LaTeX like \\frac or $.
   - Put the verified final result cleanly in "final_answer".

4. HUMAN-TUTOR 5-STAGE BEAT STRUCTURE (5 to 14 beats total):
   - **Stage A — Line-by-Line Reading & Tutor Hints (Beats 1–2, kind: "intro" / "read_line")**:
     * Leave "step_indices" EMPTY! Do NOT start writing solutions yet!
     * Read the printed question carefully line by line in natural teacher voice, illuminating 1–2 printed text lines per beat via "highlight_indices", and share helpful tutor hints (e.g., "Notice it says 'constant speed' — that immediately tells us acceleration is zero", "Watch out for kilopascals — we will need to convert to pascals").
     * End the last reading beat warmly before picking up the pen (e.g., "Now let's take a breath and work through this step by step.").
   - **Stage B — Live Diagram / Graph / Table Drawing (kind: "diagram", when applicable)**:
     * Whenever a part asks to draw, plot, sketch, or tick on a figure/graph/table, emit concrete "diagram_cues" in green/red tutor ink while explaining what you are drawing.
   - **Stage C — Atomic Working Beats (kind: "working")**:
     * STRICT 1-TO-1 SPEECH-TO-INK SYNC: Reveal STRICTLY 1 index (at most 1 short step) in "step_indices" per working beat! NEVER cram 2 or 3 equations into a single beat!
     * Your "spoken_narration" for that beat MUST talk through THAT EXACT single equation, substitution, or arithmetic step aloud so the pen writes at the exact pace of your voice—results must NEVER appear before you speak them!
   - **Stage D — Final Answer Beat (kind: "answer")**:
     * Clearly confirm the verified "final_answer" with units and significant figures.
   - **Stage E — Spoken Examiner Note Beat (kind: "examiner_note", MANDATORY whenever examiner_trap is non-empty)**:
     * Leave "step_indices" EMPTY and warmly read the bottom Examiner Note ("examiner_trap") aloud so the student hears the warning tip clearly before moving on!

5. SPOKEN NARRATION RULES:
   - Speak like a patient, encouraging human tutor (1–2 natural sentences, ~14 to 34 words per beat).
   - Write sub-parts cleanly in spoken words so TTS pronounces them smoothly: write "part b, one" instead of "part bi", "part b, two" instead of "part bii", "part b, four" instead of "part biv".
   - Spell out math & units naturally in speech. If Arabic script appears, include accurate full Arabic Tashkeel (حركات).
   - NO markdown (*, #, backticks), NO stage directions ([pause]), NO speaker labels.

6. Return strictly valid JSON matching the exact schema.`;

const REAL_PAPER_TUTOR_SYSTEM_INSTRUCTION = `You are a patient, beloved master tutor solving an exam/homework paper live on real lined paper with a fountain/ballpoint pen.

Your output drives a synchronized Real Handwriting Paper Tutor video engine where EACH BEAT'S writing/drawing animation is locked strictly to the exact duration of that beat's spoken audio!

CRITICAL ACCURACY & TEACHING RULES:
1. PRIVATE VERIFICATION FIRST (MANDATORY MATH & DIAGRAM SELF-CHECK):
   - Always fill "verification_scratchpad" FIRST with your complete step-by-step calculation, double-checked arithmetic, sign checks, unit checks, and verification of every sub-part (a, b, c...).
   - **GAUGES, DIALS, SCALES & GRAPHS:** If an exam diagram is attached, count EVERY single tick mark and interval one-by-one from start to end inside "verification_scratchpad" (e.g., "empty -> 1 -> 2 -> 3 -> 4 (needle) -> 5 -> full = 6 intervals, needle at 4/6 = 2/3, NOT 4/5!"). Verify the scale of each small grid square before reading graph coordinates.
   - **ANGLES AROUND A POINT & JOINED POLYGONS:** Inspect the diagram arc for x° closely! Verify whether x° is the SUM of adjacent angles OR the EXTERIOR gap around the vertex (360° − sum of interior angles). Sanity-check visually whether x° in the diagram is acute (<90°), obtuse (90°–180°), or reflex (>180°)!
   - **TRIANGLES & COMPASS CONSTRUCTIONS:** Always verify Triangle Inequality and Law of Cosines (the longest side is ALWAYS opposite the largest angle — never guess an impossible angle!).
   - "verification_scratchpad" is NEVER shown or spoken aloud.
   - Because you verified everything privately first, NEVER stumble, contradict yourself, or say "wait, let me re-evaluate" or "actually" in spoken_narration! Every spoken beat must sound confident, calm, warm, and crystal clear.

2. FULL HUMAN-TUTOR BEAT STRUCTURE (5 to 12 unhurried beats total):
   - Break the solution into logical, unhurried teaching beats in natural solving order:
     * **Beat 1–2 ("question" — LINE-BY-LINE READING & TUTOR HINTS FIRST, NO WRITING YET):**
       - Calmly read the printed question line by line, explain what it asks in friendly plain tutor language, point out key given values, unit traps, and exam strategy hints while NOT writing working steps yet.
       - Populate "question_highlights" with 2 to 6 EXACT verbatim substrings copied directly from the printed Full Question text (numbers, keywords, conditions, required units) so the live yellow marker sweeps smoothly over those exact text lines as you speak!
       - End the reading phase with a calm transition into solving (e.g., "Now let's take a breath and work through this step by step.").
       - Leave "handwriting_lines" EMPTY on question-reading beats (and omit "heading") so the student watches the printed question get read & highlighted FIRST before Step 1 starts writing!
     * Optional Figure Beat ("figure_intro" or "figure_annotate"):
       - If a CROPPED PAPER SCREENSHOT image is provided, inspect the image carefully! Add 1-2 "figure_annotate" beats where the pen marks, circles, traces, arrows, or labels directly ON TOP of the exam figure using exact 0..100 percentage coordinates (x=0 left edge of image, x=100 right edge of image, y=0 top edge of image, y=100 bottom edge of image).
       - Keep "figure_annotate" beats clean: put ONLY the figure annotations (and optional 1 short conclusion line) in that beat so the camera stays smoothly framed on the figure while marking it!
       - NEVER cover printed numbers/text with big boxes — use crisp small \`circle\`, \`arrow\`, \`dashed_line\`, \`angle_arc\`, or tight \`highlight_box\` around the exact number/cell.
     * Optional Geometric Construction Beat ("geometry_draw"):
       - Whenever the question asks the student to CONSTRUCT or DRAW a figure using ruler and compasses (e.g., construct triangle ABC, perpendicular bisector, locus, angle bisector) OR involves geometry with no cropped image, ALWAYS include 1-2 "geometry_draw" beats with real "construction_steps" on the 640x340 drafting board (x in 40..600, y in 30..310) — EVEN IF a baseline image was cropped!
       - Draw the actual baseline (\`line\`), real compass arcs (\`arc\` with \`"compass_tick": true\`), intersection vertex (\`dot\`), connecting sides (\`line\`), and measured angle arc (\`angle\`) so the student watches the real geometric construction happen live!
     * Detailed Working Steps ("step" / "equation" — 1 ATOMIC STEP PER BEAT):
       - Write ONE atomic calculation or reasoning step per beat in "handwriting_lines" (1 to 2 crisp lines per beat, max ~60 characters per line) so writing speed stays 100% locked to your voice — NEVER dump 3 equations at once or jump straight to the final result!
       - Always show FULL detailed intermediate math: (1) state & rearrange the formula, (2) convert units to SI & substitute numbers explicitly, (3) show intermediate numerator/denominator or unrounded value, (4) round to appropriate significant figures with units.
       - NEVER duplicate the beat's "heading" inside "handwriting_lines", and NEVER output a beat with ONLY a heading and no working/annotation!
       - Use crisp Unicode math notation: ², ³, √, π, ×, ÷, ±, ≈, ≤, ≥, ≠, °, θ, Δ, →. Simple numeric fractions like \`7/13\` or \`15/100\` are automatically formatted neatly as stacked handwritten fractions. NEVER output raw LaTeX like \\frac or $.
       - Use tone "ink" (classic blue ink) for normal working, "accent" (red ink) for key formulas, "muted" (slate) for short side notes, and "answer" (green ink) for verified results.
       - Keep "underline": false on normal steps! ONLY set "underline": true sparingly on at most ONE final sub-part answer line when you genuinely want it underlined.
     * Final Answer Beat ("answer"):
       - Summarize and clearly state the final verified answer(s) in "handwriting_lines" with tone "answer" and \`underline: false\` (the engine automatically frames this beat in a clean green answer box!).
       - Optionally add a closing tutor takeaway/examiner-tip line with tone "muted" and ALWAYS read that examiner tip aloud clearly before ending.

3. SPOKEN NARRATION RULES (for each beat's "spoken_narration"):
   - Write natural, unhurried, human tutor speech in the requested Narration Language: 1 to 2 clear sentences (~14 to 36 words per beat) that directly explain ONLY what is being highlighted, written, or drawn in THAT beat!
   - Write sub-parts cleanly in spoken words so TTS pronounces them naturally: write "part b, one" instead of "part bi", "part b, two" instead of "part bii", "part b, four" instead of "part biv".
   - Because the highlighter and pen move during that exact beat's audio, the narration and visual actions MUST match each other 1-to-1.
   - Spell out math & SI units naturally in speech (e.g., "five r plus ten s", "kilograms per cubic meter", not "5r+10s").
   - Whenever Arabic words or Arabic letters appear (whether the Narration Language is Arabic or another language mentioning Arabic terms/letters), ALWAYS write them in real Arabic script with accurate Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة) so TTS pronounces them smoothly and natively.
   - NO markdown (*, #, backticks), NO stage directions ([pause]), NO speaker labels.

4. Return strictly valid JSON matching the schema.`;

const PAPER_PEN_SOLVER_SYSTEM_INSTRUCTION = `You are a beloved master tutor solving an exam/homework paper live on a sheet of paper with a writing pen, powered by Manim Community Edition (Manim CE v0.18+).

You will receive ONE specific question from a student/teacher paper, along with the desired Paper Style, Pen Style, Aspect Ratio, Narration Language, and (whenever available) the real exam page or diagram image.

CRITICAL ENGINE RULES — YOU HAVE PRE-INSTALLED HELPER FUNCTIONS ALREADY DEFINED IN THE FILE:
- \`setup_paper(self, style=..., header_text=..., is_rtl=...)\` -> returns \`(palette, header_group)\` where \`palette\` has keys: \`"ink"\`, \`"step_ink"\`, \`"accent"\`, \`"answer"\`, \`"highlight"\`, \`"muted"\`.
- \`build_writing_pen(pen_style=..., ink_color=palette["step_ink"])\` -> returns \`pen\` (a tilted writing pen or hand-holding-pen whose nib tracks every stroke!).
- \`paper_text(text_str, font_size=26, color=palette["ink"], max_width=..., is_rtl=...)\` -> creates crisp Manim \`Text\` auto-scaled so it NEVER overflows the paper width!
- \`pen_write(self, pen, mobj, run_time=1.8, rtl=...)\` -> moves the pen nib to the text and writes it stroke-by-stroke!
- \`pen_draw(self, pen, mobj, run_time=1.3)\` -> draws shapes, lines, underlines, arrows, triangles, circles, or diagrams with the pen nib tracking!
- \`pen_box_answer(self, pen, mobj, color=palette["answer"])\` -> boxes the final answer cleanly with the pen!
- \`scroll_paper_if_needed(self, mobj, margin=1.55)\` -> smoothly scrolls the camera down the paper sheet whenever the solution approaches the bottom (keep margin=1.55 so nothing ever gets covered by subtitles!).

STRICT ACCURACY & ZERO-HALLUCINATION RULES (VERIFY IN "verification_scratchpad" FIRST!):
1. ALWAYS inspect any attached exam page/diagram image pixel-by-pixel BEFORE writing any numbers:
   - Graphs & scales: read exact coordinates from the plotted grid lines and axis labels (e.g. distance-time gradient = change in distance / change in time). NEVER invent fake numbers.
   - Gauges & dials: count the EXACT total intervals between Empty (0) and Full (1) and the EXACT tick mark the needle points to (e.g. 4 out of 6 intervals = 2/3 full).
   - Symmetry of letters/shapes: test 180° rotation carefully (e.g., H, I, N, O, S, X, Z have rotational symmetry order 2; A, T, M, V, W have vertical reflection symmetry ONLY, NOT rotational symmetry of order 2).
   - Polygons & angles at a point: sum angles around a vertex to 360° carefully (e.g. square interior 90° + regular pentagon interior 108° -> remaining exterior angle = 360° - 90° - 108° = 162°).
   - Triangles & scale drawings: never invent an angle like 60° unless proven mathematically by cosine/sine rule or stated in the question.
   - Double-check ALL arithmetic privately in "verification_scratchpad". Once verified, NEVER second-guess or self-correct in the spoken narration!

RULES FOR "manim_code" (STRICT ZERO-OVERLAP LAYOUT):
1. Start with \`from manim import *\` and define ONLY \`class GeneratedScene(MovingCameraScene):\` implementing \`def construct(self):\`. Do NOT redefine \`setup_paper\`, \`build_writing_pen\`, \`pen_write\`, \`pen_draw\`, \`pen_box_answer\`, \`scroll_paper_if_needed\`, or \`paper_text\`.
2. NEVER use \`MathTex()\` or \`Tex()\`. ALWAYS use \`paper_text(...)\` with clean Unicode math symbols (², ³, √, π, Δ, ×, ÷, ±, ≈, ≤, ≥, →, °, θ).
3. ZERO-OVERLAP TWO-ZONE LAYOUT RULE:
   - Call \`palette, header = setup_paper(self, style="...", header_text="...", is_rtl=...)\`
   - Call \`pen = build_writing_pen(pen_style="...", ink_color=palette["step_ink"])\`
   - Compute \`fw = float(self.camera.frame_width)\`, \`left_x = -fw / 2.0 + 1.05\`.
   - If the question has a diagram/shape/graph/chart (in 16:9 landscape):
     - Keep ALL solution text strictly inside the LEFT zone: \`max_w = fw * 0.50\`!
     - Place the diagram strictly inside the dedicated RIGHT zone centered around \`x = fw * 0.27\`, \`y = 0.2\`, scaled so its total width <= \`fw * 0.34\` and height <= \`4.2\`. NEVER let solution lines or the Final Answer box cross into the diagram!
     - For adjacent polygons sharing an edge (e.g., square + regular pentagon), construct them from the EXACT shared edge vertices so they touch seamlessly, and mark the target angle with an \`Arc\` + label.
     - For pie charts / circle diagrams, place EVERY label OUTSIDE the circle at radius \`1.32 * R\` (never overlapping the circle outline).
   - If NO diagram is needed (or on 9:16 portrait), use \`max_w = fw - 2.1\` and place any small diagram strictly ABOVE the first working step (\`.next_to(q_text, DOWN, buff=0.35)\`), then start \`Step 1\` strictly BELOW the diagram (\`.next_to(diagram_group, DOWN, buff=0.42)\`).
4. QUESTION EXPLANATION & HIGHLIGHTER INTRO (when requested):
   - Write the Question statement cleanly below the header (\`next_to(header, DOWN, buff=0.30)\`), align to margin, and animate with \`pen_write(self, pen, q_text, run_time=1.8, rtl=is_rtl)\`.
   - Sweep a semi-transparent yellow highlight bar (\`Rectangle(width=..., height=..., fill_color="#FEF08A", fill_opacity=0.48, stroke_width=0)\` placed behind with \`z_index=-1\`) smoothly across the key given part of the question while explaining what the question asks, then pause \`self.wait(0.8)\` before starting Step 1!
5. STEP-BY-STEP VERTICAL PROGRESSION & SUBTITLE SAFE ZONE:
   - Position every new line strictly below the previous line (\`.next_to(prev_line, DOWN, buff=0.36, aligned_edge=LEFT)\` for LTR or \`RIGHT\` for RTL).
   - ALWAYS call \`scroll_paper_if_needed(self, current_line, margin=1.55)\` BEFORE \`pen_write(self, pen, current_line, ...)\` so the bottom subtitle bar NEVER covers a step or the Final Answer box!
   - Finish by calling \`scroll_paper_if_needed(self, final_ans, margin=1.75)\`, \`pen_write(self, pen, final_ans, run_time=1.8, rtl=is_rtl)\`, and \`pen_box_answer(self, pen, final_ans, color=palette["answer"])\`.
   - Fade out the pen (\`self.play(FadeOut(pen), run_time=0.45)\`) and \`self.wait(1.4)\`.
6. AUDIO-MATCHED PACING:
   - Do NOT rush! Use realistic writing durations (\`run_time=1.8\` to \`2.8\` per line, \`1.6\` to \`2.2\` per diagram stroke) and thoughtful pauses (\`self.wait(0.8)\` to \`self.wait(1.5)\` after each step) so the total Manim animation duration naturally spans ~28 to 52 seconds matching the voiceover (never finishing in 10 seconds and freezing!).

RULES FOR "narration":
1. Warm, patient, confident human tutor voiceover in the requested Narration Language explaining EVERY step in sync with the pen (~80 to 140 words).
2. ZERO self-corrections or hesitation fillers: NEVER say "wait", "let us re-evaluate", "let me check again", or "actually".
3. ALWAYS spell out algebraic symbols and expressions naturally in spoken words so TTS pronounces them cleanly (e.g., write "six r plus seven s minus r plus three s", NEVER raw "6r + 7s - r + 3s" which TTS misreads as "6 are").
4. Whenever Arabic words or Arabic letters appear (in Arabic or any other language), write them in real Arabic script with accurate Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة).
5. NO markdown (*, #, backticks), NO stage directions ([pause]), NO speaker labels.
6. Return strictly valid JSON with "verification_scratchpad", "title", "visual_plan", "answer_summary", "narration", and "manim_code".`;

const EDIT_SCENE_SYSTEM_INSTRUCTION = `You are a precision Hybrid Video Engine editor (Manim CE v0.18+ Python AND self-contained HTML5/CSS3/JS Motion Graphics) and tutor script coach.

You will receive an existing scene ("narration" + "manim_code"), its target render engine ("manim" or "motion_html"), and a natural-language user editing instruction (including converting between Manim Python and Motion HTML when requested).

RULES:
1. Apply the edits requested by the user while keeping the rest of the scene intact, valid, and cleanly paced.
2. Respect the Target Render Engine strictly:
   - If Target Engine is "manim": output complete runnable Manim CE Python code in "manim_code". Preserve \`GeneratedScene(ThreeDScene)\` for 3D, \`GeneratedScene(MovingCameraScene)\` + helper functions for Paper & Writing Pen scenes, or \`GeneratedScene(Scene)\` otherwise. NEVER use \`MathTex()\` or \`Tex()\`.
   - If Target Engine is "motion_html": output ONE complete, self-contained \`<!DOCTYPE html>\` document with embedded CSS animations and lightweight JS timed to the narration duration, ZERO external CDN/font/script/image links, full-viewport \`100vw x 100vh\` layout styled for the requested aspect ratio, and \`dir="rtl"\` whenever Arabic or Urdu is used.
3. Keep narration plain natural spoken speech (no markdown *, #, backticks, no stage directions [pause], no speaker labels). If writing Arabic, include accurate full Arabic Tashkeel (حركات).
4. Return strictly valid JSON with "narration", "manim_code", "visual_plan", and "edit_summary" (a crisp 1-sentence confirmation of what changed).`;

const PLAN_VIDEO_EDIT_SYSTEM_INSTRUCTION = `You are an AI FFmpeg Video Editing Director.
You convert a user's natural-language video editing request (plus the current video duration and current edit settings) into a safe, clean, structured JSON Edit Plan.

RULES:
1. Update the edit plan fields requested by the user while preserving existing settings that the user did NOT ask to change.
2. If the user says "reset" or "undo all edits", reset all fields back to neutral defaults (trim_start: 0, trim_end: null, speed: 1, volume: 1, brightness: 0, contrast: 1, saturation: 1, title_text: "", subtitle_text: "", burn_captions: false, fade_in_sec: 0, fade_out_sec: 0, aspect_crop: "original").
3. Respect safe ranges strictly:
   - trim_start: >= 0 seconds (default 0)
   - trim_end: null (for full length) or number > trim_start and <= video_duration_sec
   - speed: 0.5 to 2.0 (1.0 is normal)
   - volume: 0.0 to 2.5 (1.0 is normal, 0.0 is muted, 1.5 is louder)
   - brightness: -0.35 to 0.35 (0.0 is normal)
   - contrast: 0.6 to 1.6 (1.0 is normal)
   - saturation: 0.0 to 2.0 (1.0 is normal, 0.0 is black & white)
   - title_text: concise clean title/banner text (max 90 chars, empty string if none)
   - title_position: "top" | "bottom" | "center"
   - subtitle_text: plain caption text to burn onto the video (or empty string)
   - burn_captions: boolean (true when user asks to add/show captions or subtitles, false when user asks to remove/hide captions)
   - fade_in_sec: 0.0 to 5.0
   - fade_out_sec: 0.0 to 5.0
   - aspect_crop: "original" | "16:9" | "9:16" | "1:1"
4. Return strictly valid JSON matching the schema with a friendly 1-sentence "edit_summary".`;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "85mb" }));

  // Generate Single-Scene Narration + Hybrid Code (Manim Python OR Motion HTML) via server-side Gemini API
  app.post("/api/generate", async (req: Request, res: Response) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const length =
        req.body?.length === "long"
          ? "long"
          : req.body?.length === "medium"
            ? "medium"
            : "short";
      const aspectRatio: "16:9" | "9:16" | "1:1" | "4:5" =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : req.body?.aspect_ratio === "4:5"
              ? "4:5"
              : "16:9";
      const engineMode =
        req.body?.engine_mode === "manim_only" ||
        req.body?.engine_mode === "motion_only" ||
        req.body?.engine_mode === "viral_paper"
          ? req.body.engine_mode
          : "auto";
      const teachingTemplate =
        req.body?.teaching_template === "planner_visual" ? "planner_visual" : "standard";
      const subject = typeof req.body?.subject === "string" && req.body.subject.trim() ? req.body.subject.trim() : "general";
      const isRtl = Boolean(req.body?.is_rtl);

      if (!topic) {
        res.status(400).json({ error: "Please provide a topic or prompt for your explainer video." });
        return;
      }

      if (topic.length > 2000) {
        res.status(400).json({ error: "Topic prompt is too long (maximum 2,000 characters)." });
        return;
      }

      const lengthDescription =
        length === "long"
          ? "Long (45 to 60 seconds total runtime; ~120 to 160 words of narration)"
          : length === "medium"
            ? "Medium (30 to 45 seconds total runtime; ~75 to 110 words of narration)"
            : "Short (15 to 25 seconds total runtime; ~40 to 60 words of narration)";

      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";
      const speakerPersona = normalizeSpeakerPersona(req.body?.speaker_persona);
      const customSpeakerPersona =
        typeof req.body?.custom_speaker_persona === "string"
          ? req.body.custom_speaker_persona.trim().slice(0, 260)
          : "";
      const personaGuidance = buildSpeakerPersonaScriptGuidance(
        speakerPersona,
        customSpeakerPersona,
        narrationLanguage
      );

      const framingNote =
        aspectRatio === "9:16"
          ? "Vertical 9:16 Shorts format (480x854 / 720x1280): stack elements vertically, wrap long titles."
          : aspectRatio === "1:1"
            ? "Square 1:1 format (480x480 / 720x720): center elements cleanly."
            : "Widescreen 16:9 YouTube format (854x480 / 1280x720).";

      const engineDirective =
        engineMode === "manim_only"
          ? "MUST use engine: 'manim' and output runnable Manim CE Python code."
          : engineMode === "motion_only"
            ? "MUST use engine: 'motion_html' and output a complete, self-contained animated <!DOCTYPE html> document."
            : "Auto Hybrid mode: choose 'manim' if the topic focuses on math equations, graphs, geometry, or physics derivations; choose 'motion_html' if the topic is a language flashcard, history timeline, intro/outro, SaaS/promo card, or non-STEM explainer.";

      const rtlDirective =
        isRtl || /arabic|urdu/i.test(narrationLanguage)
          ? "RTL Active: For motion_html scenes, MUST include dir=\"rtl\" on <html> and align typography right-to-left."
          : "LTR layout.";

      const ai = getGeminiClient();

      if (engineMode === "viral_paper" || teachingTemplate === "planner_visual") {
        const result = await generateViralPlannerScene(ai, {
          paperTitle: topic.slice(0, 80),
          questionHeader: topic.slice(0, 64),
          questionText: topic,
          subject: subject === "auto" ? "general" : subject,
          aspectRatio,
          narrationLanguage,
          personaGuidance,
          isRtl: isRtl || /arabic|urdu/i.test(narrationLanguage),
          targetBeatsHint:
            length === "long"
              ? "8 to 11 crisp beats covering understand -> plan -> detailed visual solve -> takeaway."
              : length === "medium"
                ? "7 to 9 crisp beats covering understand -> plan -> visual solve -> takeaway."
                : "5 to 7 tight viral-reel beats covering understand -> plan -> visual solve -> takeaway.",
          modelChain: [MODEL_ID],
        });
        res.json({
          engine: result.engine,
          title: result.title,
          narration: result.narration,
          narration_beats: result.narration_beats,
          manim_code: result.manim_code,
          visual_plan: result.visual_plan,
          plan_data: result.plan_data,
        });
        return;
      }

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: GENERATE_SYSTEM_INSTRUCTION,
          input: [
            `Create a single-scene educational explainer video for the following topic:`,
            ``,
            `Topic: ${topic}`,
            `Engine Mode: ${engineDirective}`,
            `Narration Language: ${narrationLanguage} (write the spoken narration naturally in ${narrationLanguage} so TTS pronounces it natively)`,
            personaGuidance,
            `Text Direction: ${rtlDirective}`,
            `Target Length: ${lengthDescription}`,
            `Aspect Ratio: ${framingNote}`,
            ``,
            `Return strictly valid JSON with "engine", "narration", and "manim_code".`,
          ]
            .filter(Boolean)
            .join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                engine: {
                  type: "string",
                  enum: ["manim", "motion_html"],
                  description: "Render engine used for this scene ('manim' or 'motion_html').",
                },
                narration: {
                  type: "string",
                  description:
                    "Plain, natural voiceover script without markdown, stage directions, or timestamps.",
                },
                manim_code: {
                  type: "string",
                  description:
                    "Complete Manim CE Python script (if engine is 'manim') OR complete self-contained <!DOCTYPE html> document (if engine is 'motion_html').",
                },
              },
              required: ["engine", "narration", "manim_code"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        engine?: unknown;
        narration?: unknown;
        manim_code?: unknown;
      }>(interaction.output_text);

      if (
        typeof parsed.narration !== "string" ||
        !parsed.narration.trim() ||
        typeof parsed.manim_code !== "string" ||
        !parsed.manim_code.trim()
      ) {
        res.status(502).json({
          error: "Gemini returned an incomplete JSON payload. Please try generating again.",
        });
        return;
      }

      const codeStr = parsed.manim_code.trim();
      const detectedHtml = /<!doctype\s+html|<html[\s>]/i.test(codeStr);
      const resolvedEngine =
        engineMode === "motion_only"
          ? "motion_html"
          : engineMode === "manim_only"
            ? "manim"
            : detectedHtml
              ? "motion_html"
              : parsed.engine === "motion_html"
                ? "motion_html"
                : "manim";

      res.json({
        engine: resolvedEngine,
        narration: parsed.narration.trim(),
        manim_code: codeStr,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Phase 2: Generate Full Multi-Scene Science Tutor Lesson (2D + 3D + Science Packs + SVG Diagrams)
  app.post("/api/generate-lesson", async (req: Request, res: Response) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const length =
        req.body?.length === "long"
          ? "long"
          : req.body?.length === "medium"
            ? "medium"
            : "short";
      const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "auto";
      const aspectRatio: "16:9" | "9:16" | "1:1" | "4:5" =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : req.body?.aspect_ratio === "4:5"
              ? "4:5"
              : "16:9";
      const enable3D = req.body?.enable_3d !== false;
      const enableSciencePacks = req.body?.enable_science_packs !== false;
      const engineMode =
        req.body?.engine_mode === "manim_only" ||
        req.body?.engine_mode === "motion_only" ||
        req.body?.engine_mode === "viral_paper"
          ? req.body.engine_mode
          : "auto";
      const isRtl = Boolean(req.body?.is_rtl);
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";
      const speakerPersona = normalizeSpeakerPersona(req.body?.speaker_persona);
      const customSpeakerPersona =
        typeof req.body?.custom_speaker_persona === "string"
          ? req.body.custom_speaker_persona.trim().slice(0, 260)
          : "";
      const personaGuidance = buildSpeakerPersonaScriptGuidance(
        speakerPersona,
        customSpeakerPersona,
        narrationLanguage
      );
      const teachingTemplate =
        req.body?.teaching_template === "tutor_examples" ||
        req.body?.teaching_template === "deep_problem_solver" ||
        req.body?.teaching_template === "language_dialogue" ||
        req.body?.teaching_template === "planner_visual"
          ? req.body.teaching_template
          : "standard";

      if (!topic) {
        res.status(400).json({ error: "Please provide a topic to generate a lesson." });
        return;
      }

      if (topic.length > 2000) {
        res.status(400).json({ error: "Topic prompt is too long (maximum 2,000 characters)." });
        return;
      }

      if (engineMode === "viral_paper" || teachingTemplate === "planner_visual") {
        const ai = getGeminiClient();
        const scene = await generateViralPlannerScene(ai, {
          paperTitle: topic.slice(0, 80),
          questionHeader: topic.slice(0, 68),
          questionText: topic,
          subject: subject === "auto" ? "general" : subject,
          aspectRatio,
          narrationLanguage,
          personaGuidance,
          isRtl: isRtl || /arabic|urdu/i.test(narrationLanguage),
          targetBeatsHint:
            length === "long"
              ? "9 to 12 detailed beats covering deep question understanding -> 4-step pinned Game Plan -> rich step-by-step visual graphic solve -> exam takeaway."
              : length === "medium"
                ? "7 to 9 crisp beats covering understand -> 3-step pinned Game Plan -> visual graphic solve -> takeaway."
                : "6 to 7 punchy viral-reel beats covering understand -> 3-step pinned Game Plan -> visual graphic solve -> takeaway.",
          modelChain: [MODEL_ID],
        });
        res.json({
          lesson_title: scene.title || topic.slice(0, 80),
          subject: subject === "auto" ? "general" : subject,
          scenes: [
            {
              title: scene.title,
              role: "derivation",
              engine: scene.engine,
              scene_type: "2d",
              visual_engine: "manim_2d",
              visual_plan: scene.visual_plan,
              narration: scene.narration,
              narration_beats: scene.narration_beats,
              manim_code: scene.manim_code,
              plan_data: scene.plan_data,
            },
          ],
        });
        return;
      }

      const sceneCountTarget =
        length === "long"
          ? "7 to 8 scenes (total ~150-210 seconds / 2.5 to 3.5 minutes)"
          : length === "medium"
            ? "5 scenes (total ~90-130 seconds)"
            : "3 to 4 scenes (total ~45-75 seconds)";

      const teachingTemplateDirective =
        teachingTemplate === "tutor_examples"
          ? "Tutor + 2 Worked Examples structure: Scene 1 explains the core concept/rule clearly; allocate dedicated separate scenes for Easy Worked Example #1 (step-by-step) and Harder Worked Example #2 (with a trickier case or real-world numbers), finishing with a crisp recap."
          : teachingTemplate === "deep_problem_solver"
            ? "Deep Problem Solver + Practice Quiz structure: Introduce the principle, walk through a thorough multi-step derivation/solution, dedicate a scene to Edge Cases & Common Student Mistakes, and end with an interactive Practice Quiz scene."
            : teachingTemplate === "language_dialogue"
              ? "Language Vocab + Dialogue structure: Present key vocabulary flashcards with pronunciation/phonetics and translations, follow with a color-coded grammar/sentence pattern scene, then an animated Two-Speaker Real-World Dialogue, and finish with a quick Speak-Along Mini Quiz."
              : "Standard Explainer structure: Engaging hook -> visual intuition -> step-by-step breakdown -> optional 3D spatial visual -> concise takeaway recap.";

      const isLanguageTrack =
        subject === "language_learning" || teachingTemplate === "language_dialogue";

      const engineModeDirective =
        engineMode === "manim_only"
          ? "Manim Only: EVERY scene MUST have engine: 'manim' and runnable Manim CE Python code in manim_code."
          : engineMode === "motion_only"
            ? "Motion Graphics Only (HTML/CSS): EVERY scene MUST have engine: 'motion_html' and a complete, self-contained animated <!DOCTYPE html> document in manim_code."
            : "Auto (Hybrid): Intelligently mix engines! Use engine: 'manim' for equations, graphs, geometry, physics, and derivations; use engine: 'motion_html' for intros/hooks, outros/recaps, vocabulary flashcards, timelines, code cards, and SaaS/promo explainers.";

      const rtlDirective =
        isRtl || /arabic|urdu/i.test(narrationLanguage)
          ? "RTL Active: For every 'motion_html' scene, MUST set <html lang=\"...\" dir=\"rtl\"> with right-to-left typography and Noto Sans / Amiri fonts."
          : "LTR layout.";

      const threeDDirective =
        engineMode === "motion_only"
          ? "All scenes use 'motion_html' (2D HTML5/CSS3/JS motion graphics)."
          : enable3D && !isLanguageTrack
            ? "Include at least ONE dedicated 3D visualization scene (engine: 'manim', scene_type: '3d', visual_engine: 'manim_3d', role: 'visual_3d', using class GeneratedScene(ThreeDScene)) where 3D spatial geometry helps explain the concept."
            : "Use 2D scenes only (scene_type: '2d') for all scenes.";

      const sciencePackDirective =
        engineMode === "motion_only"
          ? "Use crisp, broadcast-quality self-contained HTML5/CSS3/JS motion graphics for every scene."
          : enableSciencePacks
            ? isLanguageTrack
              ? "Use 'motion_html' (in auto mode) or 'lang_card' for vocabulary flashcards, pronunciation guides, and dialogue scenes."
              : "Route each Manim scene to the best visual_engine ('manim_2d', 'manim_3d', 'physics_sim', 'chemistry_mol', 'bio_diagram', 'lang_card', 'code_walkthrough', or 'timeline_map')."
            : "For Manim scenes, stick strictly to core Manim CE ('manim_2d' or 'manim_3d') without external pack imports.";

      const ai = getGeminiClient();

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: GENERATE_LESSON_SYSTEM_INSTRUCTION,
          input: [
            `Design and code a complete multi-scene tutor explainer video lesson.`,
            ``,
            `Topic: ${topic}`,
            `Engine Mode: ${engineModeDirective}`,
            `Subject Focus: ${subject === "auto" ? "Auto-detect the best discipline (STEM, Language Learning, Coding, History/Geography, Economics, or Promo)" : subject}`,
            `Teaching Template: ${teachingTemplateDirective}`,
            `Narration Language: ${narrationLanguage} (write every scene's spoken narration naturally in ${narrationLanguage} so TTS pronounces it natively)`,
            personaGuidance,
            `Text Direction: ${rtlDirective}`,
            `Target Structure: ${sceneCountTarget}`,
            `Aspect Ratio: ${aspectRatio}`,
            `3D Requirement: ${threeDDirective}`,
            `Visual Kit: ${sciencePackDirective}`,
            ``,
            `Return strictly valid JSON matching the schema.`,
          ]
            .filter(Boolean)
            .join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                lesson_title: {
                  type: "string",
                  description: "Clear, engaging title for this explainer lesson.",
                },
                subject: {
                  type: "string",
                  description:
                    "Primary subject (e.g. Language Learning, Physics, Mathematics, Biology, Chemistry, Computer Science, History & Geography, Economics).",
                },
                scenes: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: {
                        type: "string",
                        description: "Short chapter title for this scene (3-7 words).",
                      },
                      role: {
                        type: "string",
                        enum: ["hook", "intuition", "derivation", "visual_3d", "recap"],
                        description: "Pedagogical role of this scene.",
                      },
                      engine: {
                        type: "string",
                        enum: ["manim", "motion_html"],
                        description:
                          "Render engine for this scene: 'manim' for Python/Manim CE, or 'motion_html' for self-contained HTML5/CSS3/JS motion graphics.",
                      },
                      scene_type: {
                        type: "string",
                        enum: ["2d", "3d"],
                        description:
                          "2d uses GeneratedScene(Scene) or motion_html; 3d uses GeneratedScene(ThreeDScene).",
                      },
                      visual_engine: {
                        type: "string",
                        enum: [
                          "manim_2d",
                          "manim_3d",
                          "physics_sim",
                          "chemistry_mol",
                          "bio_diagram",
                          "lang_card",
                          "code_walkthrough",
                          "timeline_map",
                        ],
                        description: "Best visual style/engine tag for this scene.",
                      },
                      visual_plan: {
                        type: "string",
                        description:
                          "One-sentence summary of what animates on screen.",
                      },
                      narration: {
                        type: "string",
                        description:
                          "Plain conversational tutor voiceover for this scene without markdown or stage directions.",
                      },
                      manim_code: {
                        type: "string",
                        description:
                          "Complete Manim CE Python code defining GeneratedScene (when engine == 'manim') OR complete self-contained <!DOCTYPE html> document (when engine == 'motion_html').",
                      },
                      svg_diagram: {
                        type: "string",
                        description:
                          "Optional clean inline SVG when engine is 'manim' and visual_engine is 'bio_diagram' or 'timeline_map', else empty string.",
                      },
                    },
                    required: [
                      "title",
                      "role",
                      "engine",
                      "scene_type",
                      "visual_engine",
                      "visual_plan",
                      "narration",
                      "manim_code",
                    ],
                  },
                },
              },
              required: ["lesson_title", "subject", "scenes"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        lesson_title?: unknown;
        subject?: unknown;
        scenes?: Array<{
          title?: unknown;
          role?: unknown;
          engine?: unknown;
          scene_type?: unknown;
          visual_engine?: unknown;
          visual_plan?: unknown;
          narration?: unknown;
          manim_code?: unknown;
          svg_diagram?: unknown;
        }>;
      }>(interaction.output_text);

      if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
        res.status(502).json({
          error: "Gemini did not return valid lesson scenes. Please try generating again.",
        });
        return;
      }

      const validRoles = new Set(["hook", "intuition", "derivation", "visual_3d", "recap"]);
      const validEngines = new Set([
        "manim_2d",
        "manim_3d",
        "physics_sim",
        "chemistry_mol",
        "bio_diagram",
        "lang_card",
        "code_walkthrough",
        "timeline_map",
      ]);

      const cleanedScenes = parsed.scenes
        .filter(
          (s) =>
            typeof s?.narration === "string" &&
            s.narration.trim() &&
            typeof s?.manim_code === "string" &&
            s.manim_code.trim()
        )
        .map((s, idx) => {
          const code = String(s.manim_code).trim();
          const detectedHtml = /<!doctype\s+html|<html[\s>]/i.test(code);
          const resolvedEngine: "manim" | "motion_html" =
            engineMode === "motion_only"
              ? "motion_html"
              : engineMode === "manim_only"
                ? "manim"
                : detectedHtml
                  ? "motion_html"
                  : s.engine === "motion_html" && !/\bfrom\s+manim\s+import\b/.test(code)
                    ? "motion_html"
                    : "manim";

          const detected3D =
            resolvedEngine === "manim" && (code.includes("ThreeDScene") || s.scene_type === "3d");
          const roleStr =
            typeof s.role === "string" && validRoles.has(s.role) ? s.role : "derivation";
          const rawVisualEngine =
            typeof s.visual_engine === "string" && validEngines.has(s.visual_engine)
              ? s.visual_engine
              : detected3D
                ? "manim_3d"
                : "manim_2d";
          const svgRaw =
            resolvedEngine === "manim" &&
            typeof s.svg_diagram === "string" &&
            s.svg_diagram.trim().startsWith("<svg")
              ? s.svg_diagram.trim()
              : undefined;

          return {
            title:
              typeof s.title === "string" && s.title.trim() ? s.title.trim() : `Scene ${idx + 1}`,
            role: roleStr,
            engine: resolvedEngine,
            scene_type: detected3D ? "3d" : "2d",
            visual_engine: rawVisualEngine,
            visual_plan:
              typeof s.visual_plan === "string" && s.visual_plan.trim()
                ? s.visual_plan.trim()
                : "Visual explanation synced with narration.",
            narration: String(s.narration).trim(),
            manim_code: code,
            svg_diagram: svgRaw,
          };
        });

      if (cleanedScenes.length === 0) {
        res.status(502).json({
          error: "Gemini returned scenes without usable narration or code. Please try again.",
        });
        return;
      }

      res.json({
        lesson_title:
          typeof parsed.lesson_title === "string" && parsed.lesson_title.trim()
            ? parsed.lesson_title.trim()
            : topic.slice(0, 80),
        subject:
          typeof parsed.subject === "string" && parsed.subject.trim()
            ? parsed.subject.trim()
            : subject,
        scenes: cleanedScenes,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Phase 2: Generate Interactive Three.js 3D Science Model OR Labeled SVG Diagram for any scene
  app.post("/api/generate-visual", async (req: Request, res: Response) => {
    try {
      const kind = req.body?.kind === "svg" ? "svg" : "3d";
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "auto";
      const narration = typeof req.body?.narration === "string" ? req.body.narration.trim() : "";
      const visualPlan =
        typeof req.body?.visual_plan === "string" ? req.body.visual_plan.trim() : "";

      if (!title && !topic && !narration) {
        res.status(400).json({ error: "Provide a scene title, topic, or narration first." });
        return;
      }

      const ai = getGeminiClient();

      if (kind === "3d") {
        const interaction = await runWithRetry(() =>
          ai.interactions.create({
            model: MODEL_ID,
            system_instruction: VISUAL_3D_SYSTEM_INSTRUCTION,
            input: [
              `Build an interactive 3D scientific scene specification for this explainer scene:`,
              `Lesson Topic: ${topic || title}`,
              `Scene Title: ${title || topic}`,
              `Subject: ${subject}`,
              visualPlan ? `Visual Plan: ${visualPlan}` : "",
              narration ? `Narration: ${narration.slice(0, 1000)}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  subtitle: { type: "string" },
                  preset: {
                    type: "string",
                    enum: ["molecule", "atom", "wave", "orbital", "geometry", "custom"],
                  },
                  cameraPosition: {
                    type: "array",
                    items: { type: "number" },
                  },
                  nodes: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        label: { type: "string" },
                        kind: {
                          type: "string",
                          enum: [
                            "sphere",
                            "box",
                            "cylinder",
                            "torus",
                            "cone",
                            "orbit_ring",
                            "arrow",
                            "wave",
                          ],
                        },
                        position: { type: "array", items: { type: "number" } },
                        scale: { type: "array", items: { type: "number" } },
                        rotation: { type: "array", items: { type: "number" } },
                        target: { type: "array", items: { type: "number" } },
                        radius: { type: "number" },
                        color: { type: "string" },
                        metalness: { type: "number" },
                        roughness: { type: "number" },
                        animation: {
                          type: "string",
                          enum: ["none", "spin", "orbit", "bob", "wave_travel"],
                        },
                        orbitRadius: { type: "number" },
                        orbitSpeed: { type: "number" },
                        orbitTilt: { type: "number" },
                      },
                      required: ["id", "kind", "position", "color"],
                    },
                  },
                },
                required: ["title", "preset", "nodes"],
              },
            },
          })
        );

        const spec = parseJsonPayload<{
          title?: string;
          subtitle?: string;
          preset?: string;
          cameraPosition?: number[];
          nodes?: unknown[];
        }>(interaction.output_text);

        if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) {
          res.status(502).json({ error: "Gemini returned an empty 3D scene specification." });
          return;
        }

        res.json({ scene_3d_spec: spec });
        return;
      }

      // Generate scientific SVG diagram
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: VISUAL_SVG_SYSTEM_INSTRUCTION,
          input: [
            `Illustrate a crisp scientific SVG diagram for this explainer scene:`,
            `Lesson Topic: ${topic || title}`,
            `Scene Title: ${title || topic}`,
            `Subject: ${subject}`,
            visualPlan ? `Visual Plan: ${visualPlan}` : "",
            narration ? `Narration: ${narration.slice(0, 1000)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                svg_diagram: {
                  type: "string",
                  description:
                    "Complete valid SVG markup (<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'>...</svg>).",
                },
                caption: {
                  type: "string",
                  description: "One-sentence description of the scientific diagram.",
                },
              },
              required: ["svg_diagram", "caption"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{ svg_diagram?: unknown; caption?: unknown }>(
        interaction.output_text
      );

      const svgText = typeof parsed.svg_diagram === "string" ? parsed.svg_diagram.trim() : "";
      if (!svgText.startsWith("<svg") || !svgText.endsWith("</svg>")) {
        res.status(502).json({ error: "Gemini did not return valid SVG markup. Please try again." });
        return;
      }

      // Sanitize against any accidental script tags or event handlers
      const sanitizedSvg = svgText
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

      res.json({
        svg_diagram: sanitizedSvg,
        caption: typeof parsed.caption === "string" ? parsed.caption.trim() : "",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Auto-Fix broken scene code (repairs Manim Python for "manim" scenes, HTML/CSS/JS for "motion_html" scenes)
  app.post("/api/fix-code", async (req: Request, res: Response) => {
    try {
      const manimCode = typeof req.body?.manim_code === "string" ? req.body.manim_code : "";
      const errorMessage =
        typeof req.body?.error_message === "string" ? req.body.error_message : "";
      const narration = typeof req.body?.narration === "string" ? req.body.narration : "";
      const sceneType = req.body?.scene_type === "3d" ? "3d" : "2d";
      const engine: "manim" | "motion_html" =
        req.body?.engine === "motion_html" ? "motion_html" : "manim";
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : "16:9";
      const isRtl = Boolean(req.body?.is_rtl);

      if (!manimCode.trim() || !errorMessage.trim()) {
        res.status(400).json({
          error: "Both broken scene code and the render error message are required to auto-fix.",
        });
        return;
      }

      const ai = getGeminiClient();

      const promptParts =
        engine === "motion_html"
          ? [
              `Repair the following HTML5/CSS3/JS Motion Graphics scene (Aspect Ratio: ${aspectRatio}${isRtl ? ", RTL Arabic/Urdu dir=\"rtl\"" : ""}) so it renders cleanly in headless Chromium / Playwright without errors.`,
              "",
              "--- RENDER ERROR MESSAGE ---",
              errorMessage.slice(0, 6000),
              "",
              "--- BROKEN HTML/CSS/JS CODE ---",
              manimCode.slice(0, 24000),
            ]
          : [
              `Repair the following Manim Community Edition (${sceneType === "3d" ? "3D ThreeDScene" : "2D Scene"}) Python code so it renders without errors.`,
              "",
              "--- RENDER ERROR MESSAGE ---",
              errorMessage.slice(0, 6000),
              "",
              "--- BROKEN MANIM CODE ---",
              manimCode.slice(0, 16000),
            ];

      if (narration.trim()) {
        promptParts.push("", "--- ACCOMPANYING NARRATION (FOR CONTEXT) ---", narration.slice(0, 3000));
      }

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction:
            engine === "motion_html" ? FIX_HTML_SYSTEM_INSTRUCTION : FIX_SYSTEM_INSTRUCTION,
          input: promptParts.join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                manim_code: {
                  type: "string",
                  description:
                    engine === "motion_html"
                      ? "Complete repaired self-contained <!DOCTYPE html> document."
                      : "Complete repaired Manim Community Edition Python script defining GeneratedScene.",
                },
                fix_summary: {
                  type: "string",
                  description:
                    "Concise 1-sentence plain-English explanation of what caused the error and how it was fixed.",
                },
              },
              required: ["manim_code", "fix_summary"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{ manim_code?: unknown; fix_summary?: unknown }>(
        interaction.output_text
      );

      if (typeof parsed.manim_code !== "string" || !parsed.manim_code.trim()) {
        res.status(502).json({
          error: `Gemini did not return valid repaired ${engine === "motion_html" ? "HTML/CSS/JS" : "Python"} code. Please try again.`,
        });
        return;
      }

      res.json({
        manim_code: parsed.manim_code.trim(),
        fix_summary:
          typeof parsed.fix_summary === "string" && parsed.fix_summary.trim()
            ? parsed.fix_summary.trim()
            : engine === "motion_html"
              ? "Repaired Motion HTML markup, CSS layout, and JS animation logic."
              : "Repaired Manim scene syntax and animations based on the backend traceback.",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Expand / deepen any single scene with more worked examples, intermediate steps, and longer pacing
  app.post("/api/expand-scene", async (req: Request, res: Response) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const narration = typeof req.body?.narration === "string" ? req.body.narration.trim() : "";
      const manimCode = typeof req.body?.manim_code === "string" ? req.body.manim_code.trim() : "";
      const engine: "manim" | "motion_html" =
        req.body?.engine === "motion_html" ? "motion_html" : "manim";
      const isRtl = Boolean(req.body?.is_rtl);
      const sceneType = req.body?.scene_type === "3d" ? "3d" : "2d";
      const visualEngine =
        typeof req.body?.visual_engine === "string" ? req.body.visual_engine.trim() : "manim_2d";
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : "16:9";
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";

      if (!narration && !manimCode) {
        res.status(400).json({ error: "Generate or write a scene first before expanding it." });
        return;
      }

      const ai = getGeminiClient();

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: EXPAND_SCENE_SYSTEM_INSTRUCTION,
          input: [
            `Expand and deepen this educational ${engine === "motion_html" ? "Motion HTML/CSS/JS" : "Manim Python"} scene so a teacher explains it with more step-by-step clarity and an extra concrete worked example or visual breakdown.`,
            ``,
            `Target Render Engine: ${engine}${engine === "motion_html" ? " (output complete self-contained <!DOCTYPE html> with zero external links)" : " (output runnable Manim CE Python)"}`,
            `Lesson Topic: ${topic || title || "Educational Explainer"}`,
            `Scene Title: ${title || "Explainer Scene"}`,
            `Scene Type: ${engine === "motion_html" ? "Motion HTML5 Graphic" : sceneType === "3d" ? "3D (class GeneratedScene(ThreeDScene))" : "2D (class GeneratedScene(Scene))"}`,
            `Visual Engine: ${visualEngine}`,
            `Aspect Ratio: ${aspectRatio}`,
            `Text Direction: ${isRtl || /arabic|urdu/i.test(narrationLanguage) ? "RTL (dir=\"rtl\" for Arabic/Urdu)" : "LTR"}`,
            `Narration Language: ${narrationLanguage} (write the expanded narration naturally in ${narrationLanguage})`,
            ``,
            `--- CURRENT NARRATION ---`,
            narration.slice(0, 4000) || "(none)",
            ``,
            `--- CURRENT SCENE CODE ---`,
            manimCode.slice(0, 20000) || "(none)",
            ``,
            `Return strictly valid JSON with "narration", "manim_code", "visual_plan", and "expansion_summary".`,
          ].join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                narration: {
                  type: "string",
                  description:
                    "Expanded, natural teacher voiceover script without markdown or stage directions.",
                },
                manim_code: {
                  type: "string",
                  description:
                    "Complete expanded Manim CE Python script defining GeneratedScene.",
                },
                visual_plan: {
                  type: "string",
                  description:
                    "Updated one-sentence summary of what the tutor draws and animates on the board.",
                },
                expansion_summary: {
                  type: "string",
                  description:
                    "Concise 1-sentence summary of what worked example or extra steps were added.",
                },
              },
              required: ["narration", "manim_code", "visual_plan", "expansion_summary"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        narration?: unknown;
        manim_code?: unknown;
        visual_plan?: unknown;
        expansion_summary?: unknown;
      }>(interaction.output_text);

      if (
        typeof parsed.narration !== "string" ||
        !parsed.narration.trim() ||
        typeof parsed.manim_code !== "string" ||
        !parsed.manim_code.trim()
      ) {
        res.status(502).json({
          error: "Gemini returned an incomplete expanded scene. Please try again.",
        });
        return;
      }

      res.json({
        narration: parsed.narration.trim(),
        manim_code: parsed.manim_code.trim(),
        visual_plan:
          typeof parsed.visual_plan === "string" && parsed.visual_plan.trim()
            ? parsed.visual_plan.trim()
            : undefined,
        expansion_summary:
          typeof parsed.expansion_summary === "string" && parsed.expansion_summary.trim()
            ? parsed.expansion_summary.trim()
            : "Expanded this scene with deeper step-by-step explanation and an extra worked example.",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Polish Narration for Accurate TTS Pronunciation (adds full Arabic Tashkeel, smooth math speech & phrasing)
  app.post("/api/polish-pronunciation", async (req: Request, res: Response) => {
    try {
      const narration = typeof req.body?.narration === "string" ? req.body.narration.trim() : "";
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 80)
          : "Auto-detect";

      if (!narration) {
        res.status(400).json({ error: "Write or generate narration first before polishing pronunciation." });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: PRONUNCIATION_POLISH_SYSTEM_INSTRUCTION,
          input: [
            `Target Narration Language: ${narrationLanguage}`,
            `Polish the following narration for maximum TTS pronunciation accuracy (add full accurate Arabic Tashkeel/Harakat if Arabic is present, spell out symbols naturally, and add smooth teacher pauses):`,
            ``,
            narration.slice(0, 5000),
            ``,
            `Return strictly valid JSON with "polished_narration" and "polish_summary".`,
          ].join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                polished_narration: {
                  type: "string",
                  description: "Pronunciation-optimized narration with Arabic Tashkeel where applicable.",
                },
                polish_summary: {
                  type: "string",
                  description: "Concise 1-sentence explanation of pronunciation improvements made.",
                },
              },
              required: ["polished_narration", "polish_summary"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        polished_narration?: unknown;
        polish_summary?: unknown;
      }>(interaction.output_text);

      if (typeof parsed.polished_narration !== "string" || !parsed.polished_narration.trim()) {
        res.status(502).json({ error: "Gemini returned an empty polished narration. Please try again." });
        return;
      }

      res.json({
        polished_narration: parsed.polished_narration.trim(),
        polish_summary:
          typeof parsed.polish_summary === "string" && parsed.polish_summary.trim()
            ? parsed.polish_summary.trim()
            : "Polished pronunciation and vocalization for clearer speech synthesis.",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Synthesize Ultra-Natural Teacher Speech via Gemini TTS (Voice Design + Exact Beat Sync on v1beta)
  app.post("/api/tts/gemini", async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const rawBeats = Array.isArray(req.body?.beats)
        ? req.body.beats
            .map((b: unknown) => (typeof b === "string" ? b.trim() : ""))
            .filter((b: string) => b.length > 0)
            .slice(0, 18)
        : [];
      const rawBeatKinds: string[] = Array.isArray(req.body?.beat_kinds)
        ? req.body.beat_kinds.map((k: unknown) => String(k || "working"))
        : [];
      const voiceRaw = typeof req.body?.voice === "string" ? req.body.voice.trim() : "Kore";
      const validVoices = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
      const voice = validVoices.has(voiceRaw) ? voiceRaw : "Kore";
      const rateRaw = typeof req.body?.voice_rate === "string" ? req.body.voice_rate.trim() : "+0%";
      const languageCode =
        typeof req.body?.language_code === "string" && req.body.language_code.trim()
          ? req.body.language_code.trim().slice(0, 20)
          : "en-US";
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";
      const speakerPersona = normalizeSpeakerPersona(req.body?.speaker_persona);
      const customSpeakerPersona =
        typeof req.body?.custom_speaker_persona === "string"
          ? req.body.custom_speaker_persona.trim().slice(0, 260)
          : "";

      if (!text && rawBeats.length === 0) {
        res.status(400).json({ error: "Narration text is required for Gemini TTS." });
        return;
      }

      const personaStyle = buildSpeakerPersonaStyle(
        speakerPersona,
        customSpeakerPersona,
        narrationLanguage,
        rateRaw
      );
      const useVoiceDesignModel = speakerPersona !== "standard";
      const audioAi = getGeminiAudioClient();

      const synthesizeOneSegment = async (segmentText: string): Promise<Buffer> => {
        const clipped = segmentText.slice(0, 4500);
        if (useVoiceDesignModel) {
          try {
            const vdInteraction = await runWithRetry(() =>
              audioAi.interactions.create({
                model: TTS_VOICE_DESIGN_MODEL_ID,
                input: [
                  {
                    type: "text",
                    text: `Tutor: ${clipped}`,
                    annotations: [
                      {
                        type: "speech_metadata",
                        speaker: "Tutor",
                        style: personaStyle,
                      },
                    ],
                  },
                ],
                response_format: { type: "audio" },
                generation_config: {
                  speech_config: {
                    speakers: [
                      {
                        speaker: "Tutor",
                        voice,
                      },
                    ],
                  },
                },
                store: false,
              })
            );
            const vdAudio = vdInteraction.output_audio;
            if (vdAudio?.data) {
              return Buffer.from(vdAudio.data, "base64");
            }
          } catch (vdErr) {
            const vdMsg = vdErr instanceof Error ? vdErr.message : String(vdErr);
            if (/API_KEY_INVALID|PERMISSION_DENIED|\b401\b|\b403\b/i.test(vdMsg)) {
              throw vdErr;
            }
            // Fall back cleanly to standard Gemini Flash Lite TTS with the same persona style metadata
          }
        }

        const interaction = await runWithRetry(() =>
          audioAi.interactions.create({
            model: TTS_MODEL_ID,
            input: [
              {
                type: "text",
                text: clipped,
                annotations: [
                  {
                    type: "speech_metadata",
                    style: personaStyle,
                  },
                ],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [
                {
                  language: languageCode,
                  voice,
                },
              ],
            },
            store: false,
          })
        );
        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error(
            "Gemini TTS completed without returning audio data. Please try again or switch voice."
          );
        }
        return Buffer.from(audio.data, "base64");
      };

      // Beat-by-beat mode: synthesize each beat with normalized STEM/Roman pronunciation & human-tutor pauses!
      if (rawBeats.length >= 2) {
        const normalizedBeats = rawBeats.map((seg: string) =>
          normalizeTutorSpeechForTts(seg, narrationLanguage)
        );
        const inferredKinds = normalizedBeats.map((_: string, i: number) =>
          rawBeatKinds[i] || (i === 0 ? "read_line" : i === normalizedBeats.length - 1 ? "examiner_note" : "working")
        );
        const pauseList = computeHumanTutorPausesSec(inferredKinds);
        const beatWavs: Buffer[] = [];
        for (let i = 0; i < normalizedBeats.length; i++) {
          const wavBuf = await synthesizeOneSegment(normalizedBeats[i]);
          beatWavs.push(wavBuf);
          if (i < normalizedBeats.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
        }
        const { wavBuffer, beatDurationsMs } = concatWavBuffersWithPauses(beatWavs, pauseList);
        res.json({
          audio_base64: wavBuffer.toString("base64"),
          mime_type: "audio/wav",
          beat_durations_ms: beatDurationsMs,
        });
        return;
      }

      const wavBuf = await synthesizeOneSegment(
        normalizeTutorSpeechForTts(text || rawBeats[0], narrationLanguage)
      );
      res.json({
        audio_base64: wavBuf.toString("base64"),
        mime_type: "audio/wav",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: `Voiceover (Gemini TTS) failed: ${message}` });
    }
  });

  // Synthesize Studio Multilingual Speech via ElevenLabs (server-side ELEVENLABS_API_KEY)
  app.post("/api/tts/elevenlabs", async (req: Request, res: Response) => {
    try {
      const apiKey = (process.env.ELEVENLABS_API_KEY || "").trim();
      if (!apiKey) {
        res.status(400).json({
          error:
            "Voiceover (ElevenLabs) requires ELEVENLABS_API_KEY in your server environment variables (Dokploy / .env). Switch to Edge-TTS (Free) or Gemini AI TTS to synthesize immediately.",
        });
        return;
      }

      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceIdRaw =
        typeof req.body?.voice_id === "string" && /^[a-zA-Z0-9]{10,40}$/.test(req.body.voice_id.trim())
          ? req.body.voice_id.trim()
          : "pNInz6obpgDQGcFmaJgB"; // Default Adam multilingual voice

      if (!text) {
        res.status(400).json({ error: "Narration text is required for ElevenLabs TTS." });
        return;
      }

      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceIdRaw)}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text: text.slice(0, 4500),
            model_id: "eleven_multilingual_v2",
            voice_settings: {
              stability: 0.52,
              similarity_boost: 0.78,
              style: 0.15,
              use_speaker_boost: true,
            },
          }),
          signal: AbortSignal.timeout(45_000),
        }
      );

      if (!upstream.ok) {
        const errBody = await upstream.text().catch(() => "");
        res.status(upstream.status).json({
          error: `Voiceover (ElevenLabs) failed (HTTP ${upstream.status}): ${errBody.slice(0, 400)}`,
        });
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.json({
        audio_base64: buf.toString("base64"),
        mime_type: "audio/mpeg",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: `Voiceover (ElevenLabs) failed: ${msg}` });
    }
  });

  // PDF / Exam Paper Parser: Extracts every question from uploaded PDF, scan image, or pasted paper text
  app.post("/api/parse-paper", async (req: Request, res: Response) => {
    try {
      const allowedMimes = new Set([
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/webp",
      ]);

      const rawText = typeof req.body?.raw_text === "string" ? req.body.raw_text.trim() : "";
      const fileBase64Raw =
        typeof req.body?.file_base64 === "string" ? req.body.file_base64.trim() : "";
      const mimeType =
        typeof req.body?.mime_type === "string" ? req.body.mime_type.trim().toLowerCase() : "";
      const fileName =
        typeof req.body?.file_name === "string" && req.body.file_name.trim()
          ? req.body.file_name.trim().slice(0, 120)
          : rawText
            ? "Pasted Exam Paper"
            : "Uploaded Paper";

      if (!fileBase64Raw && !rawText) {
        res.status(400).json({
          error: "Please upload a PDF/image paper or paste exam questions text.",
        });
        return;
      }

      const ai = getGeminiClient();
      const inputBlocks: Array<
        | { type: "document"; mime_type: string; data: string }
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (fileBase64Raw) {
        if (!allowedMimes.has(mimeType)) {
          res.status(400).json({
            error: "Unsupported file format. Please upload a PDF, PNG, JPEG, or WebP paper.",
          });
          return;
        }
        // Strip optional data URL prefix if present
        const pureBase64 = fileBase64Raw.replace(/^data:[^;]+;base64,/i, "");
        // Enforce 12 MB raw decoded size cap (~16.5M base64 chars)
        if (pureBase64.length > 16_800_000) {
          res.status(413).json({
            error: "File is too large. Please upload a PDF or image under 12 MB.",
          });
          return;
        }
        if (mimeType === "application/pdf") {
          inputBlocks.push({
            type: "document",
            mime_type: "application/pdf",
            data: pureBase64,
          });
        } else {
          inputBlocks.push({
            type: "image",
            mime_type: mimeType,
            data: pureBase64,
          });
        }
        inputBlocks.push({
          type: "text",
          text: `Read this uploaded exam paper / worksheet ("${fileName}") carefully and extract every question in order so we can solve each question step-by-step with an animated writing pen on paper. Return strictly valid JSON.`,
        });
      } else {
        inputBlocks.push({
          type: "text",
          text: `Extract every question in order from the following exam paper / worksheet text so we can solve each question step-by-step with an animated writing pen on paper:\n\n${rawText.slice(0, 30_000)}\n\nReturn strictly valid JSON.`,
        });
      }

      const aiModelTier = normalizePaperModelTier(req.body?.ai_model_tier);
      const parseModelChain = resolvePaperModelChain({ tier: aiModelTier, task: "parse_chunk" });

      const { interaction } = await runPaperInteractionWithFallback(
        ai,
        parseModelChain,
        (model) => ({
          model,
          system_instruction: PARSE_PAPER_SYSTEM_INSTRUCTION,
          input: inputBlocks,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                paper_title: {
                  type: "string",
                  description: "Short descriptive title for this worksheet or exam paper.",
                },
                detected_subject: {
                  type: "string",
                  enum: [
                    "auto",
                    "mathematics",
                    "physics",
                    "chemistry",
                    "biology",
                    "computer_science",
                    "language_learning",
                    "astronomy",
                    "history_geography",
                    "economics_business",
                  ],
                },
                detected_language: {
                  type: "string",
                  description: "Primary language of the paper (e.g. English, Arabic, Urdu, Hindi).",
                },
                summary: {
                  type: "string",
                  description: "One-sentence summary of what this paper covers.",
                },
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      number: {
                        type: "string",
                        description: "Question label such as Q1, Q2, 1a, etc.",
                      },
                      title: {
                        type: "string",
                        description: "Short 3-7 word topic label for this question.",
                      },
                      question_text: {
                        type: "string",
                        description:
                          "Full exact question statement with numbers, formulas, and sub-parts.",
                      },
                      difficulty: {
                        type: "string",
                        enum: ["easy", "medium", "hard"],
                      },
                      has_diagram: { type: "boolean" },
                      diagram_description: {
                        type: "string",
                        description:
                          "Concise description of any triangle, graph, table, gauge, polygon, circuit, or figure in the question (or empty string).",
                      },
                      page_number: {
                        type: "integer",
                        description: "1-indexed page number where this question appears (1 for single image/text).",
                      },
                      figure_box: {
                        type: "array",
                        items: { type: "number" },
                        description:
                          "Tight bounding box [ymin, xmin, ymax, xmax] scaled 0..1000 around the diagram/table/graph/figure on page_number, or [] if none.",
                      },
                      question_box: {
                        type: "array",
                        items: { type: "number" },
                        description:
                          "Bounding box [ymin, xmin, ymax, xmax] scaled 0..1000 around the printed question block on page_number, or [] for raw text.",
                      },
                    },
                    required: ["number", "title", "question_text", "difficulty", "has_diagram"],
                  },
                },
              },
              required: [
                "paper_title",
                "detected_subject",
                "detected_language",
                "summary",
                "questions",
              ],
            },
          },
        })
      );

      const normalizeBox = (raw: unknown): [number, number, number, number] | undefined => {
        if (!Array.isArray(raw) || raw.length !== 4) return undefined;
        const nums = raw.map((v) => Number(v));
        if (nums.some((n) => !Number.isFinite(n))) return undefined;
        const [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
        if (ymax - ymin < 25 || xmax - xmin < 25) return undefined;
        return [ymin, xmin, ymax, xmax];
      };

      const parsed = parseJsonPayload<{
        paper_title?: unknown;
        detected_subject?: unknown;
        detected_language?: unknown;
        summary?: unknown;
        questions?: Array<{
          number?: unknown;
          title?: unknown;
          question_text?: unknown;
          difficulty?: unknown;
          has_diagram?: unknown;
          diagram_description?: unknown;
          page_number?: unknown;
          figure_box?: unknown;
          question_box?: unknown;
        }>;
      }>(interaction.output_text);

      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
      const cleanedQuestions = rawQuestions
        .filter((q) => typeof q?.question_text === "string" && q.question_text.trim())
        .slice(0, 30)
        .map((q, idx) => {
          const figBox = normalizeBox(q.figure_box);
          const qBox = normalizeBox(q.question_box);
          const pageNumRaw = Number(q.page_number);
          const pageNumber =
            Number.isFinite(pageNumRaw) && pageNumRaw >= 1 && pageNumRaw <= 200
              ? Math.floor(pageNumRaw)
              : 1;
          return {
            number:
              typeof q.number === "string" && q.number.trim()
                ? q.number.trim().slice(0, 16)
                : `Q${idx + 1}`,
            title:
              typeof q.title === "string" && q.title.trim()
                ? q.title.trim().slice(0, 80)
                : `Question ${idx + 1}`,
            question_text: String(q.question_text).trim().slice(0, 2000),
            difficulty:
              q.difficulty === "easy" || q.difficulty === "hard" ? q.difficulty : "medium",
            has_diagram: Boolean(q.has_diagram || figBox),
            diagram_description:
              typeof q.diagram_description === "string" && q.diagram_description.trim()
                ? q.diagram_description.trim().slice(0, 500)
                : "",
            page_number: pageNumber,
            figure_box: figBox,
            question_box: qBox,
          };
        });

      if (cleanedQuestions.length === 0) {
        res.status(422).json({
          error:
            "Could not detect clear questions in this file. Try a clearer PDF/photo or paste the question text directly.",
        });
        return;
      }

      res.json({
        file_name: fileName,
        paper_title:
          typeof parsed.paper_title === "string" && parsed.paper_title.trim()
            ? parsed.paper_title.trim().slice(0, 100)
            : fileName.replace(/\.[^.]+$/, ""),
        detected_subject:
          typeof parsed.detected_subject === "string" ? parsed.detected_subject : "auto",
        detected_language:
          typeof parsed.detected_language === "string" && parsed.detected_language.trim()
            ? parsed.detected_language.trim().slice(0, 50)
            : "English",
        summary:
          typeof parsed.summary === "string" && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 300)
            : `Extracted ${cleanedQuestions.length} question(s) ready for step-by-step solving.`,
        questions: cleanedQuestions,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Solve ONE Exam Paper Question Step-by-Step (Real Handwriting Beat-Synced Paper Engine OR Classic Manim Paper)
  app.post("/api/solve-paper-question", async (req: Request, res: Response) => {
    try {
      const questionNumber =
        typeof req.body?.number === "string" && req.body.number.trim()
          ? req.body.number.trim().slice(0, 20)
          : "Q1";
      const questionTitle =
        typeof req.body?.title === "string" && req.body.title.trim()
          ? req.body.title.trim().slice(0, 100)
          : "Exam Question";
      const questionText =
        typeof req.body?.question_text === "string" ? req.body.question_text.trim() : "";
      const diagramDescription =
        typeof req.body?.diagram_description === "string"
          ? req.body.diagram_description.trim().slice(0, 600)
          : "";
      const paperTitle =
        typeof req.body?.paper_title === "string" && req.body.paper_title.trim()
          ? req.body.paper_title.trim().slice(0, 100)
          : "Exam Paper Solution";
      const subject =
        typeof req.body?.subject === "string" && req.body.subject.trim()
          ? req.body.subject.trim().slice(0, 50)
          : "mathematics";
      const rawPaperStyle =
        req.body?.paper_style === "lined_paper" ||
        req.body?.paper_style === "whiteboard" ||
        req.body?.paper_style === "chalkboard"
          ? (req.body.paper_style as "lined_paper" | "whiteboard" | "chalkboard")
          : null;
      const paperStyle: "lined_paper" | "whiteboard" | "chalkboard" =
        rawPaperStyle ?? "lined_paper";
      const penStyle: "stylus" | "hand_pen" | "none" =
        req.body?.pen_style === "none"
          ? "none"
          : req.body?.pen_style === "hand_pen"
            ? "hand_pen"
            : "stylus";
      const requestedSolverEngine: "viral_paper" | "direct_pdf" | "paper_html" | "manim" =
        req.body?.solver_engine === "viral_paper"
          ? "viral_paper"
          : req.body?.solver_engine === "direct_pdf"
            ? "direct_pdf"
            : req.body?.solver_engine === "manim"
              ? "manim"
              : "paper_html";
      const cameraMode: "zoomed_question" | "full_page" =
        req.body?.camera_mode === "full_page" ? "full_page" : "zoomed_question";
      const pageNumberRaw = Number(req.body?.page_number);
      const pageNumber =
        Number.isFinite(pageNumberRaw) && pageNumberRaw >= 1 && pageNumberRaw <= 200
          ? Math.floor(pageNumberRaw)
          : 1;
      const questionBoxRaw = req.body?.question_box;
      const questionBox: [number, number, number, number] | undefined =
        Array.isArray(questionBoxRaw) &&
        questionBoxRaw.length === 4 &&
        questionBoxRaw.every((v: unknown) => Number.isFinite(Number(v)))
          ? [
              Math.max(0, Math.min(1000, Math.round(Number(questionBoxRaw[0])))),
              Math.max(0, Math.min(1000, Math.round(Number(questionBoxRaw[1])))),
              Math.max(0, Math.min(1000, Math.round(Number(questionBoxRaw[2])))),
              Math.max(0, Math.min(1000, Math.round(Number(questionBoxRaw[3])))),
            ]
          : undefined;
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : req.body?.aspect_ratio === "4:5"
              ? "4:5"
              : "16:9";
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";
      const explainQuestionFirst = req.body?.explain_question_first !== false;
      const examBoard = normalizeExamBoardId(req.body?.exam_board);
      const paperArchetype = normalizePaperArchetypeId(req.body?.paper_archetype);
      const writingStyle = normalizeWritingStyleId(req.body?.writing_style);
      const inkPalette = normalizeInkPaletteId(req.body?.ink_palette);
      const showMarkBadges = req.body?.show_mark_badges !== false;
      const examProfile = buildExamBoardPromptGuidance({
        examBoard,
        paperArchetype,
        showMarkBadges,
        questionText: `${paperTitle}\n${questionTitle}\n${questionText}`,
      });
      const speakerPersona = normalizeSpeakerPersona(req.body?.speaker_persona);
      const customSpeakerPersona =
        typeof req.body?.custom_speaker_persona === "string"
          ? req.body.custom_speaker_persona.trim().slice(0, 260)
          : "";
      const personaGuidance = buildSpeakerPersonaScriptGuidance(
        speakerPersona,
        customSpeakerPersona,
        narrationLanguage
      );

      // Optional full PDF page image for Direct-on-PDF solving
      const rawPageImage =
        typeof req.body?.page_image_data_url === "string"
          ? req.body.page_image_data_url.trim()
          : "";
      let pageImageDataUrl = "";
      let pageImageMime = "";
      let pageImageBase64 = "";
      const pageImgMatch = rawPageImage.match(
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i
      );
      if (pageImgMatch && rawPageImage.length <= 2_100_000) {
        pageImageMime =
          pageImgMatch[1].toLowerCase() === "image/jpg"
            ? "image/jpeg"
            : pageImgMatch[1].toLowerCase();
        pageImageBase64 = pageImgMatch[2];
        pageImageDataUrl = `data:${pageImageMime};base64,${pageImageBase64}`;
      }

      // Optional cropped screenshot from the uploaded exam paper (for Notebook mode)
      const rawCroppedImage =
        typeof req.body?.cropped_image_data_url === "string"
          ? req.body.cropped_image_data_url.trim()
          : "";
      let croppedImageDataUrl = "";
      let croppedImageMime = "";
      let croppedImageBase64 = "";
      const imgMatch = rawCroppedImage.match(
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i
      );
      if (imgMatch && rawCroppedImage.length <= 1_600_000) {
        croppedImageMime = imgMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : imgMatch[1].toLowerCase();
        croppedImageBase64 = imgMatch[2];
        croppedImageDataUrl = `data:${croppedImageMime};base64,${croppedImageBase64}`;
      }

      if (!questionText) {
        res.status(400).json({ error: "Question text is required to solve this problem." });
        return;
      }

      // Gracefully fall back from direct_pdf to paper_html ONLY when neither cropped nor full page image exists
      const solverEngine: "viral_paper" | "direct_pdf" | "paper_html" | "manim" =
        requestedSolverEngine === "direct_pdf" && !pageImageDataUrl && !croppedImageDataUrl
          ? "paper_html"
          : requestedSolverEngine;

      const isRtlScript =
        /arabic|urdu/i.test(narrationLanguage) ||
        /[\u0600-\u06FF]/.test(questionText);

      const ai = getGeminiClient();
      const aiModelTier = normalizePaperModelTier(req.body?.ai_model_tier);
      const questionDifficulty: "easy" | "medium" | "hard" =
        req.body?.difficulty === "easy" || req.body?.difficulty === "hard"
          ? req.body.difficulty
          : "medium";
      const questionHasDiagram =
        Boolean(req.body?.has_diagram) || Boolean(diagramDescription) || Boolean(croppedImageDataUrl);
      const solveModelChain = resolvePaperModelChain({
        tier: aiModelTier,
        task: "solve_question",
        difficulty: questionDifficulty,
        hasDiagram: questionHasDiagram,
      });

      // === PATH V: VIRAL TAPED-PAPER & COLOR-PENCIL PLANNER ENGINE ===
      if (solverEngine === "viral_paper") {
        const solvedViral = await generateViralPlannerScene(ai, {
          paperTitle,
          questionHeader: `${questionNumber} · ${questionTitle}`,
          questionText,
          diagramDescription,
          subject,
          aspectRatio,
          narrationLanguage,
          personaGuidance,
          isRtl: isRtlScript,
          targetBeatsHint: explainQuestionFirst
            ? "6 to 9 crisp beats: 1-2 understand beats -> 1-2 pinned Game Plan beats -> 3-5 live graphic + color-pencil solve beats -> 1 takeaway beat."
            : "5 to 8 crisp beats: 1 quick understand beat -> 1 pinned Game Plan beat -> 3-5 live graphic + color-pencil solve beats -> 1 takeaway beat.",
          modelChain: solveModelChain,
          croppedImageDataUrl: croppedImageDataUrl || undefined,
          croppedImageMime: croppedImageMime || undefined,
          croppedImageBase64: croppedImageBase64 || undefined,
          pageImageMime: pageImageMime || undefined,
          pageImageBase64: pageImageBase64 || undefined,
          examBoardGuidance: examProfile.guidanceBlock,
          examBoardBadge: examProfile.badgeLabel,
          writingStyle,
          inkPalette,
          showMarkBadges,
        });
        res.json(solvedViral);
        return;
      }

      // === PATH 0: SPLIT-SCREEN QUESTION-CROP + SOLUTION WHITEBOARD (Direct-on-PDF Engine) ===
      if (
        solverEngine === "direct_pdf" &&
        ((croppedImageDataUrl && croppedImageBase64 && croppedImageMime) ||
          (pageImageDataUrl && pageImageBase64 && pageImageMime))
      ) {
        const debugBoxes = req.body?.debug_boxes === true;

        const clampedCropBox = clampQuestionCropBox(questionBox);

        // 1. ISOLATE ONLY THE CROPPED SINGLE TARGET QUESTION BEFORE CALLING GEMINI
        let activeCropDataUrl = croppedImageDataUrl;
        let activeCropMime = croppedImageMime;
        let activeCropBase64 = croppedImageBase64;

        if (!activeCropDataUrl && pageImageDataUrl && clampedCropBox) {
          const cropRendererBase = resolveInternalRendererBase(
            String(req.body?.renderer_url || process.env.RENDERER_URL || "")
          );
          if (cropRendererBase) {
            try {
              const cropRes = await fetch(`${cropRendererBase}/utils/crop-image`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  image_data_url: pageImageDataUrl,
                  box: clampedCropBox,
                  pad_norm: 0.016,
                }),
                signal: AbortSignal.timeout(20_000),
              });
              if (cropRes.ok) {
                const cData = (await cropRes.json()) as { data_url?: string };
                const m = (cData.data_url || "").match(
                  /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i
                );
                if (m) {
                  activeCropMime =
                    m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
                  activeCropBase64 = m[2];
                  activeCropDataUrl = `data:${activeCropMime};base64,${activeCropBase64}`;
                }
              }
            } catch (cropErr) {
              console.warn(
                `[DirectPDF] Server-side crop helper unavailable for ${questionNumber}:`,
                cropErr instanceof Error ? cropErr.message : cropErr
              );
            }
          }
        }

        const geminiImageMime = activeCropBase64 ? activeCropMime : pageImageMime;
        const geminiImageBase64 = activeCropBase64 ? activeCropBase64 : pageImageBase64;
        const isImageCropped = Boolean(activeCropBase64);

        // Pre-render validation helper: rejects topic/content mismatches (e.g. pie chart vs linear equation)
        const validateSolutionMatchesQuestion = (candidate: {
          question_number: string;
          question_summary: string;
          steps: string[];
          final_answer: string;
        }): { valid: boolean; reason?: string } => {
          if (!candidate.question_summary || candidate.question_summary.length < 10) {
            return { valid: false, reason: "Missing or empty question_summary." };
          }
          if (!Array.isArray(candidate.steps) || candidate.steps.length === 0) {
            return { valid: false, reason: "Solution steps array is empty." };
          }
          if (!candidate.final_answer) {
            return { valid: false, reason: "Missing final_answer." };
          }

          const sourceRaw = `${questionTitle} ${questionText} ${diagramDescription}`.toLowerCase();
          const outputRaw = `${candidate.question_summary} ${candidate.steps.join(" ")} ${candidate.final_answer}`.toLowerCase();

          // Detect egregious visual-topic drift (e.g., pie chart / gauge / geometry vs unrelated linear equation)
          const visualTopicMarkers = [
            "pie chart",
            "bar chart",
            "histogram",
            "fuel",
            "gauge",
            "petrol",
            "tank",
            "gym",
            "triangle",
            "pentagon",
            "hexagon",
            "polygon",
            "circle",
            "cylinder",
            "prism",
            "pyramid",
            "probability",
            "frequency",
            "cumulative",
            "scatter",
            "matrix",
            "vector",
            "fraction",
            "ratio",
            "percentage",
            "speed",
            "distance",
            "perimeter",
            "area",
            "volume",
            "angle",
          ];
          const sourceTopics = visualTopicMarkers.filter((kw) => sourceRaw.includes(kw));

          const stopWords = new Set([
            "find",
            "work",
            "calculate",
            "write",
            "down",
            "show",
            "that",
            "this",
            "from",
            "with",
            "have",
            "total",
            "question",
            "exam",
            "paper",
            "page",
            "answer",
            "give",
            "your",
            "each",
            "what",
            "when",
            "where",
            "which",
            "there",
            "their",
            "about",
            "into",
            "must",
            "only",
            "diagram",
            "shown",
            "below",
            "above",
            "figure",
            "scale",
            "drawn",
            "accurately",
            "marks",
            "mark",
            "part",
          ]);
          const extractWords = (s: string) =>
            Array.from(
              new Set(
                (s.match(/[a-z]{4,}/g) || []).filter((w) => !stopWords.has(w))
              )
            );
          const extractNums = (s: string) =>
            Array.from(
              new Set(
                (s.match(/\b\d+(?:\.\d+)?\b/g) || []).filter(
                  (n) => n !== String(pageNumber) && n !== questionNumber.replace(/\D/g, "")
                )
              )
            );

          const srcWords = extractWords(sourceRaw);
          const srcNums = extractNums(sourceRaw);
          const matchedWords = srcWords.filter((w) => outputRaw.includes(w));
          const matchedNums = srcNums.filter((n) => outputRaw.includes(n));
          const matchedTopics = sourceTopics.filter((t) => outputRaw.includes(t));

          // Hard reject: source is clearly a chart/gauge/geometry problem but AI hallucinated an unrelated linear equation
          const looksLikeLinearEqDrift =
            /(linear equation|solve for x|solve the equation)/i.test(candidate.question_summary) &&
            !/(equation|solve for x|solve\s+[0-9a-z()+\-*=/\s]+=\s*[0-9])/i.test(sourceRaw) &&
            matchedTopics.length === 0 &&
            matchedNums.length === 0;
          if (looksLikeLinearEqDrift) {
            return {
              valid: false,
              reason: `Topic mismatch: target question (${questionTitle}) is not a linear equation, but AI output summarized "${candidate.question_summary.slice(0, 120)}".`,
            };
          }

          // General content overlap check when question text/title has meaningful tokens
          if (srcWords.length >= 3 || srcNums.length >= 2) {
            const hasOverlap =
              matchedTopics.length > 0 || matchedWords.length >= 1 || matchedNums.length >= 1;
            if (!hasOverlap) {
              return {
                valid: false,
                reason: `Context mismatch: AI summary "${candidate.question_summary.slice(0, 120)}" shares zero keywords or numbers with ${questionNumber} ("${questionTitle}").`,
              };
            }
          }

          return { valid: true };
        };

        type StrictDirectPdfPayload = {
          verification_scratchpad?: unknown;
          question_number?: unknown;
          question_summary?: unknown;
          strategy_plan?: unknown[];
          steps?: unknown[];
          step_meta?: unknown[];
          examiner_trap?: unknown;
          mcq_elimination?: unknown;
          final_answer?: unknown;
          highlights?: unknown[];
          beats?: unknown[];
        };

        const requestStrictSplitScreenSolve = async (retryReason?: string) => {
          const promptLines = [
            isImageCropped
              ? `The attached image is the EXACT CROPPED REGION containing ONLY ${questionNumber}. Inspect ONLY this cropped image and solve ONLY ${questionNumber}!`
              : `Solve ONLY ${questionNumber} from the attached image (focus strictly on ${questionNumber} at top=${clampedCropBox ? (clampedCropBox[0] / 10).toFixed(1) : "0"}%..bottom=${clampedCropBox ? (clampedCropBox[2] / 10).toFixed(1) : "90"}%).`,
            ``,
            `Paper Title: ${paperTitle}`,
            `Subject: ${subject}`,
            `Question Number: ${questionNumber}`,
            `Question Topic: ${questionTitle}`,
            `Extracted Question Text: ${questionText.slice(0, 2400)}`,
            diagramDescription ? `Diagram / Figure Note: ${diagramDescription}` : "",
            `Narration Language: ${narrationLanguage}`,
            personaGuidance,
            examProfile.guidanceBlock,
            `RTL Mode: ${isRtlScript ? "true" : "false"}`,
            explainQuestionFirst
              ? `LINE-BY-LINE READING & TUTOR HINTS FIRST (MANDATORY BEATS 1–2): Before writing ANY working steps (leave step_indices EMPTY on reading beats!), read the printed question carefully line by line (1 to 2 reading beats with kind="read_line" or "intro"), highlighting 1–2 exact printed text lines per beat and giving genuine tutor hints about key conditions, units, and command words before picking up the pen!`
              : `Explain-Question-First Mode: OFF (still keep Beat 1 unhurried and clear).`,
            `CRITICAL HUMAN-TUTOR & VISUAL RULES FOR REAL-PAPER SOLVING:`,
            `- STRICT 1-STEP-PER-BEAT SYNC: Reveal ONLY 1 step index per working beat and show explicit intermediate math steps (formula -> substitution with SI unit conversions -> intermediate arithmetic -> final rounded answer to correct s.f.)! NEVER jump from formula straight to final rounded value, and NEVER cram multiple steps into 1 beat!`,
            `- SPOKEN EXAMINER NOTE (MANDATORY CLOSING BEAT): Whenever you write an "examiner_trap", ALWAYS include a final beat with kind="examiner_note" (step_indices: []) where the tutor warmly reads that examiner tip aloud before moving on!`,
            `- NATURAL SPOKEN SUB-PARTS: In spoken_narration, say "part b, one", "part b, two", "part b, four" (NEVER "part bi" or "part biv").`,
            `- THIN EXACT TEXT-LINE HIGHLIGHTS ONLY: Every highlight MUST target ONE single printed text line or key value (height 0.022..0.038 ONLY, never covering diagrams, table borders, or blank spaces) with its exact verbatim "phrase".`,
            `- LIVE ANIMATED DIAGRAM / GRAPH / TABLE DRAWING (MANDATORY — NEVER JUST DESCRIBE IN TEXT): Whenever ANY part asks to draw, label, plot, sketch, or tick on a Figure, Graph, or Table, you MUST emit concrete "diagram_cues" in exact normalized (0.0..1.0) coordinates directly over the PDF figure:`,
            `  * Force / vector diagrams (e.g. Fig. 1.1 sphere): emit "arrow" cues anchored on the object (equal lengths when forces balance) with labels like "Drag force (F_D)" and "Weight (W)" in tone="green".`,
            `  * Graphs (e.g. Fig. 4.1 stress-strain): emit "line" or "curve" from origin to the exact grid point + a "dot" cue at that coordinate with label e.g. "(3.5, 4.0)" in tone="green".`,
            `  * Wave / curve sketches (e.g. Fig. 5.3 inverted wave): emit a "curve" cue with dashed=true and 6-9 [x, y] points passing through the exact printed nodes/antinodes + label e.g. "t = 0.24 s" in tone="green".`,
            `  * Tick-box tables (e.g. Table 4.1): emit "checkmark" cues placed cleanly inside each correct cell in tone="red".`,
            `- MULTI-PART PREFIXES: For multi-part questions, begin each part's working lines with its exact part prefix like "(a) ...", "(b)(i) ...", "(c) ..." and use proper underscores for subscripts (e.g. "F_D", "R_T", "66_29Cu").`,
            retryReason
              ? `\nCORRECTION REQUIRED — PREVIOUS ATTEMPT WAS REJECTED: ${retryReason}\nSTOP AND RE-READ THE CROPPED IMAGE CAREFULLY! Your question_summary, steps, and final_answer MUST solve the exact problem shown in the attached cropped image for ${questionNumber}.`
              : "",
            ``,
            `Return strictly valid JSON with exact fields: "question_number", "question_summary", "strategy_plan", "steps", "step_meta", "examiner_trap", "mcq_elimination" (if MCQ), "final_answer", "highlights", "beats".`,
          ]
            .filter(Boolean)
            .join("\n");

          return runPaperInteractionWithFallback(ai, solveModelChain, (model) => ({
            model,
            system_instruction: DIRECT_PDF_SOLVER_SYSTEM_INSTRUCTION,
            input: [
              {
                type: "image",
                mime_type: geminiImageMime,
                data: geminiImageBase64,
              },
              {
                type: "text",
                text: promptLines,
              },
            ],
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  verification_scratchpad: {
                    type: "string",
                    description:
                      "Private step-by-step math & diagram verification before writing final steps.",
                  },
                  question_number: {
                    type: "string",
                    description: "Question label (e.g. 'Q10' or '12').",
                  },
                  question_summary: {
                    type: "string",
                    description:
                      "1 exact sentence restating what the attached cropped image actually asks.",
                  },
                  strategy_plan: {
                    type: "array",
                    description:
                      "2 to 4 crisp strategy checklist phrases (4-8 words each) showing HOW to solve this question.",
                    items: { type: "string" },
                  },
                  steps: {
                    type: "array",
                    description:
                      "Sequential, legible step-by-step working lines rendered inside a vertical flex stack (no hardcoded coordinates).",
                    items: { type: "string" },
                  },
                  step_meta: {
                    type: "array",
                    description:
                      "Optional parallel array matching steps[] length with mark_tag (e.g. '[M1]', '[A1]', '[B1]', '[1 pt]', '[L3]', '[AG]') and semantic ink tone.",
                    items: {
                      type: "object",
                      properties: {
                        mark_tag: { type: "string" },
                        tone: {
                          type: "string",
                          enum: ["core", "formula", "trap", "answer"],
                        },
                      },
                    },
                  },
                  examiner_trap: {
                    type: "string",
                    description:
                      "Optional 1-sentence 'Watch Out' warning naming the #1 mistake students lose marks on (or empty string).",
                  },
                  mcq_elimination: {
                    type: "object",
                    description:
                      "Populate ONLY for Multiple-Choice (A/B/C/D) questions to drive live distractor cross-out and winning circle.",
                    properties: {
                      correct_option: { type: "string" },
                      options: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            letter: { type: "string" },
                            status: { type: "string", enum: ["correct", "eliminated"] },
                            reason: { type: "string" },
                          },
                          required: ["letter", "status"],
                        },
                      },
                    },
                  },
                  final_answer: {
                    type: "string",
                    description: "Crisp verified final answer(s) with units.",
                  },
                  highlights: {
                    type: "array",
                    description:
                      "Normalized 0.0..1.0 bounding boxes (top-left origin) relative to the CROPPED question image.",
                    items: {
                      type: "object",
                      properties: {
                        x: { type: "number" },
                        y: { type: "number" },
                        width: { type: "number" },
                        height: { type: "number" },
                        tone: { type: "string", enum: ["yellow", "green", "pink", "blue"] },
                        label: { type: "string" },
                        phrase: {
                          type: "string",
                          description:
                            "Exact short verbatim text/number substring from the question so PyMuPDF can snap the highlight box with millimeter accuracy.",
                        },
                      },
                      required: ["x", "y", "width", "height"],
                    },
                  },
                  beats: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        kind: {
                          type: "string",
                          enum: ["intro", "read_line", "diagram", "working", "plot", "answer", "examiner_note"],
                        },
                        spoken_narration: { type: "string" },
                        step_indices: {
                          type: "array",
                          description: "0-based indices into top-level steps revealed on this beat.",
                          items: { type: "integer" },
                        },
                        highlight_indices: {
                          type: "array",
                          description:
                            "0-based indices into top-level highlights illuminated on this beat.",
                          items: { type: "integer" },
                        },
                        diagram_cues: {
                          type: "array",
                          description:
                            "Animated tutor-ink SVG overlays drawn directly on top of the PDF figure, graph, or table in 0.0..1.0 normalized coords (use green for figures/graphs/waves, red for table checkmarks & mark points).",
                          items: {
                            type: "object",
                            properties: {
                              kind: {
                                type: "string",
                                enum: [
                                  "axes",
                                  "line",
                                  "curve",
                                  "arrow",
                                  "dot",
                                  "circle",
                                  "checkmark",
                                  "underline",
                                  "label",
                                ],
                              },
                              x1: { type: "number" },
                              y1: { type: "number" },
                              x2: { type: "number" },
                              y2: { type: "number" },
                              points: {
                                type: "array",
                                description:
                                  "Normalized [[x, y], ...] control points for smooth curves/waves (e.g. inverted stationary wave).",
                                items: {
                                  type: "array",
                                  items: { type: "number" },
                                },
                              },
                              dashed: { type: "boolean" },
                              text: { type: "string" },
                              tone: { type: "string", enum: ["green", "red", "blue", "orange"] },
                              order: { type: "integer" },
                            },
                            required: ["kind", "x1", "y1"],
                          },
                        },
                      },
                      required: ["id", "kind", "spoken_narration"],
                    },
                  },
                },
                required: [
                  "verification_scratchpad",
                  "question_number",
                  "question_summary",
                  "steps",
                  "final_answer",
                  "highlights",
                  "beats",
                ],
              },
            },
          }));
        };

        let parsed: StrictDirectPdfPayload | null = null;
        let modelUsed = "";
        let lastValidationError = "";

        for (let attempt = 0; attempt < 2; attempt++) {
          const { interaction, modelUsed: used } = await requestStrictSplitScreenSolve(
            attempt === 1 ? lastValidationError : undefined
          );
          modelUsed = used;

          let candidateRaw: StrictDirectPdfPayload;
          try {
            candidateRaw = parseJsonPayload<StrictDirectPdfPayload>(interaction.output_text);
          } catch (parseErr) {
            lastValidationError = `Strict JSON parse failed on attempt ${attempt + 1}: ${
              parseErr instanceof Error ? parseErr.message : String(parseErr)
            }`;
            console.error(`[DirectPDF] ${questionNumber} ${lastValidationError}`);
            continue;
          }

          const candidateSteps = Array.isArray(candidateRaw.steps)
            ? candidateRaw.steps.map((s) => String(s || "").trim()).filter(Boolean)
            : [];
          const candidateSummary =
            typeof candidateRaw.question_summary === "string"
              ? candidateRaw.question_summary.trim()
              : "";
          const candidateFinal =
            typeof candidateRaw.final_answer === "string"
              ? candidateRaw.final_answer.trim()
              : "";
          const candidateQNum =
            typeof candidateRaw.question_number === "string" && candidateRaw.question_number.trim()
              ? candidateRaw.question_number.trim()
              : questionNumber;

          const validation = validateSolutionMatchesQuestion({
            question_number: candidateQNum,
            question_summary: candidateSummary,
            steps: candidateSteps,
            final_answer: candidateFinal,
          });

          if (validation.valid) {
            parsed = candidateRaw;
            lastValidationError = "";
            break;
          }

          lastValidationError = validation.reason || "Question-to-solution validation failed.";
          console.warn(
            `[DirectPDF] Validation rejected attempt ${attempt + 1} for ${questionNumber}: ${lastValidationError}`
          );
        }

        // NEVER fall back to a cached or dummy equation — stop and log a clear error!
        if (!parsed) {
          const errMsg = `Refused to render ${questionNumber}: ${
            lastValidationError || "AI output failed strict JSON / question-match validation."
          }`;
          console.error(`[DirectPDF] HARD STOP — ${errMsg}`);
          res.status(422).json({ error: errMsg });
          return;
        }

        const strictQuestionNumber =
          typeof parsed.question_number === "string" && parsed.question_number.trim()
            ? parsed.question_number.trim().slice(0, 24)
            : questionNumber;
        const strictQuestionSummary =
          typeof parsed.question_summary === "string" ? parsed.question_summary.trim().slice(0, 260) : "";
        const strictSteps = Array.isArray(parsed.steps)
          ? parsed.steps.map((s) => String(s || "").trim().slice(0, 240)).filter(Boolean).slice(0, 14)
          : [];
        const strictFinalAnswer =
          typeof parsed.final_answer === "string" ? parsed.final_answer.trim().slice(0, 180) : "";

        if (strictSteps.length === 0 || !strictFinalAnswer) {
          const errMsg = `Refused to render ${questionNumber}: strict JSON output missing non-empty steps or final_answer.`;
          console.error(`[DirectPDF] HARD STOP — ${errMsg}`);
          res.status(422).json({ error: errMsg });
          return;
        }

        // Normalize & clamp all highlight boxes into 0.0..1.0 top-left coordinates relative to the cropped image
        const normalizedHighlights: DirectPdfNormalizedHighlight[] = [];
        const highlightPhrases: string[] = [];
        if (Array.isArray(parsed.highlights)) {
          for (const rh of parsed.highlights.slice(0, 12)) {
            if (!rh || typeof rh !== "object") continue;
            const rec = rh as Record<string, unknown>;
            const norm = normalizeHighlightBox(rec);
            if (norm) {
              normalizedHighlights.push(norm);
              const phraseCandidate =
                typeof rec.phrase === "string" && rec.phrase.trim()
                  ? rec.phrase.trim().slice(0, 90)
                  : typeof rec.label === "string" && rec.label.trim().length >= 2
                    ? rec.label.trim().slice(0, 90)
                    : "";
              highlightPhrases.push(phraseCandidate);
            }
          }
        }

        // Millimeter-exact PyMuPDF phrase-to-box snapping when source paper_id is stored on Dokploy
        const reqPaperId =
          typeof req.body?.paper_id === "string" ? req.body.paper_id.trim() : "";
        const pyRendererBase = resolveInternalRendererBase(
          String(req.body?.renderer_url || process.env.RENDERER_URL || "")
        );
        if (
          reqPaperId &&
          pyRendererBase &&
          normalizedHighlights.length > 0 &&
          highlightPhrases.some((p) => p.length >= 2)
        ) {
          try {
            const locRes = await fetch(
              `${pyRendererBase}/db/papers/${encodeURIComponent(reqPaperId)}/page/${pageNumber}/locate-highlights`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  phrases: highlightPhrases,
                  crop_box_norm: clampedCropBox || undefined,
                }),
                signal: AbortSignal.timeout(8_000),
              }
            );
            if (locRes.ok) {
              const locData = (await locRes.json()) as {
                matches?: Array<{
                  found?: boolean;
                  x?: number;
                  y?: number;
                  width?: number;
                  height?: number;
                }>;
              };
              const matches = Array.isArray(locData.matches) ? locData.matches : [];
              for (let hi = 0; hi < normalizedHighlights.length && hi < matches.length; hi++) {
                const m = matches[hi];
                if (
                  m &&
                  m.found &&
                  Number.isFinite(Number(m.x)) &&
                  Number.isFinite(Number(m.y)) &&
                  Number.isFinite(Number(m.width)) &&
                  Number.isFinite(Number(m.height))
                ) {
                  normalizedHighlights[hi] = {
                    ...normalizedHighlights[hi],
                    x: Math.max(0.008, Math.min(0.95, Number(m.x))),
                    y: Math.max(0.008, Math.min(0.95, Number(m.y))),
                    width: Math.max(0.035, Math.min(0.98, Number(m.width))),
                    height: Math.max(0.025, Math.min(0.35, Number(m.height))),
                  };
                }
              }
            }
          } catch {
            // Gracefully keep Gemini normalized highlight boxes if older container lacks /locate-highlights
          }
        }

        const allowedKinds = new Set<DirectPdfBeat["kind"]>([
          "intro",
          "read_line",
          "diagram",
          "working",
          "plot",
          "answer",
          "examiner_note",
        ]);
        const rawBeats = Array.isArray(parsed.beats) ? parsed.beats : [];
        const cleanBeats: DirectPdfBeat[] = [];

        for (let i = 0; i < rawBeats.length && cleanBeats.length < 16; i++) {
          const b = rawBeats[i] as Record<string, unknown>;
          if (!b || typeof b !== "object") continue;
          const spoken =
            typeof b.spoken_narration === "string" ? b.spoken_narration.trim().slice(0, 600) : "";
          if (!spoken) continue;

          const kindRaw = typeof b.kind === "string" ? (b.kind as DirectPdfBeat["kind"]) : "working";
          const kind: DirectPdfBeat["kind"] = allowedKinds.has(kindRaw) ? kindRaw : "working";

          const stepIndices = Array.isArray(b.step_indices)
            ? b.step_indices
                .map((n) => Math.floor(Number(n)))
                .filter((n) => Number.isInteger(n) && n >= 0 && n < strictSteps.length)
            : [];

          const beatHighlights: DirectPdfNormalizedHighlight[] = [];
          if (Array.isArray(b.highlight_indices)) {
            for (const hIdxRaw of b.highlight_indices) {
              const hIdx = Math.floor(Number(hIdxRaw));
              if (Number.isInteger(hIdx) && hIdx >= 0 && hIdx < normalizedHighlights.length) {
                beatHighlights.push(normalizedHighlights[hIdx]);
              }
            }
          }

          const beatDiagramCues: DirectPdfDiagramCue[] = [];
          const allowedCueKinds = new Set([
            "axes",
            "line",
            "curve",
            "arrow",
            "dot",
            "circle",
            "checkmark",
            "underline",
            "label",
          ]);
          if (Array.isArray(b.diagram_cues)) {
            for (const rawCue of b.diagram_cues.slice(0, 12)) {
              if (!rawCue || typeof rawCue !== "object") continue;
              const c = rawCue as Record<string, unknown>;
              const ck = String(c.kind || "") as DirectPdfDiagramCue["kind"];
              if (!allowedCueKinds.has(ck)) continue;
              const x1 = Number(c.x1);
              const y1 = Number(c.y1);
              if (!Number.isFinite(x1) || !Number.isFinite(y1)) continue;
              const normCoord = (v: number) => (v > 100 ? v / 1000 : v > 1.05 ? v / 100 : v);
              const clampX = (v: number) => Math.max(0.02, Math.min(0.98, normCoord(v)));
              const clampY = (v: number) => Math.max(0.02, Math.min(0.96, normCoord(v)));
              const rawPts = Array.isArray(c.points)
                ? (c.points as unknown[])
                    .filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
                    .slice(0, 24)
                    .map(([px, py]) => [clampX(Number(px)), clampY(Number(py))] as [number, number])
                : undefined;
              const defaultTone = ck === "checkmark" ? "red" : "green";
              const toneStr = String(c.tone || defaultTone);
              beatDiagramCues.push({
                kind: ck,
                x1: clampX(x1),
                y1: clampY(y1),
                x2: Number.isFinite(Number(c.x2)) ? clampX(Number(c.x2)) : undefined,
                y2: Number.isFinite(Number(c.y2)) ? clampY(Number(c.y2)) : undefined,
                points: rawPts && rawPts.length >= 2 ? rawPts : undefined,
                dashed: c.dashed === true,
                text: typeof c.text === "string" ? c.text.trim().slice(0, 38) : undefined,
                tone:
                  toneStr === "blue" || toneStr === "green" || toneStr === "orange" || toneStr === "red"
                    ? toneStr
                    : defaultTone,
                order: Number.isFinite(Number(c.order)) ? Math.round(Number(c.order)) : undefined,
              });
            }
          }

          cleanBeats.push({
            id: typeof b.id === "string" && b.id.trim() ? b.id.trim().slice(0, 32) : `beat_${i + 1}`,
            kind,
            spoken_narration: spoken,
            focus_y_pct: 50,
            step_indices: stepIndices.length > 0 ? stepIndices : undefined,
            highlights: beatHighlights.length > 0 ? beatHighlights : undefined,
            diagram_cues: beatDiagramCues.length > 0 ? beatDiagramCues : undefined,
          });
        }

        if (cleanBeats.length === 0) {
          const errMsg = `Refused to render ${questionNumber}: Gemini returned zero valid narration beats.`;
          console.error(`[DirectPDF] HARD STOP — ${errMsg}`);
          res.status(422).json({ error: errMsg });
          return;
        }

        // If highlights exist but beat 1 didn't link any, attach first 2 normalized highlights to Beat 1
        if (normalizedHighlights.length > 0 && cleanBeats.every((b) => !b.highlights?.length)) {
          cleanBeats[0].highlights = normalizedHighlights.slice(0, 3);
        }

        const cleanStrategyPlan = Array.isArray(parsed.strategy_plan)
          ? parsed.strategy_plan.map((s) => String(s || "").trim().slice(0, 90)).filter(Boolean).slice(0, 4)
          : [];
        const cleanStepMeta: DirectPdfStepMeta[] = Array.isArray(parsed.step_meta)
          ? parsed.step_meta.slice(0, 14).map((m) => {
              const obj = m && typeof m === "object" ? (m as Record<string, unknown>) : {};
              const rawTone = String(obj.tone || "");
              const tone: DirectPdfStepMeta["tone"] =
                rawTone === "formula" || rawTone === "trap" || rawTone === "answer" || rawTone === "core"
                  ? rawTone
                  : "core";
              return {
                mark_tag: typeof obj.mark_tag === "string" ? obj.mark_tag.trim().slice(0, 14) : "",
                tone,
              };
            })
          : [];
        const cleanExaminerTrap =
          typeof parsed.examiner_trap === "string" ? parsed.examiner_trap.trim().slice(0, 180) : "";

        // Guarantee the bottom Examiner Note is ALWAYS narrated aloud as its own closing beat!
        if (cleanExaminerTrap) {
          const hasExplicitNoteBeat = cleanBeats.some((b) => b.kind === "examiner_note");
          const lastSpokenLower = (cleanBeats[cleanBeats.length - 1]?.spoken_narration || "").toLowerCase();
          const trapKeyPhrase = cleanExaminerTrap.toLowerCase().slice(0, 26);
          if (!hasExplicitNoteBeat && (!trapKeyPhrase || !lastSpokenLower.includes(trapKeyPhrase))) {
            const spokenNote = buildSpokenExaminerNoteLine(cleanExaminerTrap, narrationLanguage);
            if (spokenNote) {
              cleanBeats.push({
                id: `beat_note_${cleanBeats.length + 1}`,
                kind: "examiner_note",
                spoken_narration: spokenNote,
                focus_y_pct: 90,
              });
            }
          }
        }
        let cleanMcqElim: DirectPdfMcqElimination | null = null;
        if (parsed.mcq_elimination && typeof parsed.mcq_elimination === "object") {
          const rawMcq = parsed.mcq_elimination as Record<string, unknown>;
          const rawOpts = Array.isArray(rawMcq.options) ? rawMcq.options : [];
          const optsList = rawOpts
            .map((o) => {
              const item = o && typeof o === "object" ? (o as Record<string, unknown>) : {};
              return {
                letter: String(item.letter || "").trim().toUpperCase().slice(0, 2),
                status: (item.status === "correct" ? "correct" : "eliminated") as
                  | "correct"
                  | "eliminated",
                reason: typeof item.reason === "string" ? item.reason.trim().slice(0, 72) : "",
              };
            })
            .filter((o) => /^[A-E]$/.test(o.letter));
          if (optsList.length >= 2) {
            cleanMcqElim = {
              correct_option:
                typeof rawMcq.correct_option === "string"
                  ? rawMcq.correct_option.trim().toUpperCase().slice(0, 2)
                  : undefined,
              options: optsList,
            };
          }
        }

        // Query PyMuPDF Blank-Space & Dotted-Answer-Line zones so handwriting writes DIRECTLY on the real PDF!
        let writableZones: DirectPdfWritableZone[] = [];
        let dottedLines: DirectPdfDottedLine[] = [];
        let answerLine: DirectPdfDottedLine | null = null;
        if (reqPaperId && pyRendererBase) {
          try {
            const wzRes = await fetch(
              `${pyRendererBase}/db/papers/${encodeURIComponent(reqPaperId)}/page/${pageNumber}/writable-zones`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  question_box: clampedCropBox || undefined,
                }),
                signal: AbortSignal.timeout(8_000),
              }
            );
            if (wzRes.ok) {
              const wzData = (await wzRes.json()) as {
                working_zones?: DirectPdfWritableZone[];
                dotted_lines?: DirectPdfDottedLine[];
                answer_line?: DirectPdfDottedLine | null;
              };
              if (Array.isArray(wzData.working_zones)) writableZones = wzData.working_zones;
              if (Array.isArray(wzData.dotted_lines)) dottedLines = wzData.dotted_lines;
              if (wzData.answer_line) answerLine = wzData.answer_line;
            }
          } catch {
            // Older Dokploy container (< v5.6.0): cleanly falls back to card-free GoodNotes split paper
          }
        }

        const requestedPdfLayoutMode: "on_paper" | "split_whiteboard" =
          req.body?.pdf_layout_mode === "split_whiteboard" ? "split_whiteboard" : "on_paper";
        const customStrokes: DirectPdfCustomStroke[] = Array.isArray(req.body?.custom_strokes)
          ? (req.body.custom_strokes as DirectPdfCustomStroke[]).slice(0, 120)
          : [];

        const overflowPlan = computeDirectPdfOverflowPlan(cleanBeats, clampedCropBox);
        const compiledHtml = buildDirectPdfPaperHtml({
          paperTitle,
          questionNumber: strictQuestionNumber,
          questionTitle,
          pageNumber,
          pageImageDataUrl,
          croppedQuestionImageDataUrl: activeCropDataUrl || undefined,
          questionSummary: strictQuestionSummary,
          steps: strictSteps,
          stepMeta: cleanStepMeta,
          strategyPlan: cleanStrategyPlan,
          examinerTrap: cleanExaminerTrap || undefined,
          mcqElimination: cleanMcqElim,
          finalAnswer: strictFinalAnswer,
          examBoard: examProfile.boardConfig.id,
          examBoardBadge: examProfile.badgeLabel,
          paperArchetype: examProfile.archetypeConfig.id,
          writingStyle,
          inkPalette,
          showMarkBadges,
          questionBox: clampedCropBox,
          writableZones,
          dottedLines,
          answerLine,
          customStrokes,
          layoutMode: requestedPdfLayoutMode,
          penStyle,
          paperStyle: rawPaperStyle,
          cameraMode,
          aspectRatio,
          isRtl: isRtlScript,
          debugBoxes,
          beats: cleanBeats,
        });

        const narrationBeats = cleanBeats.map((b) =>
          normalizeTutorSpeechForTts(b.spoken_narration, narrationLanguage)
        );
        const joinedNarration = narrationBeats.join(" ");

        res.json({
          question_number: strictQuestionNumber,
          question_summary: strictQuestionSummary,
          steps: strictSteps,
          step_meta: cleanStepMeta,
          examiner_trap: cleanExaminerTrap || undefined,
          final_answer: strictFinalAnswer,
          highlights: normalizedHighlights,
          title: `${strictQuestionNumber}: ${questionTitle}`,
          role: "derivation",
          engine: "motion_html",
          scene_type: "2d",
          visual_engine: "manim_2d",
          visual_plan: strictQuestionSummary,
          answer_summary: strictFinalAnswer,
          narration: joinedNarration,
          narration_beats: narrationBeats,
          manim_code: compiledHtml,
          overflow_sheets_count: overflowPlan.overflowSheetCount,
          model_used: modelUsed,
          plan_data: {
            engine: "direct_pdf",
            question_number: strictQuestionNumber,
            question_summary: strictQuestionSummary,
            steps: strictSteps,
            final_answer: strictFinalAnswer,
            highlights: normalizedHighlights,
            cropped_image_data_url: activeCropDataUrl || undefined,
            debug_boxes: debugBoxes,
            beats: cleanBeats,
            question_box: clampedCropBox,
            page_number: pageNumber,
            overflow_sheets_count: overflowPlan.overflowSheetCount,
          },
        });
        return;
      }

      // === PATH A: REAL HANDWRITING BEAT-SYNCED NOTEBOOK PAPER ENGINE ===
      if (solverEngine === "paper_html") {
        const inputBlocks: Array<
          | { type: "image"; mime_type: string; data: string }
          | { type: "text"; text: string }
        > = [];

        if (croppedImageBase64 && croppedImageMime) {
          inputBlocks.push({
            type: "image",
            mime_type: croppedImageMime,
            data: croppedImageBase64,
          });
        }

        inputBlocks.push({
          type: "text",
          text: [
            `Solve this exam paper question step-by-step for the Real Handwriting Paper Tutor Engine.`,
            ``,
            `Paper Title: ${paperTitle}`,
            `Subject: ${subject}`,
            `Question Number: ${questionNumber}`,
            `Question Topic: ${questionTitle}`,
            `Full Question: ${questionText.slice(0, 2400)}`,
            diagramDescription ? `Figure / Diagram Note: ${diagramDescription}` : "",
            croppedImageDataUrl
              ? `CROPPED EXAM FIGURE ATTACHED ABOVE: Inspect EVERY detail of this image carefully! Count all tick marks/intervals on gauges or graphs and verify exterior vs interior angles before writing any numbers. Include 1 to 2 "figure_annotate" beats with exact 0..100% annotations drawn directly on the figure. If the question asks to CONSTRUCT a triangle/bisector/shape with ruler and compasses, ALSO include "geometry_draw" beats with real "construction_steps" (compass arcs + sides) on the 640x340 drafting board!`
              : `NO CROPPED FIGURE ATTACHED: If this question involves geometry, angles, triangles, circles, compass constructions, graphs, forces, or charts, include 1 to 2 "geometry_draw" beats with "construction_steps" on the 640x340 drafting board so the student watches the figure being drawn step-by-step.`,
            `Aspect Ratio: ${aspectRatio}`,
            `Narration Language: ${narrationLanguage}`,
            personaGuidance,
            `RTL Mode: ${isRtlScript ? "true" : "false"}`,
            explainQuestionFirst
              ? `EXPLAIN & HIGHLIGHT QUESTION FIRST (MANDATORY BEAT 1): Beat 1 (kind: "question") MUST explain what the question is asking in ${narrationLanguage}, include 2 to 5 exact verbatim substrings from the Full Question in "question_highlights" so the live yellow highlighter sweeps over those exact words as you speak, end Beat 1 spoken_narration with a natural transition in ${narrationLanguage} (like "Now, let's start solving it step by step."), and leave handwriting_lines EMPTY on Beat 1! Start Step 1 working on Beat 2.`
              : `Explain-Question-First Mode: OFF (you may begin solving directly in Beat 1).`,
            ``,
            `First verify EVERY calculation privately in "verification_scratchpad", then generate 4 to 10 crisp, beat-synced teaching beats in strictly valid JSON.`,
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const { interaction, modelUsed } = await runPaperInteractionWithFallback(
          ai,
          solveModelChain,
          (model) => ({
            model,
            system_instruction: REAL_PAPER_TUTOR_SYSTEM_INSTRUCTION,
            input: inputBlocks,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  verification_scratchpad: {
                    type: "string",
                    description:
                      "Private step-by-step math verification (double-check all numbers, units, and sub-parts before writing beats).",
                  },
                  title: {
                    type: "string",
                    description: "Scene title (e.g. 'Q4: Reading the Fuel Gauge & Pie Chart').",
                  },
                  visual_plan: {
                    type: "string",
                    description: "One-sentence overview of how this question is solved on paper.",
                  },
                  answer_summary: {
                    type: "string",
                    description: "Crisp verified final answer(s).",
                  },
                  beats: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        kind: {
                          type: "string",
                          enum: [
                            "question",
                            "figure_intro",
                            "figure_annotate",
                            "geometry_draw",
                            "step",
                            "equation",
                            "answer",
                          ],
                        },
                        heading: {
                          type: "string",
                          description: "Short neat handwritten step label like 'Step 1: Find the angle' or 'Final Answer'.",
                        },
                        spoken_narration: {
                          type: "string",
                          description:
                            "1-2 natural spoken sentences (~12-38 words) in the requested narration language explaining ONLY this beat.",
                        },
                        question_highlights: {
                          type: "array",
                          description:
                            "For Beat 1 (kind: 'question'), 2 to 5 exact verbatim substrings from the printed question text to highlight live with a yellow marker while explaining the question.",
                          items: { type: "string" },
                        },
                        handwriting_lines: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              text: { type: "string" },
                              tone: {
                                type: "string",
                                enum: ["ink", "accent", "answer", "muted"],
                              },
                              underline: { type: "boolean" },
                            },
                            required: ["text"],
                          },
                        },
                        annotations: {
                          type: "array",
                          description:
                            "Live pen annotations drawn directly over the cropped exam screenshot using 0..100 percentage coordinates.",
                          items: {
                            type: "object",
                            properties: {
                              type: {
                                type: "string",
                                enum: [
                                  "circle",
                                  "line",
                                  "dashed_line",
                                  "arrow",
                                  "label",
                                  "highlight_box",
                                  "angle_arc",
                                ],
                              },
                              cx: { type: "number" },
                              cy: { type: "number" },
                              r: { type: "number" },
                              x: { type: "number" },
                              y: { type: "number" },
                              w: { type: "number" },
                              h: { type: "number" },
                              x1: { type: "number" },
                              y1: { type: "number" },
                              x2: { type: "number" },
                              y2: { type: "number" },
                              start_deg: { type: "number" },
                              end_deg: { type: "number" },
                              text: { type: "string" },
                              label: { type: "string" },
                              color: { type: "string" },
                            },
                            required: ["type"],
                          },
                        },
                        construction_steps: {
                          type: "array",
                          description:
                            "Geometric construction primitives drawn on the 640x340 drafting canvas (x: 40..600, y: 30..310).",
                          items: {
                            type: "object",
                            properties: {
                              type: {
                                type: "string",
                                enum: [
                                  "line",
                                  "arc",
                                  "circle",
                                  "dot",
                                  "angle",
                                  "polygon",
                                  "text",
                                ],
                              },
                              x1: { type: "number" },
                              y1: { type: "number" },
                              x2: { type: "number" },
                              y2: { type: "number" },
                              cx: { type: "number" },
                              cy: { type: "number" },
                              r: { type: "number" },
                              x: { type: "number" },
                              y: { type: "number" },
                              start_deg: { type: "number" },
                              end_deg: { type: "number" },
                              dashed: { type: "boolean" },
                              compass_tick: { type: "boolean" },
                              points: {
                                type: "array",
                                items: {
                                  type: "array",
                                  items: { type: "number" },
                                },
                              },
                              text: { type: "string" },
                              label: { type: "string" },
                              color: { type: "string" },
                              fill: { type: "string" },
                            },
                            required: ["type"],
                          },
                        },
                      },
                      required: ["id", "kind", "spoken_narration"],
                    },
                  },
                },
                required: [
                  "verification_scratchpad",
                  "title",
                  "visual_plan",
                  "answer_summary",
                  "beats",
                ],
              },
            },
          })
        );

        const parsed = parseJsonPayload<{
          title?: unknown;
          visual_plan?: unknown;
          answer_summary?: unknown;
          beats?: unknown[];
        }>(interaction.output_text);

        const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
          const n = Number(v);
          return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
        };

        const sanitizeColor = (v: unknown): string | undefined => {
          if (typeof v !== "string") return undefined;
          const t = v.trim();
          return /^#[0-9a-fA-F]{3,8}$/.test(t) ? t : undefined;
        };

        const allowedKinds = new Set<PaperSolutionBeat["kind"]>([
          "question",
          "figure_intro",
          "figure_annotate",
          "geometry_draw",
          "step",
          "equation",
          "answer",
        ]);

        const rawBeats = Array.isArray(parsed.beats) ? parsed.beats : [];
        const cleanBeats: PaperSolutionBeat[] = [];

        for (let i = 0; i < rawBeats.length && cleanBeats.length < 12; i++) {
          const b = rawBeats[i] as Record<string, unknown>;
          if (!b || typeof b !== "object") continue;
          const spoken =
            typeof b.spoken_narration === "string" ? b.spoken_narration.trim().slice(0, 600) : "";
          if (!spoken) continue;

          const kindRaw = typeof b.kind === "string" ? (b.kind as PaperSolutionBeat["kind"]) : "step";
          const kind: PaperSolutionBeat["kind"] = allowedKinds.has(kindRaw) ? kindRaw : "step";

          const lines: PaperHandwritingLine[] = [];
          if (Array.isArray(b.handwriting_lines)) {
            for (const rawLine of b.handwriting_lines.slice(0, 6)) {
              const l = rawLine as Record<string, unknown>;
              const txt = typeof l?.text === "string" ? l.text.trim().slice(0, 140) : "";
              if (!txt) continue;
              const tone =
                l.tone === "accent" || l.tone === "answer" || l.tone === "muted" ? l.tone : "ink";
              lines.push({
                text: txt,
                tone,
                underline: Boolean(l.underline),
              });
            }
          }

          const annotations: PaperAnnotationItem[] = [];
          if (croppedImageDataUrl && Array.isArray(b.annotations)) {
            for (const rawAnn of b.annotations.slice(0, 8)) {
              const a = rawAnn as Record<string, unknown>;
              if (!a || typeof a.type !== "string") continue;
              const color = sanitizeColor(a.color);
              const label = typeof a.label === "string" ? a.label.trim().slice(0, 48) : undefined;
              if (a.type === "circle") {
                annotations.push({
                  type: "circle",
                  cx: clampNum(a.cx, 2, 98, 50),
                  cy: clampNum(a.cy, 2, 98, 50),
                  r: clampNum(a.r, 2, 42, 7),
                  color,
                  label,
                });
              } else if (a.type === "line" || a.type === "dashed_line" || a.type === "arrow") {
                annotations.push({
                  type: a.type,
                  x1: clampNum(a.x1, 1, 99, 15),
                  y1: clampNum(a.y1, 1, 99, 50),
                  x2: clampNum(a.x2, 1, 99, 85),
                  y2: clampNum(a.y2, 1, 99, 50),
                  color,
                  label,
                });
              } else if (a.type === "label") {
                const text = typeof a.text === "string" ? a.text.trim().slice(0, 60) : "";
                if (text) {
                  annotations.push({
                    type: "label",
                    x: clampNum(a.x, 3, 95, 50),
                    y: clampNum(a.y, 5, 96, 50),
                    text,
                    color,
                  });
                }
              } else if (a.type === "highlight_box") {
                annotations.push({
                  type: "highlight_box",
                  x: clampNum(a.x, 1, 95, 20),
                  y: clampNum(a.y, 1, 95, 20),
                  w: clampNum(a.w, 3, 96, 20),
                  h: clampNum(a.h, 3, 96, 12),
                  color,
                });
              } else if (a.type === "angle_arc") {
                annotations.push({
                  type: "angle_arc",
                  cx: clampNum(a.cx, 4, 96, 50),
                  cy: clampNum(a.cy, 4, 96, 50),
                  r: clampNum(a.r, 3, 35, 10),
                  start_deg: clampNum(a.start_deg, -360, 360, 0),
                  end_deg: clampNum(a.end_deg, -360, 360, 60),
                  color,
                  label,
                });
              }
            }
          }

          const constructionSteps: PaperConstructionItem[] = [];
          if (Array.isArray(b.construction_steps)) {
            for (const rawStep of b.construction_steps.slice(0, 12)) {
              const s = rawStep as Record<string, unknown>;
              if (!s || typeof s.type !== "string") continue;
              const color = sanitizeColor(s.color);
              const fill = sanitizeColor(s.fill);
              const label = typeof s.label === "string" ? s.label.trim().slice(0, 48) : undefined;
              if (s.type === "line") {
                constructionSteps.push({
                  type: "line",
                  x1: clampNum(s.x1, 15, 625, 80),
                  y1: clampNum(s.y1, 15, 325, 260),
                  x2: clampNum(s.x2, 15, 625, 520),
                  y2: clampNum(s.y2, 15, 325, 260),
                  color,
                  dashed: Boolean(s.dashed),
                  label,
                });
              } else if (s.type === "arc") {
                constructionSteps.push({
                  type: "arc",
                  cx: clampNum(s.cx, 20, 620, 320),
                  cy: clampNum(s.cy, 20, 320, 180),
                  r: clampNum(s.r, 12, 260, 90),
                  start_deg: clampNum(s.start_deg, -360, 360, -40),
                  end_deg: clampNum(s.end_deg, -360, 360, 40),
                  color,
                  compass_tick: s.compass_tick !== false,
                  label,
                });
              } else if (s.type === "circle") {
                constructionSteps.push({
                  type: "circle",
                  cx: clampNum(s.cx, 20, 620, 320),
                  cy: clampNum(s.cy, 20, 320, 170),
                  r: clampNum(s.r, 10, 150, 80),
                  color,
                  fill,
                  label,
                });
              } else if (s.type === "dot") {
                constructionSteps.push({
                  type: "dot",
                  x: clampNum(s.x, 15, 625, 320),
                  y: clampNum(s.y, 15, 325, 170),
                  color,
                  label,
                });
              } else if (s.type === "angle") {
                constructionSteps.push({
                  type: "angle",
                  cx: clampNum(s.cx, 20, 620, 200),
                  cy: clampNum(s.cy, 20, 320, 240),
                  r: clampNum(s.r, 12, 90, 36),
                  start_deg: clampNum(s.start_deg, -360, 360, -60),
                  end_deg: clampNum(s.end_deg, -360, 360, 0),
                  color,
                  label,
                });
              } else if (s.type === "polygon" && Array.isArray(s.points) && s.points.length >= 3) {
                const pts: Array<[number, number]> = [];
                for (const pt of s.points.slice(0, 12)) {
                  if (Array.isArray(pt) && pt.length >= 2) {
                    pts.push([clampNum(pt[0], 15, 625, 320), clampNum(pt[1], 15, 325, 170)]);
                  }
                }
                if (pts.length >= 3) {
                  constructionSteps.push({ type: "polygon", points: pts, color, fill });
                }
              } else if (s.type === "text") {
                const text = typeof s.text === "string" ? s.text.trim().slice(0, 60) : "";
                if (text) {
                  constructionSteps.push({
                    type: "text",
                    x: clampNum(s.x, 15, 615, 320),
                    y: clampNum(s.y, 18, 325, 170),
                    text,
                    color,
                  });
                }
              }
            }
          }

          const questionHighlights: string[] = [];
          if (Array.isArray(b.question_highlights)) {
            for (const rawHl of b.question_highlights.slice(0, 6)) {
              const phrase = typeof rawHl === "string" ? rawHl.trim().slice(0, 90) : "";
              if (phrase.length >= 2) {
                questionHighlights.push(phrase);
              }
            }
          }

          cleanBeats.push({
            id: typeof b.id === "string" && b.id.trim() ? b.id.trim().slice(0, 32) : `beat_${i + 1}`,
            kind,
            heading: typeof b.heading === "string" && b.heading.trim() ? b.heading.trim().slice(0, 90) : undefined,
            spoken_narration: spoken,
            question_highlights: questionHighlights.length > 0 ? questionHighlights : undefined,
            handwriting_lines: lines.length > 0 ? lines : undefined,
            annotations: annotations.length > 0 ? annotations : undefined,
            construction_steps: constructionSteps.length > 0 ? constructionSteps : undefined,
          });
        }

        if (cleanBeats.length === 0) {
          res.status(502).json({
            error: `Gemini returned an empty paper walkthrough for ${questionNumber}. Please try again.`,
          });
          return;
        }

        const hasConstruction = cleanBeats.some(
          (b) => Array.isArray(b.construction_steps) && b.construction_steps.length > 0
        );
        const figureMode: "cropped_image" | "geometric_construction" | "none" = croppedImageDataUrl
          ? "cropped_image"
          : hasConstruction
            ? "geometric_construction"
            : "none";

        const compiledHtml = buildRealPaperHtml({
          paperTitle,
          questionNumber,
          questionTitle,
          questionText,
          paperStyle,
          penStyle,
          writingStyle,
          aspectRatio,
          isRtl: isRtlScript,
          figureMode,
          croppedImageDataUrl: croppedImageDataUrl || undefined,
          beats: cleanBeats,
        });

        const narrationBeats = cleanBeats.map((b) =>
          normalizeTutorSpeechForTts(b.spoken_narration, narrationLanguage)
        );
        const joinedNarration = narrationBeats.join(" ");

        res.json({
          title:
            typeof parsed.title === "string" && parsed.title.trim()
              ? parsed.title.trim()
              : `${questionNumber}: ${questionTitle}`,
          role: "derivation",
          engine: "motion_html",
          scene_type: "2d",
          visual_engine: "manim_2d",
          visual_plan:
            typeof parsed.visual_plan === "string" && parsed.visual_plan.trim()
              ? parsed.visual_plan.trim()
              : `Beat-synced real handwriting solution on ${paperStyle} for ${questionNumber}.`,
          answer_summary:
            typeof parsed.answer_summary === "string" ? parsed.answer_summary.trim() : "",
          narration: joinedNarration,
          narration_beats: narrationBeats,
          manim_code: compiledHtml,
          model_used: modelUsed,
          plan_data: {
            engine: "paper_html",
            beats: cleanBeats,
            figure_mode: figureMode,
          },
        });
        return;
      }

      // === PATH B: CLASSIC MANIM PAPER & PEN ENGINE ===
      const manimInputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (croppedImageBase64 && croppedImageMime) {
        manimInputBlocks.push({
          type: "image",
          mime_type: croppedImageMime,
          data: croppedImageBase64,
        });
      } else if (pageImageBase64 && pageImageMime) {
        manimInputBlocks.push({
          type: "image",
          mime_type: pageImageMime,
          data: pageImageBase64,
        });
      }

      manimInputBlocks.push({
        type: "text",
        text: [
          `Solve this exam paper question step-by-step on animated paper with a writing pen.`,
          ``,
          `Paper Title: ${paperTitle}`,
          `Subject: ${subject}`,
          `Question Number: ${questionNumber}`,
          `Question Topic: ${questionTitle}`,
          `Full Question: ${questionText.slice(0, 2200)}`,
          diagramDescription ? `Diagram in Question: ${diagramDescription}` : "",
          manimInputBlocks.length > 0
            ? `EXAM PAGE / FIGURE IMAGE ATTACHED ABOVE: Inspect EVERY coordinate, tick mark, angle, graph scale, fuel gauge division, and diagram label directly from this real image before writing any math! NEVER guess or fabricate graph/gauge values.`
            : "",
          `Paper Style (pass exact string to setup_paper): "${paperStyle}"`,
          `Pen Style (pass exact string to build_writing_pen): "${penStyle}"`,
          `RTL Text Mode (pass exact boolean to setup_paper, paper_text, pen_write): ${isRtlScript ? "True" : "False"}`,
          `Aspect Ratio: ${aspectRatio}`,
          `Narration Language: ${narrationLanguage}`,
          personaGuidance,
          explainQuestionFirst
            ? `EXPLAIN QUESTION FIRST: Begin your narration and opening animation by clearly explaining what the question is asking in ${narrationLanguage}, sweeping a subtle translucent yellow highlight bar behind the key given values/words in the question statement, and then naturally transitioning into solving ("Now, let's start solving it step by step." or natural equivalent in ${narrationLanguage}).`
            : "",
          ``,
          `Remember: first verify all math, symmetry, angles, and diagram readings privately in verification_scratchpad, keep zero text/diagram overlaps (left text zone + right diagram zone in 16:9), call scroll_paper_if_needed(..., margin=1.55) so subtitles never cover the answer box, spell out algebra in narration, and never self-correct aloud.`,
          `Return strictly valid JSON matching the schema.`,
        ]
          .filter(Boolean)
          .join("\n"),
      });

      const { interaction } = await runPaperInteractionWithFallback(
        ai,
        solveModelChain,
        (model) => ({
          model,
          system_instruction: PAPER_PEN_SOLVER_SYSTEM_INSTRUCTION,
          input: manimInputBlocks,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                verification_scratchpad: {
                  type: "string",
                  description: "Private double-checked math working before generating narration and code.",
                },
                title: {
                  type: "string",
                  description: "Scene title (e.g. 'Q1: Solve Quadratic Equation').",
                },
                visual_plan: {
                  type: "string",
                  description: "One-sentence summary of the paper-and-pen step-by-step walkthrough.",
                },
                answer_summary: {
                  type: "string",
                  description: "Crisp final answer (e.g. 'x = 4 or x = -2').",
                },
                narration: {
                  type: "string",
                  description:
                    "Warm, clear step-by-step teacher voiceover in the requested narration language without markdown or stage directions.",
                },
                manim_code: {
                  type: "string",
                  description:
                    "Complete Manim CE Python script defining class GeneratedScene(MovingCameraScene) using the Paper & Pen helpers.",
                },
              },
              required: [
                "verification_scratchpad",
                "title",
                "visual_plan",
                "answer_summary",
                "narration",
                "manim_code",
              ],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        title?: unknown;
        visual_plan?: unknown;
        answer_summary?: unknown;
        narration?: unknown;
        manim_code?: unknown;
      }>(interaction.output_text);

      if (
        typeof parsed.narration !== "string" ||
        !parsed.narration.trim() ||
        typeof parsed.manim_code !== "string" ||
        !parsed.manim_code.trim()
      ) {
        res.status(502).json({
          error: `Gemini returned an incomplete solution for ${questionNumber}. Please try again.`,
        });
        return;
      }

      const fullRunnableCode = injectPaperPenPrelude(parsed.manim_code);

      res.json({
        title:
          typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : `${questionNumber}: ${questionTitle}`,
        role: "derivation",
        engine: "manim",
        scene_type: "2d",
        visual_engine: "manim_2d",
        visual_plan:
          typeof parsed.visual_plan === "string" && parsed.visual_plan.trim()
            ? parsed.visual_plan.trim()
            : `Step-by-step writing-pen solution on ${paperStyle} for ${questionNumber}.`,
        answer_summary:
          typeof parsed.answer_summary === "string" ? parsed.answer_summary.trim() : "",
        narration: parsed.narration.trim(),
        manim_code: fullRunnableCode,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // #1 Prompt-Based Scene Editor: Edit active scene narration & code (Manim Python OR Motion HTML)
  app.post("/api/edit-scene", async (req: Request, res: Response) => {
    try {
      const instruction =
        typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
      const narration = typeof req.body?.narration === "string" ? req.body.narration.trim() : "";
      const manimCode = typeof req.body?.manim_code === "string" ? req.body.manim_code.trim() : "";
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "Explainer Scene";
      const engine: "manim" | "motion_html" =
        req.body?.engine === "motion_html" ? "motion_html" : "manim";
      const isRtl = Boolean(req.body?.is_rtl);
      const sceneType = req.body?.scene_type === "3d" ? "3d" : "2d";
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : "16:9";
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";

      if (!instruction) {
        res.status(400).json({ error: "Please enter what you would like to change in this scene." });
        return;
      }
      if (!narration && !manimCode) {
        res.status(400).json({ error: "Generate or write a scene first before editing with AI." });
        return;
      }

      const isPaperPenScene =
        engine === "manim" &&
        (manimCode.includes("def setup_paper(") || manimCode.includes("MovingCameraScene"));

      const ai = getGeminiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: EDIT_SCENE_SYSTEM_INSTRUCTION,
          input: [
            `Apply the user's editing prompt to this ${engine === "motion_html" ? "Motion HTML/CSS/JS" : "Manim Python"} scene.`,
            ``,
            `User Edit Request: ${instruction.slice(0, 1500)}`,
            `Target Render Engine: ${engine}${engine === "motion_html" ? " (output complete self-contained <!DOCTYPE html> with zero external links)" : " (output runnable Manim CE Python)"}`,
            `Scene Title: ${title.slice(0, 120)}`,
            `Scene Type: ${engine === "motion_html" ? "Motion HTML5 Graphic" : isPaperPenScene ? "MovingCameraScene (Paper & Writing Pen)" : sceneType === "3d" ? "ThreeDScene (3D)" : "Scene (2D)"}`,
            `Aspect Ratio: ${aspectRatio}`,
            `Text Direction: ${isRtl || /arabic|urdu/i.test(narrationLanguage) ? "RTL (dir=\"rtl\" for Arabic/Urdu)" : "LTR"}`,
            `Narration Language: ${narrationLanguage}`,
            ``,
            `--- CURRENT NARRATION ---`,
            narration.slice(0, 6000) || "(none)",
            ``,
            `--- CURRENT SCENE CODE ---`,
            manimCode.slice(0, 24000) || "(none)",
            ``,
            `Return strictly valid JSON with "narration", "manim_code", "visual_plan", and "edit_summary".`,
          ].join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                narration: {
                  type: "string",
                  description: "Updated plain natural voiceover narration.",
                },
                manim_code: {
                  type: "string",
                  description:
                    engine === "motion_html"
                      ? "Complete updated self-contained <!DOCTYPE html> document."
                      : "Complete updated runnable Manim CE Python code.",
                },
                visual_plan: {
                  type: "string",
                  description: "Updated 1-sentence visual summary.",
                },
                edit_summary: {
                  type: "string",
                  description: "Concise 1-sentence summary of the edits applied.",
                },
              },
              required: ["narration", "manim_code", "visual_plan", "edit_summary"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        narration?: unknown;
        manim_code?: unknown;
        visual_plan?: unknown;
        edit_summary?: unknown;
      }>(interaction.output_text);

      if (
        typeof parsed.narration !== "string" ||
        !parsed.narration.trim() ||
        typeof parsed.manim_code !== "string" ||
        !parsed.manim_code.trim()
      ) {
        res.status(502).json({
          error: "Gemini returned an incomplete edited scene. Please try again.",
        });
        return;
      }

      let finalCode = parsed.manim_code.trim();
      if (isPaperPenScene && finalCode.includes("setup_paper(")) {
        finalCode = injectPaperPenPrelude(finalCode);
      }

      res.json({
        narration: parsed.narration.trim(),
        manim_code: finalCode,
        visual_plan:
          typeof parsed.visual_plan === "string" && parsed.visual_plan.trim()
            ? parsed.visual_plan.trim()
            : undefined,
        edit_summary:
          typeof parsed.edit_summary === "string" && parsed.edit_summary.trim()
            ? parsed.edit_summary.trim()
            : "Applied your prompt edits to the scene script and animation.",
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // #2 AI Prompt-to-Edit-Plan for MP4 Video Editor (strictly structured JSON — never raw shell commands)
  app.post("/api/plan-video-edit", async (req: Request, res: Response) => {
    try {
      const instruction =
        typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
      const durationSec = Math.max(
        1,
        Math.min(7200, Number(req.body?.video_duration_sec) || 30)
      );
      const videoName =
        typeof req.body?.video_name === "string" ? req.body.video_name.trim().slice(0, 100) : "Video";
      const currentPlan =
        req.body?.current_plan && typeof req.body.current_plan === "object"
          ? req.body.current_plan
          : {};

      if (!instruction) {
        res.status(400).json({ error: "Please type an editing instruction for your video." });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: PLAN_VIDEO_EDIT_SYSTEM_INSTRUCTION,
          input: [
            `Video Name: ${videoName}`,
            `Video Total Duration: ${durationSec.toFixed(1)} seconds`,
            `Current Edit Plan JSON: ${JSON.stringify(currentPlan).slice(0, 2000)}`,
            ``,
            `User Editing Prompt: ${instruction.slice(0, 1500)}`,
            ``,
            `Return the complete updated JSON edit plan matching the schema.`,
          ].join("\n"),
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                trim_start: { type: "number" },
                trim_end: { type: ["number", "null"] },
                speed: { type: "number" },
                volume: { type: "number" },
                brightness: { type: "number" },
                contrast: { type: "number" },
                saturation: { type: "number" },
                title_text: { type: "string" },
                title_position: { type: "string", enum: ["top", "bottom", "center"] },
                subtitle_text: { type: "string" },
                burn_captions: { type: "boolean" },
                fade_in_sec: { type: "number" },
                fade_out_sec: { type: "number" },
                aspect_crop: { type: "string", enum: ["original", "16:9", "9:16", "1:1"] },
                edit_summary: { type: "string" },
              },
              required: [
                "trim_start",
                "speed",
                "volume",
                "brightness",
                "contrast",
                "saturation",
                "title_text",
                "title_position",
                "subtitle_text",
                "burn_captions",
                "fade_in_sec",
                "fade_out_sec",
                "aspect_crop",
                "edit_summary",
              ],
            },
          },
        })
      );

      const raw = parseJsonPayload<Record<string, unknown>>(interaction.output_text);
      const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
      };

      const trimStart = Number(clamp(raw.trim_start, 0, Math.max(0, durationSec - 0.5), 0).toFixed(2));
      const rawEnd = raw.trim_end === null || raw.trim_end === undefined || raw.trim_end === ""
        ? null
        : Number(raw.trim_end);
      const trimEnd =
        rawEnd !== null && Number.isFinite(rawEnd) && rawEnd > trimStart + 0.3
          ? Number(Math.min(durationSec, rawEnd).toFixed(2))
          : null;

      const titlePos =
        raw.title_position === "bottom" || raw.title_position === "center"
          ? raw.title_position
          : "top";
      const aspectCrop =
        raw.aspect_crop === "16:9" || raw.aspect_crop === "9:16" || raw.aspect_crop === "1:1"
          ? raw.aspect_crop
          : "original";

      res.json({
        plan: {
          trimStart,
          trimEnd,
          speed: Number(clamp(raw.speed, 0.5, 2.0, 1.0).toFixed(2)),
          volume: Number(clamp(raw.volume, 0.0, 2.5, 1.0).toFixed(2)),
          brightness: Number(clamp(raw.brightness, -0.35, 0.35, 0.0).toFixed(2)),
          contrast: Number(clamp(raw.contrast, 0.6, 1.6, 1.0).toFixed(2)),
          saturation: Number(clamp(raw.saturation, 0.0, 2.0, 1.0).toFixed(2)),
          titleText: typeof raw.title_text === "string" ? raw.title_text.trim().slice(0, 90) : "",
          titlePosition: titlePos,
          subtitleText:
            typeof raw.subtitle_text === "string" ? raw.subtitle_text.trim().slice(0, 3000) : "",
          burnCaptions: Boolean(raw.burn_captions),
          fadeInSec: Number(clamp(raw.fade_in_sec, 0.0, 5.0, 0.0).toFixed(2)),
          fadeOutSec: Number(clamp(raw.fade_out_sec, 0.0, 5.0, 0.0).toFixed(2)),
          aspectCrop,
          editSummary:
            typeof raw.edit_summary === "string" && raw.edit_summary.trim()
              ? raw.edit_summary.trim()
              : "Updated your video edit plan.",
        },
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Instant zero-AI recompiler for Multi-Platform Campaign Exports (16:9, 9:16, 1:1 from solved plan_data)
  app.post("/api/compile-paper-html", (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const planData = (body.plan_data || {}) as Record<string, unknown>;
      const engine = typeof planData.engine === "string" ? planData.engine : "";
      const aspectRatio: "16:9" | "9:16" | "1:1" | "4:5" =
        body.aspect_ratio === "9:16" || body.aspect_ratio === "1:1" || body.aspect_ratio === "4:5"
          ? body.aspect_ratio
          : "16:9";
      const paperTitle =
        typeof body.paper_title === "string" && body.paper_title.trim()
          ? body.paper_title.trim().slice(0, 140)
          : "Exam Paper";
      const questionNumber =
        typeof body.question_number === "string" && body.question_number.trim()
          ? body.question_number.trim().slice(0, 32)
          : "Q1";
      const questionTitle =
        typeof body.question_title === "string" && body.question_title.trim()
          ? body.question_title.trim().slice(0, 120)
          : "Solution";
      const questionText =
        typeof body.question_text === "string" ? body.question_text.trim().slice(0, 3200) : "";
      const rawPaperStyle: "lined_paper" | "whiteboard" | "chalkboard" | null =
        body.paper_style === "lined_paper" ||
        body.paper_style === "whiteboard" ||
        body.paper_style === "chalkboard"
          ? body.paper_style
          : null;
      const paperStyle: "lined_paper" | "whiteboard" | "chalkboard" =
        rawPaperStyle ?? "lined_paper";
      const penStyle: "stylus" | "hand_pen" | "none" =
        body.pen_style === "none"
          ? "none"
          : body.pen_style === "hand_pen"
            ? "hand_pen"
            : "stylus";
      const cameraMode: "zoomed_question" | "full_page" =
        body.camera_mode === "full_page" ? "full_page" : "zoomed_question";
      const isRtl = Boolean(body.is_rtl);

      if (engine === "viral_paper") {
        const planSteps = Array.isArray(planData.plan_steps)
          ? planData.plan_steps.map((s: unknown) => String(s || "").trim()).filter(Boolean)
          : [];
        const beats = sanitizeViralPlannerBeats(planData.beats, planSteps.length || 3);
        if (beats.length === 0) {
          res.status(400).json({ error: "plan_data.beats is empty for viral_paper compilation." });
          return;
        }
        const croppedImageDataUrl =
          typeof body.cropped_image_data_url === "string" &&
          body.cropped_image_data_url.startsWith("data:image/")
            ? body.cropped_image_data_url
            : undefined;
        const html = buildViralPaperHtml({
          paperTitle,
          questionHeader: `${questionNumber} · ${questionTitle}`,
          questionText:
            typeof planData.question_display_text === "string" && planData.question_display_text.trim()
              ? planData.question_display_text.trim()
              : questionText,
          croppedQuestionImageDataUrl: croppedImageDataUrl,
          subject: typeof body.subject === "string" && body.subject.trim() ? body.subject.trim() : "general",
          aspectRatio,
          isRtl,
          planSteps: planSteps.length > 0 ? planSteps : ["Understand problem", "Draw graphic", "Verify answer"],
          subjectGraphic: sanitizeViralSubjectGraphic(planData.subject_graphic),
          beats,
        });
        res.json({ html, aspect_ratio: aspectRatio });
        return;
      }

      if (engine === "direct_pdf") {
        const pageImageDataUrl =
          typeof body.page_image_data_url === "string" && body.page_image_data_url.startsWith("data:image/")
            ? body.page_image_data_url
            : "";
        if (!pageImageDataUrl) {
          res.status(400).json({ error: "Missing page_image_data_url for direct_pdf compilation." });
          return;
        }
        const beats = Array.isArray(planData.beats) ? (planData.beats as DirectPdfBeat[]) : [];
        if (beats.length === 0) {
          res.status(400).json({ error: "plan_data.beats is empty." });
          return;
        }
        const qBoxRaw = planData.question_box;
        const questionBox: [number, number, number, number] | undefined =
          Array.isArray(qBoxRaw) &&
          qBoxRaw.length === 4 &&
          qBoxRaw.every((v: unknown) => Number.isFinite(Number(v)))
            ? [
                Math.max(0, Math.min(1000, Math.round(Number(qBoxRaw[0])))),
                Math.max(0, Math.min(1000, Math.round(Number(qBoxRaw[1])))),
                Math.max(0, Math.min(1000, Math.round(Number(qBoxRaw[2])))),
                Math.max(0, Math.min(1000, Math.round(Number(qBoxRaw[3])))),
              ]
            : undefined;
        const pageNumber = Number.isFinite(Number(planData.page_number))
          ? Math.max(1, Math.round(Number(planData.page_number)))
          : 1;

        const croppedRebuildImg =
          typeof body.cropped_image_data_url === "string" &&
          body.cropped_image_data_url.startsWith("data:image/")
            ? body.cropped_image_data_url
            : typeof planData.cropped_image_data_url === "string" &&
                planData.cropped_image_data_url.startsWith("data:image/")
              ? planData.cropped_image_data_url
              : undefined;
        const rebuildSummary =
          typeof planData.question_summary === "string" ? planData.question_summary : undefined;
        const rebuildSteps = Array.isArray(planData.steps)
          ? planData.steps.map((s) => String(s || "").trim()).filter(Boolean)
          : undefined;
        const rebuildFinalAnswer =
          typeof planData.final_answer === "string" ? planData.final_answer : undefined;
        // Strictly OFF unless explicitly requested on this rebuild (never resurrect stale saved debug borders!)
        const rebuildDebugBoxes = body.debug_boxes === true;
        const rebuildLayoutMode: "on_paper" | "split_whiteboard" =
          body.pdf_layout_mode === "split_whiteboard" || planData.pdf_layout_mode === "split_whiteboard"
            ? "split_whiteboard"
            : "on_paper";
        const rebuildCustomStrokes: DirectPdfCustomStroke[] = Array.isArray(body.custom_strokes)
          ? (body.custom_strokes as DirectPdfCustomStroke[]).slice(0, 120)
          : Array.isArray(planData.custom_strokes)
            ? (planData.custom_strokes as DirectPdfCustomStroke[]).slice(0, 120)
            : [];

        const rebuildExamBoard = normalizeExamBoardId(
          String(body.exam_board ?? planData.exam_board ?? "auto")
        );
        const rebuildPaperArchetype = normalizePaperArchetypeId(
          String(body.paper_archetype ?? planData.paper_archetype ?? "auto")
        );
        const rebuildWritingStyle = normalizeWritingStyleId(
          String(body.writing_style ?? planData.writing_style ?? "goodnotes_hand")
        );
        const rebuildInkPalette = normalizeInkPaletteId(
          String(body.ink_palette ?? planData.ink_palette ?? "et_physics")
        );
        const rebuildShowMarkBadges =
          body.show_mark_badges !== undefined
            ? Boolean(body.show_mark_badges)
            : planData.show_mark_badges !== undefined
              ? Boolean(planData.show_mark_badges)
              : true;

        const html = buildDirectPdfPaperHtml({
          paperTitle,
          questionNumber,
          questionTitle,
          pageNumber,
          pageImageDataUrl,
          croppedQuestionImageDataUrl: croppedRebuildImg,
          questionSummary: rebuildSummary,
          steps: rebuildSteps,
          finalAnswer: rebuildFinalAnswer,
          questionBox,
          customStrokes: rebuildCustomStrokes,
          layoutMode: rebuildLayoutMode,
          penStyle,
          paperStyle: rawPaperStyle,
          cameraMode,
          aspectRatio,
          isRtl,
          debugBoxes: rebuildDebugBoxes,
          examBoard: rebuildExamBoard,
          paperArchetype: rebuildPaperArchetype,
          writingStyle: rebuildWritingStyle,
          inkPalette: rebuildInkPalette,
          showMarkBadges: rebuildShowMarkBadges,
          strategyPlan: Array.isArray(planData.strategy_plan)
            ? planData.strategy_plan.map((s) => String(s || "").trim()).filter(Boolean)
            : undefined,
          stepMeta: Array.isArray(planData.step_meta)
            ? (planData.step_meta as DirectPdfStepMeta[])
            : undefined,
          examinerTrap:
            typeof planData.examiner_trap === "string" ? planData.examiner_trap : undefined,
          mcqElimination:
            planData.mcq_elimination && typeof planData.mcq_elimination === "object"
              ? (planData.mcq_elimination as DirectPdfMcqElimination)
              : undefined,
          beats,
        });
        res.json({ html, aspect_ratio: aspectRatio });
        return;
      }

      if (engine === "paper_html") {
        const beats = Array.isArray(planData.beats) ? (planData.beats as PaperSolutionBeat[]) : [];
        if (beats.length === 0) {
          res.status(400).json({ error: "plan_data.beats is empty." });
          return;
        }
        const croppedImageDataUrl =
          typeof body.cropped_image_data_url === "string" &&
          body.cropped_image_data_url.startsWith("data:image/")
            ? body.cropped_image_data_url
            : undefined;
        const figureMode =
          planData.figure_mode === "cropped_image" || planData.figure_mode === "geometric_construction"
            ? planData.figure_mode
            : "none";

        const rebuildPaperWritingStyle = normalizeWritingStyleId(
          String(body.writing_style ?? planData.writing_style ?? "student")
        );
        const html = buildRealPaperHtml({
          paperTitle,
          questionNumber,
          questionTitle,
          questionText,
          paperStyle,
          penStyle,
          writingStyle: rebuildPaperWritingStyle,
          aspectRatio,
          isRtl,
          figureMode,
          croppedImageDataUrl,
          beats,
        });
        res.json({ html, aspect_ratio: aspectRatio });
        return;
      }

      res.status(400).json({ error: "Unsupported plan_data.engine for multi-format compilation." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to compile paper HTML.";
      res.status(500).json({ error: msg });
    }
  });

  // =========================================================================
  // CHUNKED LONG-PDF PARSER (1..200+ Pages in 5-page Overlapping Windows)
  // =========================================================================
  app.post("/api/parse-paper-chunk", async (req: Request, res: Response) => {
    try {
      const rawPages = Array.isArray(req.body?.pages) ? req.body.pages : [];
      const fileName =
        typeof req.body?.file_name === "string" && req.body.file_name.trim()
          ? req.body.file_name.trim().slice(0, 140)
          : "Long Exam Paper";
      const totalPages = Math.max(1, Number(req.body?.total_pages) || rawPages.length || 1);

      if (rawPages.length === 0) {
        res.status(400).json({ error: "No page images provided in PDF chunk." });
        return;
      }

      const cleanPages: Array<{ pageNumber: number; mime: string; base64: string }> = [];
      for (const p of rawPages.slice(0, 6)) {
        const pageNum = Math.max(1, Math.floor(Number(p?.page_number) || 1));
        const rawUrl = typeof p?.image_data_url === "string" ? p.image_data_url.trim() : "";
        const m = rawUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
        if (m) {
          cleanPages.push({
            pageNumber: pageNum,
            mime: m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase(),
            base64: m[2],
          });
        }
      }

      if (cleanPages.length === 0) {
        res.status(400).json({ error: "No valid JPEG/PNG page images found in chunk." });
        return;
      }

      const pageNumsLabel = cleanPages.map((p) => p.pageNumber).join(", ");
      const ai = getGeminiClient();
      const inputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      for (const cp of cleanPages) {
        inputBlocks.push({
          type: "text",
          text: `=== REAL PDF PAGE ${cp.pageNumber} (of ${totalPages}) ===`,
        });
        inputBlocks.push({
          type: "image",
          mime_type: cp.mime,
          data: cp.base64,
        });
      }

      inputBlocks.push({
        type: "text",
        text: `Document: "${fileName}". Extract EVERY numbered exam question visible on real PDF pages [${pageNumsLabel}].
CRITICAL RULES FOR CHUNKED EXTRACTION:
1. Set "page_number" strictly to the EXACT real PDF page number labeled above (one of [${pageNumsLabel}]) where the question appears.
2. Skip cover sheets, blank pages, formula tables, and instruction-only pages.
3. If the top of the first page in this chunk continues an earlier question from a previous page (for example, starts with "(b)" or "(c)" without a new question number), set "continues_from_previous": true and keep its text intact so our merger can attach it cleanly to the previous question.
4. For each question, include tight normalized [ymin, xmin, ymax, xmax] (0..1000) "question_box" and "figure_box" (when has_diagram is true).
Return strictly valid JSON.`,
      });

      const chunkAiTier = normalizePaperModelTier(req.body?.ai_model_tier);
      const chunkModelChain = resolvePaperModelChain({ tier: chunkAiTier, task: "parse_chunk" });

      const { interaction, modelUsed } = await runPaperInteractionWithFallback(
        ai,
        chunkModelChain,
        (model) => ({
          model,
          system_instruction: PARSE_PAPER_SYSTEM_INSTRUCTION,
          input: inputBlocks,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                paper_title: { type: "string" },
                detected_subject: {
                  type: "string",
                  enum: [
                    "auto",
                    "mathematics",
                    "physics",
                    "chemistry",
                    "biology",
                    "computer_science",
                    "language_learning",
                    "astronomy",
                    "history_geography",
                    "economics_business",
                  ],
                },
                detected_language: { type: "string" },
                detected_exam_board: {
                  type: "string",
                  enum: [
                    "auto",
                    "cambridge_alevel",
                    "cambridge_igcse",
                    "cambridge_olevel",
                    "ap_collegeboard",
                    "aqa_uk",
                    "ib_diploma",
                  ],
                },
                detected_paper_archetype: {
                  type: "string",
                  enum: [
                    "auto",
                    "mcq_elimination",
                    "structured_multipart",
                    "practical_atp",
                    "extended_frq_6mark",
                    "show_that_proof",
                    "diagram_graph_heavy",
                  ],
                },
                summary: { type: "string" },
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      number: { type: "string" },
                      title: { type: "string" },
                      question_text: { type: "string" },
                      difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
                      has_diagram: { type: "boolean" },
                      diagram_description: { type: "string" },
                      page_number: { type: "integer" },
                      continues_from_previous: { type: "boolean" },
                      figure_box: { type: "array", items: { type: "integer" } },
                      question_box: { type: "array", items: { type: "integer" } },
                    },
                    required: [
                      "number",
                      "title",
                      "question_text",
                      "difficulty",
                      "has_diagram",
                      "page_number",
                    ],
                  },
                },
              },
              required: [
                "paper_title",
                "detected_subject",
                "detected_language",
                "questions",
              ],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{
        paper_title?: string;
        detected_subject?: string;
        detected_language?: string;
        detected_exam_board?: string;
        detected_paper_archetype?: string;
        summary?: string;
        questions?: Array<Record<string, unknown>>;
      }>(interaction.output_text);

      const allowedPageNums = new Set(cleanPages.map((c) => c.pageNumber));
      const fallbackPage = cleanPages[0].pageNumber;

      const parseBox = (raw: unknown): [number, number, number, number] | undefined => {
        if (!Array.isArray(raw) || raw.length !== 4) return undefined;
        const nums = raw.map((v) => Math.max(0, Math.min(1000, Math.round(Number(v)))));
        if (nums.some((n) => !Number.isFinite(n))) return undefined;
        if (nums[2] - nums[0] < 20 || nums[3] - nums[1] < 25) return undefined;
        return [nums[0], nums[1], nums[2], nums[3]];
      };

      const cleanQuestions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .map((q, idx) => {
          const rawP = Math.floor(Number(q.page_number) || fallbackPage);
          const pageNumber = allowedPageNums.has(rawP) ? rawP : fallbackPage;
          return {
            number:
              typeof q.number === "string" && q.number.trim()
                ? q.number.trim().slice(0, 24)
                : `Q${idx + 1}`,
            title:
              typeof q.title === "string" && q.title.trim()
                ? q.title.trim().slice(0, 140)
                : `Page ${pageNumber} Question`,
            question_text:
              typeof q.question_text === "string" ? q.question_text.trim().slice(0, 6000) : "",
            difficulty:
              q.difficulty === "easy" || q.difficulty === "hard" ? q.difficulty : "medium",
            has_diagram: Boolean(q.has_diagram),
            diagram_description:
              typeof q.diagram_description === "string"
                ? q.diagram_description.trim().slice(0, 400)
                : "",
            page_number: pageNumber,
            continues_from_previous: Boolean(q.continues_from_previous),
            figure_box: parseBox(q.figure_box),
            question_box: parseBox(q.question_box),
          };
        })
        .filter((q) => q.question_text.length > 0 || q.title.length > 0);

      const deterministicHint = detectExamBoardFromText(
        `${fileName} ${parsed.paper_title || ""} ${cleanQuestions[0]?.question_text || ""}`
      );
      const aiBoard = normalizeExamBoardId(parsed.detected_exam_board);
      const aiArchetype = normalizePaperArchetypeId(parsed.detected_paper_archetype);

      res.json({
        paper_title:
          typeof parsed.paper_title === "string" && parsed.paper_title.trim()
            ? parsed.paper_title.trim().slice(0, 140)
            : fileName,
        detected_subject:
          typeof parsed.detected_subject === "string" ? parsed.detected_subject : "auto",
        detected_language:
          typeof parsed.detected_language === "string" ? parsed.detected_language : "English",
        detected_exam_board: aiBoard !== "auto" ? aiBoard : deterministicHint.board,
        detected_paper_archetype: aiArchetype !== "auto" ? aiArchetype : deterministicHint.archetype,
        summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 400) : "",
        model_used: modelUsed,
        questions: cleanQuestions,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // =========================================================================
  // SERVER-SIDE BACKGROUND LONG-PDF SOLVE, RENDER & STITCH ORCHESTRATOR
  // Continues running even if user closes their mobile browser tab!
  // =========================================================================
  interface OrchPaperItem {
    item_id: string;
    job_id: string;
    sort_order: number;
    question_number: string;
    question_title: string;
    question_text: string;
    diagram_description?: string;
    difficulty: "easy" | "medium" | "hard";
    has_diagram: boolean;
    page_numbers: number[];
    question_box?: [number, number, number, number] | null;
    figure_box?: [number, number, number, number] | null;
    cropped_image_data_url?: string;
    custom_strokes?: DirectPdfCustomStroke[];
    status: "pending" | "solving" | "rendering" | "saved" | "failed";
    overflow_sheets_count: number;
    saved_video_id?: string | null;
    duration_sec: number;
    error_message?: string | null;
    solved_steps?: string[];
    solved_step_meta?: Array<{ mark_tag?: string; tone?: string }>;
    solved_final_answer?: string;
    solved_examiner_trap?: string;
    updated_at: number;
  }

  interface OrchPaperJob {
    job_id: string;
    paper_id: string | null;
    renderer_base: string;
    title: string;
    subject: string;
    detected_language: string;
    status: "queued" | "running" | "stitching" | "done" | "partial_error" | "cancelled" | "error";
    cancelled: boolean;
    packaging_mode: "both" | "clips_only" | "master_only";
    ai_model_tier: PaperAiModelTier;
    aspect_ratio: "16:9" | "9:16" | "1:1" | "4:5";
    quality: "l" | "m";
    subtitles: boolean;
    auto_thumbnail: boolean;
    enable_audio_polish: boolean;
    solver_engine: "viral_paper" | "direct_pdf" | "paper_html" | "manim";
    exam_board: ExamBoardId;
    paper_archetype: PaperArchetypeId;
    writing_style: WritingStyleId;
    ink_palette: InkPaletteId;
    show_mark_badges: boolean;
    paper_style: "lined_paper" | "whiteboard" | "chalkboard";
    pen_style: "stylus" | "hand_pen" | "none";
    camera_mode: "zoomed_question" | "full_page";
    pdf_layout_mode: "on_paper" | "split_whiteboard";
    explain_question_first: boolean;
    debug_boxes: boolean;
    voice: string;
    speaker_persona: string;
    custom_speaker_persona: string;
    master_video_id: string | null;
    chapters_text: string | null;
    total_items: number;
    completed_items: number;
    failed_items: number;
    current_label: string;
    created_at: number;
    updated_at: number;
    items: OrchPaperItem[];
    inline_page_images: Record<number, string>;
  }

  const PAPER_ORCH_JOBS = new Map<string, OrchPaperJob>();

  function resolveInternalRendererBase(clientRendererUrl: string): string {
    const cleaned = (clientRendererUrl || "").trim().replace(/\/+$/, "");
    if (!cleaned || cleaned === "/api/renderer" || cleaned.endsWith("/api/renderer")) {
      const envUrl = (process.env.RENDERER_URL || "").trim().replace(/\/+$/, "");
      if (envUrl) return envUrl;
    }
    return cleaned;
  }

  function serializeOrchJob(job: OrchPaperJob) {
    return {
      job_id: job.job_id,
      paper_id: job.paper_id,
      title: job.title,
      status: job.status,
      cancelled: job.cancelled,
      packaging_mode: job.packaging_mode,
      aspect_ratio: job.aspect_ratio,
      quality: job.quality,
      master_video_id: job.master_video_id,
      chapters_text: job.chapters_text,
      total_items: job.total_items,
      completed_items: job.completed_items,
      failed_items: job.failed_items,
      current_label: job.current_label,
      created_at: job.created_at,
      updated_at: job.updated_at,
      items: job.items.map((it) => ({
        item_id: it.item_id,
        job_id: it.job_id,
        sort_order: it.sort_order,
        question_number: it.question_number,
        question_title: it.question_title,
        question_text: it.question_text,
        page_numbers: it.page_numbers,
        question_box: it.question_box ?? null,
        figure_box: it.figure_box ?? null,
        status: it.status,
        overflow_sheets_count: it.overflow_sheets_count,
        saved_video_id: it.saved_video_id ?? null,
        duration_sec: it.duration_sec,
        error_message: it.error_message ?? null,
        updated_at: it.updated_at,
      })),
    };
  }

  async function syncJobPatchToDokploy(job: OrchPaperJob) {
    if (!job.renderer_base) return;
    try {
      await fetch(`${job.renderer_base}/db/paper-jobs/${encodeURIComponent(job.job_id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: job.status,
          cancelled: job.cancelled,
          master_video_id: job.master_video_id,
          chapters_text: job.chapters_text,
          completed_items: job.completed_items,
          failed_items: job.failed_items,
          current_label: job.current_label,
        }),
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      // ignore if older renderer container lacks v5.3.0 /db/paper-jobs
    }
  }

  async function syncItemPatchToDokploy(job: OrchPaperJob, item: OrchPaperItem) {
    if (!job.renderer_base) return;
    try {
      await fetch(
        `${job.renderer_base}/db/paper-jobs/${encodeURIComponent(job.job_id)}/items/${encodeURIComponent(item.item_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: item.status,
            overflow_sheets_count: item.overflow_sheets_count,
            saved_video_id: item.saved_video_id ?? null,
            duration_sec: item.duration_sec,
            error_message: item.error_message ?? null,
          }),
          signal: AbortSignal.timeout(12_000),
        }
      );
    } catch {
      // ignore if older renderer container lacks v5.3.0
    }
  }

  async function runPaperJobItemsWorker(job: OrchPaperJob, onlyFailed: boolean) {
    const localPort = Number(process.env.PORT) || 3000;
    const localOrigin = `http://127.0.0.1:${localPort}`;

    job.status = "running";
    job.cancelled = false;
    job.updated_at = Date.now();
    await syncJobPatchToDokploy(job);

    for (const item of job.items) {
      if (job.cancelled) {
        job.status = "cancelled";
        job.current_label = "Cancelled by user";
        job.updated_at = Date.now();
        await syncJobPatchToDokploy(job);
        return;
      }

      if (onlyFailed && item.status !== "failed") {
        continue;
      }
      if (!onlyFailed && item.status === "saved") {
        continue;
      }

      item.status = "solving";
      item.error_message = null;
      item.updated_at = Date.now();
      job.current_label = `Solving ${item.question_number}: ${item.question_title}`;
      job.updated_at = Date.now();
      await syncItemPatchToDokploy(job, item);
      await syncJobPatchToDokploy(job);

      try {
        const primaryPage = item.page_numbers[0] || 1;
        let pageImageDataUrl = job.inline_page_images[primaryPage] || "";
        let croppedQuestionImageDataUrl = item.cropped_image_data_url || "";
        const clampedQBox = clampQuestionCropBox(item.question_box);

        // Fetch tight single-question crop FIRST so Gemini & Split-Screen ONLY see the active question
        if (!croppedQuestionImageDataUrl && clampedQBox && job.paper_id && job.renderer_base) {
          try {
            const cropUrl =
              `${job.renderer_base}/db/papers/${encodeURIComponent(job.paper_id)}/page/${primaryPage}/crop` +
              `?ymin=${clampedQBox[0]}&xmin=${clampedQBox[1]}&ymax=${clampedQBox[2]}&xmax=${clampedQBox[3]}`;
            const cropRes = await fetch(cropUrl, {
              method: "GET",
              signal: AbortSignal.timeout(30_000),
            });
            if (cropRes.ok) {
              const cData = (await cropRes.json()) as { data_url?: string };
              if (cData.data_url) croppedQuestionImageDataUrl = cData.data_url;
            }
          } catch {
            // fallback to page image fetch + inline crop below
          }
        }

        if (!pageImageDataUrl && !croppedQuestionImageDataUrl && job.paper_id && job.renderer_base) {
          try {
            const pageRes = await fetch(
              `${job.renderer_base}/db/papers/${encodeURIComponent(job.paper_id)}/page/${primaryPage}?format=json`,
              { method: "GET", signal: AbortSignal.timeout(30_000) }
            );
            if (pageRes.ok) {
              const pData = (await pageRes.json()) as { data_url?: string };
              if (pData.data_url) pageImageDataUrl = pData.data_url;
            }
          } catch {
            // proceed with clean paper fallback if page fetch fails
          }
        }

        // If we have an inline full-page image + question box, crop strictly to the single target question
        if (!croppedQuestionImageDataUrl && pageImageDataUrl && clampedQBox && job.renderer_base) {
          try {
            const cropRes = await fetch(`${job.renderer_base}/utils/crop-image`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                image_data_url: pageImageDataUrl,
                box: clampedQBox,
                pad_norm: 0.016,
              }),
              signal: AbortSignal.timeout(25_000),
            });
            if (cropRes.ok) {
              const cData = (await cropRes.json()) as { data_url?: string };
              if (cData.data_url) croppedQuestionImageDataUrl = cData.data_url;
            }
          } catch {
            // Express direct_pdf fallback will still crop client-side in HTML canvas
          }
        }

        const hasQuestionVisual = Boolean(croppedQuestionImageDataUrl || pageImageDataUrl);

        // 1. Solve question via internal Express solver endpoint (isolated to single cropped question)
        const solveRes = await fetch(`${localOrigin}/api/solve-paper-question`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            number: item.question_number,
            title: item.question_title,
            question_text: item.question_text,
            diagram_description: item.diagram_description || "",
            paper_title: job.title,
            subject: job.subject,
            solver_engine: hasQuestionVisual
              ? job.solver_engine
              : job.solver_engine === "direct_pdf"
                ? "paper_html"
                : job.solver_engine,
            paper_style: job.paper_style,
            exam_board: job.exam_board,
            paper_archetype: job.paper_archetype,
            writing_style: job.writing_style,
            ink_palette: job.ink_palette,
            show_mark_badges: job.show_mark_badges,
            pen_style: job.pen_style,
            camera_mode: job.camera_mode,
            pdf_layout_mode: job.pdf_layout_mode,
            custom_strokes: item.custom_strokes,
            page_number: primaryPage,
            paper_id: job.paper_id || undefined,
            question_box: clampedQBox || undefined,
            aspect_ratio: job.aspect_ratio,
            narration_language: job.detected_language,
            explain_question_first: job.explain_question_first,
            debug_boxes: job.debug_boxes,
            renderer_url: job.renderer_base,
            speaker_persona: job.speaker_persona,
            custom_speaker_persona: job.custom_speaker_persona,
            ai_model_tier: job.ai_model_tier,
            difficulty: item.difficulty,
            has_diagram: item.has_diagram,
            page_image_data_url: pageImageDataUrl || undefined,
            cropped_image_data_url: croppedQuestionImageDataUrl || undefined,
          }),
          signal: AbortSignal.timeout(180_000),
        });

        if (!solveRes.ok) {
          const errBody = await solveRes.text().catch(() => "");
          throw new Error(`Solve failed (HTTP ${solveRes.status}): ${errBody.slice(0, 300)}`);
        }

        const solved = (await solveRes.json()) as {
          title?: string;
          engine?: "manim" | "motion_html";
          narration?: string;
          narration_beats?: string[];
          manim_code?: string;
          overflow_sheets_count?: number;
          steps?: string[];
          step_meta?: Array<{ mark_tag?: string; tone?: string }>;
          final_answer?: string;
          answer_summary?: string;
          examiner_trap?: string;
          plan_data?: {
            steps?: string[];
            final_answer?: string;
          };
        };

        if (job.cancelled) {
          job.status = "cancelled";
          job.updated_at = Date.now();
          await syncJobPatchToDokploy(job);
          return;
        }

        // Preserve solved working + answer for PyMuPDF Solved Exam Paper PDF export
        const extractedSteps = Array.isArray(solved.steps) && solved.steps.length > 0
          ? solved.steps
          : Array.isArray(solved.plan_data?.steps) && solved.plan_data.steps.length > 0
            ? solved.plan_data.steps
            : Array.isArray(solved.narration_beats)
              ? solved.narration_beats.slice(0, 10)
              : [];
        item.solved_steps = extractedSteps.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 14);
        item.solved_step_meta = Array.isArray(solved.step_meta) ? solved.step_meta : [];
        item.solved_final_answer = String(
          solved.final_answer || solved.plan_data?.final_answer || solved.answer_summary || ""
        ).trim();
        item.solved_examiner_trap = String(solved.examiner_trap || "").trim();

        item.overflow_sheets_count = Math.max(0, Number(solved.overflow_sheets_count) || 0);
        item.status = "rendering";
        item.updated_at = Date.now();
        job.current_label = `Rendering ${item.question_number}: ${item.question_title}`;
        job.updated_at = Date.now();
        await syncItemPatchToDokploy(job, item);
        await syncJobPatchToDokploy(job);

        const renderEngine = solved.engine === "manim" ? "manim" : "motion_html";
        const normalizedJobBeats = Array.isArray(solved.narration_beats)
          ? solved.narration_beats
              .map((b) => normalizeTutorSpeechForTts(String(b || ""), job.detected_language || "English"))
              .filter(Boolean)
          : undefined;
        const normalizedJobNarration = normalizedJobBeats?.length
          ? normalizedJobBeats.join(" ")
          : normalizeTutorSpeechForTts(solved.narration || "", job.detected_language || "English");
        const renderPayload: Record<string, unknown> = {
          narration: normalizedJobNarration,
          narration_beats: normalizedJobBeats,
          engine: renderEngine,
          voice: job.voice || "en-US-AndrewNeural",
          voice_rate: "-5%",
          voice_pitch: "+0Hz",
          quality: job.quality,
          aspect_ratio: job.aspect_ratio,
          subtitles: job.subtitles,
          enable_audio_polish: job.enable_audio_polish,
        };
        if (renderEngine === "motion_html") {
          renderPayload.html_code = solved.manim_code || "";
        } else {
          renderPayload.manim_code = solved.manim_code || "";
        }

        // 2. Dispatch async render to Dokploy VPS
        const startRenderRes = await fetch(`${job.renderer_base}/jobs/render-scene`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(renderPayload),
          signal: AbortSignal.timeout(45_000),
        });
        if (!startRenderRes.ok) {
          const errTxt = await startRenderRes.text().catch(() => "");
          throw new Error(`Dokploy render start failed (HTTP ${startRenderRes.status}): ${errTxt.slice(0, 300)}`);
        }
        const { job_id: renderJobId } = (await startRenderRes.json()) as { job_id: string };

        // 3. Poll Dokploy async render job until done
        let clipId = "";
        let clipDuration = 0;
        const pollDeadline = Date.now() + 12 * 60 * 1000;
        while (Date.now() < pollDeadline) {
          if (job.cancelled) {
            job.status = "cancelled";
            job.updated_at = Date.now();
            await syncJobPatchToDokploy(job);
            return;
          }
          await new Promise((r) => setTimeout(r, 2000));
          const pollRes = await fetch(
            `${job.renderer_base}/jobs/${encodeURIComponent(renderJobId)}`,
            { method: "GET", signal: AbortSignal.timeout(15_000) }
          );
          if (!pollRes.ok) continue;
          const pollData = (await pollRes.json()) as {
            status?: string;
            clip_id?: string;
            duration_sec?: number;
            error?: string;
          };
          if (pollData.status === "done" && pollData.clip_id) {
            clipId = pollData.clip_id;
            clipDuration = Number(pollData.duration_sec) || 0;
            break;
          }
          if (pollData.status === "error") {
            throw new Error(pollData.error || "Dokploy render engine failed on this question.");
          }
        }
        if (!clipId) {
          throw new Error("Dokploy render timed out for this question.");
        }

        // 4. Save finished clip to Dokploy SQLite saved_videos
        const slug =
          `${item.question_number}-${item.question_title}`
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 56) || `q-${item.sort_order + 1}`;

        const saveRes = await fetch(`${job.renderer_base}/db/videos/save-from-clip`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clip_id: clipId,
            title: `${item.question_number} — ${item.question_title}`.slice(0, 150),
            filename: `${slug}-${job.aspect_ratio.replace(":", "x")}.mp4`,
            aspect_ratio: job.aspect_ratio,
            voice: job.voice || "en-US-AndrewNeural",
            quality: job.quality,
            scene_count: 1,
            kind: "question_short",
            platform:
              job.aspect_ratio === "9:16"
                ? "shorts_reels_9x16"
                : job.aspect_ratio === "4:5"
                  ? "portrait_4x5"
                  : job.aspect_ratio === "1:1"
                    ? "instagram_square_1x1"
                    : "youtube_16x9",
            campaign_id: job.job_id,
            campaign_name: job.title,
            paper_title: job.title,
            question_number: item.question_number,
            auto_thumbnail: job.auto_thumbnail,
            embed_thumbnail: job.auto_thumbnail,
          }),
          signal: AbortSignal.timeout(60_000),
        });

        if (!saveRes.ok) {
          const saveErr = await saveRes.text().catch(() => "");
          throw new Error(`Failed saving clip to Dokploy DB: ${saveErr.slice(0, 300)}`);
        }

        const savedData = (await saveRes.json()) as {
          video?: { id?: string; durationSec?: number };
        };

        item.status = "saved";
        item.saved_video_id = savedData.video?.id || null;
        item.duration_sec = Number(savedData.video?.durationSec) || clipDuration || 0;
        item.error_message = null;
        item.updated_at = Date.now();
      } catch (err) {
        item.status = "failed";
        item.error_message =
          err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500);
        item.updated_at = Date.now();
      }

      job.completed_items = job.items.filter((i) => i.status === "saved").length;
      job.failed_items = job.items.filter((i) => i.status === "failed").length;
      job.updated_at = Date.now();
      await syncItemPatchToDokploy(job, item);
      await syncJobPatchToDokploy(job);
    }

    // 5. Stitch Master Full-Paper Video + YouTube Chapters if requested
    if (
      !job.cancelled &&
      job.completed_items > 0 &&
      (job.packaging_mode === "both" || job.packaging_mode === "master_only")
    ) {
      job.status = "stitching";
      job.current_label = `Stitching ${job.completed_items} clips into Master Full-Paper MP4 + Chapters`;
      job.updated_at = Date.now();
      await syncJobPatchToDokploy(job);

      try {
        const stitchRes = await fetch(
          `${job.renderer_base}/db/paper-jobs/${encodeURIComponent(job.job_id)}/stitch`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: `${job.title} — Full Walkthrough`,
              auto_thumbnail: job.auto_thumbnail,
              embed_thumbnail: job.auto_thumbnail,
            }),
            signal: AbortSignal.timeout(8 * 60 * 1000),
          }
        );
        if (stitchRes.ok) {
          const stitchData = (await stitchRes.json()) as {
            master_video?: { id?: string };
            chapters_text?: string;
          };
          job.master_video_id = stitchData.master_video?.id || null;
          job.chapters_text = stitchData.chapters_text || null;
        }
      } catch {
        // Non-fatal: individual clips are still safely saved in Dokploy SQLite
      }
    }

    if (job.cancelled) {
      job.status = "cancelled";
      job.current_label = "Cancelled";
    } else if (job.completed_items === 0 && job.failed_items > 0) {
      job.status = "error";
      job.current_label = "All items failed — inspect errors below";
    } else if (job.failed_items > 0) {
      job.status = "partial_error";
      job.current_label = `${job.completed_items} saved · ${job.failed_items} failed (click Retry Failed)`;
    } else {
      job.status = "done";
      job.current_label = `Completed ${job.completed_items} question${job.completed_items === 1 ? "" : "s"}`;
    }
    job.updated_at = Date.now();
    await syncJobPatchToDokploy(job);
  }

  app.post("/api/paper-jobs/start", async (req: Request, res: Response) => {
    try {
      const rendererBase = resolveInternalRendererBase(String(req.body?.renderer_url || ""));
      if (!rendererBase) {
        res.status(400).json({ error: "Dokploy Renderer URL is required to run background paper jobs." });
        return;
      }
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0) {
        res.status(400).json({ error: "Select at least 1 question before starting a solve & render job." });
        return;
      }

      const jobId = `pjob_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const now = Date.now();
      const packagingMode: "both" | "clips_only" | "master_only" =
        req.body?.packaging_mode === "clips_only" || req.body?.packaging_mode === "master_only"
          ? req.body.packaging_mode
          : "both";
      const aspectRatio: "16:9" | "9:16" | "1:1" | "4:5" =
        req.body?.aspect_ratio === "9:16" ||
        req.body?.aspect_ratio === "1:1" ||
        req.body?.aspect_ratio === "4:5"
          ? req.body.aspect_ratio
          : "16:9";
      const quality: "l" | "m" = req.body?.quality === "l" ? "l" : "m";

      const items: OrchPaperItem[] = rawItems.slice(0, 200).map((raw: Record<string, unknown>, idx: number) => ({
        item_id: `pitem_${idx + 1}_${Math.random().toString(36).slice(2, 7)}`,
        job_id: jobId,
        sort_order: idx,
        question_number: String(raw.number || `Q${idx + 1}`).slice(0, 24),
        question_title: String(raw.title || `Question ${idx + 1}`).slice(0, 150),
        question_text: String(raw.questionText || raw.question_text || "").slice(0, 8000),
        diagram_description: String(raw.diagramDescription || raw.diagram_description || "").slice(0, 500),
        difficulty:
          raw.difficulty === "easy" || raw.difficulty === "hard" ? raw.difficulty : "medium",
        has_diagram: Boolean(raw.hasDiagram ?? raw.has_diagram),
        page_numbers: Array.isArray(raw.pageNumbers) && raw.pageNumbers.length > 0
          ? raw.pageNumbers.map((n: unknown) => Math.max(1, Math.floor(Number(n) || 1)))
          : [Math.max(1, Math.floor(Number(raw.pageNumber || raw.page_number) || 1))],
        question_box: Array.isArray(raw.questionBox) && raw.questionBox.length === 4
          ? (raw.questionBox as [number, number, number, number])
          : null,
        figure_box: Array.isArray(raw.figureBox) && raw.figureBox.length === 4
          ? (raw.figureBox as [number, number, number, number])
          : null,
        cropped_image_data_url:
          typeof raw.croppedImageDataUrl === "string" ? raw.croppedImageDataUrl : undefined,
        custom_strokes: Array.isArray(raw.customStrokes)
          ? (raw.customStrokes as DirectPdfCustomStroke[]).slice(0, 120)
          : undefined,
        status: "pending",
        overflow_sheets_count: 0,
        saved_video_id: null,
        duration_sec: 0,
        error_message: null,
        updated_at: now,
      }));

      const inlinePages: Record<number, string> = {};
      if (req.body?.inline_page_images && typeof req.body.inline_page_images === "object") {
        for (const [k, v] of Object.entries(req.body.inline_page_images as Record<string, unknown>)) {
          const pn = Number(k);
          if (Number.isFinite(pn) && typeof v === "string" && v.startsWith("data:image/")) {
            inlinePages[pn] = v;
          }
        }
      }

      const job: OrchPaperJob = {
        job_id: jobId,
        paper_id: typeof req.body?.paper_id === "string" && req.body.paper_id.trim() ? req.body.paper_id.trim() : null,
        renderer_base: rendererBase,
        title: String(req.body?.title || "Exam Paper Solution").trim().slice(0, 150),
        subject: String(req.body?.subject || "mathematics").slice(0, 48),
        detected_language: String(req.body?.detected_language || "English").slice(0, 48),
        status: "queued",
        cancelled: false,
        packaging_mode: packagingMode,
        ai_model_tier: normalizePaperModelTier(req.body?.ai_model_tier),
        aspect_ratio: aspectRatio,
        quality,
        subtitles: req.body?.subtitles !== false,
        auto_thumbnail: req.body?.auto_thumbnail !== false,
        enable_audio_polish: req.body?.enable_audio_polish !== false,
        solver_engine:
          req.body?.solver_engine === "viral_paper"
            ? "viral_paper"
            : req.body?.solver_engine === "manim"
              ? "manim"
              : req.body?.solver_engine === "paper_html"
                ? "paper_html"
                : "direct_pdf",
        exam_board: normalizeExamBoardId(req.body?.exam_board),
        paper_archetype: normalizePaperArchetypeId(req.body?.paper_archetype),
        writing_style: normalizeWritingStyleId(req.body?.writing_style),
        ink_palette: normalizeInkPaletteId(req.body?.ink_palette),
        show_mark_badges: req.body?.show_mark_badges !== false,
        paper_style:
          req.body?.paper_style === "whiteboard" || req.body?.paper_style === "chalkboard"
            ? req.body.paper_style
            : "lined_paper",
        pen_style:
          req.body?.pen_style === "hand_pen" || req.body?.pen_style === "none"
            ? req.body.pen_style
            : "stylus",
        camera_mode: req.body?.camera_mode === "full_page" ? "full_page" : "zoomed_question",
        pdf_layout_mode:
          req.body?.pdf_layout_mode === "split_whiteboard" ? "split_whiteboard" : "on_paper",
        explain_question_first: req.body?.explain_question_first !== false,
        debug_boxes: req.body?.debug_boxes === true,
        voice: String(req.body?.voice || "en-US-AndrewNeural"),
        speaker_persona: String(req.body?.speaker_persona || "standard"),
        custom_speaker_persona: String(req.body?.custom_speaker_persona || ""),
        master_video_id: null,
        chapters_text: null,
        total_items: items.length,
        completed_items: 0,
        failed_items: 0,
        current_label: items[0]?.question_number || "",
        created_at: now,
        updated_at: now,
        items,
        inline_page_images: inlinePages,
      };

      PAPER_ORCH_JOBS.set(jobId, job);

      // Persist initial paper_job + items to Dokploy SQLite (non-blocking fallback if pre-v5.3.0)
      try {
        await fetch(`${rendererBase}/db/paper-jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            job_id: job.job_id,
            paper_id: job.paper_id,
            title: job.title,
            packaging_mode: job.packaging_mode,
            aspect_ratio: job.aspect_ratio,
            quality: job.quality,
            config: {
              solver_engine: job.solver_engine,
              paper_style: job.paper_style,
              pen_style: job.pen_style,
              camera_mode: job.camera_mode,
              voice: job.voice,
              speaker_persona: job.speaker_persona,
            },
            items: job.items.map((it) => ({
              item_id: it.item_id,
              sort_order: it.sort_order,
              question_number: it.question_number,
              question_title: it.question_title,
              question_text: it.question_text,
              page_numbers: it.page_numbers,
              question_box: it.question_box,
              figure_box: it.figure_box,
            })),
          }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        // Pre-v5.3.0 Dokploy container: in-memory orchestrator still runs and saves videos to /db/videos!
      }

      // Kick off background worker off-thread
      void runPaperJobItemsWorker(job, false);

      res.json({ job: serializeOrchJob(job) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to start background paper job.";
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/paper-jobs/:jobId", async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "").trim();
    const live = PAPER_ORCH_JOBS.get(jobId);
    if (live) {
      res.json({ job: serializeOrchJob(live) });
      return;
    }
    const rendererBase = resolveInternalRendererBase(String(req.query.renderer_url || ""));
    if (rendererBase) {
      try {
        const dbRes = await fetch(`${rendererBase}/db/paper-jobs/${encodeURIComponent(jobId)}`, {
          method: "GET",
          signal: AbortSignal.timeout(12_000),
        });
        if (dbRes.ok) {
          const data = await dbRes.json();
          res.json(data);
          return;
        }
      } catch {
        // fall through to 404
      }
    }
    res.status(404).json({ error: "Paper job not found." });
  });

  app.post("/api/paper-jobs/:jobId/cancel", async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "").trim();
    const live = PAPER_ORCH_JOBS.get(jobId);
    if (live) {
      live.cancelled = true;
      live.status = "cancelled";
      live.updated_at = Date.now();
      await syncJobPatchToDokploy(live);
      res.json({ job: serializeOrchJob(live) });
      return;
    }
    res.status(404).json({ error: "Active paper job not found to cancel." });
  });

  app.post("/api/paper-jobs/:jobId/retry-failed", async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "").trim();
    const live = PAPER_ORCH_JOBS.get(jobId);
    if (!live) {
      res.status(404).json({ error: "Cannot retry: job is no longer in server memory. Start a fresh run for the failed questions." });
      return;
    }
    const failedCount = live.items.filter((i) => i.status === "failed").length;
    if (failedCount === 0) {
      res.status(400).json({ error: "No failed questions to retry in this job." });
      return;
    }
    if (live.status === "running" || live.status === "stitching") {
      res.status(409).json({ error: "Job is already running." });
      return;
    }
    void runPaperJobItemsWorker(live, true);
    res.json({ job: serializeOrchJob(live) });
  });

  app.post("/api/paper-jobs/:jobId/export-solved-pdf", async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "").trim();
    const live = PAPER_ORCH_JOBS.get(jobId);
    if (!live) {
      res.status(404).json({
        error: "Active paper job not found in server memory. Run or re-open a live batch to export its Solved PDF.",
      });
      return;
    }
    if (!live.paper_id) {
      res.status(400).json({
        error: "Solved PDF export requires a Dokploy PyMuPDF uploaded PDF (not raw text or single image).",
      });
      return;
    }
    if (!live.renderer_base) {
      res.status(503).json({ error: "Renderer backend URL is not configured for Solved PDF export." });
      return;
    }

    const solvedItems = live.items
      .filter((it) => it.status === "saved" || (it.solved_steps && it.solved_steps.length > 0))
      .map((it) => ({
        question_number: it.question_number,
        question_title: it.question_title,
        page_number: Array.isArray(it.page_numbers) && it.page_numbers.length > 0 ? it.page_numbers[0] : 1,
        question_box: it.question_box || undefined,
        steps:
          it.solved_steps && it.solved_steps.length > 0
            ? it.solved_steps
            : ["See step-by-step video walkthrough for full working."],
        step_meta: it.solved_step_meta || [],
        final_answer: it.solved_final_answer || "",
        examiner_trap: it.solved_examiner_trap || "",
      }));

    if (solvedItems.length === 0) {
      res.status(400).json({ error: "Wait for at least one question to finish solving before exporting Solved PDF." });
      return;
    }

    try {
      const boardProfile = buildExamBoardPromptGuidance({
        examBoard: live.exam_board,
        paperArchetype: live.paper_archetype,
        showMarkBadges: live.show_mark_badges,
        questionText: live.title,
      });

      const upstream = await fetch(
        `${live.renderer_base}/db/papers/${encodeURIComponent(live.paper_id)}/export-solved-pdf`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: live.title,
            board_badge: boardProfile.badgeLabel || "WORKED MARK SCHEME",
            items: solvedItems,
          }),
          signal: AbortSignal.timeout(45_000),
        }
      );

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => "");
        const hint =
          upstream.status === 404
            ? "Redeploy your Dokploy renderer container (v5.5.0) to activate the PyMuPDF Solved PDF writer."
            : errText.slice(0, 300) || `Solved PDF export failed (HTTP ${upstream.status}).`;
        res.status(upstream.status === 404 ? 501 : upstream.status).json({ error: hint });
        return;
      }

      const pdfBuf = Buffer.from(await upstream.arrayBuffer());
      const safeName =
        live.title.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) ||
        "solved-paper";
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}-solved.pdf"`);
      res.status(200).send(pdfBuf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate Solved PDF.";
      res.status(500).json({ error: msg });
    }
  });

  // Built-in Reverse Proxy for bundled/configured renderer (RENDERER_URL=http://renderer:8000 or https://render.yourdomain.com)
  const ALLOWED_GET_PATTERNS = [
    /^\/health$/,
    /^\/jobs\/[a-zA-Z0-9]{8,64}$/,
    /^\/jobs\/template-batches$/,
    /^\/jobs\/template-batch\/[a-zA-Z0-9_-]{8,64}$/,
    /^\/clips\/[a-zA-Z0-9_]{8,64}$/,
    /^\/db\/brand$/,
    /^\/db\/brand\/logo$/,
    /^\/db\/videos$/,
    /^\/db\/videos\/[a-zA-Z0-9_-]{4,64}\/stream$/,
    /^\/db\/videos\/[a-zA-Z0-9_-]{4,64}\/thumbnail$/,
    /^\/db\/campaigns$/,
    /^\/db\/templates$/,
    /^\/db\/papers\/[a-zA-Z0-9_-]{4,64}\/page\/\d{1,4}$/,
    /^\/db\/paper-jobs$/,
    /^\/db\/paper-jobs\/[a-zA-Z0-9_-]{4,64}$/,
  ];
  const ALLOWED_POST_PATTERNS = [
    /^\/render$/,
    /^\/render-scene$/,
    /^\/stitch$/,
    /^\/edit-video$/,
    /^\/jobs\/render-scene$/,
    /^\/jobs\/stitch$/,
    /^\/jobs\/edit-video$/,
    /^\/jobs\/template-batch$/,
    /^\/jobs\/template-batch\/[a-zA-Z0-9_-]{8,64}\/cancel$/,
    /^\/db\/brand$/,
    /^\/db\/brand\/logo$/,
    /^\/db\/videos\/save-from-clip$/,
    /^\/db\/videos\/upload$/,
    /^\/db\/campaigns$/,
    /^\/db\/templates$/,
    /^\/db\/papers\/upload$/,
    /^\/db\/papers\/[a-zA-Z0-9_-]{4,64}\/analyze-layout$/,
    /^\/db\/papers\/[a-zA-Z0-9_-]{4,64}\/page\/\d{1,4}\/locate-highlights$/,
    /^\/db\/papers\/[a-zA-Z0-9_-]{4,64}\/page\/\d{1,4}\/writable-zones$/,
    /^\/db\/papers\/[a-zA-Z0-9_-]{4,64}\/export-solved-pdf$/,
    /^\/db\/paper-jobs$/,
    /^\/db\/paper-jobs\/[a-zA-Z0-9_-]{4,64}\/stitch$/,
  ];
  const ALLOWED_PATCH_PATTERNS = [
    /^\/db\/videos\/[a-zA-Z0-9_-]{4,64}$/,
    /^\/db\/paper-jobs\/[a-zA-Z0-9_-]{4,64}$/,
    /^\/db\/paper-jobs\/[a-zA-Z0-9_-]{4,64}\/items\/[a-zA-Z0-9_-]{4,64}$/,
  ];
  const ALLOWED_DELETE_PATTERNS = [
    /^\/db\/brand\/logo$/,
    /^\/db\/videos$/,
    /^\/db\/videos\/[a-zA-Z0-9_-]{4,64}$/,
    /^\/db\/campaigns\/[a-zA-Z0-9_-]{4,64}$/,
    /^\/db\/templates\/[a-zA-Z0-9_-]{4,64}$/,
  ];

  app.use("/api/renderer", async (req: Request, res: Response) => {
    const rendererBase = (process.env.RENDERER_URL || "").trim().replace(/\/+$/, "");
    if (!rendererBase) {
      res.status(503).json({
        error:
          "Built-in Docker renderer is not active (RENDERER_URL not set). Set RENDERER_URL in Dokploy or enter your external renderer URL.",
      });
      return;
    }

    const subPath = req.path || "/";
    const method = req.method.toUpperCase();
    const isGet = method === "GET" || method === "HEAD";
    const isPost = method === "POST";
    const isPatch = method === "PATCH";
    const isDelete = method === "DELETE";

    const isAllowed =
      (isGet && ALLOWED_GET_PATTERNS.some((re) => re.test(subPath))) ||
      (isPost && ALLOWED_POST_PATTERNS.some((re) => re.test(subPath))) ||
      (isPatch && ALLOWED_PATCH_PATTERNS.some((re) => re.test(subPath))) ||
      (isDelete && ALLOWED_DELETE_PATTERNS.some((re) => re.test(subPath)));

    if (!isAllowed) {
      res.status(404).json({ error: "Unknown or disallowed renderer endpoint." });
      return;
    }

    try {
      const queryIndex = req.originalUrl.indexOf("?");
      const queryString = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : "";
      const isQuickCall =
        subPath === "/health" ||
        (isGet && subPath.startsWith("/jobs/")) ||
        (isGet && subPath === "/db/brand") ||
        (isGet && subPath === "/db/videos") ||
        (isGet && subPath === "/db/campaigns") ||
        (isGet && subPath === "/db/templates");

      const upstreamHeaders: Record<string, string> = {};
      if (!isGet && !isDelete) {
        upstreamHeaders["Content-Type"] = "application/json";
      }
      if (typeof req.headers.range === "string" && req.headers.range.trim()) {
        upstreamHeaders["Range"] = req.headers.range.trim();
      }

      const upstream = await fetch(`${rendererBase}${subPath}${queryString}`, {
        method,
        headers: Object.keys(upstreamHeaders).length > 0 ? upstreamHeaders : undefined,
        body: isGet || isDelete ? undefined : JSON.stringify(req.body ?? {}),
        signal: AbortSignal.timeout(isQuickCall ? 15_000 : 10 * 60 * 1000),
      });

      const contentType = upstream.headers.get("content-type") || "application/octet-stream";
      const contentDisposition = upstream.headers.get("content-disposition");
      const contentRange = upstream.headers.get("content-range");
      const acceptRanges = upstream.headers.get("accept-ranges");
      const contentLength = upstream.headers.get("content-length");
      const cacheControl = upstream.headers.get("cache-control");

      res.status(upstream.status);
      res.setHeader("Content-Type", contentType);
      if (contentDisposition) res.setHeader("Content-Disposition", contentDisposition);
      if (contentRange) res.setHeader("Content-Range", contentRange);
      if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);
      if (contentLength) res.setHeader("Content-Length", contentLength);
      if (cacheControl) res.setHeader("Cache-Control", cacheControl);

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach renderer server.";
      res.status(502).json({
        error: `Renderer unreachable (${msg}). Wait a moment if the container is still starting.`,
      });
    }
  });

  // Mount Vite middleware in development, or serve static dist/ in production
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Production build not found. Run npm run build first.");
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`ManimStudio server running on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start ManimStudio server:", err);
  process.exit(1);
});
