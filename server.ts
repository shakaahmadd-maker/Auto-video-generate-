import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = "gemini-helium";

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
1. Write plain, engaging, natural spoken voiceover suitable for Edge-TTS in the requested Narration Language (default English).
2. NEVER include markdown formatting (no *, **, #, backticks, or bullet lists), stage directions (no [pause], (visual: ...), [music]), timestamps, or speaker labels (no "Narrator:").
3. Spell out math expressions naturally as spoken words in the narration language.
4. Match the requested target duration accurately assuming ~2.5 words per second:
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
   - Write warm, conversational, human-tutor voiceover in the requested Narration Language suitable for Edge-TTS (~25 to 55 words per scene, ~10 to 22 seconds per scene).
   - If the subject is Language Learning and the user is teaching a foreign language (e.g. teaching Spanish or Arabic with an English voice, or teaching English with an Urdu/Hindi voice), speak naturally in the requested Narration Language while clearly pronouncing key target phrases.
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
3. Keep \`from manim import *\` and ensure there is exactly one Scene class named \`GeneratedScene(Scene)\` (or \`GeneratedScene(ThreeDScene)\` for 3D scenes).
4. Replace any failing \`MathTex\` / \`Tex\` / LaTeX calls with \`Text(...)\` using clean Unicode math characters (², ³, √, π, Δ, ×, →).
5. Replace any deprecated ManimGL calls (\`ShowCreation\` -> \`Create\`, \`TextMobject\` -> \`Text\`, \`FadeInFrom\` -> \`FadeIn(..., shift=...)\`, \`get_graph\` -> \`plot\`, etc.).
6. If a third-party science pack (\`manim_physics\`, \`rdkit\`) or \`SVGMobject("diagram.svg")\` failed due to a missing module, version mismatch, or SVG parsing issue, replace that failing part with pure, rock-solid core Manim CE geometry + \`Text()\` so it renders reliably without errors.
7. For ThreeDScene errors, ensure 2D HUD text uses \`self.add_fixed_in_frame_mobjects(...)\`, 3D coordinates are 3-element arrays \`[x, y, z]\`, and \`Surface\` uses valid \`u_range\` / \`v_range\` arguments.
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
6. For "narration": plain natural spoken teacher voiceover in the requested Narration Language with NO markdown, NO stage directions, NO speaker labels.
7. Return strictly valid JSON with "narration", "manim_code", "visual_plan" (1 updated sentence), and "expansion_summary" (1 short sentence explaining what extra example or steps were added).`;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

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
    /^\/jobs\/render-scene$/,
    /^\/jobs\/stitch$/,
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
      const isQuickCall = subPath === "/health" || subPath.startsWith("/jobs/");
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
