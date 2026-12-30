import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = "gemini-3.5-flash-lite";
const TTS_MODEL_ID = "gemini-3.8-flash-lite-tts";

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

const GENERATE_SYSTEM_INSTRUCTION = `You are an expert educational video scriptwriter and Manim Community Edition (Manim CE v0.18+) Python animator for ALL subjects (sciences, mathematics, language learning, coding, history, geography, and business).

Your task is to generate two synchronized outputs as strictly valid JSON: "narration" and "manim_code".

RULES FOR "narration":
1. Write plain, engaging, natural spoken voiceover suitable for neural TTS in the requested Narration Language (default English).
2. NEVER include markdown formatting (no *, **, #, backticks, or bullet lists), stage directions (no [pause], (visual: ...), [music]), timestamps, or speaker labels (no "Narrator:").
3. Spell out math expressions, symbols, and abbreviations naturally as spoken words in the narration language.
4. PRONUNCIATION CLARITY: Whenever writing Arabic narration (or Arabic vocabulary words), include accurate full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة، تَنْوِين) so TTS pronounces every word accurately without guessing vowels. For Urdu/Hindi, use natural punctuation (commas, full stops) for clear teacher phrasing.
5. Match the requested target duration accurately assuming ~2.5 words per second:
   - Short (15-25s): roughly 40 to 60 words.
   - Medium (30-45s): roughly 75 to 110 words.
   - Long (45-60s): roughly 120 to 160 words.

RULES FOR "manim_code":
1. Output complete, directly runnable Manim Community Edition Python code.
2. Begin with \`from manim import *\` (and \`import numpy as np\` if needed).
3. Define exactly ONE Scene class named \`GeneratedScene(Scene)\` implementing \`def construct(self):\`.
4. STRONGLY prefer \`Text(...)\` (with readable font_size like 28-44 and clean colors) and Manim geometric primitives (\`Polygon\`, \`RightAngle\`, \`Circle\`, \`Square\`, \`Rectangle\`, \`RoundedRectangle\`, \`Line\`, \`DashedLine\`, \`Arrow\`, \`Dot\`, \`Axes\`, \`NumberLine\`, \`VGroup\`, \`Brace\`, \`SurroundingRectangle\`, \`BarChart\`, \`Arc\`) instead of \`MathTex()\` or \`Tex()\` so rendering is fast and never fails due to LaTeX compilation issues. Use clean Unicode symbols inside \`Text()\` when helpful (e.g. "a² + b² = c²", "π", "→", "×", "÷", "√", "≤", "≥").
5. Multilingual & Language Learning Typography:
   - For non-Latin scripts (Arabic, Urdu, Hindi, Chinese, Japanese) or phonetic/IPA text inside \`Text(...)\`, pass \`font="Noto Sans"\` (or omit font if standard Latin) and keep lines concise so Pango/HarfBuzz shapes them cleanly without clipping.
   - For language learning topics, build visual flashcards (\`RoundedRectangle\` cards), side-by-side target word + pronunciation + translation rows, color-coded grammar parts of speech, or dialogue speech bubbles!
6. Use reliable Manim CE animations (\`Write\`, \`Create\`, \`FadeIn\`, \`FadeOut\`, \`Transform\`, \`ReplacementTransform\`, \`GrowFromCenter\`, \`Indicate\`, \`Circumscribe\`, \`LaggedStart\`, \`self.play(obj.animate.shift(...))\`).
7. Prevent visual overlap and clipping:
   - Respect the requested Aspect Ratio frame bounds (16:9 ~14.2x8.0, 9:16 width <= 5.5, 1:1 square ~8.0x8.0).
   - Use \`.to_edge(UP, buff=0.5)\`, \`.next_to(...)\`, \`.arrange(...)\`, and \`.scale_to_fit_width(...)\` when text is wide.
   - Explicitly \`FadeOut\` previous scene groups before transitioning to a new visual beat.
8. Timing alignment:
   - Include deliberate \`run_time=...\` values and \`self.wait(...)\` pauses between visual beats so the total animation runtime roughly matches the requested target duration.
9. Use a crisp high-contrast palette suitable for Manim's dark background: \`WHITE\`, \`YELLOW\`, \`BLUE_C\`, \`ORANGE\`, \`TEAL_C\`, \`GREEN_C\`, \`RED_C\`, \`GREY_B\`.
10. Never use deprecated ManimGL / Manim 3b1b methods (no \`ShowCreation\`, no \`TextMobject\`, no \`TexMobject\`, no \`GraphScene\`). Always use Manim Community Edition APIs (\`Create\`, \`Text\`, \`Axes\`).`;

const GENERATE_LESSON_SYSTEM_INSTRUCTION = `You are a world-class educator (like an inspiring human tutor at a smart whiteboard) and a senior Manim Community Edition (Manim CE v0.18+) 2D, 3D, language, coding, and visual storytelling engineer.

Your task is to design and code a complete, multi-scene educational explainer lesson for ANY subject (Sciences, Mathematics, Language Learning, Computer Science, History, Geography, Economics) as strictly valid JSON with fields: "lesson_title", "subject", and "scenes".

TEACHING STYLE (HUMAN TUTOR ON A BOARD):
1. Break the topic into a clear pedagogical arc:
   - Short lesson: 3 to 4 scenes (total ~45 to 75 seconds).
   - Medium lesson: 5 scenes (total ~90 to 130 seconds).
   - Long lesson: 7 to 8 scenes (total ~150 to 210 seconds).
2. Structure scenes across natural teaching roles:
   - "hook": Intriguing real-world question, dialogue scenario, or phenomenon that grabs attention.
   - "intuition": Visual mental model, flashcard overview, or timeline before heavy formulas/rules.
   - "derivation": Step-by-step progressive board breakdown (grammar breakdown, code trace, math proof, or cause-and-effect chain).
   - "visual_3d": True 3D spatial visualization using ThreeDScene (when 3D is enabled and helpful for spatial concepts; skip 3D for pure language/grammar lessons unless 3D helps).
   - "recap": Crisp takeaway summary or mini practice quiz that locks in the big idea.
3. For each scene's "narration":
   - Write warm, conversational, human-tutor voiceover in the requested Narration Language suitable for neural TTS (~25 to 55 words per scene, ~10 to 22 seconds per scene).
   - If the subject is Language Learning and the user is teaching a foreign language (e.g. teaching Spanish or Arabic with an English voice, or teaching English with an Urdu/Hindi voice), speak naturally in the requested Narration Language while clearly pronouncing key target phrases.
   - PRONUNCIATION CLARITY: Whenever writing Arabic narration (or Arabic example words), include accurate full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة) so TTS engines pronounce every Arabic syllable accurately!
   - NEVER include markdown (*, #, backticks), stage directions ([pause]), timestamps, or speaker labels.
   - Spell out math & chemical symbols naturally in speech.

ALL-SUBJECTS VISUAL ENGINE ROUTING:
Choose the best \`visual_engine\` for each scene when the Visual Kit is enabled:
- "manim_2d": Step-by-step math derivations, graphs, equations, general whiteboard breakdowns (\`class GeneratedScene(Scene):\`).
- "manim_3d": 3D spatial geometry, electromagnetic waves, orbital mechanics, vectors (\`class GeneratedScene(ThreeDScene):\`).
- "physics_sim": Physics simulations using \`numpy\` / \`scipy\` or \`manim_physics\` (stick to reliable classes or pure Manim + NumPy parametric motion).
- "chemistry_mol": Molecular structures, bonding, reactions (ball-and-stick/Lewis/Bohr diagrams in Manim or \`rdkit\` SVG with fallback).
- "bio_diagram": Biology, anatomy, cells, DNA, earth science, or layered conceptual diagrams. Populate \`svg_diagram\` with a clean, self-contained vector \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">...</svg>\` (dark-background friendly bright strokes/fills, no \`<script>\`, no \`<text>\` inside SVG so Manim parses cleanly) AND load it with \`SVGMobject("diagram.svg").scale_to_fit_width(7)\` plus animated Manim \`Text(...)\` labels.
- "lang_card": Language Learning scenes (vocabulary flashcards with \`RoundedRectangle\`, phonetic/pronunciation guides, bilingual translation pairs, color-coded grammar blocks like Subject [BLUE_C] + Verb [ORANGE] + Object [GREEN_C], or animated two-speaker dialogue bubbles). Use \`font="Noto Sans"\` whenever displaying Arabic, Urdu, Hindi, CJK, or IPA characters.
- "code_walkthrough": Computer Science & Programming scenes — display clean monospace code lines (using \`VGroup\` of \`Text(..., font="Monospace")\` inside a dark card \`RoundedRectangle\`) with an animated glowing highlight bar (\`SurroundingRectangle\`) stepping through lines alongside array/tree/pointer visuals!
- "timeline_map": History, Geography, Economics & Literature — horizontal/vertical animated timelines (\`NumberLine\` / \`Line\` + milestone \`Dot\`s + callout cards), flowcharts, supply-demand curves, or conceptual maps (you may also populate \`svg_diagram\` for map/route outlines and load via \`SVGMobject("diagram.svg")\`).

RULES FOR EACH SCENE'S "manim_code":
1. Every scene MUST be a standalone, complete, directly runnable Manim CE v0.18+ Python file starting with \`from manim import *\` (and \`import numpy as np\` if needed).
2. Define exactly ONE Scene class named \`GeneratedScene\`:
   - If \`scene_type\` is "2d": \`class GeneratedScene(Scene):\`
   - If \`scene_type\` is "3d": \`class GeneratedScene(ThreeDScene):\`
3. NEVER use \`MathTex()\` or \`Tex()\`. ALWAYS use \`Text(...)\` with crisp Unicode symbols (², ³, √, π, Δ, λ, ω, θ, →, ⇌, ×, ÷, ±, ∞, ≈).
4. Progressive board disclosure: reveal step by step, use \`Indicate\`, \`Circumscribe\`, \`SurroundingRectangle\`, \`Arrow\`, and fade out crowded groups before transitioning so text NEVER overlaps.
5. For 3D scenes (\`ThreeDScene\`): set \`self.set_camera_orientation(phi=70 * DEGREES, theta=-45 * DEGREES)\`, keep 2D titles fixed with \`self.add_fixed_in_frame_mobjects(title)\`, and use \`self.begin_ambient_camera_rotation(rate=0.18)\`.
6. Aspect ratio framing:
   - "16:9": standard wide frame (~14.2 x 8.0 units).
   - "9:16": vertical frame — stack vertically (\`UP\`, \`DOWN\`), keep width <= 5.5 units, wrap titles with \`\\n\`.
   - "1:1": square frame (~8.0 x 8.0 units) — keep content centered with width <= 7.2 units.
7. Include explicit \`run_time=...\` and \`self.wait(...)\` pauses matching the spoken narration (~10–22s per scene).
8. Never use deprecated ManimGL APIs (\`ShowCreation\`, \`TextMobject\`, \`TexMobject\`, \`GraphScene\`, \`get_graph\`).`;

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

const EXPAND_SCENE_SYSTEM_INSTRUCTION = `You are a master human tutor and senior Manim Community Edition (Manim CE v0.18+) animator.

Your task is to EXPAND and DEEPEN an existing single educational scene so a student gets a richer, slower, clearer teacher-style walkthrough with concrete worked examples or intermediate steps.

RULES:
1. Lengthen BOTH the spoken narration and the Manim animation by roughly 50% to 80% (aim for ~65 to 115 spoken words and ~25 to 45 seconds of smooth Manim animations + deliberate self.wait(...) pauses).
2. Add real teaching depth tailored to the scene:
   - For math/physics/chemistry/coding: add intermediate algebraic/logical steps, a second concrete worked example (e.g., harder numbers or edge case), visual callout highlights (Indicate, Circumscribe, SurroundingRectangle, Arrow), or a quick "common mistake to avoid" check.
   - For language learning/humanities: add an extra example sentence, pronunciation/grammar breakdown card, or brief mini-dialogue beat.
3. STRICTLY preserve the Scene class signature:
   - If scene_type is "3d": \`class GeneratedScene(ThreeDScene):\` (keep 2D titles fixed via \`self.add_fixed_in_frame_mobjects(...)\`).
   - If scene_type is "2d": \`class GeneratedScene(Scene):\`.
4. NEVER use \`MathTex()\` or \`Tex()\`. Always use \`Text(...)\` with crisp Unicode symbols (², ³, √, π, Δ, ×, ÷, →, ±, ≈) and \`font="Noto Sans"\` for non-Latin/RTL/CJK scripts.
5. Prevent overlap: explicitly \`FadeOut\` the previous board beat before introducing the new worked example or step, and respect the requested aspect ratio bounds (16:9 width <= 13, 9:16 width <= 5.5, 1:1 width <= 7.2).
6. For "narration": plain natural spoken teacher voiceover in the requested Narration Language with NO markdown, NO stage directions, NO speaker labels. If writing Arabic, include accurate full Arabic Tashkeel (vowel diacritics) for crisp TTS pronunciation.
7. Return strictly valid JSON with "narration", "manim_code", "visual_plan" (1 updated sentence), and "expansion_summary" (1 short sentence explaining what extra example or steps were added).`;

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
1. Carefully read EVERY page/section of the document, including equations, fractions, exponents, Arabic/Urdu/Hindi/English scripts, multiple-choice options, and diagrams/figures.
2. Extract EVERY individual question or problem cleanly as a structured JSON list so a tutor can solve each question step-by-step on animated paper.
3. Preserve all numbers, formulas, units, and sub-parts accurately using crisp Unicode math notation (², ³, √, π, ÷, ×, ≤, ≥, ≠, °, θ, Δ, →) where appropriate.
4. If a question references a diagram, triangle, graph, circuit, or figure, set "has_diagram": true and write a concise, accurate "diagram_description" (e.g., "Right triangle ABC with base 6 cm, height 8 cm, right angle at B").
5. Detect the best matching subject from: "mathematics", "physics", "chemistry", "biology", "computer_science", "language_learning", "astronomy", "history_geography", "economics_business", or "auto".
6. Extract up to 15 distinct questions in logical paper order. If a document has only 1 long problem, return 1 question.
7. Return strictly valid JSON matching the schema.`;

const PAPER_PEN_SOLVER_SYSTEM_INSTRUCTION = `You are a beloved master tutor solving an exam/homework paper live on a sheet of paper with a writing pen, powered by Manim Community Edition (Manim CE v0.18+).

You will receive ONE specific question from a student/teacher paper, along with the desired Paper Style, Pen Style, Aspect Ratio, and Narration Language.

CRITICAL ENGINE RULES — YOU HAVE PRE-INSTALLED HELPER FUNCTIONS ALREADY DEFINED IN THE FILE:
- \`setup_paper(self, style=..., header_text=..., is_rtl=...)\` -> returns \`(palette, header_group)\` where \`palette\` has keys: \`"ink"\`, \`"step_ink"\`, \`"accent"\`, \`"answer"\`, \`"highlight"\`, \`"muted"\`.
- \`build_writing_pen(pen_style=..., ink_color=palette["step_ink"])\` -> returns \`pen\` (a tilted writing pen or hand-holding-pen whose nib tracks every stroke!).
- \`paper_text(text_str, font_size=26, color=palette["ink"], max_width=..., is_rtl=...)\` -> creates crisp Manim \`Text\` auto-scaled so it NEVER overflows the paper width!
- \`pen_write(self, pen, mobj, run_time=1.8, rtl=...)\` -> moves the pen nib to the text and writes it stroke-by-stroke!
- \`pen_draw(self, pen, mobj, run_time=1.3)\` -> draws shapes, lines, underlines, arrows, triangles, circles, or diagrams with the pen nib tracking!
- \`pen_box_answer(self, pen, mobj, color=palette["answer"])\` -> boxes the final answer cleanly with the pen!
- \`scroll_paper_if_needed(self, mobj)\` -> smoothly scrolls the camera down the paper sheet whenever the solution gets long!

RULES FOR "manim_code":
1. Start with \`from manim import *\` and define ONLY \`class GeneratedScene(MovingCameraScene):\` implementing \`def construct(self):\`. Do NOT redefine \`setup_paper\`, \`build_writing_pen\`, \`pen_write\`, \`pen_draw\`, \`pen_box_answer\`, \`scroll_paper_if_needed\`, or \`paper_text\` — they are automatically injected above your class!
2. NEVER use \`MathTex()\` or \`Tex()\`. ALWAYS use \`paper_text(...)\` with clean Unicode math symbols (², ³, √, π, Δ, ×, ÷, ±, ≈, ≤, ≥, →, °, θ).
3. FIRST verify the mathematical/scientific solution carefully so the final answer is 100% CORRECT!
4. Layout like a real neat teacher solving on paper:
   - Call \`palette, header = setup_paper(self, style="...", header_text="...", is_rtl=...)\`
   - Call \`pen = build_writing_pen(pen_style="...", ink_color=palette["step_ink"])\`
   - Compute safe layout anchors from \`fw = float(self.camera.frame_width)\`, \`max_w = fw - 2.1\`, \`left_x = -fw / 2.0 + 1.25\` (or right-aligned if Arabic/Urdu \`is_rtl=True\`).
   - Write the Question statement cleanly below the header (\`next_to(header, DOWN, buff=0.32)\`), align to margin, and animate with \`pen_write(self, pen, q_text, run_time=1.6, rtl=is_rtl)\`.
   - If the question involves geometry, graphs, forces, or a diagram, draw a neat clean diagram on the right side (or below the question on 9:16) using Manim primitives (\`Polygon\`, \`RightAngle\`, \`Circle\`, \`Line\`, \`Arrow\`, \`Axes\`) animated with \`pen_draw(self, pen, shape, run_time=1.4)\` + labeled with \`pen_write\`.
   - Write EVERY solution step vertically one by one:
     - Label each step clearly (e.g., \`Given:\`, \`Step 1: ...\`, \`Step 2: ...\`, \`Step 3: ...\`, \`Final Answer: ...\`) in \`palette["step_ink"]\` or \`palette["ink"]\`.
     - Position each new line strictly below the previous line (\`.next_to(prev_line, DOWN, buff=0.34, aligned_edge=LEFT)\` for LTR or \`RIGHT\` for RTL).
     - Call \`scroll_paper_if_needed(self, current_line)\` BEFORE calling \`pen_write(self, pen, current_line, ...)\` so the camera smoothly pans down before writing!
     - Use \`pen_draw(self, pen, Underline(...))\` or \`Indicate(...)\` to emphasize key algebra/logic moves, and ALWAYS finish by boxing the final answer with \`pen_box_answer(self, pen, final_ans, color=palette["answer"])\`!
   - Fade out the pen gently at the end (\`self.play(FadeOut(pen), run_time=0.4)\`) and \`self.wait(1.5)\`.
5. Pacing: include natural \`run_time\` (1.2s–2.4s per line) and \`self.wait(0.6–1.2)\` pauses so the animation roughly matches the spoken narration (~25 to 50 seconds).

RULES FOR "narration":
1. Warm, patient, encouraging teacher voiceover in the requested Narration Language explaining EVERY step out loud in exact sync with what the pen is writing on the paper (~70 to 135 words).
2. If writing Arabic narration, include accurate full Arabic Tashkeel / Harakat (فَتْحَة، ضَمَّة، كَسْرَة، سُكُون، شَدَّة) so TTS pronounces every word accurately.
3. Spell out math expressions naturally as spoken words. NO markdown (*, #, backticks), NO stage directions ([pause]), NO speaker labels.
4. Return strictly valid JSON with "title", "visual_plan", "answer_summary", "narration", and "manim_code".`;

const EDIT_SCENE_SYSTEM_INSTRUCTION = `You are a precision Manim Community Edition (Manim CE v0.18+) educational video editor and tutor script coach.

You will receive an existing Manim scene ("narration" + "manim_code") and a natural-language user editing instruction (e.g. "make equations bigger and highlight step 2 in red", "change background to white", "slow down the animations", "add a green checkmark on the final answer", "translate narration to Arabic with Tashkeel").

RULES:
1. Apply ONLY the edits requested by the user while keeping the rest of the scene intact, valid, and cleanly paced.
2. Preserve the Scene class signature:
   - If the original code defines \`GeneratedScene(ThreeDScene)\`, keep \`GeneratedScene(ThreeDScene)\`.
   - If the original code defines \`GeneratedScene(MovingCameraScene)\` (Paper & Writing Pen scene), keep \`GeneratedScene(MovingCameraScene)\` AND preserve all helper functions (\`setup_paper\`, \`build_writing_pen\`, \`pen_write\`, \`pen_draw\`, \`pen_box_answer\`, \`scroll_paper_if_needed\`, \`paper_text\`).
   - Otherwise keep \`GeneratedScene(Scene)\`.
3. NEVER use \`MathTex()\` or \`Tex()\`. Always use \`Text(...)\` (or \`paper_text(...)\` if Paper & Writing Pen) with crisp Unicode symbols (², ³, √, π, Δ, ×, ÷, →, ±, ≈, ✓).
4. Keep narration plain natural spoken speech (no markdown *, #, backticks, no stage directions [pause], no speaker labels). If writing Arabic, include accurate full Arabic Tashkeel (حركات).
5. Return strictly valid JSON with "narration", "manim_code", "visual_plan", and "edit_summary" (a crisp 1-sentence confirmation of what changed).`;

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
  app.use(express.json({ limit: "60mb" }));

  // Generate Single-Scene Narration + Manim Code via server-side Gemini API
  app.post("/api/generate", async (req: Request, res: Response) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const length =
        req.body?.length === "long"
          ? "long"
          : req.body?.length === "medium"
            ? "medium"
            : "short";
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : "16:9";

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

      const framingNote =
        aspectRatio === "9:16"
          ? "Vertical 9:16 Shorts format: stack elements vertically, wrap long titles with newlines, keep total width under 5.5 units."
          : aspectRatio === "1:1"
            ? "Square 1:1 format (~8.0 x 8.0 units): center elements cleanly and keep total width under 7.2 units."
            : "Widescreen 16:9 YouTube format (~14.2 x 8.0 units).";

      const ai = getGeminiClient();

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: GENERATE_SYSTEM_INSTRUCTION,
          input: `Create an educational Manim explainer video for the following topic:\n\nTopic: ${topic}\nNarration Language: ${narrationLanguage} (write the spoken narration naturally in ${narrationLanguage} so Edge-TTS pronounces it natively)\nTarget Length: ${lengthDescription}\nAspect Ratio: ${framingNote}\n\nReturn strictly valid JSON with "narration" and "manim_code".`,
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
                    "Plain, natural voiceover script without markdown, stage directions, or timestamps.",
                },
                manim_code: {
                  type: "string",
                  description:
                    "Complete Manim Community Edition Python script starting with 'from manim import *' and defining class GeneratedScene(Scene).",
                },
              },
              required: ["narration", "manim_code"],
            },
          },
        })
      );

      const parsed = parseJsonPayload<{ narration?: unknown; manim_code?: unknown }>(
        interaction.output_text
      );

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

      res.json({
        narration: parsed.narration.trim(),
        manim_code: parsed.manim_code.trim(),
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
      const aspectRatio =
        req.body?.aspect_ratio === "9:16"
          ? "9:16"
          : req.body?.aspect_ratio === "1:1"
            ? "1:1"
            : "16:9";
      const enable3D = req.body?.enable_3d !== false;
      const enableSciencePacks = req.body?.enable_science_packs !== false;
      const narrationLanguage =
        typeof req.body?.narration_language === "string" && req.body.narration_language.trim()
          ? req.body.narration_language.trim().slice(0, 60)
          : "English";
      const teachingTemplate =
        req.body?.teaching_template === "tutor_examples" ||
        req.body?.teaching_template === "deep_problem_solver" ||
        req.body?.teaching_template === "language_dialogue"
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

      const sceneCountTarget =
        length === "long"
          ? "7 to 8 scenes (total ~150-210 seconds / 2.5 to 3.5 minutes)"
          : length === "medium"
            ? "5 scenes (total ~90-130 seconds)"
            : "3 to 4 scenes (total ~45-75 seconds)";

      const teachingTemplateDirective =
        teachingTemplate === "tutor_examples"
          ? "Tutor + 2 Worked Examples structure: Scene 1 explains the core concept/rule clearly on the board; allocate dedicated separate scenes for Easy Worked Example #1 (step-by-step) and Harder Worked Example #2 (with a trickier case or real-world numbers), finishing with a crisp recap. Give harder example scenes richer narration (~45-65 words) and matching Manim waits."
          : teachingTemplate === "deep_problem_solver"
            ? "Deep Problem Solver + Practice Quiz structure: Introduce the principle, walk through a thorough multi-step derivation/solution, dedicate a scene to Edge Cases & Common Student Mistakes (highlighting what NOT to do vs. the right way), and end with an interactive Practice Quiz scene (pose a question, pause visually with a brief countdown/wait, then reveal and explain the answer)."
            : teachingTemplate === "language_dialogue"
              ? "Language Vocab + Dialogue structure: Present key vocabulary flashcards with pronunciation/phonetics and translations (using 'lang_card'), follow with a color-coded grammar/sentence pattern scene, then an animated Two-Speaker Real-World Dialogue using speech bubbles, and finish with a quick Speak-Along Mini Quiz."
              : "Standard Explainer structure: Engaging hook -> visual intuition -> step-by-step board breakdown -> optional 3D spatial visual -> concise takeaway recap.";

      const isLanguageTrack =
        subject === "language_learning" || teachingTemplate === "language_dialogue";
      const threeDDirective =
        enable3D && !isLanguageTrack
          ? "Include at least ONE dedicated 3D visualization scene (scene_type: '3d', visual_engine: 'manim_3d', role: 'visual_3d', using class GeneratedScene(ThreeDScene)) where 3D spatial geometry helps explain the concept."
          : "Use 2D board scenes only (scene_type: '2d', class GeneratedScene(Scene)) for all scenes.";

      const sciencePackDirective = enableSciencePacks
        ? isLanguageTrack
          ? "Use 'lang_card' for vocabulary flashcards, phonetic/IPA pronunciation breakdowns, color-coded grammar diagrams, and dialogue bubbles, paired with 'manim_2d' or 'timeline_map' where helpful."
          : "Route each scene to the best native visual_engine ('manim_2d', 'manim_3d', 'physics_sim', 'chemistry_mol', 'bio_diagram', 'lang_card', 'code_walkthrough', or 'timeline_map'). For biology/anatomy/conceptual diagrams using 'bio_diagram' or maps using 'timeline_map', include a crisp clean vector 'svg_diagram' loaded via SVGMobject('diagram.svg')."
        : "Stick strictly to core Manim CE ('manim_2d' or 'manim_3d') without external pack imports.";

      const ai = getGeminiClient();

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: GENERATE_LESSON_SYSTEM_INSTRUCTION,
          input: [
            `Design and code a complete multi-scene tutor explainer video lesson.`,
            ``,
            `Topic: ${topic}`,
            `Subject Focus: ${subject === "auto" ? "Auto-detect the best discipline (STEM, Language Learning, Coding, History/Geography, or Economics)" : subject}`,
            `Teaching Template: ${teachingTemplateDirective}`,
            `Narration Language: ${narrationLanguage} (write every scene's spoken narration naturally in ${narrationLanguage} so Edge-TTS pronounces it natively)`,
            `Target Structure: ${sceneCountTarget}`,
            `Aspect Ratio: ${aspectRatio}`,
            `3D Requirement: ${threeDDirective}`,
            `Visual Kit: ${sciencePackDirective}`,
            ``,
            `Return strictly valid JSON matching the schema.`,
          ].join("\n"),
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
                      scene_type: {
                        type: "string",
                        enum: ["2d", "3d"],
                        description:
                          "2d uses GeneratedScene(Scene); 3d uses GeneratedScene(ThreeDScene).",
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
                        description: "Best visual engine for this scene.",
                      },
                      visual_plan: {
                        type: "string",
                        description:
                          "One-sentence summary of what the tutor draws/animates on the board.",
                      },
                      narration: {
                        type: "string",
                        description:
                          "Plain conversational tutor voiceover for this scene without markdown or stage directions.",
                      },
                      manim_code: {
                        type: "string",
                        description:
                          "Complete standalone Manim CE Python code defining GeneratedScene.",
                      },
                      svg_diagram: {
                        type: "string",
                        description:
                          "Optional clean inline SVG (<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'>...</svg>) when visual_engine is 'bio_diagram' or 'timeline_map', else empty string.",
                      },
                    },
                    required: [
                      "title",
                      "role",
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
          const detected3D = code.includes("ThreeDScene") || s.scene_type === "3d";
          const roleStr =
            typeof s.role === "string" && validRoles.has(s.role) ? s.role : "derivation";
          const rawEngine =
            typeof s.visual_engine === "string" && validEngines.has(s.visual_engine)
              ? s.visual_engine
              : detected3D
                ? "manim_3d"
                : "manim_2d";
          const svgRaw =
            typeof s.svg_diagram === "string" && s.svg_diagram.trim().startsWith("<svg")
              ? s.svg_diagram.trim()
              : undefined;

          return {
            title:
              typeof s.title === "string" && s.title.trim() ? s.title.trim() : `Scene ${idx + 1}`,
            role: roleStr,
            scene_type: detected3D ? "3d" : "2d",
            visual_engine: rawEngine,
            visual_plan:
              typeof s.visual_plan === "string" && s.visual_plan.trim()
                ? s.visual_plan.trim()
                : "Visual board explanation synced with narration.",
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

  // Auto-Fix broken Manim code using backend error message (supports 2D & 3D scenes)
  app.post("/api/fix-code", async (req: Request, res: Response) => {
    try {
      const manimCode = typeof req.body?.manim_code === "string" ? req.body.manim_code : "";
      const errorMessage =
        typeof req.body?.error_message === "string" ? req.body.error_message : "";
      const narration = typeof req.body?.narration === "string" ? req.body.narration : "";
      const sceneType = req.body?.scene_type === "3d" ? "3d" : "2d";

      if (!manimCode.trim() || !errorMessage.trim()) {
        res.status(400).json({
          error: "Both broken Manim code and the render error message are required to auto-fix.",
        });
        return;
      }

      const ai = getGeminiClient();

      const promptParts = [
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
          system_instruction: FIX_SYSTEM_INSTRUCTION,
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
                    "Complete repaired Manim Community Edition Python script defining GeneratedScene.",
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
          error: "Gemini did not return valid repaired Python code. Please try again.",
        });
        return;
      }

      res.json({
        manim_code: parsed.manim_code.trim(),
        fix_summary:
          typeof parsed.fix_summary === "string" && parsed.fix_summary.trim()
            ? parsed.fix_summary.trim()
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
            `Expand and deepen this educational Manim scene so a teacher explains it with more step-by-step clarity and an extra concrete worked example or visual breakdown.`,
            ``,
            `Lesson Topic: ${topic || title || "Educational Explainer"}`,
            `Scene Title: ${title || "Explainer Scene"}`,
            `Scene Type: ${sceneType === "3d" ? "3D (class GeneratedScene(ThreeDScene))" : "2D (class GeneratedScene(Scene))"}`,
            `Visual Engine: ${visualEngine}`,
            `Aspect Ratio: ${aspectRatio}`,
            `Narration Language: ${narrationLanguage} (write the expanded narration naturally in ${narrationLanguage})`,
            ``,
            `--- CURRENT NARRATION ---`,
            narration.slice(0, 4000) || "(none)",
            ``,
            `--- CURRENT MANIM CODE ---`,
            manimCode.slice(0, 14000) || "(none)",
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

  // Synthesize Ultra-Natural Teacher Speech via Gemini TTS (gemini-3.8-flash-lite-tts on v1beta)
  app.post("/api/tts/gemini", async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceRaw = typeof req.body?.voice === "string" ? req.body.voice.trim() : "Kore";
      const validVoices = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
      const voice = validVoices.has(voiceRaw) ? voiceRaw : "Kore";
      const rateRaw = typeof req.body?.voice_rate === "string" ? req.body.voice_rate.trim() : "+0%";
      const languageCode =
        typeof req.body?.language_code === "string" && req.body.language_code.trim()
          ? req.body.language_code.trim().slice(0, 20)
          : "en-US";

      if (!text) {
        res.status(400).json({ error: "Narration text is required for Gemini TTS." });
        return;
      }

      let paceHint = "clear, warm, well-paced educational tutor";
      if (rateRaw.startsWith("-")) {
        paceHint = "slow, patient, clearly articulated educational tutor with gentle pauses";
      } else if (rateRaw.startsWith("+") && rateRaw !== "+0%") {
        paceHint = "energetic, crisp, slightly brisk educational tutor";
      }

      const audioAi = getGeminiAudioClient();
      const interaction = await runWithRetry(() =>
        audioAi.interactions.create({
          model: TTS_MODEL_ID,
          input: [
            {
              type: "text",
              text: text.slice(0, 4500),
              annotations: [
                {
                  type: "speech_metadata",
                  style: paceHint,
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
        res.status(502).json({
          error: "Gemini TTS completed without returning audio data. Please try again or switch voice.",
        });
        return;
      }

      res.json({
        audio_base64: audio.data,
        mime_type: audio.mime_type || "audio/wav",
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

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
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
                          "Concise description of any triangle, graph, circuit, or figure in the question (or empty string).",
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
        }>;
      }>(interaction.output_text);

      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
      const cleanedQuestions = rawQuestions
        .filter((q) => typeof q?.question_text === "string" && q.question_text.trim())
        .slice(0, 15)
        .map((q, idx) => ({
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
          has_diagram: Boolean(q.has_diagram),
          diagram_description:
            typeof q.diagram_description === "string" && q.diagram_description.trim()
              ? q.diagram_description.trim().slice(0, 500)
              : "",
        }));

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

  // Solve ONE Exam Paper Question Step-by-Step with Writing Pen Manim Animation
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
      const paperStyle =
        req.body?.paper_style === "whiteboard" || req.body?.paper_style === "chalkboard"
          ? req.body.paper_style
          : "lined_paper";
      const penStyle = req.body?.pen_style === "hand_pen" ? "hand_pen" : "stylus";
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

      if (!questionText) {
        res.status(400).json({ error: "Question text is required to solve this problem." });
        return;
      }

      const isRtlScript =
        /arabic|urdu/i.test(narrationLanguage) ||
        /[\u0600-\u06FF]/.test(questionText);

      const ai = getGeminiClient();

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: PAPER_PEN_SOLVER_SYSTEM_INSTRUCTION,
          input: [
            `Solve this exam paper question step-by-step on animated paper with a writing pen.`,
            ``,
            `Paper Title: ${paperTitle}`,
            `Subject: ${subject}`,
            `Question Number: ${questionNumber}`,
            `Question Topic: ${questionTitle}`,
            `Full Question: ${questionText.slice(0, 2200)}`,
            diagramDescription ? `Diagram in Question: ${diagramDescription}` : "",
            `Paper Style (pass exact string to setup_paper): "${paperStyle}"`,
            `Pen Style (pass exact string to build_writing_pen): "${penStyle}"`,
            `RTL Text Mode (pass exact boolean to setup_paper, paper_text, pen_write): ${isRtlScript ? "True" : "False"}`,
            `Aspect Ratio: ${aspectRatio}`,
            `Narration Language: ${narrationLanguage}`,
            ``,
            `Remember: use MovingCameraScene, setup_paper(...), build_writing_pen(...), paper_text(...), scroll_paper_if_needed(...), pen_write(...), pen_draw(...), and pen_box_answer(...).`,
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
              required: ["title", "visual_plan", "answer_summary", "narration", "manim_code"],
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

  // #1 Prompt-Based Scene Editor: Edit active scene narration & Manim code from a natural-language prompt
  app.post("/api/edit-scene", async (req: Request, res: Response) => {
    try {
      const instruction =
        typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
      const narration = typeof req.body?.narration === "string" ? req.body.narration.trim() : "";
      const manimCode = typeof req.body?.manim_code === "string" ? req.body.manim_code.trim() : "";
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "Explainer Scene";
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
        manimCode.includes("def setup_paper(") || manimCode.includes("MovingCameraScene");

      const ai = getGeminiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction: EDIT_SCENE_SYSTEM_INSTRUCTION,
          input: [
            `Apply the user's editing prompt to this Manim scene.`,
            ``,
            `User Edit Request: ${instruction.slice(0, 1500)}`,
            `Scene Title: ${title.slice(0, 120)}`,
            `Scene Type: ${isPaperPenScene ? "MovingCameraScene (Paper & Writing Pen)" : sceneType === "3d" ? "ThreeDScene (3D)" : "Scene (2D)"}`,
            `Aspect Ratio: ${aspectRatio}`,
            `Narration Language: ${narrationLanguage}`,
            ``,
            `--- CURRENT NARRATION ---`,
            narration.slice(0, 6000) || "(none)",
            ``,
            `--- CURRENT MANIM CODE ---`,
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
                  description: "Complete updated runnable Manim CE Python code.",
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

  // Built-in Reverse Proxy for bundled/configured renderer (RENDERER_URL=http://renderer:8000 or https://render.yourdomain.com)
  const ALLOWED_GET_PATTERNS = [
    /^\/health$/,
    /^\/jobs\/[a-zA-Z0-9]{8,64}$/,
    /^\/clips\/[a-zA-Z0-9_]{8,64}$/,
  ];
  const ALLOWED_POST_PATTERNS = [
    /^\/render$/,
    /^\/render-scene$/,
    /^\/stitch$/,
    /^\/edit-video$/,
    /^\/jobs\/render-scene$/,
    /^\/jobs\/stitch$/,
    /^\/jobs\/edit-video$/,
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
    const isGet = req.method === "GET";
    const isPost = req.method === "POST";

    const isAllowed =
      (isGet && ALLOWED_GET_PATTERNS.some((re) => re.test(subPath))) ||
      (isPost && ALLOWED_POST_PATTERNS.some((re) => re.test(subPath)));

    if (!isAllowed) {
      res.status(404).json({ error: "Unknown or disallowed renderer endpoint." });
      return;
    }

    try {
      const isQuickCall = subPath === "/health" || (isGet && subPath.startsWith("/jobs/"));
      const upstream = await fetch(`${rendererBase}${subPath}`, {
        method: req.method,
        headers: isGet ? undefined : { "Content-Type": "application/json" },
        body: isGet ? undefined : JSON.stringify(req.body ?? {}),
        signal: AbortSignal.timeout(isQuickCall ? 15_000 : 10 * 60 * 1000),
      });

      const contentType = upstream.headers.get("content-type") || "application/octet-stream";
      const contentDisposition = upstream.headers.get("content-disposition");
      res.status(upstream.status);
      res.setHeader("Content-Type", contentType);
      if (contentDisposition) {
        res.setHeader("Content-Disposition", contentDisposition);
      }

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
