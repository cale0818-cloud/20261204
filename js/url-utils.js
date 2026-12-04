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
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return { url: url.href, host, site: siteAliases[host] || host };
  } catch { return null; }
}

export function isSupportedHttpUrl(value) { return parseResourceUrl(value) !== null; }
