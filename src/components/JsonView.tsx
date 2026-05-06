"use client";

import { useMemo } from "react";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function highlight(json: string): string {
  return escapeHtml(json)
    .replace(
      /("(?:\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (match) => {
        let cls = "json-number";
        if (/^"/.test(match)) {
          cls = /:$/.test(match) ? "json-key" : "json-string";
        } else if (/true|false/.test(match)) {
          cls = "json-bool";
        } else if (/null/.test(match)) {
          cls = "json-null";
        }
        return `<span class="${cls}">${match}</span>`;
      },
    )
    .replace(/([{}\[\],])/g, '<span class="json-punct">$1</span>');
}

export function JsonView({ data }: { data: unknown }) {
  const html = useMemo(() => highlight(JSON.stringify(data, null, 2)), [data]);
  return (
    <pre
      className="font-mono text-[12.5px] leading-[1.65] whitespace-pre text-ink"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
