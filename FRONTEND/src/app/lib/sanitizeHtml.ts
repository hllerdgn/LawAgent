/**
 * Stored XSS'e karşı HTML temizliği.
 * DOMPurify yoksa tarayıcı DOMParser ile script/event handler'ları düşürür.
 */

const DANGEROUS_TAGS = new Set([
  "script", "iframe", "object", "embed", "link", "meta", "base", "form",
]);

function stripWithDomParser(html: string): string {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return html.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll([...DANGEROUS_TAGS].join(",")).forEach((el) => el.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
        return;
      }
      if ((name === "href" || name === "src" || name === "xlink:href") && /^\s*javascript:/i.test(value)) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return doc.body.innerHTML;
}

export function sanitizeHtml(html: string): string {
  if (!html) return "";
  return stripWithDomParser(html);
}
