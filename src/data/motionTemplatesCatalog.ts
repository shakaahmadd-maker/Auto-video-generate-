export type TemplateCategoryId = "stem" | "study" | "islamic" | "edu_news" | "promo";

export type TemplateAspectRatio = "1:1" | "4:5" | "9:16" | "16:9";

export type TemplateEffectId =
  | "slide_up"
  | "fade_clean"
  | "kinetic_pop"
  | "zoom_pan"
  | "wipe_reveal"
  | "typewriter";

export type TemplateFieldType = "text" | "textarea" | "image" | "select" | "number";

export interface TemplateFieldSchema {
  key: string;
  label: string;
  type: TemplateFieldType;
  placeholder?: string;
  options?: string[];
  rtl?: boolean;
}

export interface TemplatePalette {
  bg: string;
  surface: string;
  accent: string;
  text: string;
}

export interface MotionTemplateDef {
  id: string;
  name: string;
  category: TemplateCategoryId;
  description: string;
  featuredStarter?: boolean;
  isRtl?: boolean;
  isCustom?: boolean;
  defaultDurationSec: number;
  defaultPalette: TemplatePalette;
  fields: TemplateFieldSchema[];
  defaults: Record<string, string>;
  /** For built-in templates: inner stage markup using strict {{key}} placeholders. For custom VPS templates, full HTML document. */
  htmlBody: string;
  extraCss?: string;
}

export interface TemplateCategoryMeta {
  id: TemplateCategoryId;
  label: string;
  shortLabel: string;
}

export const TEMPLATE_CATEGORIES: TemplateCategoryMeta[] = [
  { id: "stem", label: "STEM & Technical", shortLabel: "STEM" },
  { id: "study", label: "Exam Prep & Study", shortLabel: "Exam Prep" },
  { id: "islamic", label: "Islamic & Arabic (RTL)", shortLabel: "Islamic RTL" },
  { id: "edu_news", label: "Education & News", shortLabel: "Edu & News" },
  { id: "promo", label: "Promo & Social Reels", shortLabel: "Promo & Reels" },
];

export const TEMPLATE_ASPECT_RATIOS: {
  id: TemplateAspectRatio;
  label: string;
  dims: string;
  useCase: string;
}[] = [
  { id: "1:1", label: "1:1 Square", dims: "1080 × 1080", useCase: "Instagram / LinkedIn Posts" },
  { id: "4:5", label: "4:5 Portrait", dims: "1080 × 1350", useCase: "IG / LinkedIn Carousels" },
  { id: "9:16", label: "9:16 Vertical", dims: "1080 × 1920", useCase: "Reels / TikTok / Shorts" },
  { id: "16:9", label: "16:9 Landscape", dims: "1920 × 1080", useCase: "YouTube / Slides / Web" },
];

export const TEMPLATE_EFFECTS: { id: TemplateEffectId; label: string; desc: string }[] = [
  { id: "slide_up", label: "Editorial Slide", desc: "Smooth staggered vertical reveal" },
  { id: "fade_clean", label: "Clean Fade", desc: "Minimalist crossfade sequence" },
  { id: "kinetic_pop", label: "Kinetic Pop", desc: "Energetic spring scale entrance" },
  { id: "zoom_pan", label: "Cinematic Zoom", desc: "Slow camera push with crisp cards" },
  { id: "wipe_reveal", label: "Mask Wipe", desc: "Sharp broadcast-style horizontal reveal" },
  { id: "typewriter", label: "Focus Step", desc: "High-contrast rhythmic step highlight" },
];

export const TEMPLATE_COLOR_PRESETS: { name: string; palette: TemplatePalette }[] = [
  { name: "Obsidian Indigo", palette: { bg: "#0B1020", surface: "#141B30", accent: "#6366F1", text: "#F8FAFC" } },
  { name: "Emerald Noor", palette: { bg: "#062019", surface: "#0C2E25", accent: "#D4AF37", text: "#F6F4EC" } },
  { name: "Paper Editorial", palette: { bg: "#F6F4EE", surface: "#FFFFFF", accent: "#1D4ED8", text: "#0F172A" } },
  { name: "Crimson News", palette: { bg: "#0F0D11", surface: "#1B1620", accent: "#E11D48", text: "#FFFFFF" } },
  { name: "Slate Cyan", palette: { bg: "#09131C", surface: "#112233", accent: "#06B6D4", text: "#F1F5F9" } },
  { name: "Warm Sand", palette: { bg: "#FAF6EE", surface: "#FFFFFF", accent: "#B45309", text: "#1C1917" } },
];

export const BUILTIN_MOTION_TEMPLATES: MotionTemplateDef[] = [
  // =========================================================================
  // 1. STEM & TECHNICAL TEMPLATES (10)
  // =========================================================================
  {
    id: "formula_card",
    name: "Formula & Equation Card",
    category: "stem",
    featuredStarter: true,
    description: "Highlighted math/physics equation with labeled variable breakdowns underneath.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0B1020", surface: "#141C33", accent: "#6366F1", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Subject Tag", type: "text" },
      { key: "title", label: "Formula Name", type: "text" },
      { key: "formula", label: "Equation (supports ^ and _)", type: "text" },
      { key: "var1_sym", label: "Variable 1 Symbol", type: "text" },
      { key: "var1_desc", label: "Variable 1 Meaning", type: "text" },
      { key: "var2_sym", label: "Variable 2 Symbol", type: "text" },
      { key: "var2_desc", label: "Variable 2 Meaning", type: "text" },
      { key: "var3_sym", label: "Variable 3 Symbol", type: "text" },
      { key: "var3_desc", label: "Variable 3 Meaning", type: "text" },
      { key: "takeaway", label: "Footer Note", type: "text" },
    ],
    defaults: {
      kicker: "PHYSICS · KINEMATICS",
      title: "Uniform Acceleration Formula",
      formula: "v^2 = u^2 + 2as",
      var1_sym: "v",
      var1_desc: "Final velocity (m/s)",
      var2_sym: "u",
      var2_desc: "Initial velocity (m/s)",
      var3_sym: "a · s",
      var3_desc: "Acceleration × displacement",
      takeaway: "Use whenever time (t) is unknown in exam problems.",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="formula-hero anim-item" data-step="1">
          <div class="formula-eq js-math">{{formula}}</div>
        </div>
        <div class="tpl-grid-3 anim-item" data-step="2">
          <div class="tpl-card var-card">
            <div class="var-sym js-math">{{var1_sym}}</div>
            <div class="var-desc">{{var1_desc}}</div>
          </div>
          <div class="tpl-card var-card">
            <div class="var-sym js-math">{{var2_sym}}</div>
            <div class="var-desc">{{var2_desc}}</div>
          </div>
          <div class="tpl-card var-card">
            <div class="var-sym js-math">{{var3_sym}}</div>
            <div class="var-desc">{{var3_desc}}</div>
          </div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="3">{{takeaway}}</div>
      </div>
    `,
    extraCss: `
      .formula-hero { background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 20%, var(--surface)), var(--surface)); border: 2px solid color-mix(in srgb, var(--accent) 55%, transparent); border-radius: 2.2vmin; padding: 4.5vmin 3.5vmin; text-align: center; box-shadow: 0 2vmin 5vmin rgba(0,0,0,0.22); }
      .formula-eq { font-family: 'Georgia', 'Times New Roman', serif; font-size: 6.4vmin; font-weight: 700; letter-spacing: 0.02em; color: var(--text); line-height: 1.2; }
      .var-card { padding: 2.4vmin; display: flex; flex-direction: column; gap: 0.9vmin; }
      .var-sym { font-family: 'Georgia', serif; font-size: 3.8vmin; font-weight: 800; color: var(--accent); }
      .var-desc { font-size: 2.15vmin; color: var(--muted); line-height: 1.35; }
    `,
  },

  {
    id: "step_solver",
    name: "Step-by-Step Problem Solver",
    category: "stem",
    featuredStarter: true,
    description: "Numbered problem breakdown (Step 1 → Step 2 → Step 3 → Final Answer) for reels & carousels.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#0D1321", surface: "#172033", accent: "#10B981", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Topic Tag", type: "text" },
      { key: "problem", label: "Question / Problem", type: "text" },
      { key: "step1", label: "Step 1", type: "text" },
      { key: "step2", label: "Step 2", type: "text" },
      { key: "step3", label: "Step 3", type: "text" },
      { key: "final_answer", label: "Final Answer", type: "text" },
    ],
    defaults: {
      kicker: "ALGEBRA · 60-SECOND SOLVE",
      problem: "Solve for x:  3(x - 4) + 7 = 22",
      step1: "Expand brackets:  3x - 12 + 7 = 22",
      step2: "Combine constants:  3x - 5 = 22",
      step3: "Add 5 to both sides:  3x = 27",
      final_answer: "x = 9",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <div class="solver-problem js-math">{{problem}}</div>
        </div>
        <div class="solver-steps">
          <div class="solver-row anim-item" data-step="1">
            <div class="step-num">01</div>
            <div class="step-text js-math">{{step1}}</div>
          </div>
          <div class="solver-row anim-item" data-step="2">
            <div class="step-num">02</div>
            <div class="step-text js-math">{{step2}}</div>
          </div>
          <div class="solver-row anim-item" data-step="3">
            <div class="step-num">03</div>
            <div class="step-text js-math">{{step3}}</div>
          </div>
        </div>
        <div class="solver-final anim-item" data-step="4">
          <span class="final-lbl">FINAL ANSWER</span>
          <span class="final-val js-math">{{final_answer}}</span>
        </div>
      </div>
    `,
    extraCss: `
      .solver-problem { font-size: 4.1vmin; font-weight: 800; line-height: 1.2; margin-top: 1vmin; padding: 2.6vmin 3vmin; background: var(--surface); border-radius: 1.8vmin; border: 1px solid var(--border); }
      .solver-steps { display: flex; flex-direction: column; gap: 1.8vmin; }
      .solver-row { display: flex; align-items: center; gap: 2.2vmin; background: var(--surface); border: 1px solid var(--border); border-radius: 1.6vmin; padding: 2.1vmin 2.6vmin; }
      .step-num { font-variant-numeric: tabular-nums; font-weight: 800; font-size: 2.4vmin; color: var(--accent); min-width: 5.2vmin; }
      .step-text { font-size: 2.6vmin; font-weight: 600; line-height: 1.35; }
      .solver-final { display: flex; align-items: center; justify-content: space-between; background: var(--accent); color: #fff; padding: 2.4vmin 3.4vmin; border-radius: 1.8vmin; }
      .final-lbl { font-size: 1.9vmin; font-weight: 800; letter-spacing: 0.14em; opacity: 0.9; }
      .final-val { font-size: 4.2vmin; font-weight: 900; }
    `,
  },

  {
    id: "code_snippet",
    name: "Code Snippet Card",
    category: "stem",
    description: "Syntax-highlighted code block (dark/light IDE theme) with language badge and output preview.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0A0F1A", surface: "#111827", accent: "#38BDF8", text: "#F8FAFC" },
    fields: [
      { key: "language", label: "Language Badge", type: "select", options: ["Python", "TypeScript", "JavaScript", "C++", "SQL"] },
      { key: "ide_theme", label: "IDE Theme", type: "select", options: ["dark", "light"] },
      { key: "title", label: "Snippet Title", type: "text" },
      { key: "filename", label: "File Name", type: "text" },
      { key: "code", label: "Code Block", type: "textarea" },
      { key: "output", label: "Console Output", type: "text" },
    ],
    defaults: {
      language: "Python",
      ide_theme: "dark",
      title: "List Comprehension in 1 Line",
      filename: "fast_filter.py",
      code: "nums = [2, 5, 8, 11, 14]\nsquares = [n**2 for n in nums if n % 2 == 0]\nprint(squares)",
      output: "[4, 64, 196]",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item tpl-row-between" data-step="0">
          <div>
            <div class="tpl-kicker">CODE SNIPPET · {{language}}</div>
            <h1 class="tpl-h1">{{title}}</h1>
          </div>
          <div class="lang-tag">{{language}}</div>
        </div>
        <div class="ide-window theme-{{ide_theme}} anim-item" data-step="1">
          <div class="ide-bar">
            <div class="ide-dots"><span></span><span></span><span></span></div>
            <div class="ide-file">{{filename}}</div>
          </div>
          <pre class="ide-code js-code" data-lang="{{language}}">{{code}}</pre>
        </div>
        <div class="ide-output anim-item" data-step="2">
          <div class="out-lbl">OUTPUT</div>
          <div class="out-val">{{output}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .lang-tag { font-size: 2vmin; font-weight: 800; padding: 1vmin 2vmin; border-radius: 1vmin; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); }
      .ide-window { border-radius: 2vmin; overflow: hidden; border: 1px solid var(--border); box-shadow: 0 2vmin 5vmin rgba(0,0,0,0.28); }
      .ide-window.theme-dark { background: #0D1117; color: #E6EDF3; }
      .ide-window.theme-light { background: #FFFFFF; color: #1E293B; }
      .ide-bar { display: flex; align-items: center; justify-content: space-between; padding: 1.5vmin 2.4vmin; border-bottom: 1px solid rgba(148,163,184,0.2); }
      .ide-dots { display: flex; gap: 0.9vmin; }
      .ide-dots span { width: 1.3vmin; height: 1.3vmin; border-radius: 99px; background: #64748B; opacity: 0.55; }
      .ide-dots span:nth-child(1) { background: #EF4444; opacity: 0.9; }
      .ide-dots span:nth-child(2) { background: #F59E0B; opacity: 0.9; }
      .ide-dots span:nth-child(3) { background: #10B981; opacity: 0.9; }
      .ide-file { font-family: ui-monospace, monospace; font-size: 1.9vmin; opacity: 0.72; }
      .ide-code { margin: 0; padding: 3vmin; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 2.35vmin; line-height: 1.62; white-space: pre-wrap; word-break: break-word; }
      .ide-code .kw { color: #C084FC; font-weight: 700; }
      .ide-code .str { color: #34D399; }
      .ide-code .num { color: #F59E0B; }
      .ide-code .cmt { color: #64748B; font-style: italic; }
      .ide-window.theme-light .kw { color: #7C3AED; }
      .ide-window.theme-light .str { color: #059669; }
      .ide-output { background: var(--surface); border: 1px solid var(--border); border-radius: 1.6vmin; padding: 2vmin 2.8vmin; display: flex; align-items: center; gap: 2.4vmin; }
      .out-lbl { font-size: 1.7vmin; font-weight: 800; letter-spacing: 0.14em; color: var(--accent); }
      .out-val { font-family: ui-monospace, monospace; font-size: 2.4vmin; font-weight: 700; }
    `,
  },

  {
    id: "diagram_anatomy",
    name: "Diagram / Labeled Anatomy",
    category: "stem",
    description: "Center schematic or uploaded graphic with 4 callout arrows and crisp definitions.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0B1220", surface: "#141F35", accent: "#06B6D4", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Field / Discipline", type: "text" },
      { key: "title", label: "Diagram Title", type: "text" },
      { key: "image_url", label: "Upload Schematic / Image (optional)", type: "image" },
      { key: "label1_title", label: "Callout 1 Title", type: "text" },
      { key: "label1_desc", label: "Callout 1 Definition", type: "text" },
      { key: "label2_title", label: "Callout 2 Title", type: "text" },
      { key: "label2_desc", label: "Callout 2 Definition", type: "text" },
      { key: "label3_title", label: "Callout 3 Title", type: "text" },
      { key: "label3_desc", label: "Callout 3 Definition", type: "text" },
      { key: "label4_title", label: "Callout 4 Title", type: "text" },
      { key: "label4_desc", label: "Callout 4 Definition", type: "text" },
    ],
    defaults: {
      kicker: "BIOLOGY · CELL STRUCTURE",
      title: "Anatomy of a Mitochondrion",
      image_url: "",
      label1_title: "Outer Membrane",
      label1_desc: "Smooth protective phospholipid barrier",
      label2_title: "Cristae Folds",
      label2_desc: "Expands surface area for ATP synthesis",
      label3_title: "Matrix Core",
      label3_desc: "Site of the citric acid (Krebs) cycle",
      label4_title: "Mitochondrial DNA",
      label4_desc: "Circular genome for organelle proteins",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="anatomy-stage">
          <div class="anatomy-visual anim-item" data-step="1">
            <img class="anatomy-img js-opt-img" src="{{image_url}}" alt="" />
            <svg class="anatomy-fallback js-img-fallback" viewBox="0 0 360 210" fill="none">
              <rect x="26" y="34" width="308" height="142" rx="71" stroke="currentColor" stroke-width="5" opacity="0.85"/>
              <path d="M58 105 C78 65, 98 65, 110 105 C122 145, 145 145, 158 105 C170 65, 194 65, 206 105 C218 145, 240 145, 254 105 C266 72, 286 72, 302 105" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>
              <circle cx="96" cy="52" r="9" fill="var(--accent)"/>
              <circle cx="180" cy="105" r="9" fill="var(--accent)"/>
              <circle cx="244" cy="144" r="9" fill="var(--accent)"/>
              <circle cx="288" cy="70" r="9" fill="var(--accent)"/>
            </svg>
          </div>
          <div class="tpl-grid-2">
            <div class="tpl-card callout-card anim-item" data-step="2"><div class="callout-num">01</div><div><div class="callout-t">{{label1_title}}</div><div class="callout-d">{{label1_desc}}</div></div></div>
            <div class="tpl-card callout-card anim-item" data-step="3"><div class="callout-num">02</div><div><div class="callout-t">{{label2_title}}</div><div class="callout-d">{{label2_desc}}</div></div></div>
            <div class="tpl-card callout-card anim-item" data-step="4"><div class="callout-num">03</div><div><div class="callout-t">{{label3_title}}</div><div class="callout-d">{{label3_desc}}</div></div></div>
            <div class="tpl-card callout-card anim-item" data-step="5"><div class="callout-num">04</div><div><div class="callout-t">{{label4_title}}</div><div class="callout-d">{{label4_desc}}</div></div></div>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .anatomy-stage { display: flex; flex-direction: column; gap: 2.2vmin; flex: 1; justify-content: center; }
      .anatomy-visual { background: var(--surface); border: 1px solid var(--border); border-radius: 2vmin; height: 28vmin; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 2vmin; }
      .anatomy-img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 1.2vmin; }
      .anatomy-fallback { width: 80%; height: 86%; color: var(--text); }
      .callout-card { padding: 2vmin 2.2vmin; display: flex; align-items: flex-start; gap: 1.6vmin; }
      .callout-num { font-size: 2vmin; font-weight: 900; color: var(--accent); font-variant-numeric: tabular-nums; }
      .callout-t { font-size: 2.3vmin; font-weight: 800; line-height: 1.2; }
      .callout-d { font-size: 1.9vmin; color: var(--muted); margin-top: 0.5vmin; line-height: 1.35; }
    `,
  },

  {
    id: "comparison_table",
    name: "Comparison / Spec Table",
    category: "stem",
    description: "Side-by-side structured comparison (e.g. Mitosis vs Meiosis, AC vs DC, Python vs JS).",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0D111C", surface: "#161E31", accent: "#818CF8", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Category Tag", type: "text" },
      { key: "title", label: "Comparison Title", type: "text" },
      { key: "left_header", label: "Column A Header", type: "text" },
      { key: "right_header", label: "Column B Header", type: "text" },
      { key: "row1_label", label: "Row 1 Metric", type: "text" },
      { key: "row1_left", label: "Row 1 Col A", type: "text" },
      { key: "row1_right", label: "Row 1 Col B", type: "text" },
      { key: "row2_label", label: "Row 2 Metric", type: "text" },
      { key: "row2_left", label: "Row 2 Col A", type: "text" },
      { key: "row2_right", label: "Row 2 Col B", type: "text" },
      { key: "row3_label", label: "Row 3 Metric", type: "text" },
      { key: "row3_left", label: "Row 3 Col A", type: "text" },
      { key: "row3_right", label: "Row 3 Col B", type: "text" },
    ],
    defaults: {
      kicker: "ELECTRICAL ENGINEERING",
      title: "AC vs DC Current",
      left_header: "AC (Alternating)",
      right_header: "DC (Direct)",
      row1_label: "Direction",
      row1_left: "Reverses periodically",
      row1_right: "Flows one way",
      row2_label: "Transmission",
      row2_left: "Long-distance grids",
      row2_right: "Short-range / batteries",
      row3_label: "Frequency",
      row3_left: "50 Hz or 60 Hz",
      row3_right: "0 Hz (constant)",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="cmp-table">
          <div class="cmp-head anim-item" data-step="1">
            <div>METRIC</div>
            <div class="col-a">{{left_header}}</div>
            <div class="col-b">{{right_header}}</div>
          </div>
          <div class="cmp-row anim-item" data-step="2">
            <div class="cmp-key">{{row1_label}}</div>
            <div>{{row1_left}}</div>
            <div>{{row1_right}}</div>
          </div>
          <div class="cmp-row anim-item" data-step="3">
            <div class="cmp-key">{{row2_label}}</div>
            <div>{{row2_left}}</div>
            <div>{{row2_right}}</div>
          </div>
          <div class="cmp-row anim-item" data-step="4">
            <div class="cmp-key">{{row3_label}}</div>
            <div>{{row3_left}}</div>
            <div>{{row3_right}}</div>
          </div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="5">Side-by-side reference card · Save for revision</div>
      </div>
    `,
    extraCss: `
      .cmp-table { display: flex; flex-direction: column; gap: 1.4vmin; }
      .cmp-head, .cmp-row { display: grid; grid-template-columns: 0.9fr 1.1fr 1.1fr; gap: 1.6vmin; align-items: center; padding: 2.1vmin 2.4vmin; border-radius: 1.5vmin; }
      .cmp-head { background: color-mix(in srgb, var(--accent) 18%, var(--surface)); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); font-size: 2vmin; font-weight: 800; letter-spacing: 0.04em; }
      .cmp-head .col-a { color: var(--accent); }
      .cmp-row { background: var(--surface); border: 1px solid var(--border); font-size: 2.15vmin; line-height: 1.35; }
      .cmp-key { font-weight: 800; color: var(--muted); font-size: 1.95vmin; }
    `,
  },

  {
    id: "data_graph",
    name: "Data & Graph Card",
    category: "stem",
    description: "Animated inline SVG bar, line, or pie chart generated from values paired with a key takeaway.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#09131D", surface: "#122132", accent: "#22D3EE", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Report Tag", type: "text" },
      { key: "title", label: "Chart Headline", type: "text" },
      { key: "chart_type", label: "Chart Type", type: "select", options: ["bar", "line", "pie"] },
      { key: "chart_data", label: "Data Points (Label:Value, ...)", type: "text" },
      { key: "unit", label: "Value Unit / Suffix", type: "text" },
      { key: "takeaway", label: "1-Sentence Key Takeaway", type: "textarea" },
    ],
    defaults: {
      kicker: "DATA INSIGHT · 2026",
      title: "Solar Efficiency Gains by Decade",
      chart_type: "bar",
      chart_data: "1990:15, 2000:22, 2010:31, 2020:42, 2026:49",
      unit: "%",
      takeaway: "Multi-junction solar cells nearly tripled lab efficiency over three decades.",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="chart-box anim-item" data-step="1">
          <div class="js-chart" data-type="{{chart_type}}" data-values="{{chart_data}}" data-unit="{{unit}}"></div>
        </div>
        <div class="tpl-card chart-takeaway anim-item" data-step="2">
          <span class="tk-dot"></span>
          <span>{{takeaway}}</span>
        </div>
      </div>
    `,
    extraCss: `
      .chart-box { background: var(--surface); border: 1px solid var(--border); border-radius: 2vmin; padding: 3vmin; flex: 1; display: flex; align-items: center; justify-content: center; min-height: 36vmin; }
      .js-chart { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
      .js-chart svg { width: 100%; height: auto; max-height: 44vmin; }
      .chart-takeaway { padding: 2.2vmin 2.8vmin; font-size: 2.35vmin; font-weight: 600; line-height: 1.4; display: flex; align-items: center; gap: 1.8vmin; }
      .tk-dot { width: 1.3vmin; height: 1.3vmin; border-radius: 99px; background: var(--accent); flex-shrink: 0; }
    `,
  },

  {
    id: "unit_cheatsheet",
    name: "Unit Conversion / Cheat Sheet",
    category: "stem",
    description: "Dense structured grid for physical constants, unit conversions, or periodic table snippets.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0E131F", surface: "#171F32", accent: "#F59E0B", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Header Tag", type: "text" },
      { key: "title", label: "Cheat Sheet Title", type: "text" },
      { key: "c1_k", label: "Item 1 Label", type: "text" },
      { key: "c1_v", label: "Item 1 Value", type: "text" },
      { key: "c2_k", label: "Item 2 Label", type: "text" },
      { key: "c2_v", label: "Item 2 Value", type: "text" },
      { key: "c3_k", label: "Item 3 Label", type: "text" },
      { key: "c3_v", label: "Item 3 Value", type: "text" },
      { key: "c4_k", label: "Item 4 Label", type: "text" },
      { key: "c4_v", label: "Item 4 Value", type: "text" },
      { key: "c5_k", label: "Item 5 Label", type: "text" },
      { key: "c5_v", label: "Item 5 Value", type: "text" },
      { key: "c6_k", label: "Item 6 Label", type: "text" },
      { key: "c6_v", label: "Item 6 Value", type: "text" },
    ],
    defaults: {
      kicker: "PHYSICS CONSTANTS · CHEAT SHEET",
      title: "6 Must-Know Exam Constants",
      c1_k: "Speed of Light (c)",
      c1_v: "3.00 × 10^8 m/s",
      c2_k: "Gravity (g)",
      c2_v: "9.81 m/s^2",
      c3_k: "Planck Constant (h)",
      c3_v: "6.63 × 10^-34 J·s",
      c4_k: "Avogadro (N_A)",
      c4_v: "6.02 × 10^23 /mol",
      c5_k: "Gas Constant (R)",
      c5_v: "8.314 J/(mol·K)",
      c6_k: "Electron Charge (e)",
      c6_v: "1.60 × 10^-19 C",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="cheat-grid">
          <div class="tpl-card cheat-cell anim-item" data-step="1"><div class="cheat-k">{{c1_k}}</div><div class="cheat-v js-math">{{c1_v}}</div></div>
          <div class="tpl-card cheat-cell anim-item" data-step="2"><div class="cheat-k">{{c2_k}}</div><div class="cheat-v js-math">{{c2_v}}</div></div>
          <div class="tpl-card cheat-cell anim-item" data-step="3"><div class="cheat-k">{{c3_k}}</div><div class="cheat-v js-math">{{c3_v}}</div></div>
          <div class="tpl-card cheat-cell anim-item" data-step="4"><div class="cheat-k">{{c4_k}}</div><div class="cheat-v js-math">{{c4_v}}</div></div>
          <div class="tpl-card cheat-cell anim-item" data-step="5"><div class="cheat-k">{{c5_k}}</div><div class="cheat-v js-math">{{c5_v}}</div></div>
          <div class="tpl-card cheat-cell anim-item" data-step="6"><div class="cheat-k">{{c6_k}}</div><div class="cheat-v js-math">{{c6_v}}</div></div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="7">Screenshot or bookmark for quick revision</div>
      </div>
    `,
    extraCss: `
      .cheat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.8vmin; }
      .aspect-16x9 .cheat-grid { grid-template-columns: repeat(3, 1fr); }
      .cheat-cell { padding: 2.3vmin 2.4vmin; display: flex; flex-direction: column; gap: 0.8vmin; }
      .cheat-k { font-size: 1.9vmin; color: var(--muted); font-weight: 600; }
      .cheat-v { font-size: 2.65vmin; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
    `,
  },

  {
    id: "quiz_mcq",
    name: "Quiz / MCQ Challenge",
    category: "stem",
    description: "Question box with options A/B/C/D plus timed animated Answer Reveal frame.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#0C1022", surface: "#171D38", accent: "#A855F7", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Quiz Tag", type: "text" },
      { key: "question", label: "Question", type: "textarea" },
      { key: "opt_a", label: "Option A", type: "text" },
      { key: "opt_b", label: "Option B", type: "text" },
      { key: "opt_c", label: "Option C", type: "text" },
      { key: "opt_d", label: "Option D", type: "text" },
      { key: "correct_option", label: "Correct Option", type: "select", options: ["A", "B", "C", "D"] },
      { key: "explanation", label: "Answer Reveal Explanation", type: "text" },
    ],
    defaults: {
      kicker: "QUICK QUIZ · 5 SECONDS",
      question: "Which planet in our solar system has the highest surface temperature?",
      opt_a: "Mercury",
      opt_b: "Venus",
      opt_c: "Mars",
      opt_d: "Jupiter",
      correct_option: "B",
      explanation: "Venus traps heat with a dense CO2 greenhouse atmosphere (~465 °C).",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between js-quiz" data-correct="{{correct_option}}">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="quiz-q">{{question}}</h1>
        </div>
        <div class="quiz-timer"><div class="quiz-timer-fill"></div></div>
        <div class="quiz-opts">
          <div class="quiz-opt anim-item" data-step="1" data-opt="A"><span class="opt-key">A</span><span>{{opt_a}}</span></div>
          <div class="quiz-opt anim-item" data-step="2" data-opt="B"><span class="opt-key">B</span><span>{{opt_b}}</span></div>
          <div class="quiz-opt anim-item" data-step="3" data-opt="C"><span class="opt-key">C</span><span>{{opt_c}}</span></div>
          <div class="quiz-opt anim-item" data-step="4" data-opt="D"><span class="opt-key">D</span><span>{{opt_d}}</span></div>
        </div>
        <div class="quiz-reveal">
          <span class="rev-tag">ANSWER: {{correct_option}}</span>
          <span class="rev-exp">{{explanation}}</span>
        </div>
      </div>
    `,
    extraCss: `
      .quiz-q { font-size: 3.8vmin; font-weight: 800; line-height: 1.24; margin: 1.2vmin 0 0; }
      .quiz-timer { height: 0.9vmin; border-radius: 99px; background: rgba(255,255,255,0.12); overflow: hidden; }
      .quiz-timer-fill { height: 100%; width: 100%; background: var(--accent); transform-origin: left; animation: quizDrain calc(var(--dur, 10s) * 0.56) linear forwards; }
      @keyframes quizDrain { from { transform: scaleX(1); } to { transform: scaleX(0); } }
      .quiz-opts { display: grid; grid-template-columns: 1fr; gap: 1.5vmin; }
      .aspect-16x9 .quiz-opts { grid-template-columns: repeat(2, 1fr); }
      .quiz-opt { display: flex; align-items: center; gap: 2vmin; background: var(--surface); border: 2px solid var(--border); border-radius: 1.6vmin; padding: 2vmin 2.4vmin; font-size: 2.5vmin; font-weight: 700; transition: all 0.45s ease; }
      .opt-key { width: 4.2vmin; height: 4.2vmin; border-radius: 1vmin; background: rgba(255,255,255,0.08); display: flex; align-items: center; justify-content: center; font-weight: 900; color: var(--accent); flex-shrink: 0; }
      .quiz-opt.is-correct { background: rgba(16,185,129,0.2); border-color: #10B981; transform: scale(1.02); }
      .quiz-opt.is-correct .opt-key { background: #10B981; color: #fff; }
      .quiz-opt.is-dim { opacity: 0.42; }
      .quiz-reveal { opacity: 0; transform: translateY(1.6vmin); transition: all 0.45s ease; background: rgba(16,185,129,0.14); border: 1px solid rgba(16,185,129,0.5); border-radius: 1.6vmin; padding: 2vmin 2.6vmin; display: flex; flex-direction: column; gap: 0.6vmin; }
      .quiz-reveal.shown { opacity: 1; transform: translateY(0); }
      .rev-tag { font-size: 1.85vmin; font-weight: 900; color: #34D399; letter-spacing: 0.1em; }
      .rev-exp { font-size: 2.15vmin; line-height: 1.38; }
    `,
  },

  {
    id: "scientific_timeline",
    name: "Scientific Timeline / Process Flow",
    category: "stem",
    description: "Linear process flow (water cycle, algorithms, chemical reactions) with 4 animated stages.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#08141E", surface: "#102333", accent: "#0EA5E9", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Process Category", type: "text" },
      { key: "title", label: "Process Title", type: "text" },
      { key: "s1_title", label: "Stage 1 Title", type: "text" },
      { key: "s1_desc", label: "Stage 1 Detail", type: "text" },
      { key: "s2_title", label: "Stage 2 Title", type: "text" },
      { key: "s2_desc", label: "Stage 2 Detail", type: "text" },
      { key: "s3_title", label: "Stage 3 Title", type: "text" },
      { key: "s3_desc", label: "Stage 3 Detail", type: "text" },
      { key: "s4_title", label: "Stage 4 Title", type: "text" },
      { key: "s4_desc", label: "Stage 4 Detail", type: "text" },
    ],
    defaults: {
      kicker: "EARTH SCIENCE · PROCESS FLOW",
      title: "The Water Cycle in 4 Stages",
      s1_title: "Evaporation",
      s1_desc: "Solar heat converts surface water into vapor",
      s2_title: "Condensation",
      s2_desc: "Cooling vapor forms cloud droplets aloft",
      s3_title: "Precipitation",
      s3_desc: "Heavy droplets fall as rain or snow",
      s4_title: "Collection",
      s4_desc: "Runoff replenishes rivers, lakes, and oceans",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="flow-track">
          <div class="flow-node anim-item" data-step="1"><div class="flow-dot">1</div><div class="flow-body"><div class="flow-t">{{s1_title}}</div><div class="flow-d">{{s1_desc}}</div></div></div>
          <div class="flow-node anim-item" data-step="2"><div class="flow-dot">2</div><div class="flow-body"><div class="flow-t">{{s2_title}}</div><div class="flow-d">{{s2_desc}}</div></div></div>
          <div class="flow-node anim-item" data-step="3"><div class="flow-dot">3</div><div class="flow-body"><div class="flow-t">{{s3_title}}</div><div class="flow-d">{{s3_desc}}</div></div></div>
          <div class="flow-node anim-item" data-step="4"><div class="flow-dot">4</div><div class="flow-body"><div class="flow-t">{{s4_title}}</div><div class="flow-d">{{s4_desc}}</div></div></div>
        </div>
      </div>
    `,
    extraCss: `
      .flow-track { display: flex; flex-direction: column; gap: 1.8vmin; position: relative; flex: 1; justify-content: center; }
      .aspect-16x9 .flow-track { flex-direction: row; align-items: stretch; }
      .flow-node { display: flex; align-items: center; gap: 2.2vmin; background: var(--surface); border: 1px solid var(--border); border-radius: 1.8vmin; padding: 2.2vmin 2.5vmin; flex: 1; }
      .aspect-16x9 .flow-node { flex-direction: column; align-items: flex-start; justify-content: space-between; }
      .flow-dot { width: 4.8vmin; height: 4.8vmin; border-radius: 99px; background: var(--accent); color: #fff; font-weight: 900; font-size: 2.4vmin; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .flow-t { font-size: 2.55vmin; font-weight: 800; }
      .flow-d { font-size: 2vmin; color: var(--muted); margin-top: 0.4vmin; line-height: 1.35; }
    `,
  },

  {
    id: "definition_glossary",
    name: "Definition / Glossary Card",
    category: "stem",
    description: "Term, pronunciation or symbol, concise definition, and one real-world example.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#F7F5EF", surface: "#FFFFFF", accent: "#2563EB", text: "#0F172A" },
    fields: [
      { key: "kicker", label: "Subject Tag", type: "text" },
      { key: "term", label: "Term", type: "text" },
      { key: "pronunciation", label: "Pronunciation / Symbol", type: "text" },
      { key: "definition", label: "Concise Definition", type: "textarea" },
      { key: "example", label: "Real-World Example", type: "textarea" },
    ],
    defaults: {
      kicker: "GLOSSARY · THERMODYNAMICS",
      term: "Entropy",
      pronunciation: "/ˈen.trə.pi/ · Symbol: S (J/K)",
      definition: "A measure of microscopic disorder or the number of ways energy can be distributed within a physical system.",
      example: "Ice melting into liquid water increases entropy because water molecules move more freely.",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
        </div>
        <div class="gloss-main">
          <div class="anim-item" data-step="1">
            <h1 class="gloss-term">{{term}}</h1>
            <div class="gloss-pron">{{pronunciation}}</div>
          </div>
          <div class="gloss-rule anim-item" data-step="2"></div>
          <p class="gloss-def anim-item" data-step="2">{{definition}}</p>
        </div>
        <div class="tpl-card gloss-ex anim-item" data-step="3">
          <div class="ex-lbl">REAL-WORLD EXAMPLE</div>
          <div class="ex-body">{{example}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .gloss-main { display: flex; flex-direction: column; gap: 2.2vmin; }
      .gloss-term { font-family: 'Georgia', serif; font-size: 7.4vmin; font-weight: 800; line-height: 1.05; margin: 0; letter-spacing: -0.02em; }
      .gloss-pron { font-size: 2.4vmin; color: var(--accent); font-weight: 700; margin-top: 1vmin; }
      .gloss-rule { width: 10vmin; height: 0.6vmin; border-radius: 99px; background: var(--accent); }
      .gloss-def { font-size: 3vmin; line-height: 1.45; margin: 0; font-weight: 500; }
      .gloss-ex { padding: 2.5vmin 3vmin; }
      .ex-lbl { font-size: 1.75vmin; font-weight: 800; letter-spacing: 0.14em; color: var(--accent); margin-bottom: 0.8vmin; }
      .ex-body { font-size: 2.35vmin; line-height: 1.42; color: var(--muted); }
    `,
  },

  // =========================================================================
  // 2. EXAM PREP & STUDY TEMPLATES (5)
  // =========================================================================
  {
    id: "exam_tip",
    name: "Exam Tip / Hack",
    category: "study",
    featuredStarter: true,
    description: "High-contrast headline, 4 concise study tips, and a Save This footer.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0B1120", surface: "#151F35", accent: "#F59E0B", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Badge / Subject", type: "text" },
      { key: "headline", label: "High-Contrast Headline", type: "text" },
      { key: "tip1", label: "Tip 1", type: "text" },
      { key: "tip2", label: "Tip 2", type: "text" },
      { key: "tip3", label: "Tip 3", type: "text" },
      { key: "tip4", label: "Tip 4", type: "text" },
      { key: "footer_cta", label: "Footer Prompt", type: "text" },
    ],
    defaults: {
      kicker: "EXAM HACK · HIGH SCORE STRATEGY",
      headline: "4 Ways to Gain +15% on Timed Papers",
      tip1: "Scan all questions for 90 seconds and answer high-confidence items first.",
      tip2: "Underline command words like 'explain', 'derive', and 'compare'.",
      tip3: "Write the formula before substituting numbers to lock in method marks.",
      tip4: "Reserve the final 5 minutes strictly to check units and signs.",
      footer_cta: "Save this post before your next mock exam",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{headline}}</h1>
        </div>
        <div class="tip-list">
          <div class="tpl-card tip-row anim-item" data-step="1"><span class="tip-idx">01</span><span>{{tip1}}</span></div>
          <div class="tpl-card tip-row anim-item" data-step="2"><span class="tip-idx">02</span><span>{{tip2}}</span></div>
          <div class="tpl-card tip-row anim-item" data-step="3"><span class="tip-idx">03</span><span>{{tip3}}</span></div>
          <div class="tpl-card tip-row anim-item" data-step="4"><span class="tip-idx">04</span><span>{{tip4}}</span></div>
        </div>
        <div class="tip-footer anim-item" data-step="5">{{footer_cta}}</div>
      </div>
    `,
    extraCss: `
      .tip-list { display: flex; flex-direction: column; gap: 1.6vmin; }
      .tip-row { display: flex; align-items: flex-start; gap: 2vmin; padding: 2.1vmin 2.5vmin; font-size: 2.35vmin; font-weight: 600; line-height: 1.38; }
      .tip-idx { color: var(--accent); font-weight: 900; font-variant-numeric: tabular-nums; font-size: 2.4vmin; }
      .tip-footer { background: var(--accent); color: #0B1120; font-weight: 900; font-size: 2.25vmin; text-align: center; padding: 2vmin 2.8vmin; border-radius: 1.5vmin; }
    `,
  },

  {
    id: "mistake_vs_correct",
    name: "Common Mistake vs. Correct Way",
    category: "study",
    description: "Red (✕) vs. Green (✓) split card to eliminate frequent exam errors.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0D111A", surface: "#161C2B", accent: "#10B981", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Subject Tag", type: "text" },
      { key: "title", label: "Topic Headline", type: "text" },
      { key: "wrong_label", label: "Wrong Header", type: "text" },
      { key: "wrong_text", label: "Common Mistake", type: "textarea" },
      { key: "right_label", label: "Correct Header", type: "text" },
      { key: "right_text", label: "Correct Method", type: "textarea" },
      { key: "why_note", label: "Why It Matters", type: "text" },
    ],
    defaults: {
      kicker: "MATH PITFALL · AVOID THIS",
      title: "Expanding a Squared Binomial",
      wrong_label: "COMMON MISTAKE",
      wrong_text: "(a + b)^2 = a^2 + b^2",
      right_label: "CORRECT WAY",
      right_text: "(a + b)^2 = a^2 + 2ab + b^2",
      why_note: "Always include the middle cross-term 2ab when squaring a sum.",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="split-2">
          <div class="box-wrong anim-item" data-step="1">
            <div class="mark-hdr wrong-hdr"><span class="mark-ic">✕</span> {{wrong_label}}</div>
            <div class="mark-body js-math">{{wrong_text}}</div>
          </div>
          <div class="box-right anim-item" data-step="2">
            <div class="mark-hdr right-hdr"><span class="mark-ic">✓</span> {{right_label}}</div>
            <div class="mark-body js-math">{{right_text}}</div>
          </div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="3">{{why_note}}</div>
      </div>
    `,
    extraCss: `
      .split-2 { display: grid; grid-template-columns: 1fr; gap: 2.2vmin; flex: 1; align-content: center; }
      .aspect-16x9 .split-2 { grid-template-columns: 1fr 1fr; }
      .box-wrong { background: rgba(239,68,68,0.12); border: 2px solid rgba(239,68,68,0.55); border-radius: 2vmin; padding: 3vmin; display: flex; flex-direction: column; gap: 1.8vmin; justify-content: center; }
      .box-right { background: rgba(16,185,129,0.12); border: 2px solid rgba(16,185,129,0.6); border-radius: 2vmin; padding: 3vmin; display: flex; flex-direction: column; gap: 1.8vmin; justify-content: center; }
      .mark-hdr { font-size: 2vmin; font-weight: 900; letter-spacing: 0.1em; display: flex; align-items: center; gap: 1.2vmin; }
      .wrong-hdr { color: #F87171; }
      .right-hdr { color: #34D399; }
      .mark-ic { width: 3.4vmin; height: 3.4vmin; border-radius: 99px; display: inline-flex; align-items: center; justify-content: center; font-size: 2.1vmin; color: #fff; }
      .wrong-hdr .mark-ic { background: #EF4444; }
      .right-hdr .mark-ic { background: #10B981; }
      .mark-body { font-size: 3.6vmin; font-weight: 800; line-height: 1.3; }
    `,
  },

  {
    id: "countdown_reminder",
    name: "Countdown / Deadline Reminder",
    category: "study",
    description: "Big bold countdown number (e.g. 14 Days Left), exam name, and key milestone checklist.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0D0F18", surface: "#171B2A", accent: "#F97316", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Alert Tag", type: "text" },
      { key: "count_number", label: "Big Number", type: "text" },
      { key: "count_unit", label: "Unit Label", type: "text" },
      { key: "exam_name", label: "Exam / Deadline Name", type: "text" },
      { key: "m1", label: "Milestone 1", type: "text" },
      { key: "m2", label: "Milestone 2", type: "text" },
      { key: "m3", label: "Milestone 3", type: "text" },
    ],
    defaults: {
      kicker: "EXAM COUNTDOWN",
      count_number: "14",
      count_unit: "DAYS LEFT",
      exam_name: "Final Board Physics & Math Exams",
      m1: "Complete 2 full past papers under timed conditions",
      m2: "Review formula sheet and weak-topic error log",
      m3: "Finalize revision summaries 3 days before exam day",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
        </div>
        <div class="cd-hero anim-item" data-step="1">
          <div class="cd-num">{{count_number}}</div>
          <div class="cd-unit">{{count_unit}}</div>
          <div class="cd-exam">{{exam_name}}</div>
        </div>
        <div class="cd-list">
          <div class="tpl-card cd-item anim-item" data-step="2"><span class="cd-check">✓</span><span>{{m1}}</span></div>
          <div class="tpl-card cd-item anim-item" data-step="3"><span class="cd-check">✓</span><span>{{m2}}</span></div>
          <div class="tpl-card cd-item anim-item" data-step="4"><span class="cd-check">✓</span><span>{{m3}}</span></div>
        </div>
      </div>
    `,
    extraCss: `
      .cd-hero { text-align: center; padding: 3.2vmin 2.4vmin; background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 22%, var(--surface)), var(--surface)); border: 2px solid color-mix(in srgb, var(--accent) 55%, transparent); border-radius: 2.2vmin; }
      .cd-num { font-size: 13vmin; font-weight: 900; line-height: 0.95; color: var(--accent); font-variant-numeric: tabular-nums; }
      .cd-unit { font-size: 2.7vmin; font-weight: 900; letter-spacing: 0.22em; margin-top: 1vmin; }
      .cd-exam { font-size: 2.6vmin; font-weight: 600; color: var(--muted); margin-top: 1.2vmin; }
      .cd-list { display: flex; flex-direction: column; gap: 1.4vmin; }
      .cd-item { display: flex; align-items: center; gap: 1.8vmin; padding: 1.9vmin 2.4vmin; font-size: 2.2vmin; font-weight: 600; }
      .cd-check { color: var(--accent); font-weight: 900; font-size: 2.4vmin; }
    `,
  },

  {
    id: "mnemonic_trick",
    name: "Mnemonic / Memory Trick",
    category: "study",
    description: "Acronym breakdown with each initial letter highlighted vertically for instant recall.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#0E101E", surface: "#171B31", accent: "#EC4899", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Topic Tag", type: "text" },
      { key: "title", label: "Memory Trick Title", type: "text" },
      { key: "l1", label: "Letter 1", type: "text" },
      { key: "t1", label: "Meaning 1", type: "text" },
      { key: "l2", label: "Letter 2", type: "text" },
      { key: "t2", label: "Meaning 2", type: "text" },
      { key: "l3", label: "Letter 3", type: "text" },
      { key: "t3", label: "Meaning 3", type: "text" },
      { key: "l4", label: "Letter 4", type: "text" },
      { key: "t4", label: "Meaning 4", type: "text" },
      { key: "l5", label: "Letter 5", type: "text" },
      { key: "t5", label: "Meaning 5", type: "text" },
    ],
    defaults: {
      kicker: "MEMORY TRICK · CHEMISTRY",
      title: "Remember Oxidation vs. Reduction",
      l1: "O",
      t1: "Oxidation",
      l2: "I",
      t2: "Is",
      l3: "L",
      t3: "Loss of electrons (anode)",
      l4: "R",
      t4: "Reduction Is",
      l5: "G",
      t5: "Gain of electrons (cathode)",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="mnem-stack">
          <div class="mnem-row anim-item" data-step="1"><div class="mnem-letter">{{l1}}</div><div class="mnem-text">{{t1}}</div></div>
          <div class="mnem-row anim-item" data-step="2"><div class="mnem-letter">{{l2}}</div><div class="mnem-text">{{t2}}</div></div>
          <div class="mnem-row anim-item" data-step="3"><div class="mnem-letter">{{l3}}</div><div class="mnem-text">{{t3}}</div></div>
          <div class="mnem-row anim-item" data-step="4"><div class="mnem-letter">{{l4}}</div><div class="mnem-text">{{t4}}</div></div>
          <div class="mnem-row anim-item" data-step="5"><div class="mnem-letter">{{l5}}</div><div class="mnem-text">{{t5}}</div></div>
        </div>
      </div>
    `,
    extraCss: `
      .mnem-stack { display: flex; flex-direction: column; gap: 1.4vmin; flex: 1; justify-content: center; }
      .mnem-row { display: flex; align-items: center; gap: 2.2vmin; background: var(--surface); border: 1px solid var(--border); border-radius: 1.5vmin; padding: 1.5vmin 2.2vmin; }
      .mnem-letter { width: 5.8vmin; height: 5.8vmin; border-radius: 1.2vmin; background: var(--accent); color: #fff; font-size: 3.4vmin; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .mnem-text { font-size: 2.55vmin; font-weight: 700; line-height: 1.3; }
    `,
  },

  {
    id: "syllabus_checklist",
    name: "Syllabus Checklist",
    category: "study",
    description: "Boxed list of syllabus topics with animated checkmarks and completion progress bar.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#F5F7FA", surface: "#FFFFFF", accent: "#059669", text: "#0F172A" },
    fields: [
      { key: "kicker", label: "Course / Term", type: "text" },
      { key: "title", label: "Syllabus Title", type: "text" },
      { key: "progress_pct", label: "Progress % (0-100)", type: "number" },
      { key: "item1", label: "Topic 1", type: "text" },
      { key: "item2", label: "Topic 2", type: "text" },
      { key: "item3", label: "Topic 3", type: "text" },
      { key: "item4", label: "Topic 4", type: "text" },
      { key: "item5", label: "Topic 5", type: "text" },
    ],
    defaults: {
      kicker: "WEEK 4 REVISION TRACKER",
      title: "Calculus I Syllabus Checklist",
      progress_pct: "80",
      item1: "Limits, Continuity & L'Hopital's Rule",
      item2: "Chain, Product & Quotient Differentiation",
      item3: "Optimization & Related Rates Problems",
      item4: "Definite & Indefinite Integration Techniques",
      item5: "Area Between Curves & Solids of Revolution",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-row-between">
            <div class="tpl-kicker">{{kicker}}</div>
            <div class="syl-pct">{{progress_pct}}% COMPLETE</div>
          </div>
          <h1 class="tpl-h1">{{title}}</h1>
          <div class="syl-bar"><div class="syl-fill" style="width: {{progress_pct}}%"></div></div>
        </div>
        <div class="syl-list">
          <div class="tpl-card syl-row anim-item" data-step="1"><span class="syl-box done">✓</span><span>{{item1}}</span></div>
          <div class="tpl-card syl-row anim-item" data-step="2"><span class="syl-box done">✓</span><span>{{item2}}</span></div>
          <div class="tpl-card syl-row anim-item" data-step="3"><span class="syl-box done">✓</span><span>{{item3}}</span></div>
          <div class="tpl-card syl-row anim-item" data-step="4"><span class="syl-box done">✓</span><span>{{item4}}</span></div>
          <div class="tpl-card syl-row anim-item" data-step="5"><span class="syl-box"></span><span>{{item5}}</span></div>
        </div>
      </div>
    `,
    extraCss: `
      .syl-pct { font-size: 2vmin; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
      .syl-bar { height: 1.1vmin; background: rgba(15,23,42,0.1); border-radius: 99px; margin-top: 1.8vmin; overflow: hidden; }
      .syl-fill { height: 100%; background: var(--accent); border-radius: 99px; }
      .syl-list { display: flex; flex-direction: column; gap: 1.4vmin; }
      .syl-row { display: flex; align-items: center; gap: 2vmin; padding: 1.9vmin 2.4vmin; font-size: 2.3vmin; font-weight: 600; }
      .syl-box { width: 3.6vmin; height: 3.6vmin; border-radius: 0.9vmin; border: 2px solid var(--accent); display: flex; align-items: center; justify-content: center; font-weight: 900; flex-shrink: 0; }
      .syl-box.done { background: var(--accent); color: #fff; }
    `,
  },

  // =========================================================================
  // 3. ISLAMIC, ARABIC & CULTURAL TEMPLATES — RTL-SUPPORTED (5)
  // =========================================================================
  {
    id: "quran_ayah",
    name: "Quranic Verse / Ayah Card",
    category: "islamic",
    featuredStarter: true,
    isRtl: true,
    description: "Arabic Ayah in Amiri/Uthmani serif typography, translation, and Surah:Ayah reference badge.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#061F18", surface: "#0C2D24", accent: "#D4AF37", text: "#F8F4E8" },
    fields: [
      { key: "bismillah", label: "Top Opening (Arabic)", type: "text", rtl: true },
      { key: "arabic_verse", label: "Quranic Verse (Arabic)", type: "textarea", rtl: true },
      { key: "translation", label: "Translation (English / Urdu)", type: "textarea" },
      { key: "reference", label: "Surah & Ayah Reference", type: "text" },
    ],
    defaults: {
      bismillah: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
      arabic_verse: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا",
      translation: "For indeed, with hardship comes ease. Indeed, with hardship comes ease.",
      reference: "Surah Ash-Sharh · 94:5–6",
    },
    htmlBody: `
      <div class="tpl-shell isl-frame tpl-col tpl-justify-between">
        <div class="isl-top anim-item" data-step="0">
          <div class="isl-bismillah" dir="rtl">{{bismillah}}</div>
          <div class="isl-ornament"></div>
        </div>
        <div class="isl-center">
          <div class="isl-arabic anim-item" data-step="1" dir="rtl">{{arabic_verse}}</div>
          <div class="isl-trans anim-item" data-step="2">“{{translation}}”</div>
        </div>
        <div class="isl-ref-wrap anim-item" data-step="3">
          <div class="isl-ref">{{reference}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .isl-frame { border: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); border-radius: 2.6vmin; background: radial-gradient(circle at 50% 25%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 65%); }
      .isl-top { text-align: center; }
      .isl-bismillah { font-family: 'Amiri', 'Noto Naskh Arabic', 'Traditional Arabic', serif; font-size: 3.3vmin; color: var(--accent); line-height: 1.7; }
      .isl-ornament { width: 16vmin; height: 2px; background: linear-gradient(90deg, transparent, var(--accent), transparent); margin: 1.2vmin auto 0; }
      .isl-center { text-align: center; display: flex; flex-direction: column; gap: 3vmin; padding: 0 2vmin; }
      .isl-arabic { font-family: 'Amiri', 'Noto Naskh Arabic', 'Traditional Arabic', serif; font-size: 5.4vmin; line-height: 1.85; font-weight: 700; color: var(--text); }
      .isl-trans { font-size: 2.65vmin; line-height: 1.5; color: var(--muted); font-style: italic; max-width: 90%; margin: 0 auto; }
      .isl-ref-wrap { text-align: center; }
      .isl-ref { display: inline-block; padding: 1.1vmin 2.8vmin; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent); color: var(--accent); font-size: 2.05vmin; font-weight: 700; letter-spacing: 0.06em; }
    `,
  },

  {
    id: "hadith_reminder",
    name: "Hadith / Daily Reminder",
    category: "islamic",
    isRtl: true,
    description: "Minimalist geometric motif with Arabic Hadith text, English translation, narrator, and source.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#0D1A1C", surface: "#132629", accent: "#E2B857", text: "#F7F5EE" },
    fields: [
      { key: "kicker", label: "Header Title", type: "text" },
      { key: "arabic_text", label: "Hadith (Arabic)", type: "textarea", rtl: true },
      { key: "translation", label: "Translation", type: "textarea" },
      { key: "narrator", label: "Narrator Attribution", type: "text" },
      { key: "source", label: "Book & Reference", type: "text" },
    ],
    defaults: {
      kicker: "DAILY HADITH REMINDER",
      arabic_text: "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ",
      translation: "The best among you are those who learn the Quran and teach it.",
      narrator: "Narrated by Uthman ibn Affan (رضي الله عنه)",
      source: "Sahih al-Bukhari · 5027",
    },
    htmlBody: `
      <div class="tpl-shell hadith-box tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
        </div>
        <div class="hadith-body">
          <div class="hadith-ar anim-item" data-step="1" dir="rtl">{{arabic_text}}</div>
          <div class="hadith-en anim-item" data-step="2">“{{translation}}”</div>
        </div>
        <div class="hadith-meta anim-item" data-step="3">
          <div class="hadith-nar">{{narrator}}</div>
          <div class="hadith-src">{{source}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .hadith-box { border: 1.5px solid color-mix(in srgb, var(--accent) 45%, transparent); border-radius: 2.2vmin; }
      .hadith-body { display: flex; flex-direction: column; gap: 2.8vmin; text-align: center; }
      .hadith-ar { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 5vmin; line-height: 1.85; color: var(--accent); font-weight: 700; }
      .hadith-en { font-size: 3.1vmin; font-weight: 600; line-height: 1.45; }
      .hadith-meta { border-top: 1px solid var(--border); padding-top: 2.2vmin; display: flex; justify-content: space-between; align-items: center; gap: 2vmin; flex-wrap: wrap; }
      .hadith-nar { font-size: 2.05vmin; color: var(--muted); }
      .hadith-src { font-size: 2.05vmin; font-weight: 800; color: var(--accent); }
    `,
  },

  {
    id: "dua_card",
    name: "Dua / Supplication Card",
    category: "islamic",
    isRtl: true,
    description: "Arabic supplication, phonetic transliteration, and English/Urdu meaning stacked cleanly.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#101726", surface: "#18233A", accent: "#EAB308", text: "#FAF8F2" },
    fields: [
      { key: "kicker", label: "Occasion / Label", type: "text" },
      { key: "arabic", label: "Arabic Dua", type: "textarea", rtl: true },
      { key: "transliteration", label: "Transliteration", type: "textarea" },
      { key: "meaning", label: "English / Urdu Meaning", type: "textarea" },
      { key: "reference", label: "Reference", type: "text" },
    ],
    defaults: {
      kicker: "DUA FOR KNOWLEDGE",
      arabic: "رَبِّ زِدْنِي عِلْمًا",
      transliteration: "Rabbi zidni 'ilma",
      meaning: "My Lord, increase me in beneficial knowledge.",
      reference: "Surah Ta-Ha · 20:114",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0" style="text-align:center;">
          <div class="tpl-kicker">{{kicker}}</div>
        </div>
        <div class="dua-stack">
          <div class="tpl-card dua-ar-card anim-item" data-step="1" dir="rtl">{{arabic}}</div>
          <div class="dua-translit anim-item" data-step="2">{{transliteration}}</div>
          <div class="dua-meaning anim-item" data-step="3">{{meaning}}</div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="4" style="text-align:center;">{{reference}}</div>
      </div>
    `,
    extraCss: `
      .dua-stack { display: flex; flex-direction: column; gap: 2.4vmin; text-align: center; }
      .dua-ar-card { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 6vmin; line-height: 1.85; padding: 3.4vmin 3vmin; color: var(--accent); border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
      .dua-translit { font-size: 2.7vmin; font-weight: 700; letter-spacing: 0.02em; color: var(--text); }
      .dua-meaning { font-size: 2.5vmin; color: var(--muted); line-height: 1.48; }
    `,
  },

  {
    id: "islamic_event",
    name: "Islamic History / Calendar Event",
    category: "islamic",
    isRtl: true,
    description: "Jummah Mubarak, Ramadan, Eid, or Hijri historical date announcement card.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#071E1A", surface: "#0E2D27", accent: "#F5C451", text: "#FDFBF5" },
    fields: [
      { key: "hijri_date", label: "Hijri Date / Occasion", type: "text" },
      { key: "arabic_greeting", label: "Arabic Greeting", type: "text", rtl: true },
      { key: "headline", label: "Event Headline", type: "text" },
      { key: "message", label: "Greeting / Historical Note", type: "textarea" },
      { key: "footer", label: "Bottom Signature", type: "text" },
    ],
    defaults: {
      hijri_date: "JUMMAH MUBARAK · FRIDAY",
      arabic_greeting: "جُمُعَةٌ مُبَارَكَةٌ",
      headline: "May Your Friday Be Filled With Barakah",
      message: "Remember to recite Surah Al-Kahf, send abundant salawat upon the Prophet ﷺ, and make sincere dua before Maghrib.",
      footer: "Peace & Blessings Upon You",
    },
    htmlBody: `
      <div class="tpl-shell evt-isl tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0" style="text-align:center;">
          <div class="tpl-kicker">{{hijri_date}}</div>
        </div>
        <div class="evt-isl-mid">
          <svg class="crescent anim-item" data-step="1" viewBox="0 0 80 80" fill="none">
            <path d="M50 14 A26 26 0 1 0 64 56 A21 21 0 1 1 50 14 Z" fill="var(--accent)"/>
          </svg>
          <div class="evt-ar anim-item" data-step="1" dir="rtl">{{arabic_greeting}}</div>
          <h1 class="evt-h1 anim-item" data-step="2">{{headline}}</h1>
          <p class="evt-msg anim-item" data-step="3">{{message}}</p>
        </div>
        <div class="tpl-footer-note anim-item" data-step="4" style="text-align:center;">{{footer}}</div>
      </div>
    `,
    extraCss: `
      .evt-isl { border: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); border-radius: 2.4vmin; }
      .evt-isl-mid { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 2.2vmin; }
      .crescent { width: 9vmin; height: 9vmin; }
      .evt-ar { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 6.2vmin; color: var(--accent); line-height: 1.5; }
      .evt-h1 { font-size: 4.1vmin; font-weight: 800; line-height: 1.2; margin: 0; }
      .evt-msg { font-size: 2.35vmin; line-height: 1.5; color: var(--muted); max-width: 88%; margin: 0; }
    `,
  },

  {
    id: "bilingual_quote",
    name: "Bilingual Quote Card (RTL + LTR)",
    category: "islamic",
    isRtl: true,
    description: "Urdu/Arabic RTL paired with English LTR in balanced visual halves.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#12131C", surface: "#1C1E2D", accent: "#D97706", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Series Label", type: "text" },
      { key: "rtl_text", label: "Arabic / Urdu Quote (RTL)", type: "textarea", rtl: true },
      { key: "ltr_text", label: "English Translation (LTR)", type: "textarea" },
      { key: "author", label: "Author / Scholar", type: "text" },
    ],
    defaults: {
      kicker: "WISDOM · BILINGUAL REFLECTION",
      rtl_text: "العِلمُ نُورٌ يَهدِي القَلْبَ وَيَرفَعُ الإِنسَانَ",
      ltr_text: "Knowledge is a light that guides the heart and elevates the human spirit.",
      author: "Classical Islamic Maxim",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
        </div>
        <div class="bi-halves">
          <div class="tpl-card bi-rtl anim-item" data-step="1" dir="rtl">{{rtl_text}}</div>
          <div class="bi-div anim-item" data-step="2"></div>
          <div class="tpl-card bi-ltr anim-item" data-step="2">{{ltr_text}}</div>
        </div>
        <div class="bi-author anim-item" data-step="3">— {{author}}</div>
      </div>
    `,
    extraCss: `
      .bi-halves { display: flex; flex-direction: column; gap: 2.4vmin; flex: 1; justify-content: center; }
      .aspect-16x9 .bi-halves { flex-direction: row; align-items: stretch; }
      .bi-rtl { flex: 1; padding: 3.4vmin; font-family: 'Amiri', 'Noto Naskh Arabic', 'Noto Nastaliq Urdu', serif; font-size: 4.5vmin; line-height: 1.85; display: flex; align-items: center; justify-content: center; text-align: right; border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
      .bi-ltr { flex: 1; padding: 3.4vmin; font-size: 3vmin; font-weight: 600; line-height: 1.48; display: flex; align-items: center; }
      .bi-div { width: 100%; height: 2px; background: linear-gradient(90deg, transparent, var(--accent), transparent); }
      .aspect-16x9 .bi-div { width: 2px; height: auto; background: linear-gradient(180deg, transparent, var(--accent), transparent); }
      .bi-author { font-size: 2.25vmin; font-weight: 700; color: var(--accent); text-align: right; }
    `,
  },

  // =========================================================================
  // 4. GENERAL EDUCATION, NEWS & AUTHORITY TEMPLATES (6)
  // =========================================================================
  {
    id: "minimalist_quote",
    name: "Minimalist Quote Card",
    category: "edu_news",
    description: "Oversized quotation mark, bold statement, author avatar/name, and handle.",
    defaultDurationSec: 7,
    defaultPalette: { bg: "#FAF8F5", surface: "#FFFFFF", accent: "#111827", text: "#0F172A" },
    fields: [
      { key: "quote", label: "Quote Statement", type: "textarea" },
      { key: "author_name", label: "Author Name", type: "text" },
      { key: "author_handle", label: "Role or @Handle", type: "text" },
      { key: "avatar_url", label: "Author Avatar (optional)", type: "image" },
    ],
    defaults: {
      quote: "Simplicity is the ultimate sophistication. Master the fundamentals and the complex becomes clear.",
      author_name: "Dr. Tariq Al-Mansoor",
      author_handle: "@tariqacademy · Educator",
      avatar_url: "",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="mq-mark anim-item" data-step="0">“</div>
        <blockquote class="mq-text anim-item" data-step="1">{{quote}}</blockquote>
        <div class="mq-author anim-item" data-step="2">
          <div class="mq-av-wrap">
            <img class="mq-av js-opt-img" src="{{avatar_url}}" alt="" />
            <div class="mq-av-fb js-img-fallback">★</div>
          </div>
          <div>
            <div class="mq-name">{{author_name}}</div>
            <div class="mq-handle">{{author_handle}}</div>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .mq-mark { font-family: 'Georgia', serif; font-size: 14vmin; line-height: 0.7; color: var(--accent); opacity: 0.85; }
      .mq-text { font-family: 'Georgia', serif; font-size: 4.3vmin; font-weight: 700; line-height: 1.32; margin: 0; letter-spacing: -0.015em; }
      .mq-author { display: flex; align-items: center; gap: 2vmin; padding-top: 2.2vmin; border-top: 1px solid var(--border); }
      .mq-av-wrap { width: 6.4vmin; height: 6.4vmin; border-radius: 99px; overflow: hidden; background: var(--accent); color: var(--bg); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .mq-av { width: 100%; height: 100%; object-fit: cover; }
      .mq-av-fb { font-size: 2.8vmin; font-weight: 900; }
      .mq-name { font-size: 2.5vmin; font-weight: 800; }
      .mq-handle { font-size: 2vmin; color: var(--muted); }
    `,
  },

  {
    id: "breaking_news",
    name: "Breaking News / Update Card",
    category: "edu_news",
    featuredStarter: true,
    description: "Bold category tag (UPDATE/NEWS), dark gradient scrim over background photo, and headline.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0B0B10", surface: "#171721", accent: "#E11D48", text: "#FFFFFF" },
    fields: [
      { key: "tag", label: "Category Tag (NEWS / UPDATE)", type: "text" },
      { key: "dateline", label: "Date / Source", type: "text" },
      { key: "headline", label: "Main Headline", type: "textarea" },
      { key: "subhead", label: "Key Summary Line", type: "textarea" },
      { key: "image_url", label: "Background Photo (optional)", type: "image" },
    ],
    defaults: {
      tag: "BREAKING UPDATE",
      dateline: "TODAY · EDUCATION DESK",
      headline: "New Open-Source Science Curriculum Launches Across 400 Schools",
      subhead: "Interactive lab modules and free video revision packs are now available for every student.",
      image_url: "",
    },
    htmlBody: `
      <div class="news-wrap">
        <img class="news-bg js-opt-img" src="{{image_url}}" alt="" />
        <div class="news-scrim"></div>
        <div class="tpl-shell tpl-col tpl-justify-between news-fg">
          <div class="tpl-row-between anim-item" data-step="0">
            <span class="news-tag">{{tag}}</span>
            <span class="news-date">{{dateline}}</span>
          </div>
          <div class="news-bottom">
            <div class="news-bar anim-item" data-step="1"></div>
            <h1 class="news-h1 anim-item" data-step="1">{{headline}}</h1>
            <p class="news-sub anim-item" data-step="2">{{subhead}}</p>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .news-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: radial-gradient(circle at 80% 20%, color-mix(in srgb, var(--accent) 32%, #111827), #09090F 72%); }
      .news-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.55; animation: slowZoom var(--dur, 8s) ease-out forwards; }
      @keyframes slowZoom { from { transform: scale(1); } to { transform: scale(1.08); } }
      .news-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(9,9,15,0.45) 0%, rgba(9,9,15,0.25) 35%, rgba(9,9,15,0.92) 82%, #09090F 100%); }
      .news-fg { position: relative; z-index: 2; }
      .news-tag { background: var(--accent); color: #fff; font-size: 2vmin; font-weight: 900; letter-spacing: 0.12em; padding: 1.1vmin 2.2vmin; border-radius: 0.8vmin; }
      .news-date { font-size: 1.95vmin; font-weight: 700; color: rgba(255,255,255,0.82); letter-spacing: 0.08em; }
      .news-bottom { display: flex; flex-direction: column; gap: 2vmin; }
      .news-bar { width: 12vmin; height: 0.7vmin; background: var(--accent); border-radius: 99px; }
      .news-h1 { font-size: 5vmin; font-weight: 900; line-height: 1.12; margin: 0; letter-spacing: -0.02em; color: #fff; }
      .news-sub { font-size: 2.5vmin; line-height: 1.42; color: rgba(255,255,255,0.84); margin: 0; }
    `,
  },

  {
    id: "stat_highlight",
    name: "Stat / Big Number Highlight",
    category: "edu_news",
    description: "Massive percentage or figure (e.g. 85%) with crisp supporting context below.",
    defaultDurationSec: 7,
    defaultPalette: { bg: "#090F1D", surface: "#131D33", accent: "#38BDF8", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Topic Tag", type: "text" },
      { key: "big_stat", label: "Big Figure / Percentage", type: "text" },
      { key: "headline", label: "Key Insight Title", type: "text" },
      { key: "context", label: "Supporting Context", type: "textarea" },
      { key: "source", label: "Data Source", type: "text" },
    ],
    defaults: {
      kicker: "LEARNING SCIENCE",
      big_stat: "85%",
      headline: "Higher Long-Term Retention",
      context: "Students who practice active recall with worked examples outperform passive re-reading by a wide margin.",
      source: "Source: Cognitive Psychology Review",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between" style="text-align:center;">
        <div class="anim-item" data-step="0"><div class="tpl-kicker">{{kicker}}</div></div>
        <div class="stat-mid">
          <div class="stat-num anim-item" data-step="1">{{big_stat}}</div>
          <h1 class="stat-h1 anim-item" data-step="2">{{headline}}</h1>
          <p class="stat-ctx anim-item" data-step="3">{{context}}</p>
        </div>
        <div class="tpl-footer-note anim-item" data-step="4">{{source}}</div>
      </div>
    `,
    extraCss: `
      .stat-mid { display: flex; flex-direction: column; align-items: center; gap: 2.2vmin; }
      .stat-num { font-size: 19vmin; font-weight: 900; line-height: 0.92; color: var(--accent); letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
      .stat-h1 { font-size: 4.2vmin; font-weight: 800; margin: 0; line-height: 1.18; }
      .stat-ctx { font-size: 2.5vmin; color: var(--muted); max-width: 86%; line-height: 1.48; margin: 0; }
    `,
  },

  {
    id: "listicle_slide",
    name: "Listicle / Carousel Slide",
    category: "edu_news",
    description: "Consistent series slide with page indicator (1/5), point breakdown, and swipe cue.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#101320", surface: "#1A2035", accent: "#6366F1", text: "#F8FAFC" },
    fields: [
      { key: "series_name", label: "Series Name", type: "text" },
      { key: "page_badge", label: "Page Indicator (e.g. 2 / 5)", type: "text" },
      { key: "point_num", label: "Point Number", type: "text" },
      { key: "title", label: "Slide Headline", type: "text" },
      { key: "body", label: "Explanation", type: "textarea" },
      { key: "swipe_cue", label: "Swipe Cue", type: "text" },
    ],
    defaults: {
      series_name: "PRODUCTIVITY SERIES",
      page_badge: "2 / 5",
      point_num: "02",
      title: "Batch Similar Tasks Into 45-Minute Blocks",
      body: "Switching between writing, emails, and coding drains up to 40% of focus. Group deep work into uninterrupted sprints.",
      swipe_cue: "Swipe for Tip #3 →",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="tpl-row-between anim-item" data-step="0">
          <div class="tpl-kicker">{{series_name}}</div>
          <div class="page-ind">{{page_badge}}</div>
        </div>
        <div class="list-mid">
          <div class="list-num anim-item" data-step="1">{{point_num}}</div>
          <h1 class="list-h1 anim-item" data-step="2">{{title}}</h1>
          <p class="list-body anim-item" data-step="3">{{body}}</p>
        </div>
        <div class="list-swipe anim-item" data-step="4">{{swipe_cue}}</div>
      </div>
    `,
    extraCss: `
      .page-ind { font-size: 2.1vmin; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; padding: 0.7vmin 1.8vmin; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); }
      .list-mid { display: flex; flex-direction: column; gap: 2.2vmin; }
      .list-num { font-size: 8.5vmin; font-weight: 900; color: var(--accent); line-height: 1; font-variant-numeric: tabular-nums; }
      .list-h1 { font-size: 4.5vmin; font-weight: 900; line-height: 1.15; margin: 0; }
      .list-body { font-size: 2.65vmin; color: var(--muted); line-height: 1.5; margin: 0; }
      .list-swipe { font-size: 2.2vmin; font-weight: 800; color: var(--accent); text-align: right; }
    `,
  },

  {
    id: "myth_vs_fact",
    name: "Myth vs. Fact",
    category: "edu_news",
    featuredStarter: true,
    description: "Two-block high-contrast card for debunking common misconceptions quickly.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0C101B", surface: "#151C2F", accent: "#22C55E", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Topic Tag", type: "text" },
      { key: "title", label: "Card Headline", type: "text" },
      { key: "myth_text", label: "The Myth", type: "textarea" },
      { key: "fact_text", label: "The Fact", type: "textarea" },
      { key: "source", label: "Evidence / Takeaway", type: "text" },
    ],
    defaults: {
      kicker: "SCIENCE CHECK · MYTH VS FACT",
      title: "Do Humans Only Use 10% of Their Brain?",
      myth_text: "Humans leave 90% of their brain unused and dormant during daily life.",
      fact_text: "Brain imaging proves virtually every region of the brain is active across the day, even during sleep.",
      source: "Verified by modern fMRI neuroscience studies",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="mf-grid">
          <div class="mf-card mf-myth anim-item" data-step="1">
            <div class="mf-badge myth-b">MYTH</div>
            <p class="mf-p">{{myth_text}}</p>
          </div>
          <div class="mf-card mf-fact anim-item" data-step="2">
            <div class="mf-badge fact-b">FACT</div>
            <p class="mf-p">{{fact_text}}</p>
          </div>
        </div>
        <div class="tpl-footer-note anim-item" data-step="3">{{source}}</div>
      </div>
    `,
    extraCss: `
      .mf-grid { display: grid; grid-template-columns: 1fr; gap: 2.2vmin; flex: 1; align-content: center; }
      .aspect-16x9 .mf-grid { grid-template-columns: 1fr 1fr; }
      .mf-card { border-radius: 2vmin; padding: 3vmin; display: flex; flex-direction: column; gap: 1.6vmin; justify-content: center; }
      .mf-myth { background: rgba(244,63,94,0.12); border: 2px solid rgba(244,63,94,0.5); }
      .mf-fact { background: rgba(34,197,94,0.12); border: 2px solid rgba(34,197,94,0.55); }
      .mf-badge { font-size: 1.9vmin; font-weight: 900; letter-spacing: 0.14em; display: inline-block; width: fit-content; padding: 0.7vmin 1.6vmin; border-radius: 0.7vmin; color: #fff; }
      .myth-b { background: #E11D48; }
      .fact-b { background: #16A34A; }
      .mf-p { font-size: 2.65vmin; font-weight: 600; line-height: 1.42; margin: 0; }
    `,
  },

  {
    id: "before_after",
    name: "Before & After Comparison",
    category: "edu_news",
    description: "Split-screen image or text transformation card for results, redesigns, and edits.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0B1018", surface: "#141C29", accent: "#06B6D4", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Project Tag", type: "text" },
      { key: "title", label: "Transformation Title", type: "text" },
      { key: "before_label", label: "Before Label", type: "text" },
      { key: "before_text", label: "Before Description", type: "textarea" },
      { key: "before_image", label: "Before Photo (optional)", type: "image" },
      { key: "after_label", label: "After Label", type: "text" },
      { key: "after_text", label: "After Description", type: "textarea" },
      { key: "after_image", label: "After Photo (optional)", type: "image" },
    ],
    defaults: {
      kicker: "CASE STUDY · TRANSFORMATION",
      title: "Study Workflow Upgrade",
      before_label: "BEFORE",
      before_text: "Scattered notes, 4 hours of passive reading, low recall on exam day.",
      before_image: "",
      after_label: "AFTER",
      after_text: "Structured visual cards, 90-minute active recall, consistent A+ scores.",
      after_image: "",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="ba-split">
          <div class="tpl-card ba-pane anim-item" data-step="1">
            <div class="ba-lbl ba-before">{{before_label}}</div>
            <img class="ba-img js-opt-img" src="{{before_image}}" alt="" />
            <p class="ba-txt">{{before_text}}</p>
          </div>
          <div class="tpl-card ba-pane ba-pane-after anim-item" data-step="2">
            <div class="ba-lbl ba-after">{{after_label}}</div>
            <img class="ba-img js-opt-img" src="{{after_image}}" alt="" />
            <p class="ba-txt">{{after_text}}</p>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .ba-split { display: grid; grid-template-columns: 1fr; gap: 2vmin; flex: 1; }
      .aspect-16x9 .ba-split, .aspect-1x1 .ba-split { grid-template-columns: 1fr 1fr; }
      .ba-pane { padding: 2.6vmin; display: flex; flex-direction: column; gap: 1.6vmin; justify-content: center; }
      .ba-pane-after { border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: linear-gradient(155deg, color-mix(in srgb, var(--accent) 14%, var(--surface)), var(--surface)); }
      .ba-lbl { font-size: 1.85vmin; font-weight: 900; letter-spacing: 0.14em; }
      .ba-before { color: var(--muted); }
      .ba-after { color: var(--accent); }
      .ba-img { width: 100%; max-height: 24vmin; object-fit: cover; border-radius: 1.2vmin; }
      .ba-txt { font-size: 2.5vmin; font-weight: 600; line-height: 1.42; margin: 0; }
    `,
  },

  // =========================================================================
  // 5. PROMO, MARKETING & SOCIAL REELS TEMPLATES (8)
  // =========================================================================
  {
    id: "course_promo",
    name: "Course / Webinar Promo",
    category: "promo",
    description: "Speaker photo, date/time badges, headline, and clear Call-to-Action button.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0A0F1F", surface: "#131D38", accent: "#4F46E5", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Event Type", type: "text" },
      { key: "title", label: "Course / Webinar Title", type: "text" },
      { key: "speaker_name", label: "Speaker Name", type: "text" },
      { key: "speaker_role", label: "Speaker Role", type: "text" },
      { key: "speaker_image", label: "Speaker Photo (optional)", type: "image" },
      { key: "date_badge", label: "Date & Time", type: "text" },
      { key: "cta_text", label: "CTA Button Text", type: "text" },
    ],
    defaults: {
      kicker: "LIVE MASTERCLASS · FREE SEAT",
      title: "Master Calculus & Physics Problem Solving in 14 Days",
      speaker_name: "Prof. Kareem Hassan",
      speaker_role: "Senior STEM Instructor · 50K+ Students",
      speaker_image: "",
      date_badge: "SAT, OCT 24 · 7:00 PM GMT",
      cta_text: "Reserve Your Free Seat →",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="tpl-card spk-card anim-item" data-step="1">
          <div class="spk-photo-wrap">
            <img class="spk-photo js-opt-img" src="{{speaker_image}}" alt="" />
            <div class="spk-fb js-img-fallback">KH</div>
          </div>
          <div>
            <div class="spk-name">{{speaker_name}}</div>
            <div class="spk-role">{{speaker_role}}</div>
            <div class="spk-date">{{date_badge}}</div>
          </div>
        </div>
        <div class="promo-cta anim-item" data-step="2">{{cta_text}}</div>
      </div>
    `,
    extraCss: `
      .spk-card { padding: 2.8vmin; display: flex; align-items: center; gap: 2.6vmin; }
      .spk-photo-wrap { width: 14vmin; height: 14vmin; border-radius: 2vmin; overflow: hidden; background: var(--accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .spk-photo { width: 100%; height: 100%; object-fit: cover; }
      .spk-fb { font-size: 4.5vmin; font-weight: 900; color: #fff; }
      .spk-name { font-size: 3vmin; font-weight: 800; }
      .spk-role { font-size: 2.1vmin; color: var(--muted); margin-top: 0.4vmin; }
      .spk-date { font-size: 2.1vmin; font-weight: 800; color: var(--accent); margin-top: 1.2vmin; }
      .promo-cta { background: var(--accent); color: #fff; text-align: center; font-size: 2.8vmin; font-weight: 900; padding: 2.5vmin 3.4vmin; border-radius: 1.6vmin; box-shadow: 0 1.4vmin 3.5vmin color-mix(in srgb, var(--accent) 40%, transparent); }
    `,
  },

  {
    id: "product_showcase",
    name: "Product / Feature Showcase",
    category: "promo",
    description: "Device mockup or uploaded product cutout paired with 3 standout feature callouts.",
    defaultDurationSec: 9,
    defaultPalette: { bg: "#090D16", surface: "#141B2B", accent: "#10B981", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Product Tag", type: "text" },
      { key: "title", label: "Product Headline", type: "text" },
      { key: "product_image", label: "Product / App Screenshot (optional)", type: "image" },
      { key: "feat1", label: "Feature 1", type: "text" },
      { key: "feat2", label: "Feature 2", type: "text" },
      { key: "feat3", label: "Feature 3", type: "text" },
    ],
    defaults: {
      kicker: "NEW RELEASE · V2.0",
      title: "Create Studio Motion Videos in Seconds",
      product_image: "",
      feat1: "Zero AI cost — runs 100% on your own VPS",
      feat2: "4 aspect ratios ready for Reels, Shorts & YouTube",
      feat3: "CSV bulk export renders 100+ videos automatically",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="prod-frame anim-item" data-step="1">
          <img class="prod-img js-opt-img" src="{{product_image}}" alt="" />
          <div class="prod-mock js-img-fallback">
            <div class="mock-top"><span></span><span></span><span></span></div>
            <div class="mock-grid">
              <div class="mock-big"></div>
              <div class="mock-side"><div></div><div></div></div>
            </div>
          </div>
        </div>
        <div class="prod-feats">
          <div class="tpl-card feat-item anim-item" data-step="2"><span class="feat-num">01</span><span>{{feat1}}</span></div>
          <div class="tpl-card feat-item anim-item" data-step="3"><span class="feat-num">02</span><span>{{feat2}}</span></div>
          <div class="tpl-card feat-item anim-item" data-step="4"><span class="feat-num">03</span><span>{{feat3}}</span></div>
        </div>
      </div>
    `,
    extraCss: `
      .prod-frame { background: var(--surface); border: 1px solid var(--border); border-radius: 2vmin; height: 28vmin; padding: 1.8vmin; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      .prod-img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 1.2vmin; }
      .prod-mock { width: 88%; height: 100%; background: var(--bg); border-radius: 1.4vmin; border: 1px solid var(--border); padding: 1.6vmin; display: flex; flex-direction: column; gap: 1.4vmin; }
      .mock-top { display: flex; gap: 0.8vmin; }
      .mock-top span { width: 1.1vmin; height: 1.1vmin; border-radius: 99px; background: var(--accent); opacity: 0.65; }
      .mock-grid { flex: 1; display: grid; grid-template-columns: 1.6fr 1fr; gap: 1.4vmin; }
      .mock-big { border-radius: 1vmin; background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 28%, var(--surface)), var(--surface)); }
      .mock-side { display: flex; flex-direction: column; gap: 1.2vmin; }
      .mock-side div { flex: 1; border-radius: 1vmin; background: var(--surface); }
      .prod-feats { display: flex; flex-direction: column; gap: 1.3vmin; }
      .aspect-16x9 .prod-feats { flex-direction: row; }
      .feat-item { flex: 1; padding: 1.8vmin 2.2vmin; display: flex; align-items: center; gap: 1.6vmin; font-size: 2.15vmin; font-weight: 600; line-height: 1.32; }
      .feat-num { color: var(--accent); font-weight: 900; font-variant-numeric: tabular-nums; }
    `,
  },

  {
    id: "pricing_offer",
    name: "Pricing / Offer Card",
    category: "promo",
    description: "Strikethrough old price, bold new price, discount highlight, and expiry date.",
    defaultDurationSec: 7,
    defaultPalette: { bg: "#0E0B16", surface: "#191429", accent: "#F59E0B", text: "#FFFFFF" },
    fields: [
      { key: "discount_badge", label: "Discount Label", type: "text" },
      { key: "title", label: "Offer / Bundle Title", type: "text" },
      { key: "old_price", label: "Old Price", type: "text" },
      { key: "new_price", label: "New Price", type: "text" },
      { key: "perks", label: "Included Perks", type: "textarea" },
      { key: "expiry", label: "Expiry / Deadline", type: "text" },
    ],
    defaults: {
      discount_badge: "SAVE 60% · LIMITED OFFER",
      title: "Complete Exam Revision Bundle",
      old_price: "$149",
      new_price: "$59",
      perks: "Includes 120+ HD video walkthroughs, printable formula sheets, and mock exam packs.",
      expiry: "Offer ends Sunday at 11:59 PM",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between" style="text-align:center;">
        <div class="anim-item" data-step="0">
          <div class="off-badge">{{discount_badge}}</div>
          <h1 class="tpl-h1" style="margin-top:2vmin;">{{title}}</h1>
        </div>
        <div class="price-box anim-item" data-step="1">
          <div class="old-p">{{old_price}}</div>
          <div class="new-p">{{new_price}}</div>
        </div>
        <div class="anim-item" data-step="2">
          <p class="off-perks">{{perks}}</p>
          <div class="off-exp">{{expiry}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .off-badge { display: inline-block; background: var(--accent); color: #0B0B10; font-size: 2vmin; font-weight: 900; letter-spacing: 0.12em; padding: 1vmin 2.4vmin; border-radius: 99px; }
      .price-box { display: flex; align-items: baseline; justify-content: center; gap: 3vmin; padding: 3.4vmin; background: var(--surface); border: 2px solid color-mix(in srgb, var(--accent) 55%, transparent); border-radius: 2.2vmin; }
      .old-p { font-size: 5.4vmin; font-weight: 700; color: var(--muted); text-decoration: line-through; font-variant-numeric: tabular-nums; }
      .new-p { font-size: 12vmin; font-weight: 900; color: var(--accent); line-height: 1; font-variant-numeric: tabular-nums; }
      .off-perks { font-size: 2.45vmin; color: var(--muted); line-height: 1.45; margin: 0 auto 2vmin; max-width: 88%; }
      .off-exp { font-size: 2.15vmin; font-weight: 800; color: var(--accent); letter-spacing: 0.04em; }
    `,
  },

  {
    id: "testimonial_card",
    name: "Testimonial / Review Card",
    category: "promo",
    description: "5-star rating, customer quote, verified label, and customer photo.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0B111E", surface: "#141D32", accent: "#FBBF24", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Header Label", type: "text" },
      { key: "stars", label: "Star Rating", type: "select", options: ["★★★★★", "★★★★☆"] },
      { key: "quote", label: "Customer Review", type: "textarea" },
      { key: "customer_name", label: "Customer Name", type: "text" },
      { key: "customer_role", label: "Verified Role / Cohort", type: "text" },
      { key: "avatar_url", label: "Customer Photo (optional)", type: "image" },
    ],
    defaults: {
      kicker: "VERIFIED STUDENT REVIEW",
      stars: "★★★★★",
      quote: "These visual motion lessons turned my weakest subject into my highest grade. I went from 64% to 93% in one term.",
      customer_name: "Amina Rahman",
      customer_role: "Verified Student · Class of 2026",
      avatar_url: "",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="tpl-row-between anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <div class="rev-stars">{{stars}}</div>
        </div>
        <div class="tpl-card rev-quote anim-item" data-step="1">“{{quote}}”</div>
        <div class="rev-user anim-item" data-step="2">
          <div class="rev-av-wrap">
            <img class="rev-av js-opt-img" src="{{avatar_url}}" alt="" />
            <div class="rev-av-fb js-img-fallback">✓</div>
          </div>
          <div>
            <div class="rev-name">{{customer_name}}</div>
            <div class="rev-role">{{customer_role}}</div>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .rev-stars { font-size: 3.4vmin; color: var(--accent); letter-spacing: 0.14em; }
      .rev-quote { padding: 4vmin; font-size: 3.3vmin; font-weight: 600; line-height: 1.45; border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
      .rev-user { display: flex; align-items: center; gap: 2vmin; }
      .rev-av-wrap { width: 6.8vmin; height: 6.8vmin; border-radius: 99px; overflow: hidden; background: var(--accent); color: #0B111E; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .rev-av { width: 100%; height: 100%; object-fit: cover; }
      .rev-av-fb { font-size: 3vmin; font-weight: 900; }
      .rev-name { font-size: 2.6vmin; font-weight: 800; }
      .rev-role { font-size: 2vmin; color: var(--muted); }
    `,
  },

  {
    id: "event_poster",
    name: "Event / Announcement Poster",
    category: "promo",
    description: "Flyer layout with deterministic SVG QR code slot, venue, schedule, and registration link.",
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0D101B", surface: "#171C2E", accent: "#3B82F6", text: "#F8FAFC" },
    fields: [
      { key: "kicker", label: "Event Series", type: "text" },
      { key: "title", label: "Event Name", type: "text" },
      { key: "date_time", label: "Date & Schedule", type: "text" },
      { key: "venue", label: "Venue / Online Link", type: "text" },
      { key: "qr_url", label: "QR Code URL / Seed", type: "text" },
      { key: "qr_caption", label: "QR Label", type: "text" },
    ],
    defaults: {
      kicker: "ANNUAL SUMMIT · 2026",
      title: "Future of STEM & Digital Education",
      date_time: "NOV 15 · 10:00 AM – 4:00 PM",
      venue: "Riyadh Innovation Hall & Live Stream",
      qr_url: "https://manimstudio.academy/register",
      qr_caption: "Scan to Register Free",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between">
        <div class="anim-item" data-step="0">
          <div class="tpl-kicker">{{kicker}}</div>
          <h1 class="tpl-h1">{{title}}</h1>
        </div>
        <div class="evt-grid">
          <div class="evt-details anim-item" data-step="1">
            <div class="tpl-card evt-info"><div class="evt-k">SCHEDULE</div><div class="evt-v">{{date_time}}</div></div>
            <div class="tpl-card evt-info"><div class="evt-k">VENUE</div><div class="evt-v">{{venue}}</div></div>
          </div>
          <div class="tpl-card qr-card anim-item" data-step="2">
            <div class="js-qr" data-seed="{{qr_url}}"></div>
            <div class="qr-cap">{{qr_caption}}</div>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .evt-grid { display: grid; grid-template-columns: 1fr; gap: 2vmin; align-items: stretch; }
      .aspect-16x9 .evt-grid, .aspect-1x1 .evt-grid { grid-template-columns: 1.4fr 0.85fr; }
      .evt-details { display: flex; flex-direction: column; gap: 1.6vmin; justify-content: center; }
      .evt-info { padding: 2.3vmin 2.6vmin; }
      .evt-k { font-size: 1.75vmin; font-weight: 800; letter-spacing: 0.14em; color: var(--accent); margin-bottom: 0.7vmin; }
      .evt-v { font-size: 2.55vmin; font-weight: 700; line-height: 1.3; }
      .qr-card { padding: 2.4vmin; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.4vmin; }
      .js-qr svg { width: 17vmin; height: 17vmin; background: #fff; padding: 1.2vmin; border-radius: 1.2vmin; }
      .qr-cap { font-size: 1.9vmin; font-weight: 800; color: var(--accent); text-align: center; }
    `,
  },

  {
    id: "reel_cover",
    name: "Reel / Shorts Cover Thumbnail",
    category: "promo",
    description: "Center-safe high-contrast title layout so Reels/TikTok/Shorts UI never crops your text.",
    defaultDurationSec: 6,
    defaultPalette: { bg: "#090B14", surface: "#14182B", accent: "#F43F5E", text: "#FFFFFF" },
    fields: [
      { key: "top_badge", label: "Top Eyebrow", type: "text" },
      { key: "headline", label: "Center-Safe Title", type: "textarea" },
      { key: "highlight_word", label: "Accent Subtitle", type: "text" },
      { key: "bg_image", label: "Background Photo (optional)", type: "image" },
    ],
    defaults: {
      top_badge: "PART 01 · MUST WATCH",
      headline: "STOP MAKING THIS CALCULUS MISTAKE",
      highlight_word: "Solved in 45 Seconds",
      bg_image: "",
    },
    htmlBody: `
      <div class="cover-wrap">
        <img class="cover-bg js-opt-img" src="{{bg_image}}" alt="" />
        <div class="cover-scrim"></div>
        <div class="cover-safe">
          <div class="cover-eyebrow anim-item" data-step="0">{{top_badge}}</div>
          <h1 class="cover-title anim-item" data-step="1">{{headline}}</h1>
          <div class="cover-pill anim-item" data-step="2">{{highlight_word}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .cover-wrap { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; overflow: hidden; background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--accent) 34%, var(--bg)), var(--bg) 74%); }
      .cover-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.4; }
      .cover-scrim { position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, rgba(0,0,0,0.28), rgba(0,0,0,0.82)); }
      .cover-safe { position: relative; z-index: 2; width: 78%; max-height: 62%; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.6vmin; }
      .cover-eyebrow { font-size: 2.15vmin; font-weight: 900; letter-spacing: 0.18em; color: var(--accent); }
      .cover-title { font-size: 6.4vmin; font-weight: 900; line-height: 1.06; margin: 0; letter-spacing: -0.025em; color: #fff; text-shadow: 0 1vmin 3vmin rgba(0,0,0,0.55); }
      .cover-pill { background: var(--accent); color: #fff; font-size: 2.6vmin; font-weight: 900; padding: 1.3vmin 3.2vmin; border-radius: 1.2vmin; }
    `,
  },

  {
    id: "talking_head_overlay",
    name: "Talking-Head Caption Overlay",
    category: "promo",
    description: "Hook header, lower-third speaker banner, and dynamic animated subtitle strip.",
    defaultDurationSec: 10,
    defaultPalette: { bg: "#0D1320", surface: "#162033", accent: "#FACC15", text: "#FFFFFF" },
    fields: [
      { key: "hook_header", label: "Top Hook Banner", type: "text" },
      { key: "speaker_name", label: "Lower-Third Name", type: "text" },
      { key: "speaker_title", label: "Lower-Third Role", type: "text" },
      { key: "captions", label: "Dynamic Subtitle Lines (separate with | )", type: "textarea" },
      { key: "bg_image", label: "Speaker Frame / Backdrop (optional)", type: "image" },
    ],
    defaults: {
      hook_header: "3 SECONDS TO CHECK ANY QUADRATIC EQUATION",
      speaker_name: "Ustadh Zaid Al-Harbi",
      speaker_title: "Lead Math Educator",
      captions: "First check the discriminant b squared minus 4ac.|If it is positive you get two real roots.|If it equals zero there is exactly one repeated root.|Save this rule for your exam tomorrow!",
      bg_image: "",
    },
    htmlBody: `
      <div class="th-wrap">
        <img class="th-bg js-opt-img" src="{{bg_image}}" alt="" />
        <div class="th-scrim"></div>
        <div class="tpl-shell tpl-col tpl-justify-between th-fg">
          <div class="th-hook anim-item" data-step="0">{{hook_header}}</div>
          <div class="th-bottom">
            <div class="th-caption-box anim-item" data-step="1">
              <div class="js-captions" data-lines="{{captions}}"></div>
            </div>
            <div class="th-lower anim-item" data-step="2">
              <div class="th-accent-bar"></div>
              <div>
                <div class="th-name">{{speaker_name}}</div>
                <div class="th-role">{{speaker_title}}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `,
    extraCss: `
      .th-wrap { position: relative; width: 100%; height: 100%; background: linear-gradient(160deg, #111827, #020617); overflow: hidden; }
      .th-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.72; }
      .th-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(2,6,23,0.72) 0%, rgba(2,6,23,0.12) 38%, rgba(2,6,23,0.88) 100%); }
      .th-fg { position: relative; z-index: 2; }
      .th-hook { background: var(--accent); color: #090D16; font-size: 2.7vmin; font-weight: 900; text-align: center; padding: 1.8vmin 2.8vmin; border-radius: 1.4vmin; letter-spacing: 0.02em; }
      .th-bottom { display: flex; flex-direction: column; gap: 2.2vmin; }
      .th-caption-box { background: rgba(2,6,23,0.84); border: 1px solid rgba(255,255,255,0.16); border-radius: 1.6vmin; padding: 2.4vmin 3vmin; text-align: center; min-height: 11vmin; display: flex; align-items: center; justify-content: center; }
      .js-captions { font-size: 3.1vmin; font-weight: 800; line-height: 1.32; color: #fff; }
      .th-lower { display: inline-flex; align-items: center; gap: 1.8vmin; background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.15); border-radius: 1.4vmin; padding: 1.6vmin 2.4vmin; width: fit-content; }
      .th-accent-bar { width: 0.8vmin; height: 5.2vmin; background: var(--accent); border-radius: 99px; }
      .th-name { font-size: 2.4vmin; font-weight: 800; color: #fff; }
      .th-role { font-size: 1.85vmin; color: rgba(255,255,255,0.72); }
    `,
  },

  {
    id: "cta_outro",
    name: "CTA / Outro Card",
    category: "promo",
    description: "Profile avatar, follow/subscribe prompt, website URL, and social handle strip.",
    defaultDurationSec: 7,
    defaultPalette: { bg: "#090D1A", surface: "#141B31", accent: "#6366F1", text: "#F8FAFC" },
    fields: [
      { key: "avatar_url", label: "Profile / Channel Logo (optional)", type: "image" },
      { key: "headline", label: "Follow / Subscribe Headline", type: "text" },
      { key: "subtext", label: "Supporting Line", type: "text" },
      { key: "website", label: "Website URL", type: "text" },
      { key: "social_handles", label: "Social Handles", type: "text" },
    ],
    defaults: {
      avatar_url: "",
      headline: "Follow for Daily 60-Second Lessons",
      subtext: "New STEM, Exam Prep & Study Breakdowns Every Week",
      website: "manimstudio.academy",
      social_handles: "YouTube · Instagram · TikTok  @manimstudio",
    },
    htmlBody: `
      <div class="tpl-shell tpl-col tpl-justify-between" style="text-align:center; align-items:center;">
        <div class="outro-av-wrap anim-item" data-step="0">
          <img class="outro-av js-opt-img" src="{{avatar_url}}" alt="" />
          <div class="outro-fb js-img-fallback">▶</div>
        </div>
        <div class="outro-mid">
          <h1 class="outro-h1 anim-item" data-step="1">{{headline}}</h1>
          <p class="outro-sub anim-item" data-step="2">{{subtext}}</p>
        </div>
        <div class="outro-links anim-item" data-step="3">
          <div class="outro-web">{{website}}</div>
          <div class="outro-soc">{{social_handles}}</div>
        </div>
      </div>
    `,
    extraCss: `
      .outro-av-wrap { width: 15vmin; height: 15vmin; border-radius: 99px; overflow: hidden; border: 3px solid var(--accent); background: var(--surface); display: flex; align-items: center; justify-content: center; margin-top: 2vmin; }
      .outro-av { width: 100%; height: 100%; object-fit: cover; }
      .outro-fb { font-size: 5.5vmin; color: var(--accent); }
      .outro-mid { display: flex; flex-direction: column; gap: 1.8vmin; max-width: 88%; }
      .outro-h1 { font-size: 5vmin; font-weight: 900; line-height: 1.14; margin: 0; }
      .outro-sub { font-size: 2.5vmin; color: var(--muted); margin: 0; line-height: 1.42; }
      .outro-links { display: flex; flex-direction: column; gap: 1.4vmin; width: 100%; align-items: center; }
      .outro-web { background: var(--accent); color: #fff; font-size: 2.7vmin; font-weight: 900; padding: 1.8vmin 4.2vmin; border-radius: 99px; }
      .outro-soc { font-size: 2.05vmin; color: var(--muted); font-weight: 600; }
    `,
  },
];
