import type { CustomTemplateRecord } from "../types";
import {
  BUILTIN_MOTION_TEMPLATES,
  TEMPLATE_ASPECT_RATIOS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_COLOR_PRESETS,
  TEMPLATE_EFFECTS,
  type MotionTemplateDef,
  type TemplateAspectRatio,
  type TemplateCategoryId,
  type TemplateEffectId,
  type TemplateFieldSchema,
  type TemplatePalette,
} from "./motionTemplatesCatalog";

export {
  BUILTIN_MOTION_TEMPLATES,
  TEMPLATE_ASPECT_RATIOS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_COLOR_PRESETS,
  TEMPLATE_EFFECTS,
  type MotionTemplateDef,
  type TemplateAspectRatio,
  type TemplateCategoryId,
  type TemplateEffectId,
  type TemplateFieldSchema,
  type TemplatePalette,
};

export interface TemplateCompileOptions {
  aspectRatio: TemplateAspectRatio;
  palette: TemplatePalette;
  durationSec: number;
  speed: number; // 0.5 .. 2.0
  effect: TemplateEffectId;
  showBrandWatermark?: boolean;
  channelName?: string;
  brandLogoDataUrl?: string | null;
}

export interface ParsedCsvRow {
  rowIndex: number;
  title: string;
  values: Record<string, string>;
  narration?: string;
  durationSec?: number;
  accentColor?: string;
  bgColor?: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeImageSrc(raw: string): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) {
    return s;
  }
  return "";
}

function normalizeHex(color: string, fallback: string): string {
  const c = String(color || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

function replaceStrictPlaceholders(
  rawHtml: string,
  values: Record<string, string>,
  imageKeys: Set<string>,
): string {
  return rawHtml.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = values[key] ?? "";
    if (imageKeys.has(key)) {
      return sanitizeImageSrc(val);
    }
    return escapeHtml(val);
  });
}

const SHARED_RUNTIME_JS = `
(function(){
  // 1. Optional images with graceful SVG/initials fallback
  document.querySelectorAll('.js-opt-img').forEach(function(img){
    var src = (img.getAttribute('src') || '').trim();
    var parent = img.parentElement;
    var fb = parent ? parent.querySelector('.js-img-fallback') : null;
    if (!src) {
      img.style.display = 'none';
      if (fb) fb.style.display = 'flex';
    } else {
      img.style.display = 'block';
      if (fb) fb.style.display = 'none';
    }
  });

  // 2. Clean typographic math formatter (^superscript, _subscript, operators)
  document.querySelectorAll('.js-math').forEach(function(el){
    var txt = el.textContent || '';
    var esc = txt.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    esc = esc
      .replace(/\\^\\{([^}]+)\\}/g, '<sup>$1</sup>')
      .replace(/\\^(-?[0-9a-zA-Z]+)/g, '<sup>$1</sup>')
      .replace(/_\\{([^}]+)\\}/g, '<sub>$1</sub>')
      .replace(/_([0-9a-zA-Z]+)/g, '<sub>$1</sub>')
      .replace(/->/g, '→')
      .replace(/<=/g, '≤')
      .replace(/>=/g, '≥')
      .replace(/\\+-/g, '±');
    el.innerHTML = esc;
  });

  // 3. Offline syntax highlighter for Code Snippet template
  document.querySelectorAll('.js-code').forEach(function(el){
    var code = el.textContent || '';
    var esc = code.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    var kwRe = /\\b(def|return|for|in|if|else|elif|import|from|class|const|let|var|function|async|await|print|SELECT|FROM|WHERE|int|float|void|true|false|None|null)\\b/g;
    esc = esc
      .replace(/(#[^\\n]*|\\/\\/[^\\n]*)/g, '<span class="cmt">$1</span>')
      .replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, '<span class="str">$1</span>')
      .replace(/\\b(\\d+(?:\\.\\d+)?)\\b/g, '<span class="num">$1</span>')
      .replace(kwRe, '<span class="kw">$1</span>');
    el.innerHTML = esc;
  });

  // 4. Inline animated SVG Bar / Line / Pie charts
  document.querySelectorAll('.js-chart').forEach(function(host){
    var type = (host.getAttribute('data-type') || 'bar').toLowerCase();
    var unit = host.getAttribute('data-unit') || '';
    var raw = host.getAttribute('data-values') || '';
    var pts = raw.split(',').map(function(p){
      var parts = p.split(':');
      return { label: (parts[0] || '').trim(), val: parseFloat(parts[1] || '0') || 0 };
    }).filter(function(p){ return p.label.length > 0; });
    if (!pts.length) pts = [{label:'A',val:40},{label:'B',val:75},{label:'C',val:92}];
    var maxVal = Math.max.apply(null, pts.map(function(p){ return p.val; }).concat([1]));
    var W = 680, H = 340, padL = 44, padR = 24, padT = 38, padB = 54;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var svg = '';
    if (type === 'pie') {
      var sum = pts.reduce(function(a,b){ return a + Math.max(0, b.val); }, 0) || 1;
      var cx = 210, cy = 170, r = 122, start = -Math.PI / 2;
      var colors = ['var(--accent)', '#38BDF8', '#A855F7', '#F59E0B', '#10B981', '#F43F5E'];
      var paths = '', legend = '';
      pts.forEach(function(p, idx){
        var ang = (Math.max(0, p.val) / sum) * Math.PI * 2;
        var x1 = cx + r * Math.cos(start), y1 = cy + r * Math.sin(start);
        var x2 = cx + r * Math.cos(start + ang), y2 = cy + r * Math.sin(start + ang);
        var large = ang > Math.PI ? 1 : 0;
        var col = colors[idx % colors.length];
        paths += '<path d="M'+cx+','+cy+' L'+x1.toFixed(1)+','+y1.toFixed(1)+' A'+r+','+r+' 0 '+large+',1 '+x2.toFixed(1)+','+y2.toFixed(1)+' Z" fill="'+col+'" opacity="0.92"/>';
        var ly = 64 + idx * 44;
        legend += '<rect x="380" y="'+(ly-14)+'" width="18" height="18" rx="4" fill="'+col+'"/><text x="410" y="'+ly+'" fill="var(--text)" font-size="20" font-weight="700">'+p.label+' ('+p.val+unit+')</text>';
        start += ang;
      });
      svg = '<svg viewBox="0 0 '+W+' '+H+'">'+paths+'<circle cx="'+cx+'" cy="'+cy+'" r="52" fill="var(--surface)"/>'+legend+'</svg>';
    } else if (type === 'line') {
      var stepX = pts.length > 1 ? plotW / (pts.length - 1) : plotW;
      var coords = pts.map(function(p, i){
        var x = padL + i * stepX;
        var y = padT + plotH - (p.val / maxVal) * plotH;
        return { x: x, y: y, label: p.label, val: p.val };
      });
      var d = coords.map(function(c, i){ return (i===0?'M':'L') + c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ');
      var area = d + ' L' + coords[coords.length-1].x.toFixed(1) + ',' + (padT+plotH) + ' L' + coords[0].x.toFixed(1) + ',' + (padT+plotH) + ' Z';
      var dots = coords.map(function(c){
        return '<circle cx="'+c.x.toFixed(1)+'" cy="'+c.y.toFixed(1)+'" r="7" fill="var(--accent)" stroke="var(--surface)" stroke-width="3"/>'
          + '<text x="'+c.x.toFixed(1)+'" y="'+(c.y-14).toFixed(1)+'" text-anchor="middle" fill="var(--text)" font-size="18" font-weight="800">'+c.val+unit+'</text>'
          + '<text x="'+c.x.toFixed(1)+'" y="'+(H-16)+'" text-anchor="middle" fill="var(--muted)" font-size="18" font-weight="600">'+c.label+'</text>';
      }).join('');
      svg = '<svg viewBox="0 0 '+W+' '+H+'"><path d="'+area+'" fill="var(--accent)" opacity="0.16"/><path d="'+d+'" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'+dots+'</svg>';
    } else {
      var slot = plotW / pts.length;
      var bw = Math.min(72, slot * 0.58);
      var bars = pts.map(function(p, i){
        var bh = Math.max(8, (p.val / maxVal) * plotH);
        var x = padL + i * slot + (slot - bw) / 2;
        var y = padT + plotH - bh;
        return '<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+bh.toFixed(1)+'" rx="10" fill="var(--accent)" opacity="0.92"/>'
          + '<text x="'+(x+bw/2).toFixed(1)+'" y="'+(y-10).toFixed(1)+'" text-anchor="middle" fill="var(--text)" font-size="19" font-weight="800">'+p.val+unit+'</text>'
          + '<text x="'+(x+bw/2).toFixed(1)+'" y="'+(H-16)+'" text-anchor="middle" fill="var(--muted)" font-size="18" font-weight="600">'+p.label+'</text>';
      }).join('');
      svg = '<svg viewBox="0 0 '+W+' '+H+'"><line x1="'+padL+'" y1="'+(padT+plotH)+'" x2="'+(W-padR)+'" y2="'+(padT+plotH)+'" stroke="var(--border)" stroke-width="2"/>'+bars+'</svg>';
    }
    host.innerHTML = svg;
  });

  // 5. Deterministic offline SVG QR matrix for Event Poster
  document.querySelectorAll('.js-qr').forEach(function(host){
    var seed = host.getAttribute('data-seed') || 'https://manimstudio.academy';
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    var N = 21, cells = '';
    function finder(ox, oy){
      cells += '<rect x="'+ox+'" y="'+oy+'" width="7" height="7" fill="#0F172A"/>';
      cells += '<rect x="'+(ox+1)+'" y="'+(oy+1)+'" width="5" height="5" fill="#FFFFFF"/>';
      cells += '<rect x="'+(ox+2)+'" y="'+(oy+2)+'" width="3" height="3" fill="#0F172A"/>';
    }
    finder(0,0); finder(N-7,0); finder(0,N-7);
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var inF = (x < 8 && y < 8) || (x >= N-8 && y < 8) || (x < 8 && y >= N-8);
        if (inF) continue;
        h ^= (x * 73856093) ^ (y * 19349663);
        h = Math.imul(h, 2654435761);
        if ((h >>> 28) % 2 === 0) {
          cells += '<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="#0F172A"/>';
        }
      }
    }
    host.innerHTML = '<svg viewBox="0 0 '+N+' '+N+'" shape-rendering="crispEdges">'+cells+'</svg>';
  });

  // 6. Quiz / MCQ timed Answer Reveal
  document.querySelectorAll('.js-quiz').forEach(function(quiz){
    var correct = (quiz.getAttribute('data-correct') || 'A').trim().toUpperCase();
    var durSec = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-num')) || 10;
    var revealAtMs = Math.max(2200, Math.round(durSec * 580));
    setTimeout(function(){
      quiz.querySelectorAll('.quiz-opt').forEach(function(opt){
        if ((opt.getAttribute('data-opt') || '').toUpperCase() === correct) {
          opt.classList.add('is-correct');
        } else {
          opt.classList.add('is-dim');
        }
      });
      var rev = quiz.querySelector('.quiz-reveal');
      if (rev) rev.classList.add('shown');
    }, revealAtMs);
  });

  // 7. Talking-head dynamic subtitle cycler
  document.querySelectorAll('.js-captions').forEach(function(box){
    var raw = box.getAttribute('data-lines') || '';
    var lines = raw.split('|').map(function(s){ return s.trim(); }).filter(Boolean);
    if (!lines.length) return;
    var durSec = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-num')) || 10;
    var perMs = Math.max(1200, Math.floor((durSec * 1000) / lines.length));
    var idx = 0;
    box.textContent = lines[0];
    if (lines.length > 1) {
      setInterval(function(){
        idx = Math.min(lines.length - 1, idx + 1);
        box.textContent = lines[idx];
      }, perMs);
    }
  });
})();
`;

export function compileMotionTemplateHtml(
  template: MotionTemplateDef,
  rawValues: Record<string, string>,
  options: TemplateCompileOptions,
): string {
  const mergedValues: Record<string, string> = {
    ...template.defaults,
    ...rawValues,
  };
  const imageKeys = new Set(
    template.fields.filter((f) => f.type === "image").map((f) => f.key),
  );

  const bg = normalizeHex(options.palette.bg, template.defaultPalette.bg);
  const surface = normalizeHex(options.palette.surface, template.defaultPalette.surface);
  const accent = normalizeHex(options.palette.accent, template.defaultPalette.accent);
  const text = normalizeHex(options.palette.text, template.defaultPalette.text);
  const lightTheme = isLightHex(bg);
  const muted = lightTheme ? "rgba(15,23,42,0.68)" : "rgba(241,245,249,0.74)";
  const border = lightTheme ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.12)";

  const dur = Math.max(3, Math.min(120, Number(options.durationSec) || template.defaultDurationSec || 8));
  const speed = Math.max(0.5, Math.min(2.0, Number(options.speed) || 1));
  const aspectClass = `aspect-${options.aspectRatio.replace(":", "x")}`;
  const effectClass = `fx-${options.effect || "slide_up"}`;

  // Custom full-document VPS HTML/CSS/JS templates
  if (template.isCustom) {
    let customDoc = replaceStrictPlaceholders(template.htmlBody, mergedValues, imageKeys);
    const dataPayload = JSON.stringify({
      values: mergedValues,
      palette: { bg, surface, accent, text },
      aspectRatio: options.aspectRatio,
      durationSec: dur,
      speed,
      effect: options.effect,
    }).replace(/<\//g, "<\\/");
    const themeInject = `<style>:root{--bg:${bg};--surface:${surface};--accent:${accent};--text:${text};--muted:${muted};--border:${border};--dur:${dur}s;--dur-num:${dur};--speed:${speed};}</style><script>window.__TEMPLATE_DATA__=${dataPayload};</script>`;
    if (/<head[^>]*>/i.test(customDoc)) {
      customDoc = customDoc.replace(/(<head[^>]*>)/i, `$1\n${themeInject}`);
    } else {
      customDoc = `<!DOCTYPE html><html><head><meta charset="UTF-8">${themeInject}</head><body>${customDoc}</body></html>`;
    }
    return customDoc;
  }

  const substitutedBody = replaceStrictPlaceholders(template.htmlBody, mergedValues, imageKeys);
  const safeLogo = options.showBrandWatermark && options.brandLogoDataUrl ? sanitizeImageSrc(options.brandLogoDataUrl) : "";
  const safeChannel = escapeHtml((options.channelName || "").trim());
  const watermarkHtml =
    options.showBrandWatermark && (safeLogo || safeChannel)
      ? `<div class="brand-wm">${safeLogo ? `<img src="${safeLogo}" alt="" />` : ""}${safeChannel ? `<span>${safeChannel}</span>` : ""}</div>`
      : "";

  const staggerStepSec = Number((0.42 / speed).toFixed(3));
  const animDurSec = Number((0.68 / speed).toFixed(3));

  return `<!DOCTYPE html>
<html lang="${template.isRtl ? "ar" : "en"}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  :root {
    --bg: ${bg};
    --surface: ${surface};
    --accent: ${accent};
    --text: ${text};
    --muted: ${muted};
    --border: ${border};
    --dur: ${dur}s;
    --dur-num: ${dur};
    --speed: ${speed};
    --step-gap: ${staggerStepSec}s;
    --anim-dur: ${animDurSec}s;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    font-family: 'Noto Sans', 'Inter', 'DejaVu Sans', system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    position: relative;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    display: flex;
    align-items: stretch;
    justify-content: center;
    background: radial-gradient(circle at 15% 15%, color-mix(in srgb, var(--accent) 13%, transparent), transparent 52%), var(--bg);
  }
  .tpl-shell {
    width: 100%;
    height: 100%;
    padding: 6.2vmin;
    gap: 2.6vmin;
  }
  .aspect-9x16 .tpl-shell { padding: 11vmin 6.4vmin 10vmin; }
  .aspect-4x5 .tpl-shell { padding: 7.2vmin 6.2vmin; }
  .aspect-16x9 .tpl-shell { padding: 5.5vmin 7.5vmin; }
  .tpl-col { display: flex; flex-direction: column; }
  .tpl-justify-between { justify-content: space-between; }
  .tpl-row-between { display: flex; align-items: center; justify-content: space-between; gap: 2vmin; }
  .tpl-kicker {
    font-size: 1.95vmin;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .tpl-h1 {
    font-size: 4.9vmin;
    font-weight: 900;
    line-height: 1.13;
    letter-spacing: -0.025em;
    margin: 1.1vmin 0 0;
  }
  .aspect-16x9 .tpl-h1 { font-size: 4.5vmin; }
  .tpl-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 1.8vmin;
  }
  .tpl-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.8vmin; }
  .tpl-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.8vmin; }
  .aspect-9x16 .tpl-grid-3 { grid-template-columns: 1fr; }
  .tpl-footer-note {
    font-size: 2vmin;
    color: var(--muted);
    font-weight: 600;
    border-top: 1px solid var(--border);
    padding-top: 1.8vmin;
  }
  .brand-wm {
    position: absolute;
    top: 2.6vmin;
    right: 3vmin;
    z-index: 30;
    display: inline-flex;
    align-items: center;
    gap: 1.1vmin;
    background: rgba(9, 13, 24, 0.68);
    border: 1px solid rgba(255,255,255,0.16);
    padding: 0.8vmin 1.6vmin;
    border-radius: 99px;
    color: #fff;
    font-size: 1.7vmin;
    font-weight: 700;
  }
  .brand-wm img { height: 2.8vmin; width: auto; max-width: 8vmin; object-fit: contain; border-radius: 0.5vmin; }

  /* 6 Motion Effects */
  .anim-item { opacity: 0; animation-duration: var(--anim-dur); animation-fill-mode: forwards; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  .anim-item[data-step="0"] { animation-delay: calc(var(--step-gap) * 0.25); }
  .anim-item[data-step="1"] { animation-delay: calc(var(--step-gap) * 1.1); }
  .anim-item[data-step="2"] { animation-delay: calc(var(--step-gap) * 2.1); }
  .anim-item[data-step="3"] { animation-delay: calc(var(--step-gap) * 3.1); }
  .anim-item[data-step="4"] { animation-delay: calc(var(--step-gap) * 4.1); }
  .anim-item[data-step="5"] { animation-delay: calc(var(--step-gap) * 5.0); }
  .anim-item[data-step="6"] { animation-delay: calc(var(--step-gap) * 5.8); }
  .anim-item[data-step="7"] { animation-delay: calc(var(--step-gap) * 6.5); }

  .fx-slide_up .anim-item { animation-name: fxSlideUp; }
  .fx-fade_clean .anim-item { animation-name: fxFadeClean; }
  .fx-kinetic_pop .anim-item { animation-name: fxKineticPop; }
  .fx-zoom_pan .anim-item { animation-name: fxFadeClean; }
  .fx-zoom_pan .tpl-shell { animation: fxCameraPush var(--dur) ease-out forwards; }
  .fx-wipe_reveal .anim-item { animation-name: fxWipe; }
  .fx-typewriter .anim-item { animation-name: fxFocusStep; }

  @keyframes fxSlideUp {
    from { opacity: 0; transform: translateY(3.2vmin); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes fxFadeClean {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes fxKineticPop {
    0% { opacity: 0; transform: scale(0.86) translateY(2vmin); }
    72% { opacity: 1; transform: scale(1.02) translateY(0); }
    100% { opacity: 1; transform: scale(1) translateY(0); }
  }
  @keyframes fxCameraPush {
    from { transform: scale(1); }
    to { transform: scale(1.035); }
  }
  @keyframes fxWipe {
    from { opacity: 0; clip-path: inset(0 100% 0 0); }
    to { opacity: 1; clip-path: inset(0 0 0 0); }
  }
  @keyframes fxFocusStep {
    0% { opacity: 0; transform: translateX(-2vmin); filter: blur(4px); }
    100% { opacity: 1; transform: translateX(0); filter: blur(0); }
  }
  ${template.extraCss || ""}
</style>
</head>
<body>
  <div class="stage ${aspectClass} ${effectClass}">
    ${watermarkHtml}
    ${substitutedBody}
  </div>
  <script>${SHARED_RUNTIME_JS}</script>
</body>
</html>`;
}

export function extractPlaceholdersFromHtml(html: string): TemplateFieldSchema[] {
  const seen = new Set<string>();
  const fields: TemplateFieldSchema[] = [];
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html || "")) !== null) {
    const key = match[1];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const lower = key.toLowerCase();
    const isImage = /(image|img|photo|avatar|logo|banner|bg_url|picture|url)$/.test(lower) && !lower.includes("qr_url") && !lower.includes("website");
    const isLong = /(body|quote|code|description|translation|arabic|meaning|definition|captions|explanation|message|perks|subhead|context)/.test(lower);
    const isRtl = /(arabic|urdu|rtl|bismillah|ayah|hadith)/.test(lower);
    const label = key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    fields.push({
      key,
      label,
      type: isImage ? "image" : isLong ? "textarea" : "text",
      rtl: isRtl,
    });
  }
  return fields;
}

export function customTemplateToMotionDef(rec: CustomTemplateRecord): MotionTemplateDef {
  const fields: TemplateFieldSchema[] =
    Array.isArray(rec.fields) && rec.fields.length > 0
      ? rec.fields.map((f) => ({
          key: String(f.key || ""),
          label: String(f.label || f.key || ""),
          type: (["text", "textarea", "image", "select", "number"].includes(String(f.type))
            ? f.type
            : "text") as TemplateFieldSchema["type"],
          options: Array.isArray(f.options) ? f.options : undefined,
          rtl: Boolean(f.rtl),
        }))
      : extractPlaceholdersFromHtml(rec.htmlCode);

  const defaults: Record<string, string> = {};
  for (const f of fields) {
    defaults[f.key] = String(rec.defaults?.[f.key] ?? "");
  }

  return {
    id: rec.id,
    name: rec.name,
    category: (["stem", "study", "islamic", "edu_news", "promo"].includes(rec.category)
      ? rec.category
      : "edu_news") as TemplateCategoryId,
    description: rec.description || "Custom HTML/CSS/JS template stored on your Dokploy VPS.",
    isRtl: Boolean(rec.isRtl),
    isCustom: true,
    defaultDurationSec: 8,
    defaultPalette: { bg: "#0B1020", surface: "#141B30", accent: "#6366F1", text: "#F8FAFC" },
    fields,
    defaults,
    htmlBody: rec.htmlCode,
  };
}

function csvEscape(cell: string): string {
  const str = String(cell ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateTemplateSampleCsv(template: MotionTemplateDef): string {
  const editableFields = template.fields.filter((f) => f.type !== "image");
  const headers = ["title", ...editableFields.map((f) => f.key), "narration", "duration_sec"];
  const row1 = [
    `${template.name} - Episode 1`,
    ...editableFields.map((f) => template.defaults[f.key] ?? ""),
    "",
    String(template.defaultDurationSec || 8),
  ];
  const row2 = [
    `${template.name} - Episode 2`,
    ...editableFields.map((f, i) =>
      i === 0
        ? `${template.defaults[f.key] ?? f.label} (Part 2)`
        : template.defaults[f.key] ?? "",
    ),
    "",
    String(template.defaultDurationSec || 8),
  ];
  return [
    headers.map(csvEscape).join(","),
    row1.map(csvEscape).join(","),
    row2.map(csvEscape).join(","),
  ].join("\n");
}

function splitCsvRecords(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const input = (text || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row);
  }
  return rows;
}

export function parseTemplateCsv(
  csvText: string,
  template: MotionTemplateDef,
): { headers: string[]; rows: ParsedCsvRow[]; error?: string } {
  const matrix = splitCsvRecords(csvText);
  if (matrix.length < 2) {
    return {
      headers: [],
      rows: [],
      error: "CSV must include a header row plus at least 1 data row.",
    };
  }
  const headers = matrix[0].map((h) => h.trim().replace(/^\{\{|\}\}$/g, "").trim());
  const rows: ParsedCsvRow[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    const values: Record<string, string> = { ...template.defaults };
    let title = "";
    let narration: string | undefined;
    let durationSec: number | undefined;
    let accentColor: string | undefined;
    let bgColor: string | undefined;

    headers.forEach((header, idx) => {
      const val = (rawRow[idx] ?? "").trim();
      if (!header) return;
      const lower = header.toLowerCase();
      if (lower === "narration") {
        narration = val;
      } else if (lower === "duration_sec" || lower === "duration") {
        const parsed = parseFloat(val);
        if (!Number.isNaN(parsed) && parsed >= 2 && parsed <= 120) durationSec = parsed;
      } else if (lower === "accent_color") {
        if (/^#[0-9a-fA-F]{6}$/.test(val)) accentColor = val;
      } else if (lower === "bg_color") {
        if (/^#[0-9a-fA-F]{6}$/.test(val)) bgColor = val;
      } else {
        values[header] = val;
        if (lower === "title" && val) title = val;
      }
    });

    if (!title) {
      const firstTextKey = template.fields.find((f) => f.type !== "image")?.key;
      title =
        (firstTextKey && values[firstTextKey]) ||
        `${template.name} #${r}`;
    }

    rows.push({
      rowIndex: r,
      title: title.slice(0, 120),
      values,
      narration,
      durationSec,
      accentColor,
      bgColor,
    });
  }

  return { headers, rows };
}

export const STARTER_CUSTOM_HTML_EXAMPLE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; width: 100%; height: 100%; overflow: hidden;
    background: var(--bg, #0B1020); color: var(--text, #F8FAFC);
    font-family: 'Noto Sans', system-ui, sans-serif;
    display: flex; align-items: center; justify-content: center;
  }
  .card {
    width: 84%; padding: 6vmin; border-radius: 2.4vmin;
    background: var(--surface, #141B30);
    border: 2px solid var(--accent, #6366F1);
    animation: popIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
  .kicker { color: var(--accent, #6366F1); font-size: 2.1vmin; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
  h1 { font-size: 5.2vmin; margin: 1.8vmin 0; line-height: 1.15; }
  p { font-size: 2.7vmin; opacity: 0.82; line-height: 1.48; margin: 0; }
  @keyframes popIn { from { opacity: 0; transform: translateY(3vmin); } to { opacity: 1; transform: translateY(0); } }
</style>
</head>
<body>
  <div class="card">
    <div class="kicker">{{kicker}}</div>
    <h1>{{title}}</h1>
    <p>{{subtitle}}</p>
  </div>
</body>
</html>`;
