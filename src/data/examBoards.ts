export type ExamBoardId =
  | "auto"
  | "cambridge_alevel"
  | "cambridge_igcse"
  | "cambridge_olevel"
  | "ap_collegeboard"
  | "aqa_uk"
  | "ib_diploma";

export type PaperArchetypeId =
  | "auto"
  | "mcq_elimination"
  | "structured_multipart"
  | "practical_atp"
  | "extended_frq_6mark"
  | "show_that_proof"
  | "diagram_graph_heavy";

export type WritingStyleId =
  | "goodnotes_hand"
  | "exam_ballpoint"
  | "bold_marker"
  | "clean_print"
  | "fountain_ink";

export type InkPaletteId =
  | "et_physics"
  | "classic_exam"
  | "viral_pencil"
  | "dark_chalkboard"
  | "pastel_notes";

export interface ExamBoardConfig {
  id: ExamBoardId;
  label: string;
  shortBadge: string;
  region: string;
  markTags: string[];
  sigFigRule: string;
  syllabusHints: string;
  promptRules: string;
}

export interface PaperArchetypeConfig {
  id: PaperArchetypeId;
  label: string;
  shortLabel: string;
  description: string;
  promptRules: string;
}

export interface WritingStyleConfig {
  id: WritingStyleId;
  label: string;
  shortLabel: string;
  description: string;
  fontFamily: string;
  headingFontFamily: string;
  mathScale: number;
  fontWeight: number;
  letterSpacing: string;
  lineHeight: number;
  italicTrap?: boolean;
  googleFontsCssUrl?: string;
}

export interface InkPaletteConfig {
  id: InkPaletteId;
  label: string;
  shortLabel: string;
  description: string;
  isDark: boolean;
  swatches: [string, string, string];
  frameBg: string;
  headerBg: string;
  headerBorder: string;
  headerTitle: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  cropCardBg: string;
  cropCardBorder: string;
  boardBg: string;
  boardPatternCss: string;
  boardBorder: string;
  coreInk: string;
  mutedInk: string;
  formulaInk: string;
  formulaBg: string;
  trapInk: string;
  trapBg: string;
  trapBorder: string;
  answerInk: string;
  answerBg: string;
  answerBorder: string;
  markTagBg: string;
  markTagBorder: string;
  markTagText: string;
  highlightFill: string;
  highlightBorder: string;
  stepAccentCycle: string[];
  planBg: string;
  planBorder: string;
  planDoneBg: string;
  planDoneText: string;
}

export const EXAM_BOARDS: ExamBoardConfig[] = [
  {
    id: "auto",
    label: "Auto-Detect Exam Board (CAIE / AP / AQA / IB)",
    shortBadge: "AUTO BOARD",
    region: "Global",
    markTags: ["[M1]", "[A1]", "[B1]"],
    sigFigRule: "Match the precision of the given data (typically 3 s.f. or exact fractions when requested).",
    syllabusHints: "Automatically infers Cambridge O/IGCSE/A-Level, AP, AQA, or IB conventions from the paper.",
    promptRules:
      "Inspect the question style and exam conventions. Use clean mark-scheme structure, state formulas clearly before substitution, preserve exact units, and highlight common examiner pitfalls.",
  },
  {
    id: "cambridge_alevel",
    label: "Cambridge AS & A Level (CAIE 9702 / 9709 / 9701 / 9700)",
    shortBadge: "CAIE A-LEVEL",
    region: "Cambridge International",
    markTags: ["[M1]", "[A1]", "[B1]", "[C1]"],
    sigFigRule: "Give final numerical answers to 2 or 3 significant figures matching the least-precise given value; include exact SI units.",
    syllabusHints: "9702 Physics, 9709 Math, 9701 Chem, 9700 Bio, 9708 Econ (Papers 1, 2, 3, 4, 5)",
    promptRules:
      "Follow official Cambridge International AS & A Level mark-scheme style (like top A-Level YouTube walkthroughs such as ET Physics): explain the underlying physical/mathematical principle FIRST before writing numbers, quote definitions using exact Cambridge phrasing, tag key working steps with [C1]/[M1]/[A1]/[B1], convert all quantities to SI units explicitly, and give final values to 2–3 s.f. with units.",
  },
  {
    id: "cambridge_igcse",
    label: "Cambridge IGCSE (0580 / 0625 / 0620 / 0610 / 0606)",
    shortBadge: "CAIE IGCSE",
    region: "Cambridge International",
    markTags: ["[M1]", "[A1]", "[B1]"],
    sigFigRule: "Non-exact answers to 3 significant figures (angles in degrees to 1 decimal place) unless specified.",
    syllabusHints: "0580 Math, 0625 Physics, 0620 Chem, 0610 Bio, 0606 Add Math (Core & Extended P1–P6)",
    promptRules:
      "Follow Cambridge IGCSE mark-scheme conventions: state the formula first for [M1]/[B1], show clear substitution before evaluating, round non-exact final answers to 3 significant figures (angles to 1 d.p.), and explicitly write units on the answer line.",
  },
  {
    id: "cambridge_olevel",
    label: "Cambridge O Level (4024 / 5054 / 5070 / 5090)",
    shortBadge: "CAIE O-LEVEL",
    region: "Cambridge International",
    markTags: ["[M1]", "[A1]", "[B1]"],
    sigFigRule: "Give non-exact numerical answers to 3 s.f. (angles to 1 d.p.) and show clear intermediate working for method marks.",
    syllabusHints: "4024 Math D, 5054 Physics, 5070 Chemistry, 5090 Biology (Papers 1, 2, 4 ATP)",
    promptRules:
      "Follow Cambridge O Level examiner standards: write concise, structured working that secures every [M1] method mark even if arithmetic slips, state exact definitions/laws, keep units consistent, and flag common O-Level exam traps (e.g. unit prefixes, rounding too early).",
  },
  {
    id: "ap_collegeboard",
    label: "AP — College Board (Physics 1/2/C, Calc AB/BC, Chem, Bio, Stats)",
    shortBadge: "AP EXAM",
    region: "United States / Global",
    markTags: ["[1 pt]", "[2 pts]", "[CER]"],
    sigFigRule: "AP Calculus: 3 decimal places rounded or truncated; AP Sciences: consistent significant figures & explicit units.",
    syllabusHints: "AP FRQ, MCQ, Quantitative/Qualitative Translation, Paragraph-Length Response",
    promptRules:
      "Follow College Board AP Scoring Guidelines: explicitly earn every [1 pt] rubric checkpoint, separate Claim → Evidence → Reasoning (CER) on conceptual parts, reference AP equation-sheet relationships clearly, show justification for every 'Justify' or 'Explain' prompt, and match AP precision rules (3 decimal places for AP Calculus).",
  },
  {
    id: "aqa_uk",
    label: "AQA — UK GCSE & A-Level (8463 / 8300 / 7408 / 7357)",
    shortBadge: "AQA UK",
    region: "United Kingdom",
    markTags: ["[M1]", "[A1]", "[B1]", "[L3]"],
    sigFigRule: "Match significant figures of given data or exact form as instructed; highlight command words (Calculate, Explain, Evaluate).",
    syllabusHints: "AQA GCSE & A-Level Physics, Maths, Chemistry, Biology (including 6-Mark Level of Response)",
    promptRules:
      "Follow AQA mark-scheme conventions: respect AQA command words strictly ('State' = brief fact, 'Explain' = cause + scientific mechanism, 'Evaluate' = balanced pros/cons + judgement), award [M1]/[A1]/[B1] on calculations, and structure 6-mark extended responses to hit Level 3 [L3] logical, linked scientific points.",
  },
  {
    id: "ib_diploma",
    label: "IB Diploma — HL & SL (Math AA/AI, Physics, Chem, Bio)",
    shortBadge: "IB DIPLOMA",
    region: "International Baccalaureate",
    markTags: ["[M1]", "[A1]", "[R1]", "[AG]"],
    sigFigRule: "All non-exact numerical answers must be given to 3 significant figures unless otherwise stated; cite IB Data Booklet formulas.",
    syllabusHints: "IB Paper 1 (MCQ/No-Calc), Paper 2 (Extended), Paper 3 (Data/Practical), HL & SL",
    promptRules:
      "Follow IB Diploma mark-scheme notation: cite the relevant IB Data Booklet formula, tag working with [M1] (method), [A1] (accuracy), [R1] (reasoning), and [AG] (Answer Given — never work backwards from the given result on 'Show that' prompts). Round non-exact answers to 3 significant figures and keep exact values in intermediate steps.",
  },
];

export const PAPER_ARCHETYPES: PaperArchetypeConfig[] = [
  {
    id: "auto",
    label: "Auto-Match Question Format",
    shortLabel: "Auto Format",
    description: "Automatically adapts to MCQ, Structured Multi-Part, Practical/ATP, 6-Mark FRQ, or Show-That.",
    promptRules:
      "Detect whether this specific question is MCQ (options A/B/C/D), Structured Multi-Part (a)(i)(ii), Practical/ATP, Extended 6-mark/FRQ, Show-That derivation, or Diagram/Graph analysis, and apply the optimal exam-solving workflow.",
  },
  {
    id: "mcq_elimination",
    label: "Paper 1 / MCQ — Fast Shortcut & Option Elimination (A/B/C/D)",
    shortLabel: "MCQ (A/B/C/D)",
    description: "Speedy ratio/concept shortcut plus live A/B/C/D distractor elimination & winning circle.",
    promptRules:
      "THIS IS A MULTIPLE-CHOICE (MCQ) QUESTION (like Cambridge 9702 Paper 11 / AP MCQ / IB Paper 1). Solve with exam speed: (1) identify the core formula or proportionality shortcut immediately, (2) explicitly eliminate wrong distractors (A/B/C/D) with crisp 3–8 word reasons, (3) populate the `mcq_elimination` object with every option A, B, C, D marked 'eliminated' or 'correct', and (4) conclude clearly with the winning letter and value.",
  },
  {
    id: "structured_multipart",
    label: "Paper 2 / Structured Multi-Part — Concept First + Mark Scheme",
    shortLabel: "Structured (P2/P4)",
    description: "ET Physics style: understand 'Why' first, solve (a)(i)(ii)(b) cleanly with [M1]/[A1] tags & traps.",
    promptRules:
      "THIS IS A STRUCTURED MULTI-PART QUESTION (like Cambridge 9702 Paper 22 / IGCSE P4 / AQA P2). Teach concept-first ('Why' before plugging numbers), label sub-parts clearly ((a)(i), (a)(ii), (b)...), show formula → substitution → exact unit answer, tag steps with mark-scheme badges ([M1]/[A1]/[B1]), and include a crisp `examiner_trap` warning about the #1 mistake students lose marks on.",
  },
  {
    id: "practical_atp",
    label: "Practical / ATP / Planning — Variables, Apparatus & Uncertainties",
    shortLabel: "Practical / ATP",
    description: "Structured IV/DV/Control variables, measurement precision, percentage uncertainty & improvements.",
    promptRules:
      "THIS IS A PRACTICAL / ATP / EXPERIMENTAL DESIGN QUESTION (Cambridge P3/P5/P6, AQA Required Practical, AP Experimental Design, IB Paper 3). Explicitly separate Independent Variable (IV), Dependent Variable (DV), Control Variables, Apparatus & Precision, Data/Graph Analysis (gradient, intercept, percentage uncertainty), and Realistic Experimental Improvements.",
  },
  {
    id: "extended_frq_6mark",
    label: "6-Mark / AP FRQ / IB Extended — Rubric & CER Checklist",
    shortLabel: "6-Mark / FRQ",
    description: "Level-of-Response / Claim-Evidence-Reasoning points mapped directly to rubric marks.",
    promptRules:
      "THIS IS AN EXTENDED RESPONSE / 6-MARK / AP FRQ QUESTION. Structure the solution into clear, logically linked marking points using Claim → Evidence → Reasoning (CER) / AQA Level 3 criteria. Every bulleted step must earn a distinct rubric mark ([1 pt] or [L1]/[L2]/[L3]/[B1]) with zero fluff.",
  },
  {
    id: "show_that_proof",
    label: "Show-That / Derivation — Zero Skipped Algebraic Steps",
    shortLabel: "Show-That / Proof",
    description: "Explicit rearrangement, unrounded intermediate value & [AG] Answer Given verification.",
    promptRules:
      "THIS IS A 'SHOW THAT' / DERIVATION / PROOF QUESTION. Never assume or work backwards from the target result. Show EVERY algebraic rearrangement and explicit numerical substitution, write the unrounded intermediate result (at least 1 extra significant figure) BEFORE showing it rounds to the target value, and tag the closing verification with [AG].",
  },
  {
    id: "diagram_graph_heavy",
    label: "Diagram / Circuit / Graph Heavy — Visual Feature Cues",
    shortLabel: "Diagram / Graph",
    description: "Reads coordinates, gradients, areas, vectors, or circuit nodes directly from the figure.",
    promptRules:
      "THIS IS A DIAGRAM / CIRCUIT / GRAPH ANALYSIS QUESTION. First anchor every reading directly to the visible diagram (e.g., axis labels, scale, gradient triangle, area under curve, circuit junction/loop, force directions), place tight highlights on the exact features being read, then execute the calculations cleanly.",
  },
];

export const WRITING_STYLES: WritingStyleConfig[] = [
  {
    id: "goodnotes_hand",
    label: "ET Physics Neat Hand (iPad GoodNotes)",
    shortLabel: "GoodNotes Hand",
    description: "Warm, ultra-legible neat tablet stylus handwriting inspired by top A-Level walkthrough channels.",
    fontFamily: "'Patrick Hand', 'Kalam', 'Caveat', 'Segoe Print', cursive, sans-serif",
    headingFontFamily: "'Kalam', 'Patrick Hand', 'Inter', sans-serif",
    mathScale: 1.02,
    fontWeight: 600,
    letterSpacing: "0.01em",
    lineHeight: 1.38,
    italicTrap: false,
    googleFontsCssUrl:
      "https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=Patrick+Hand&family=Inter:wght@600;700;800&display=swap",
  },
  {
    id: "exam_ballpoint",
    label: "Real Exam Ballpoint / Gel Pen",
    shortLabel: "Exam Ballpoint",
    description: "Natural slim ink-pen handwriting like writing directly onto a Cambridge or AQA exam booklet.",
    fontFamily: "'Kalam', 'Indie Flower', 'Bradley Hand', cursive, sans-serif",
    headingFontFamily: "'Inter', system-ui, sans-serif",
    mathScale: 0.98,
    fontWeight: 500,
    letterSpacing: "0.012em",
    lineHeight: 1.42,
    italicTrap: true,
    googleFontsCssUrl:
      "https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=Inter:wght@600;700;800&display=swap",
  },
  {
    id: "bold_marker",
    label: "Bold Felt-Tip / Study Marker",
    shortLabel: "Study Marker",
    description: "Thick, high-impact whiteboard marker lettering that pops clearly on mobile Shorts & YouTube.",
    fontFamily: "'Fredoka', 'Patrick Hand', 'Inter', sans-serif",
    headingFontFamily: "'Fredoka', 'Inter', sans-serif",
    mathScale: 1.05,
    fontWeight: 600,
    letterSpacing: "0.015em",
    lineHeight: 1.35,
    italicTrap: false,
    googleFontsCssUrl:
      "https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Inter:wght@600;700;800&display=swap",
  },
  {
    id: "clean_print",
    label: "Clean Whiteboard / Textbook Print",
    shortLabel: "Textbook Print",
    description: "Crisp modern geometric sans typography for maximum readability on dense algebra and formulas.",
    fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    headingFontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
    mathScale: 1.0,
    fontWeight: 600,
    letterSpacing: "0em",
    lineHeight: 1.38,
    italicTrap: false,
    googleFontsCssUrl:
      "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap",
  },
  {
    id: "fountain_ink",
    label: "Classic Fountain Pen (Academic & RTL)",
    shortLabel: "Fountain Ink",
    description: "Refined academic serif & calligraphic flow with crisp Arabic/Urdu RTL elegance.",
    fontFamily: "'Newsreader', 'Noto Naskh Arabic', 'Georgia', serif",
    headingFontFamily: "'Newsreader', 'Inter', Georgia, serif",
    mathScale: 1.02,
    fontWeight: 600,
    letterSpacing: "0.005em",
    lineHeight: 1.44,
    italicTrap: true,
    googleFontsCssUrl:
      "https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,500;0,600;0,700;1,500&family=Noto+Naskh+Arabic:wght@500;700&family=Inter:wght@600;700&display=swap",
  },
];

export const INK_PALETTES: InkPaletteConfig[] = [
  {
    id: "et_physics",
    label: "ET Physics GoodNotes (Navy / Coral / Emerald)",
    shortLabel: "ET GoodNotes",
    description: "Deep navy working, coral-red traps & cues, yellow/cyan highlights, emerald final box & marks.",
    isDark: false,
    swatches: ["#1E3A8A", "#DC2626", "#059669"],
    frameBg: "#EFF3F9",
    headerBg: "#FFFFFF",
    headerBorder: "#D7E0EC",
    headerTitle: "#0F172A",
    badgeBg: "#EEF2FF",
    badgeBorder: "#C7D2FE",
    badgeText: "#1E3A8A",
    cropCardBg: "#FFFFFF",
    cropCardBorder: "#CBD5E1",
    boardBg: "#FCFDFE",
    boardPatternCss:
      "radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)",
    boardBorder: "#CBD5E1",
    coreInk: "#0F1E46",
    mutedInk: "#475569",
    formulaInk: "#1D4ED8",
    formulaBg: "#EFF6FF",
    trapInk: "#B91C1C",
    trapBg: "#FEF2F2",
    trapBorder: "#FCA5A5",
    answerInk: "#065F46",
    answerBg: "#ECFDF5",
    answerBorder: "#10B981",
    markTagBg: "#ECFDF5",
    markTagBorder: "#6EE7B7",
    markTagText: "#047857",
    highlightFill: "rgba(250, 204, 21, 0.34)",
    highlightBorder: "rgba(234, 179, 8, 0.92)",
    stepAccentCycle: ["#1E3A8A", "#1D4ED8", "#0F766E", "#7C3AED", "#B45309"],
    planBg: "#F8FAFC",
    planBorder: "#E2E8F0",
    planDoneBg: "#DCFCE7",
    planDoneText: "#166534",
  },
  {
    id: "classic_exam",
    label: "Classic Exam Booklet (Royal Blue / Red / Green)",
    shortLabel: "Classic Exam",
    description: "Authentic royal-blue ballpoint working on ruled paper, crimson formulas/traps, forest-green final box.",
    isDark: false,
    swatches: ["#1D4ED8", "#BE123C", "#15803D"],
    frameBg: "#F4F1EA",
    headerBg: "#FFFDF9",
    headerBorder: "#E2DDD2",
    headerTitle: "#1E293B",
    badgeBg: "#DBEAFE",
    badgeBorder: "#93C5FD",
    badgeText: "#1D4ED8",
    cropCardBg: "#FFFFFF",
    cropCardBorder: "#D6D1C4",
    boardBg: "#FFFDF8",
    boardPatternCss:
      "repeating-linear-gradient(to bottom, transparent 0px, transparent 35px, rgba(59, 130, 246, 0.12) 35px, rgba(59, 130, 246, 0.12) 36px)",
    boardBorder: "#D6D1C4",
    coreInk: "#173A8A",
    mutedInk: "#57534E",
    formulaInk: "#BE123C",
    formulaBg: "#FFF1F2",
    trapInk: "#9F1239",
    trapBg: "#FFF1F2",
    trapBorder: "#FDA4AF",
    answerInk: "#14532D",
    answerBg: "#F0FDF4",
    answerBorder: "#16A34A",
    markTagBg: "#FEF2F2",
    markTagBorder: "#FCA5A5",
    markTagText: "#B91C1C",
    highlightFill: "rgba(253, 224, 71, 0.36)",
    highlightBorder: "rgba(217, 119, 6, 0.90)",
    stepAccentCycle: ["#1D4ED8", "#1E40AF", "#BE123C", "#15803D"],
    planBg: "#FAF8F3",
    planBorder: "#E7E2D6",
    planDoneBg: "#DCFCE7",
    planDoneText: "#15803D",
  },
  {
    id: "viral_pencil",
    label: "Viral Color-Pencil Multi-Accent",
    shortLabel: "Color-Pencil",
    description: "Vibrant rotating coral, indigo, teal, violet & amber pencil colors per step for high engagement.",
    isDark: false,
    swatches: ["#E11D48", "#0D9488", "#7C3AED"],
    frameBg: "#FAF6EF",
    headerBg: "#FFFDF9",
    headerBorder: "#EAE0D0",
    headerTitle: "#18181B",
    badgeBg: "#FFF1F2",
    badgeBorder: "#FECDD3",
    badgeText: "#BE123C",
    cropCardBg: "#FFFFFF",
    cropCardBorder: "#E2D9C8",
    boardBg: "#FFFEFA",
    boardPatternCss:
      "radial-gradient(rgba(168, 162, 158, 0.24) 1px, transparent 1px)",
    boardBorder: "#E2D9C8",
    coreInk: "#1E1B4B",
    mutedInk: "#52525B",
    formulaInk: "#7C3AED",
    formulaBg: "#F5F3FF",
    trapInk: "#C2410C",
    trapBg: "#FFF7ED",
    trapBorder: "#FDBA74",
    answerInk: "#0F766E",
    answerBg: "#F0FDFA",
    answerBorder: "#14B8A6",
    markTagBg: "#F5F3FF",
    markTagBorder: "#C4B5FD",
    markTagText: "#6D28D9",
    highlightFill: "rgba(251, 146, 60, 0.28)",
    highlightBorder: "rgba(234, 88, 12, 0.90)",
    stepAccentCycle: ["#E11D48", "#0D9488", "#7C3AED", "#D97706", "#2563EB"],
    planBg: "#FDFBF7",
    planBorder: "#E7DFD1",
    planDoneBg: "#CCFBF1",
    planDoneText: "#0F766E",
  },
  {
    id: "dark_chalkboard",
    label: "Dark Chalkboard Studio (Night Board)",
    shortLabel: "Dark Board",
    description: "Deep matte slate board with crisp white & ice-blue chalk working, amber traps, and mint answers.",
    isDark: true,
    swatches: ["#38BDF8", "#FBBF24", "#34D399"],
    frameBg: "#0B1120",
    headerBg: "#111827",
    headerBorder: "#1F2937",
    headerTitle: "#F8FAFC",
    badgeBg: "rgba(56, 189, 248, 0.14)",
    badgeBorder: "rgba(56, 189, 248, 0.40)",
    badgeText: "#7DD3FC",
    cropCardBg: "#FFFFFF",
    cropCardBorder: "#334155",
    boardBg: "#0F172A",
    boardPatternCss:
      "radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)",
    boardBorder: "#1E293B",
    coreInk: "#F1F5F9",
    mutedInk: "#94A3B8",
    formulaInk: "#38BDF8",
    formulaBg: "rgba(56, 189, 248, 0.12)",
    trapInk: "#FCD34D",
    trapBg: "rgba(245, 158, 11, 0.14)",
    trapBorder: "rgba(251, 191, 36, 0.45)",
    answerInk: "#6EE7B7",
    answerBg: "rgba(16, 185, 129, 0.14)",
    answerBorder: "#10B981",
    markTagBg: "rgba(52, 211, 153, 0.16)",
    markTagBorder: "rgba(52, 211, 153, 0.45)",
    markTagText: "#6EE7B7",
    highlightFill: "rgba(56, 189, 248, 0.30)",
    highlightBorder: "rgba(14, 165, 233, 0.92)",
    stepAccentCycle: ["#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#FB7185"],
    planBg: "#111C33",
    planBorder: "#1E293B",
    planDoneBg: "rgba(16, 185, 129, 0.22)",
    planDoneText: "#6EE7B7",
  },
  {
    id: "pastel_notes",
    label: "Pastel Study Notes (Charcoal / Coral / Mint)",
    shortLabel: "Pastel Notes",
    description: "Gentle warm-cream study sheet with charcoal ink, coral formulas, lavender marks & mint highlights.",
    isDark: false,
    swatches: ["#334155", "#F43F5E", "#10B981"],
    frameBg: "#F7F4F9",
    headerBg: "#FFFFFF",
    headerBorder: "#E9E3EE",
    headerTitle: "#1E293B",
    badgeBg: "#F3E8FF",
    badgeBorder: "#D8B4FE",
    badgeText: "#6B21A8",
    cropCardBg: "#FFFFFF",
    cropCardBorder: "#E4DCEB",
    boardBg: "#FFFDFA",
    boardPatternCss:
      "radial-gradient(rgba(192, 132, 252, 0.18) 1px, transparent 1px)",
    boardBorder: "#E4DCEB",
    coreInk: "#27303F",
    mutedInk: "#64748B",
    formulaInk: "#E11D48",
    formulaBg: "#FFF1F2",
    trapInk: "#B45309",
    trapBg: "#FFFBEB",
    trapBorder: "#FCD34D",
    answerInk: "#065F46",
    answerBg: "#ECFDF5",
    answerBorder: "#34D399",
    markTagBg: "#F3E8FF",
    markTagBorder: "#D8B4FE",
    markTagText: "#7E22CE",
    highlightFill: "rgba(244, 114, 182, 0.25)",
    highlightBorder: "rgba(219, 39, 119, 0.85)",
    stepAccentCycle: ["#6B21A8", "#E11D48", "#0F766E", "#2563EB", "#D97706"],
    planBg: "#FAF7FC",
    planBorder: "#E9E3EE",
    planDoneBg: "#D1FAE5",
    planDoneText: "#065F46",
  },
];

export function normalizeExamBoardId(value?: string | null): ExamBoardId {
  const s = (value || "").toLowerCase().trim();
  if (s === "cambridge_alevel" || s === "alevel" || s === "a_level" || s === "caie_alevel") {
    return "cambridge_alevel";
  }
  if (s === "cambridge_igcse" || s === "igcse" || s === "caie_igcse") {
    return "cambridge_igcse";
  }
  if (s === "cambridge_olevel" || s === "olevel" || s === "o_level" || s === "caie_olevel") {
    return "cambridge_olevel";
  }
  if (s === "ap_collegeboard" || s === "ap" || s === "collegeboard" || s === "college_board") {
    return "ap_collegeboard";
  }
  if (s === "aqa_uk" || s === "aqa") {
    return "aqa_uk";
  }
  if (s === "ib_diploma" || s === "ib" || s === "ibo") {
    return "ib_diploma";
  }
  return "auto";
}

export function normalizePaperArchetypeId(value?: string | null): PaperArchetypeId {
  const s = (value || "").toLowerCase().trim();
  if (s === "mcq_elimination" || s === "mcq" || s === "paper1" || s === "multiple_choice") {
    return "mcq_elimination";
  }
  if (s === "structured_multipart" || s === "structured" || s === "paper2" || s === "paper4") {
    return "structured_multipart";
  }
  if (s === "practical_atp" || s === "practical" || s === "atp" || s === "lab") {
    return "practical_atp";
  }
  if (s === "extended_frq_6mark" || s === "frq" || s === "6mark" || s === "essay") {
    return "extended_frq_6mark";
  }
  if (s === "show_that_proof" || s === "show_that" || s === "proof" || s === "derivation") {
    return "show_that_proof";
  }
  if (s === "diagram_graph_heavy" || s === "diagram" || s === "graph") {
    return "diagram_graph_heavy";
  }
  return "auto";
}

export function normalizeWritingStyleId(value?: string | null): WritingStyleId {
  const s = (value || "").toLowerCase().trim();
  if (
    s === "goodnotes_hand" ||
    s === "exam_ballpoint" ||
    s === "bold_marker" ||
    s === "clean_print" ||
    s === "fountain_ink"
  ) {
    return s;
  }
  return "goodnotes_hand";
}

export function normalizeInkPaletteId(value?: string | null): InkPaletteId {
  const s = (value || "").toLowerCase().trim();
  if (
    s === "et_physics" ||
    s === "classic_exam" ||
    s === "viral_pencil" ||
    s === "dark_chalkboard" ||
    s === "pastel_notes"
  ) {
    return s;
  }
  return "et_physics";
}

export function getExamBoardConfig(id?: string | null): ExamBoardConfig {
  const norm = normalizeExamBoardId(id);
  return EXAM_BOARDS.find((b) => b.id === norm) || EXAM_BOARDS[0];
}

export function getPaperArchetypeConfig(id?: string | null): PaperArchetypeConfig {
  const norm = normalizePaperArchetypeId(id);
  return PAPER_ARCHETYPES.find((a) => a.id === norm) || PAPER_ARCHETYPES[0];
}

export function getWritingStyleConfig(id?: string | null): WritingStyleConfig {
  const norm = normalizeWritingStyleId(id);
  return WRITING_STYLES.find((w) => w.id === norm) || WRITING_STYLES[0];
}

export function getInkPaletteConfig(id?: string | null): InkPaletteConfig {
  const norm = normalizeInkPaletteId(id);
  return INK_PALETTES.find((p) => p.id === norm) || INK_PALETTES[0];
}

/** Fast deterministic board & archetype hint from paper title/filename/header text */
export function detectExamBoardFromText(text: string): {
  board: ExamBoardId;
  archetype: PaperArchetypeId;
} {
  const raw = (text || "").toLowerCase();
  const t = raw.replace(/[_/.-]+/g, " ");
  let board: ExamBoardId = "auto";
  if (
    /\b(970[0-9]|9231|9618|as\s*&?\s*a\s*level|a\s+level)\b/.test(t) &&
    /cambridge|ucles|caie|970[0-9]|9231|9618/.test(t)
  ) {
    board = "cambridge_alevel";
  } else if (/\b(0580|0625|0620|0610|0606|0607|0478|igcse)\b/.test(t)) {
    board = "cambridge_igcse";
  } else if (/\b(4024|5054|5070|5090|4037|o\s+level)\b/.test(t)) {
    board = "cambridge_olevel";
  } else if (
    /\b(college\s*board|ap\s+(physics|calculus|chemistry|biology|statistics|micro|macro|computer)|frq)\b/.test(
      t
    )
  ) {
    board = "ap_collegeboard";
  } else if (/\b(aqa|846[1-4]|8300|740[78]|7357|7405)\b/.test(t)) {
    board = "aqa_uk";
  } else if (
    /\b(international\s+baccalaureate|\bib\b\s+(hl|sl|diploma|math|mathematics|physics|chem|chemistry|bio|biology))\b/.test(
      t
    ) ||
    /\b[mn]\d{2}\/[45]\//.test(raw)
  ) {
    board = "ib_diploma";
  }

  let archetype: PaperArchetypeId = "auto";
  if (
    /\b(paper\s*1[123]?|p1[123]?|qp\s*1[123]?|multiple\s*choice|\bmcq\b)\b/.test(t) ||
    /\b970[0-9]\s+1[1-3]\b/.test(t) ||
    /\b0625\s+[12][1-3]\b/.test(t)
  ) {
    archetype = "mcq_elimination";
  } else if (
    /\b(paper\s*[356][1-6]?|qp\s*[356][1-6]?|alternative\s+to\s+practical|\batp\b|planning\s+and\s+evaluation|practical\s+test)\b/.test(
      t
    )
  ) {
    archetype = "practical_atp";
  } else if (
    /\b(paper\s*[24][123]?|p2[123]?|p4[123]?|qp\s*[24][123]?|structured\s+questions)\b/.test(t)
  ) {
    archetype = "structured_multipart";
  } else if (/\b(free\s*response|\bfrq\b|6\s*mark|extended\s+response)\b/.test(t)) {
    archetype = "extended_frq_6mark";
  }

  return { board, archetype };
}

export function buildExamBoardPromptGuidance(opts: {
  examBoard?: ExamBoardId | string | null;
  paperArchetype?: PaperArchetypeId | string | null;
  showMarkBadges?: boolean;
  questionText?: string;
}): {
  boardConfig: ExamBoardConfig;
  archetypeConfig: PaperArchetypeConfig;
  badgeLabel: string;
  guidanceBlock: string;
} {
  let boardId = normalizeExamBoardId(opts.examBoard);
  let archetypeId = normalizePaperArchetypeId(opts.paperArchetype);

  if ((boardId === "auto" || archetypeId === "auto") && opts.questionText) {
    const inferred = detectExamBoardFromText(opts.questionText);
    if (boardId === "auto" && inferred.board !== "auto") boardId = inferred.board;
    if (archetypeId === "auto" && inferred.archetype !== "auto") archetypeId = inferred.archetype;
    // Also detect MCQ inline if A/B/C/D options appear in question text
    if (
      archetypeId === "auto" &&
      /(?:^|\n|\s)A[\).\s].+(?:\n|\s)B[\).\s].+(?:\n|\s)C[\).\s].+(?:\n|\s)D[\).\s]/is.test(
        opts.questionText
      )
    ) {
      archetypeId = "mcq_elimination";
    } else if (archetypeId === "auto" && /\bshow\s+that\b/i.test(opts.questionText)) {
      archetypeId = "show_that_proof";
    }
  }

  const boardConfig = getExamBoardConfig(boardId);
  const archetypeConfig = getPaperArchetypeConfig(archetypeId);
  const badgeParts = [
    boardConfig.id !== "auto" ? boardConfig.shortBadge : "",
    archetypeConfig.id !== "auto" ? archetypeConfig.shortLabel : "",
  ].filter(Boolean);
  const badgeLabel = badgeParts.join(" · ") || "EXAM SOLUTION";

  const showMarks = opts.showMarkBadges !== false;
  const markGuidance = showMarks
    ? `MARK-SCHEME BADGES ENABLED: For each working step in \`step_meta\`, attach the authentic ${boardConfig.shortBadge} mark code from ${boardConfig.markTags.join(", ")} (or "" if purely transitional) and a semantic ink tone ("core" | "formula" | "trap" | "answer").`
    : `MARK-SCHEME BADGES HIDDEN: You may leave \`step_meta[].mark_tag\` empty, focusing purely on clear teaching flow.`;

  const guidanceBlock = [
    `=== EXAM BOARD & PAPER ARCHETYPE PROFILE ===`,
    `EXAM BOARD: ${boardConfig.label}`,
    `BOARD RULES: ${boardConfig.promptRules}`,
    `SIGNIFICANT FIGURES & UNITS: ${boardConfig.sigFigRule}`,
    `PAPER FORMAT ARCHETYPE: ${archetypeConfig.label}`,
    `ARCHETYPE WORKFLOW: ${archetypeConfig.promptRules}`,
    markGuidance,
    `STRATEGY PLAN: Always populate \`strategy_plan\` with 2 to 4 crisp, plain-English action items showing HOW to crack this question (Understand -> Plan -> Solve).`,
    `EXAMINER TRAP: When relevant, populate \`examiner_trap\` with ONE concise sentence naming the #1 mistake students make on this exact question type (or "" if none).`,
  ].join("\n");

  return { boardConfig, archetypeConfig, badgeLabel, guidanceBlock };
}
