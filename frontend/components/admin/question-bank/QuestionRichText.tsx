"use client";

import React from "react";

interface QuestionRichTextProps {
  text: string;
  className?: string;
}

const LATEX_SYMBOLS: Array<[RegExp, string]> = [
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "δ"],
  [/\\Delta\b/g, "Δ"],
  [/\\theta\b/g, "θ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\pi\b/g, "π"],
  [/\\sigma\b/g, "σ"],
  [/\\omega\b/g, "ω"],
  [/\\Omega\b/g, "Ω"],
  [/\\phi\b/g, "φ"],
  [/\\leq\b/g, "≤"],
  [/\\geq\b/g, "≥"],
  [/\\neq\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\infty\b/g, "∞"],
  [/\\rightarrow\b|\\to\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\degree\b|\\circ\b/g, "°"],
  [/\\sqrt\{([^}]+)\}/g, "√($1)"],
  [/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1/$2)"],
];

function formatMathSegment(math: string, keyPrefix: string): React.ReactNode {
  let normalized = math.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    normalized = normalized.replace(pattern, replacement);
  }

  // Tokenize _{...} / _x and ^{...} / ^x safely into React <sub> / <sup> nodes
  const tokenRegex = /([_^])(?:\{([^}]+)\}|([A-Za-z0-9+\-]))/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index > lastIdx) {
      parts.push(normalized.slice(lastIdx, match.index));
    }
    const kind = match[1];
    const content = match[2] || match[3] || "";
    if (kind === "_") {
      parts.push(<sub key={`${keyPrefix}-sub-${tokenIdx++}`} className="text-[0.72em] leading-none">{content}</sub>);
    } else {
      parts.push(<sup key={`${keyPrefix}-sup-${tokenIdx++}`} className="text-[0.72em] leading-none">{content}</sup>);
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < normalized.length) {
    parts.push(normalized.slice(lastIdx));
  }

  return (
    <span key={keyPrefix} className="font-mono text-[0.95em]">
      {parts.length > 0 ? parts : normalized}
    </span>
  );
}

/**
 * Safely renders question statements, formulas, chemical subscripts/superscripts,
 * and basic Markdown formatting as pure React nodes without dangerouslySetInnerHTML.
 */
export default function QuestionRichText({ text, className = "" }: QuestionRichTextProps) {
  if (!text) return null;

  const tokenRegex =
    /(<sub>[\s\S]*?<\/sub>|<sup>[\s\S]*?<\/sup>|<u>[\s\S]*?<\/u>|\*\*[\s\S]*?\*\*|\*[^*\n]+?\*|`[^`\n]+?`|\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const k = `rt-${idx++}`;

    if (token.startsWith("<sub>") && token.endsWith("</sub>")) {
      nodes.push(<sub key={k} className="text-[0.75em] leading-none">{token.slice(5, -6)}</sub>);
    } else if (token.startsWith("<sup>") && token.endsWith("</sup>")) {
      nodes.push(<sup key={k} className="text-[0.75em] leading-none">{token.slice(5, -6)}</sup>);
    } else if (token.startsWith("<u>") && token.endsWith("</u>")) {
      nodes.push(<span key={k} className="underline underline-offset-2">{token.slice(3, -4)}</span>);
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={k} className="font-semibold">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={k}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={k}
          className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 font-mono text-[0.9em] text-violet-700 dark:text-violet-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("$$") && token.endsWith("$$")) {
      nodes.push(formatMathSegment(token.slice(2, -2), k));
    } else if (token.startsWith("$") && token.endsWith("$")) {
      nodes.push(formatMathSegment(token.slice(1, -1), k));
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span className={className}>{nodes}</span>;
}
