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
  Maximize2,
  ChevronDown
} from "lucide-react";

interface RichTextToolbarProps {
  onInsertSyntax?: (prefix: string, suffix?: string, defaultText?: string) => void;
  onOpenImageUpload?: () => void;
  compact?: boolean;
}

export default function RichTextToolbar({
  onInsertSyntax,
  onOpenImageUpload,
  compact = false
}: RichTextToolbarProps) {
  const [formatType, setFormatType] = useState("Paragraph");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const handleAction = (prefix: string, suffix: string = "", defaultText: string = "") => {
    if (onInsertSyntax) {
      onInsertSyntax(prefix, suffix, defaultText);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1 px-3 py-1.5 bg-[#0e1628] border border-white/[0.08] rounded-t-xl text-slate-300 text-xs select-none">
      {/* Paragraph Type Selector */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setDropdownOpen(prev => !prev)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-white/[0.06] text-slate-300 hover:text-white transition-colors cursor-pointer text-[11px] font-semibold"
        >
          <span>{formatType}</span>
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </button>

        {dropdownOpen && (
          <div className="absolute left-0 top-full mt-1 w-32 bg-[#121c33] border border-white/[0.1] rounded-xl shadow-xl z-20 py-1 text-xs">
            {["Paragraph", "Heading 1", "Heading 2", "Quote"].map(item => (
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
                className={`w-full text-left px-3 py-1.5 hover:bg-white/[0.08] transition-colors cursor-pointer ${
                  formatType === item ? "text-purple-300 font-bold bg-purple-500/10" : "text-slate-300"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="w-px h-4 bg-white/[0.1] mx-1 shrink-0" />

      {/* Bold */}
      <button
        type="button"
        title="Bold (Ctrl+B)"
        onClick={() => handleAction("**", "**", "bold text")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      {/* Italic */}
      <button
        type="button"
        title="Italic (Ctrl+I)"
        onClick={() => handleAction("*", "*", "italic text")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Italic className="w-3.5 h-3.5" />
      </button>

      {/* Underline */}
      <button
        type="button"
        title="Underline (Ctrl+U)"
        onClick={() => handleAction("<u>", "</u>", "underlined text")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Underline className="w-3.5 h-3.5" />
      </button>

      {/* Strikethrough */}
      <button
        type="button"
        title="Strikethrough"
        onClick={() => handleAction("~~", "~~", "strikethrough text")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>

      {/* Superscript */}
      <button
        type="button"
        title="Superscript (e.g. x²)"
        onClick={() => handleAction("<sup>", "</sup>", "2")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer font-bold text-xs"
      >
        <Superscript className="w-3.5 h-3.5" />
      </button>

      {/* Subscript */}
      <button
        type="button"
        title="Subscript (e.g. x₂)"
        onClick={() => handleAction("<sub>", "</sub>", "2")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer font-bold text-xs"
      >
        <Subscript className="w-3.5 h-3.5" />
      </button>

      {/* Code */}
      <button
        type="button"
        title="Code inline"
        onClick={() => handleAction("`", "`", "code")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Code className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-4 bg-white/[0.1] mx-1 shrink-0" />

      {/* Bullet List */}
      <button
        type="button"
        title="Bullet List"
        onClick={() => handleAction("- ")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <List className="w-3.5 h-3.5" />
      </button>

      {/* Numbered List */}
      <button
        type="button"
        title="Numbered List"
        onClick={() => handleAction("1. ")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <ListOrdered className="w-3.5 h-3.5" />
      </button>

      {/* Align Left */}
      <button
        type="button"
        title="Align"
        onClick={() => handleAction("")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <AlignLeft className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-4 bg-white/[0.1] mx-1 shrink-0" />

      {/* Link */}
      <button
        type="button"
        title="Insert Link"
        onClick={() => handleAction("[", "](https://example.com)", "link text")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <LinkIcon className="w-3.5 h-3.5" />
      </button>

      {/* Image Insert */}
      {onOpenImageUpload && (
        <button
          type="button"
          title="Attach Image"
          onClick={onOpenImageUpload}
          className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Math / Sigma */}
      <button
        type="button"
        title="Insert LaTeX Math Formula ($...$)"
        onClick={() => handleAction("$", "$", "E = mc^2")}
        className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Sigma className="w-3.5 h-3.5" />
      </button>

      {/* Expand / Maximize (Right end) */}
      <button
        type="button"
        title="Toggle Fullscreen Editor"
        className="ml-auto p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-slate-400 transition-colors cursor-pointer"
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
