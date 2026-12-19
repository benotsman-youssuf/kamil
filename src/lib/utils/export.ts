import type { JSONContent } from "@tiptap/core";

/**
 * Download a file with the given content and filename
 */
function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTextContent(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(getTextContent).join("");
}

function renderInline(node: JSONContent): string {
  if (node.type === "hardBreak") return "<br />";

  if (node.type === "text") {
    let html = escapeHtml(node.text ?? "");

    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case "bold":
          html = `<strong>${html}</strong>`;
          break;
        case "italic":
          html = `<em>${html}</em>`;
          break;
        case "underline":
          html = `<u>${html}</u>`;
          break;
        case "strike":
          html = `<s>${html}</s>`;
          break;
        case "code":
          html = `<code>${html}</code>`;
          break;
        case "link": {
          const href = escapeHtml(String(mark.attrs?.href ?? ""));
          html = `<a href="${href}" target="_blank" rel="noopener noreferrer">${html}</a>`;
          break;
        }
        case "textStyle": {
          const styles: string[] = [];
          const attrs = mark.attrs ?? {};
          if (attrs.color) styles.push(`color: ${escapeHtml(String(attrs.color))}`);
          if (attrs.fontSize)
            styles.push(`font-size: ${escapeHtml(String(attrs.fontSize))}`);
          if (attrs.fontFamily)
            styles.push(`font-family: ${escapeHtml(String(attrs.fontFamily))}`);
          if (attrs.backgroundColor)
            styles.push(
              `background-color: ${escapeHtml(String(attrs.backgroundColor))}`
            );
          if (styles.length > 0) {
            html = `<span style="${styles.join("; ")}">${html}</span>`;
          }
          break;
        }
      }
    }

    return html;
  }

  return (node.content ?? []).map(renderInline).join("");
}

function alignStyle(node: JSONContent): string {
  const align = node.attrs?.textAlign;
  return typeof align === "string" && align
    ? ` style="text-align: ${escapeHtml(align)}"`
    : "";
}

function renderBlocks(node: JSONContent): string {
  if (!node) return "";

  switch (node.type) {
    case "doc":
      return (node.content ?? []).map(renderBlocks).join("\n");

    case "paragraph":
      return `<p${alignStyle(node)}>${(node.content ?? [])
        .map(renderInline)
        .join("")}</p>`;

    case "heading": {
      const level = Math.min(
        6,
        Math.max(1, Number(node.attrs?.level ?? 1))
      );
      return `<h${level}${alignStyle(node)}>${(node.content ?? [])
        .map(renderInline)
        .join("")}</h${level}>`;
    }

    case "blockquote":
      return `<blockquote>${(node.content ?? [])
        .map(renderBlocks)
        .join("\n")}</blockquote>`;

    case "bulletList":
      return `<ul>${(node.content ?? [])
        .map(renderBlocks)
        .join("\n")}</ul>`;

    case "orderedList": {
      const start = node.attrs?.start;
      const startAttr =
        typeof start === "number" && start !== 1 ? ` start="${start}"` : "";
      return `<ol${startAttr}>${(node.content ?? [])
        .map(renderBlocks)
        .join("\n")}</ol>`;
    }

    case "listItem":
      return `<li>${(node.content ?? [])
        .map(renderBlocks)
        .join("\n")}</li>`;

    case "codeBlock": {
      const language = node.attrs?.language;
      const langClass =
        typeof language === "string" && language
          ? ` class="language-${escapeHtml(language)}"`
          : "";
      return `<pre><code${langClass}>${escapeHtml(
        getTextContent(node)
      )}</code></pre>`;
    }

    case "horizontalRule":
      return "<hr />";

    case "hardBreak":
      return "<br />";

    case "text":
      return renderInline(node);

    default:
      return (node.content ?? []).map(renderBlocks).join("\n");
  }
}

function renderMarkdownInline(node: JSONContent): string {
  if (node.type === "hardBreak") return "  \n";

  if (node.type === "text") {
    let text = node.text ?? "";

    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case "bold":
          text = `**${text}**`;
          break;
        case "italic":
          text = `*${text}*`;
          break;
        case "underline":
          text = `<u>${text}</u>`;
          break;
        case "strike":
          text = `~~${text}~~`;
          break;
        case "code":
          text = `\`${text}\``;
          break;
        case "link": {
          const href = String(mark.attrs?.href ?? "");
          text = `[${text}](${href})`;
          break;
        }
      }
    }

    return text;
  }

  return (node.content ?? []).map(renderMarkdownInline).join("");
}

function indentLines(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function renderMarkdownBlock(node: JSONContent): string {
  if (!node) return "";

  switch (node.type) {
    case "doc":
      return (node.content ?? [])
        .map(renderMarkdownBlock)
        .filter((part) => part.length > 0)
        .join("\n\n");

    case "paragraph":
      return (node.content ?? []).map(renderMarkdownInline).join("");

    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${"#".repeat(level)} ${(node.content ?? [])
        .map(renderMarkdownInline)
        .join("")}`;
    }

    case "blockquote":
      return indentLines(
        (node.content ?? [])
          .map(renderMarkdownBlock)
          .join("\n\n"),
        "> "
      );

    case "bulletList":
      return (node.content ?? [])
        .map((item) => {
          const content = (item.content ?? [])
            .map(renderMarkdownBlock)
            .join("\n");
          return indentLines(content, "- ").replace(/^- /, "- ");
        })
        .join("\n");

    case "orderedList": {
      const start = Number(node.attrs?.start ?? 1);
      return (node.content ?? [])
        .map((item, index) => {
          const content = (item.content ?? [])
            .map(renderMarkdownBlock)
            .join("\n");
          const prefix = `${start + index}. `;
          const [firstLine, ...rest] = content.split("\n");
          return `${prefix}${firstLine}${
            rest.length > 0 ? `\n${rest.join("\n")}` : ""
          }`;
        })
        .join("\n");
    }

    case "listItem":
      return (node.content ?? []).map(renderMarkdownBlock).join("\n");

    case "codeBlock": {
      const language = node.attrs?.language;
      const lang = typeof language === "string" ? language : "";
      return `\`\`\`${lang}\n${getTextContent(node)}\n\`\`\``;
    }

    case "horizontalRule":
      return "---";

    case "hardBreak":
      return "  \n";

    case "text":
      return renderMarkdownInline(node);

    default:
      return (node.content ?? []).map(renderMarkdownBlock).join("\n\n");
  }
}

/**
 * Export editor content as JSON
 */
export function exportToJSON(content: JSONContent, pageName: string) {
  const jsonContent = JSON.stringify(content, null, 2);
  const filename = `${pageName}_${new Date().getTime()}.json`;
  downloadFile(jsonContent, filename, "application/json");
}

/**
 * Export editor content as HTML
 */
export function exportToHTML(content: JSONContent, pageName: string) {
  const htmlContent = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageName)}</title>
  <style>
    body {
      font-family: 'Amiri', serif;
      line-height: 1.6;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      direction: rtl;
    }
    h1, h2, h3 { color: #2b2b2b; }
    code { background: #f4f4f4; padding: 2px 6px; border-radius: 3px; }
    pre { background: #f4f4f4; padding: 15px; border-radius: 5px; overflow-x: auto; }
    blockquote { border-right: 4px solid #ddd; padding-right: 15px; color: #666; }
  </style>
</head>
<body>
  <h1>${escapeHtml(pageName)}</h1>
  ${renderBlocks(content)}
</body>
</html>`;

  const filename = `${pageName}_${new Date().getTime()}.html`;
  downloadFile(htmlContent, filename, "text/html");
}

/**
 * Export editor content as Markdown
 */
export function exportToMarkdown(content: JSONContent, pageName: string) {
  const markdownContent = `# ${pageName}\n\n${renderMarkdownBlock(content)}`;
  const filename = `${pageName}_${new Date().getTime()}.md`;
  downloadFile(markdownContent, filename, "text/markdown");
}

/**
 * Export editor content as PDF using browser print dialog
 */
export function exportToPDF(content: JSONContent, pageName: string) {
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />

<!-- Ensure Amiri font loads in print -->
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap" rel="stylesheet" />

<style>
  body {
    font-family: 'Amiri', serif;
    margin: 0;
    padding: 40px;
    direction: rtl;
    background: white;
    color: black;
    font-size: 18px;
    line-height: 1.8;
  }

  @page {
    size: A4;
    margin: 10mm;
  }

  @media print {
    body {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }

  h1, h2, h3 {
    color: #2b2b2b;
    margin-top: 1.5em;
    margin-bottom: 0.5em;
  }

  h1 { font-size: 32px; }
  h2 { font-size: 28px; }
  h3 { font-size: 24px; }

  p { margin: 1em 0; }

  code {
    background: #f4f4f4;
    padding: 2px 6px;
    border-radius: 3px;
    font-family: monospace;
  }

  pre {
    background: #f4f4f4;
    padding: 15px;
    border-radius: 5px;
    overflow-x: auto;
  }

  blockquote {
    border-right: 4px solid #ddd;
    padding-right: 15px;
    margin: 1em 0;
    color: #666;
  }

  ul, ol {
    margin: 1em 0;
    padding-right: 40px;
  }

  li {
    margin: 0.5em 0;
  }
</style>

</head>
<body>
  <h1>${escapeHtml(pageName)}</h1>
  ${renderBlocks(content)}
</body>
</html>`;

  const printWindow = window.open("", "_blank", "width=900,height=1000");

  if (!printWindow) {
    alert("غير قادر على فتح نافذة الطباعة");
    return;
  }

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();

  printWindow.onload = () => {
    printWindow.document.fonts.ready.then(() => {
      printWindow.focus();
      printWindow.print();

      setTimeout(() => {
        printWindow.close();
      }, 500);
    });
  };
}
