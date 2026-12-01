"use client";

import React, { useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Superscript,
  Subscript,
  Code,
  List,
  ListOrdered,
  AlignLeft,
  Link as LinkIcon,
  ImageIcon,
  Sigma,
  ChevronDown,
} from "lucide-react";

interface RichTextToolbarProps {
  onInsertSyntax?: (prefix: string, suffix?: string, defaultText?: string) => void;
  onOpenImageUpload?: () => void;
  compact?: boolean;
}

export default function RichTextToolbar({
  onInsertSyntax,
  onOpenImageUpload,
  compact = false,
}: RichTextToolbarProps) {
  const [formatType, setFormatType] = useState("Paragraph");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const handleAction = (prefix: string, suffix: string = "", defaultText: string = "") => {
    if (onInsertSyntax) {
      onInsertSyntax(prefix, suffix, defaultText);
    }
  };

  const btnClass =
    "p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white text-slate-600 dark:text-slate-400 transition-colors cursor-pointer";

  return (
    <div className="flex flex-wrap items-center gap-1 px-3 py-1.5 bg-slate-100/80 dark:bg-[#0e1628] border border-slate-200 dark:border-white/[0.08] rounded-t-xl text-slate-700 dark:text-slate-300 text-xs select-none">
      {/* Paragraph Type Selector */}
      {!compact && (
        <>
          <div className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer text-[11px] font-semibold"
            >
              <span>{formatType}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-32 bg-white dark:bg-[#121c33] border border-slate-200 dark:border-white/[0.1] rounded-xl shadow-xl z-20 py-1 text-xs">
                {["Paragraph", "Heading 1", "Heading 2", "Quote"].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setFormatType(item);
                      setDropdownOpen(false);
                      if (item === "Heading 1") handleAction("# ");
                      else if (item === "Heading 2") handleAction("## ");
                      else if (item === "Quote") handleAction("> ");
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer ${
                      formatType === item
                        ? "text-violet-700 dark:text-violet-300 font-semibold bg-violet-500/10"
                        : "text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-px h-4 bg-slate-300 dark:bg-white/[0.1] mx-1 shrink-0" />
        </>
      )}

      {/* Bold */}
      <button
        type="button"
        title="Bold"
        onClick={() => handleAction("**", "**", "bold text")}
        className={btnClass}
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      {/* Italic */}
      <button
        type="button"
        title="Italic"
        onClick={() => handleAction("*", "*", "italic text")}
        className={btnClass}
      >
        <Italic className="w-3.5 h-3.5" />
      </button>

      {/* Underline */}
      <button
        type="button"
        title="Underline"
        onClick={() => handleAction("<u>", "</u>", "underlined text")}
        className={btnClass}
      >
        <Underline className="w-3.5 h-3.5" />
      </button>

      {!compact && (
        <button
          type="button"
          title="Strikethrough"
          onClick={() => handleAction("~~", "~~", "strikethrough text")}
          className={btnClass}
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Superscript */}
      <button
        type="button"
        title="Superscript (e.g. x²)"
        onClick={() => handleAction("<sup>", "</sup>", "2")}
        className={btnClass}
      >
        <Superscript className="w-3.5 h-3.5" />
      </button>

      {/* Subscript */}
      <button
        type="button"
        title="Subscript (e.g. H₂O)"
        onClick={() => handleAction("<sub>", "</sub>", "2")}
        className={btnClass}
      >
        <Subscript className="w-3.5 h-3.5" />
      </button>

      {!compact && (
        <button
          type="button"
          title="Inline code"
          onClick={() => handleAction("`", "`", "code")}
          className={btnClass}
        >
          <Code className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="w-px h-4 bg-slate-300 dark:bg-white/[0.1] mx-1 shrink-0" />

      {/* Bullet List */}
      <button
        type="button"
        title="Bullet List"
        onClick={() => handleAction("- ")}
        className={btnClass}
      >
        <List className="w-3.5 h-3.5" />
      </button>

      {/* Numbered List */}
      <button
        type="button"
        title="Numbered List"
        onClick={() => handleAction("1. ")}
        className={btnClass}
      >
        <ListOrdered className="w-3.5 h-3.5" />
      </button>

      {!compact && (
        <button
          type="button"
          title="Paragraph spacing"
          onClick={() => handleAction("\n")}
          className={btnClass}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="w-px h-4 bg-slate-300 dark:bg-white/[0.1] mx-1 shrink-0" />

      {/* Link */}
      <button
        type="button"
        title="Insert Link"
        onClick={() => handleAction("[", "](https://example.com)", "link text")}
        className={btnClass}
      >
        <LinkIcon className="w-3.5 h-3.5" />
      </button>

      {/* Image Insert */}
      {onOpenImageUpload && (
        <button
          type="button"
          title="Attach Image"
          onClick={onOpenImageUpload}
          className={btnClass}
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Math / Sigma */}
      <button
        type="button"
        title="Insert Math Formula ($...$)"
        onClick={() => handleAction("$", "$", "E = mc^2")}
        className={btnClass}
      >
        <Sigma className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
