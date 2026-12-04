import assert from "node:assert/strict";

const memory = new Map();
let failWrites = false;
globalThis.localStorage = {
  getItem(key) { return memory.get(key) ?? null; },
  setItem(key, value) { if (failWrites) throw new Error("quota"); memory.set(key, value); }
};
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: true } });

const { mockDataService: service } = await import("../js/data-service.js");
const { mockAiService } = await import("../js/ai-service.js");
const { parseResourceUrl, isSupportedHttpUrl } = await import("../js/url-utils.js");
const user = await service.signIn();
assert.equal(user.uid, "demo-user");
let snapshot = await service.getSnapshot();
assert(snapshot.folders.some(folder => folder.id === "inbox" && folder.isSystem));
assert.equal(snapshot.preferences.aiEnabled, false);
assert.deepEqual(parseResourceUrl(" HTTPS://WWW.YouTube.com/watch?v=1 "), {
  url: "https://www.youtube.com/watch?v=1", host: "youtube.com", site: "YouTube"
});
assert.equal(parseResourceUrl("https://www.unknown.example/path").host, "unknown.example");
assert.equal(isSupportedHttpUrl("javascript:alert(1)"), false);
const suggestion = await mockAiService.suggest({ url: "https://example.test/path", title: "使用者提供標題", description: "使用者提供描述" });
assert.match(suggestion.summary, /使用者提供標題/);
assert(Array.isArray(suggestion.tags) && suggestion.tags.length > 0);

const parent = await service.saveFolder({ name: "測試資料夾", parentId: null, status: "進行中", dueDate: "2026-12-01" });
await assert.rejects(() => service.saveFolder({ name: " 測試資料夾 ", parentId: null, status: "待閱讀", dueDate: null }), /同一層/);
await assert.rejects(() => service.saveResource({ url: "javascript:alert(1)" }), /格式不正確/);
const child = await service.saveFolder({ name: "子資料夾", parentId: parent.id, status: "待閱讀", dueDate: null });
const grandchild = await service.saveFolder({ name: "孫資料夾", parentId: child.id, status: "暫不處理", dueDate: null });
assert.equal(child.parentId, parent.id);
assert.equal(child.status, "待閱讀");
assert.equal(grandchild.parentId, child.id);
assert.equal(child.dueDate, null);

const tag = await service.saveTag("測試標籤", null, "#8072d9");
const resource = await service.saveResource({
  url: "https://example.test/article", normalizedUrl: "https://example.test/article",
  sourceHost: "example.test", sourceSite: "example.test", title: "測試收藏",
  description: "用於資料服務操作測試", folderId: child.id, tagIds: [tag.id],
  status: "進行中", dueDate: "2026-12-01", aiSummary: null,
  aiSuggestedTags: [], aiGeneratedAt: null
});
assert.equal(resource.folderId, child.id);
assert.equal(resource.status, "進行中");
const completed = await service.replaceResource(resource.id, { status: "已完成" });
assert(completed.completedAt);
const reopened = await service.replaceResource(resource.id, { status: "待閱讀" });
assert.equal(reopened.completedAt, null);

await service.deleteTag(tag.id);
snapshot = await service.getSnapshot();
assert(!snapshot.tags.some(item => item.id === tag.id));
assert(!snapshot.resources.find(item => item.id === resource.id).tagIds.includes(tag.id));

await service.deleteFolder(parent.id, "inbox");
snapshot = await service.getSnapshot();
assert(!snapshot.folders.some(item => item.id === parent.id));
assert.equal(snapshot.folders.find(item => item.id === child.id).parentId, "inbox");
assert.equal(snapshot.folders.find(item => item.id === grandchild.id).parentId, child.id);
assert.equal(snapshot.resources.find(item => item.id === resource.id).folderId, "inbox");

const beforeFailure = snapshot.resources.length;
failWrites = true;
await assert.rejects(() => service.saveResource({
  url: "https://example.test/failure", normalizedUrl: "https://example.test/failure",
  sourceHost: "example.test", sourceSite: "example.test", title: "不可保存",
  description: "write failure", folderId: "inbox", tagIds: [], status: "待閱讀",
  dueDate: null, aiSummary: null, aiSuggestedTags: [], aiGeneratedAt: null
}), /本機儲存空間/);
failWrites = false;
snapshot = await service.getSnapshot();
assert.equal(snapshot.resources.length, beforeFailure, "failed persistence must not appear saved in memory");

Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: false } });
await assert.rejects(() => service.savePreferences({ captureDetailsPromptEnabled: false }), /無法連線/);
console.log("模擬服務 smoke test 通過：初始化、巢狀資料夾、標籤關聯、狀態時間、資料夾移轉、失敗回滾與離線拒絕。");
