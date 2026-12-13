const siteAliases = {
  "youtube.com": "YouTube", "youtu.be": "YouTube", "m.youtube.com": "YouTube",
  "instagram.com": "Instagram", "tiktok.com": "TikTok", "x.com": "X",
  "twitter.com": "X", "facebook.com": "Facebook", "fb.com": "Facebook",
  "linkedin.com": "LinkedIn", "medium.com": "Medium", "reddit.com": "Reddit",
  "github.com": "GitHub", "pinterest.com": "Pinterest", "threads.net": "Threads"
};

export function parseResourceUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.hostname.includes("%")) return null;
    const isIpAddress = url.hostname.startsWith("[") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname);
    if (!url.hostname.includes(".") && url.hostname !== "localhost" && !isIpAddress) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const isGitHubPagesHost = host === "github.io" || host.endsWith(".github.io");
    return { url: url.href, host, site: siteAliases[host] || (isGitHubPagesHost ? "GitHub" : host) };
  } catch { return null; }
}

export function normalizeResourceUrl(value) {
  const text = String(value || "").trim();
  if (!text || /^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return `https:${text}`;
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(text) || /^(?:mailto|tel|sms|javascript|data|file|ftp|news|urn):/i.test(text)) return text;
  return `https://${text}`;
}

export function isSupportedHttpUrl(value) { return parseResourceUrl(value) !== null; }
