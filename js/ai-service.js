// Replace this adapter with Firebase AI Logic when the Firebase stage is authorized.
// It receives only user-entered URL/title/description and never fetches page content.
export const mockAiService = {
  async suggest({ url, title = "", description = "" }) {
    await new Promise(resolve => setTimeout(resolve, 650));
    const host = new URL(url).hostname.replace(/^www\./i, "");
    const text = `${title} ${description}`.trim();
    const summary = text
      ? `AI 建議：可將「${(title || description).slice(0, 42)}${(title || description).length > 42 ? "…" : ""}」作為後續整理與行動的參考。`
      : `AI 建議：這筆資料來自 ${host}。請補充標題或描述，讓摘要更貼近你的用途。`;
    const tags = /design|設計|色彩|版面/i.test(text) ? ["設計", "靈感"] : /code|javascript|程式|開發/i.test(text) ? ["開發", "參考"] : ["待整理", host.split(".")[0]];
    return { summary, tags: [...new Set(tags)].slice(0, 3), generatedAt: new Date().toISOString(), demo: true };
  }
};
