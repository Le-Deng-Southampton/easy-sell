import type { VideoScriptRecord } from "@content-growth/types";

export interface NormalizedRewriteOutput {
  rewrittenText: string;
  changes: string[];
  riskReductionNotes: string[];
}

export function normalizeRewriteOutput(output: Record<string, unknown>): NormalizedRewriteOutput {
  return {
    rewrittenText: readString(output.rewritten_text ?? output.rewrittenText ?? output.newText),
    changes: readStringArray(output.changes),
    riskReductionNotes: readStringArray(output.risk_reduction_notes ?? output.riskReductionNotes)
  };
}

export function applyScriptRewrite(script: VideoScriptRecord, sourceText: string, rewrittenText: string): VideoScriptRecord {
  const source = sourceText.trim();
  const replacement = rewrittenText.trim();
  if (!source || !replacement) {
    throw new Error("Source text and rewritten text are required.");
  }

  let matched = false;
  const hook = replaceIfContains(script.hook, source, replacement, () => {
    matched = true;
  });
  const cta = replaceIfContains(script.cta, source, replacement, () => {
    matched = true;
  });
  const sections = script.sections.map((section) => ({
    ...section,
    voiceover: replaceIfContains(section.voiceover, source, replacement, () => {
      matched = true;
    }),
    visualHint: replaceIfContains(section.visualHint, source, replacement, () => {
      matched = true;
    })
  }));

  if (!matched) {
    throw new Error("Source text must match the script hook, CTA, voiceover, or visual hint.");
  }

  const updated: VideoScriptRecord = {
    ...script,
    hook,
    sections,
    cta,
    scriptText: buildScriptText({
      title: script.title,
      hook,
      sections,
      cta,
      riskNotes: script.riskNotes
    })
  };
  return updated;
}

export function buildScriptText(script: {
  title: string;
  hook: string;
  sections: VideoScriptRecord["sections"];
  cta: string;
  riskNotes: string[];
}): string {
  const sectionText = script.sections
    .map((section, index) => `${index + 1}. ${section.name}\nVoiceover: ${section.voiceover}\nVisual: ${section.visualHint}`)
    .join("\n\n");
  const riskText = script.riskNotes.length > 0 ? `\n\nRisk notes:\n${script.riskNotes.map((note) => `- ${note}`).join("\n")}` : "";
  return `Title: ${script.title}\n\nHook: ${script.hook}\n\n${sectionText}\n\nCTA: ${script.cta}${riskText}`;
}

function replaceIfContains(value: string, source: string, replacement: string, onMatch: () => void): string {
  if (!value.includes(source)) {
    return value;
  }
  onMatch();
  return value.replace(source, replacement);
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
}
