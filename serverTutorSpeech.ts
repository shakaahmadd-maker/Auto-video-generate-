/**
 * Human-Tutor Speech Normalization & Variable Breathing Pause Engine
 *
 * Ensures neural TTS voices sound like a genuine STEM classroom tutor:
 *  - Converts Roman numeral sub-parts so "(b)(i)" is spoken as "part b, one" (never "part bi" or "part biv").
 *  - Normalizes common physics/math SI units, symbols, and powers for natural pronunciation.
 *  - Computes context-aware human pauses between beats (opening breath, thinking pause after reading,
 *    calm gaps between working steps, confirmation pause before Examiner Note, and 1.5s closing breath).
 */

const ROMAN_SUBPART_WORDS: Record<string, string> = {
  i: "one",
  ii: "two",
  iii: "three",
  iv: "four",
  v: "five",
  vi: "six",
};

/**
 * Normalizes spoken narration text strictly for TTS synthesis (does NOT modify displayed ink).
 * Preserves Arabic/Urdu/non-Latin scripts completely untouched.
 */
export function normalizeTutorSpeechForTts(rawText: string, narrationLanguage = "English"): string {
  const input = String(rawText || "").trim();
  if (!input) return "";

  let s = input
    // Strip markdown noise or bracketed stage directions
    .replace(/[*_`#]/g, "")
    .replace(/\[(?:M\d|A\d|B\d|C\d|AG|pause|beat[^\]]*)\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  // Only apply English STEM phonetic rewrites when narration is English (or mixed English)
  const isEnglishLike =
    !narrationLanguage ||
    /english/i.test(narrationLanguage) ||
    !/[\u0600-\u06FF\u0900-\u097F\u4E00-\u9FFF]/.test(s);

  if (!isEnglishLike) {
    return s;
  }

  // 1. Fix multi-part exam labels: "(b)(i)", "part b(ii)", "part bi", "part bii", "part biv", "part ai", "part ci"
  s = s.replace(
    /\b(?:part\s+)?\(?([a-f])\)?\s*\(\s*(i{1,3}|iv|v|vi)\s*\)/gi,
    (_m, letter: string, roman: string) => {
      const word = ROMAN_SUBPART_WORDS[roman.toLowerCase()] || roman;
      return `part ${letter.toLowerCase()}, ${word}`;
    }
  );
  s = s.replace(
    /\b(parts?\s+)([a-f])(i{1,3}|iv)\b/gi,
    (_m, prefix: string, letter: string, roman: string) => {
      const word = ROMAN_SUBPART_WORDS[roman.toLowerCase()] || roman;
      return `${prefix}${letter.toLowerCase()}, ${word}`;
    }
  );
  s = s.replace(
    /\b(?:part\s+)\(\s*([a-f])\s*\)/gi,
    (_m, letter: string) => `part ${letter.toLowerCase()}`
  );
  s = s.replace(
    /\(\s*(i{1,3}|iv|v)\s*\)/gi,
    (_m, roman: string) => `part ${ROMAN_SUBPART_WORDS[roman.toLowerCase()] || roman}`
  );

  // 2. Clean physics / math units that TTS reads awkwardly
  s = s
    .replace(/\bm\s*s\s*\^?\s*[−-]2\b/g, "meters per second squared")
    .replace(/\bm\s*s\s*\^?\s*[−-]1\b/g, "meters per second")
    .replace(/\bm\s*\/\s*s\^?2\b/g, "meters per second squared")
    .replace(/\bm\s*\/\s*s\b/g, "meters per second")
    .replace(/\bkg\s*m\s*s\s*\^?\s*[−-]1\b/g, "kilogram meters per second")
    .replace(/\bkg\s*m\s*s\s*\^?\s*[−-]2\b/g, "kilogram meters per second squared")
    .replace(/\bkg\s*m\s*\^?\s*[−-]3\b/g, "kilograms per cubic meter")
    .replace(/\b(\d+(?:\.\d+)?)\s*kPa\b/g, "$1 kilopascals")
    .replace(/\b(\d+(?:\.\d+)?)\s*GPa\b/g, "$1 gigapascals")
    .replace(/\b(\d+(?:\.\d+)?)\s*MPa\b/g, "$1 megapascals")
    .replace(/\b(\d+(?:\.\d+)?)\s*kN\b/g, "$1 kilonewtons")
    .replace(/\b(\d+(?:\.\d+)?)\s*kW\b/g, "$1 kilowatts")
    .replace(/\b(\d+(?:\.\d+)?)\s*kJ\b/g, "$1 kilojoules")
    .replace(/\b(\d+(?:\.\d+)?)\s*mA\b/g, "$1 milliamperes")
    .replace(/\b(\d+(?:\.\d+)?)\s*cm\b/g, "$1 centimeters")
    .replace(/\b(\d+(?:\.\d+)?)\s*mm\b/g, "$1 millimeters")
    .replace(/\b(\d+(?:\.\d+)?)\s*Hz\b/g, "$1 hertz")
    .replace(/\b(\d+(?:\.\d+)?)\s*Ω\b/g, "$1 ohms")
    .replace(/\b(\d+(?:\.\d+)?)\s*°\b/g, "$1 degrees")
    .replace(/×\s*10\^?\s*([−-]?\d+)/g, " times ten to the power of $1")
    .replace(/\bE_k\b/g, "E k")
    .replace(/\bF_D\b/g, "F D")
    .replace(/\bR_T\b/g, "R T")
    .replace(/\bI_1\b/g, "I one")
    .replace(/\bI_2\b/g, "I two")
    .replace(/\bR_1\b/g, "R one")
    .replace(/\bR_2\b/g, "R two")
    .replace(/\bΔp\b/g, "change in momentum")
    .replace(/\bΔt\b/g, "change in time")
    .replace(/\bΔL\b/g, "extension delta L")
    .replace(/θ/g, "theta")
    .replace(/λ/g, "lambda")
    .replace(/ρ/g, "rho")
    .replace(/σ/g, "sigma")
    .replace(/ε/g, "epsilon")
    .replace(/Ω/g, "ohms")
    .replace(/∝/g, " is proportional to ")
    .replace(/⇒|→/g, ", so ")
    .replace(/\bp\.d\./gi, "potential difference")
    .replace(/\be\.m\.f\./gi, "E M F")
    .replace(/\bs\.f\./gi, "significant figures");

  return s.replace(/\s+/g, " ").trim();
}

export type TutorBeatKind =
  | "intro"
  | "read_line"
  | "hint"
  | "question"
  | "step"
  | "work_step"
  | "diagram"
  | "answer"
  | "final_answer"
  | "examiner_note"
  | "takeaway"
  | string;

/**
 * Computes human-tutor breathing pause durations (in seconds) after each beat:
 *  - Opening/reading beats -> 0.85s thinking pause before picking up the pen (or 0.55s between consecutive reading lines)
 *  - Working steps -> 0.62s natural classroom pause so students digest each calculation
 *  - Final answer -> 0.78s confirmation pause before reading the Examiner Note
 *  - Final beat (Examiner Note / closing beat) -> 1.50s breathing silence before smooth crossfade to next question
 */
export function computeHumanTutorPausesSec(beatKinds: TutorBeatKind[]): number[] {
  const n = beatKinds.length;
  if (n === 0) return [];
  return beatKinds.map((kind, idx) => {
    const k = String(kind || "").toLowerCase();
    const isLast = idx === n - 1;
    if (isLast) {
      return 1.5; // 1.5s closing breathing pause + smooth crossfade into next question
    }
    const nextK = String(beatKinds[idx + 1] || "").toLowerCase();
    const isReading = k === "intro" || k === "read_line" || k === "question" || k === "hint";
    const nextIsReading = nextK === "read_line" || nextK === "hint";

    if (isReading && !nextIsReading) {
      return 0.85; // Deliberate tutor thinking pause after reading the question before writing!
    }
    if (isReading && nextIsReading) {
      return 0.52; // Calm line-by-line breath while reading printed paper
    }
    if (k === "answer" || k === "final_answer") {
      return 0.78; // Let the boxed final answer sink in before voicing the Examiner Note
    }
    if (k === "examiner_note" || k === "takeaway") {
      return 1.35;
    }
    return 0.62; // Comfortable pause between individual calculation steps
  });
}

/**
 * Builds a warm, natural spoken closing line for the bottom Examiner Note if the AI
 * produced `examiner_trap` without adding a dedicated spoken beat for it.
 */
export function buildSpokenExaminerNoteLine(
  examinerTrap: string,
  narrationLanguage = "English"
): string {
  const clean = String(examinerTrap || "")
    .replace(/^(?:note|tip|examiner\s+note|examiner\s+tip)\s*:\s*/i, "")
    .trim();
  if (!clean) return "";
  if (/english/i.test(narrationLanguage || "English")) {
    return `Before we move on, keep this important examiner note in mind: ${clean}`;
  }
  return clean;
}
