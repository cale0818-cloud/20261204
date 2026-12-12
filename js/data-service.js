import { normalizeResourceUrl, parseResourceUrl } from "./url-utils.js";

const STORAGE_KEY = "linkkeeper.mock.v1";
const LEGACY_MIGRATION_KEY = "linkkeeper.local-data-migrated-to.v1";
const STATUS = ["待閱讀", "進行中", "已完成", "暫不處理"];
const validDueDate = value => value == null || /^\d{4}-\d{2}-\d{2}$/.test(value);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const uid = (prefix = "id") => `${prefix}_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
const stamp = () => new Date().toISOString();

function seed() {
  const now = stamp();
  const inbox = { id: "inbox", name: "收件匣", parentId: null, sortOrder: 0, isSystem: true, status: "待閱讀", dueDate: null, completedAt: null, createdAt: now, updatedAt: now };
  const folders = [
    inbox,
    { id: "folder_reading", name: "稍後閱讀", parentId: null, sortOrder: 1, isSystem: false, status: "進行中", dueDate: null, completedAt: null, createdAt: now, updatedAt: now },
    { id: "folder_design", name: "設計靈感", parentId: "folder_reading", sortOrder: 0, isSystem: false, status: "待閱讀", dueDate: null, completedAt: null, createdAt: now, updatedAt: now },
    { id: "folder_work", name: "工作參考", parentId: null, sortOrder: 2, isSystem: false, status: "待閱讀", dueDate: yesterday(), completedAt: null, createdAt: now, updatedAt: now }
  ];
  const tags = [
    { id: "tag_ideas", name: "靈感", createdAt: now, updatedAt: now },
    { id: "tag_read", name: "待看", createdAt: now, updatedAt: now },
    { id: "tag_tools", name: "工具", createdAt: now, updatedAt: now }
  ];
  const resources = [
    { id: "resource_1", url: "https://www.youtube.com/watch?v=design", normalizedUrl: "https://www.youtube.com/watch?v=design", sourceHost: "youtube.com", sourceSite: "YouTube", title: "用留白建立視覺節奏", description: "記下這支影片的版面節奏與資訊層級，整理作品集時參考。", folderId: "folder_design", tagIds: ["tag_ideas", "tag_read"], status: "進行中", dueDate: yesterday(), completedAt: null, aiSummary: null, aiSuggestedTags: [], aiGeneratedAt: null, createdAt: now, updatedAt: now },
    { id: "resource_2", url: "https://www.nngroup.com/articles/ten-usability-heuristics/", normalizedUrl: "https://www.nngroup.com/articles/ten-usability-heuristics/", sourceHost: "nngroup.com", sourceSite: "nngroup.com", title: "Usability Heuristics for User Interface Design", description: "介面檢核時的參考清單。", folderId: "folder_work", tagIds: ["tag_tools"], status: "待閱讀", dueDate: null, completedAt: null, aiSummary: null, aiSuggestedTags: [], aiGeneratedAt: null, createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: now },
    { id: "resource_3", url: "https://www.instagram.com/", normalizedUrl: "https://www.instagram.com/", sourceHost: "instagram.com", sourceSite: "Instagram", title: "品牌色彩靈感收藏", description: "觀察品牌如何使用低飽和色彩。", folderId: "folder_design", tagIds: ["tag_ideas"], status: "待閱讀", dueDate: null, completedAt: null, aiSummary: null, aiSuggestedTags: [], aiGeneratedAt: null, createdAt: new Date(Date.now() - 172800000).toISOString(), updatedAt: now },
    { id: "resource_4", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript", normalizedUrl: "https://developer.mozilla.org/en-US/docs/Web/JavaScript", sourceHost: "developer.mozilla.org", sourceSite: "developer.mozilla.org", title: "JavaScript 指南", description: "日常查閱的語言文件。", folderId: "inbox", tagIds: ["tag_tools"], status: "已完成", dueDate: new Date(Date.now() - 86400000).toISOString().slice(0, 10), completedAt: now, aiSummary: null, aiSuggestedTags: [], aiGeneratedAt: null, createdAt: new Date(Date.now() - 259200000).toISOString(), updatedAt: now }
  ];
  return { user: null, folders, tags, resources, preferences: { captureDetailsPromptEnabled: false, aiEnabled: false, aiDataConsentAcceptedAt: null, aiDataConsentVersion: 0, createdAt: now, updatedAt: now }, lastViewed: "home" };
}

function emptyAccount(user = null) {
  const value = seed();
  value.user = user;
  value.folders = value.folders.filter(folder => folder.isSystem);
  value.tags = [];
  value.resources = [];
  return value;
}

function read(key = STORAGE_KEY, fallback = seed) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    const value = JSON.parse(raw);
    if (!value?.folders?.some(f => f.id === "inbox")) value.folders = [...(value.folders || []), seed().folders[0]];
    if (value.user?.uid === "demo-user") value.user.isDemo = true;
    return value;
  } catch {
    return fallback();
  }
}

export function readLocalDataForCloudMigration(uid = "") {
  try {
    const accountKey = uid ? `linkkeeper.account.${encodeURIComponent(uid)}.v1` : "";
    const accountRaw = accountKey ? localStorage.getItem(accountKey) : null;
    const migrationTarget = localStorage.getItem(LEGACY_MIGRATION_KEY) || "";
    const raw = accountRaw || (migrationTarget && uid && migrationTarget !== uid ? null : localStorage.getItem(STORAGE_KEY));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!Array.isArray(value?.folders) || !Array.isArray(value?.resources) || !Array.isArray(value?.tags)) return null;
    return copy({
      folders: value.folders,
      resources: value.resources,
      tags: value.tags,
      preferences: value.preferences || seed().preferences
    });
  } catch {
    return null;
  }
}

let activeStorageKey = STORAGE_KEY;
let db = read();
let lastPersisted = copy(db);
function requireOnline() {
  if (!navigator.onLine) throw new Error("目前無法連線，內容尚未儲存。請保留輸入後重試。");
}
const persist = () => {
  try { localStorage.setItem(activeStorageKey, JSON.stringify(db)); lastPersisted = copy(db); }
  catch { db = copy(lastPersisted); throw new Error("本機儲存空間無法寫入，請保留內容後重試。"); }
};
const pause = () => new Promise(resolve => setTimeout(resolve, 100));
function copy(value) { return structuredClone(value); }

export const mockDataService = {
  async signIn(account = null) {
    await pause();
    let markLegacyMigration = false;
    if (account?.uid) {
      activeStorageKey = `linkkeeper.account.${encodeURIComponent(account.uid)}.v1`;
      let hasAccountData = false;
      let migrationTarget = "", hasLegacyData = false;
      try {
        hasAccountData = localStorage.getItem(activeStorageKey) !== null;
        migrationTarget = localStorage.getItem(LEGACY_MIGRATION_KEY) || "";
        hasLegacyData = localStorage.getItem(STORAGE_KEY) !== null;
      } catch {}
      markLegacyMigration = !migrationTarget;
      db = read(activeStorageKey, () => emptyAccount(account));
      if (!hasAccountData) db = !migrationTarget && hasLegacyData ? read(STORAGE_KEY, () => emptyAccount(account)) : emptyAccount(account);
      db.user = { uid: account.uid, displayName: account.displayName || account.email || "Google 使用者", email: account.email || "", photoURL: account.photoURL || "", isDemo: false };
    } else {
      activeStorageKey = STORAGE_KEY;
      db = read();
      db.user = { uid: "demo-user", displayName: "示範使用者", email: "demo@example.com", photoURL: "", isDemo: true };
      if (!db.folders?.length) db = { ...db, ...seed(), user: db.user };
    }
    if (!db.preferences) db.preferences = seed().preferences;
    lastPersisted = copy(db);
    persist();
    if(markLegacyMigration){try{localStorage.setItem(LEGACY_MIGRATION_KEY,account.uid);}catch{}}
    return copy(db.user);
  },
  async signOut() { await pause(); db.user = null; persist(); },
  async getSnapshot() { await pause(); if (!navigator.onLine) throw new Error("目前無法連線；請確認網路後重試。"); return copy(db); },
  async saveResource(input, id = null) {
    await pause(); requireOnline();
    const storedUrl = String(input.url || "").trim();
    if (!storedUrl || storedUrl.length > 2048) throw new Error("請輸入文字或網址（最多 2048 個字元）。");
    const parsedUrl = parseResourceUrl(input.normalizedUrl || normalizeResourceUrl(storedUrl));
    if (!input.folderId || !db.folders.some(f => f.id === input.folderId)) throw new Error("收藏欄位不完整。");
    if (!STATUS.includes(input.status) || !Array.isArray(input.tagIds) || !validDueDate(input.dueDate)) throw new Error("收藏進度、標籤或期限格式不正確。");
    const now = stamp(); const prior = db.resources.find(x => x.id === id);
    const item = { ...input, url: storedUrl, normalizedUrl: parsedUrl?.url || null, sourceHost: parsedUrl?.host || "", sourceSite: parsedUrl?.site || "", id: id || uid("resource"), createdAt: prior?.createdAt || now, updatedAt: now, completedAt: input.status === "已完成" ? (prior?.completedAt || now) : null };
    if (prior) db.resources = db.resources.map(x => x.id === id ? item : x); else db.resources.unshift(item);
    persist(); return copy(item);
  },
  async deleteResource(id) { await pause(); requireOnline(); db.resources = db.resources.filter(x => x.id !== id); persist(); },
  async saveFolder(input, id = null) {
    await pause(); requireOnline();
    const cleanName = String(input.name || "").trim();
    if (!cleanName) throw new Error("請輸入資料夾名稱。");
    if (input.parentId && !db.folders.some(f => f.id === input.parentId)) throw new Error("找不到上層資料夾。");
    if (!STATUS.includes(input.status) || !validDueDate(input.dueDate) || (input.tagIds !== undefined && (!Array.isArray(input.tagIds) || input.tagIds.some(tagId => !db.tags.some(tag => tag.id === tagId))))) throw new Error("資料夾進度、期限或標籤格式不正確。");
    if (db.folders.some(f => f.id !== id && f.parentId === input.parentId && f.name.trim().toLocaleLowerCase() === cleanName.toLocaleLowerCase())) throw new Error("同一層的資料夾已經有這個名稱。");
    if (id && input.parentId === id) throw new Error("資料夾不能設為自己的上層。");
    if (id) { const descendants = new Set([id]); let changed = true; while (changed) { changed = false; for (const f of db.folders) if (descendants.has(f.parentId) && !descendants.has(f.id)) { descendants.add(f.id); changed = true; } } if (descendants.has(input.parentId)) throw new Error("不能將資料夾移至自己的子資料夾。"); }
    const now = stamp(); const prior = db.folders.find(x => x.id === id);
    const item = { ...input, name: prior?.isSystem ? prior.name : cleanName, tagIds: Array.isArray(input.tagIds) ? [...new Set(input.tagIds)] : prior?.tagIds || [], id: id || uid("folder"), isSystem: prior?.isSystem || false, sortOrder: prior?.sortOrder ?? (Math.max(0, ...db.folders.filter(f => f.parentId === input.parentId).map(f => f.sortOrder)) + 1), createdAt: prior?.createdAt || now, updatedAt: now, completedAt: input.status === "已完成" ? (prior?.completedAt || now) : null };
    if (prior) db.folders = db.folders.map(x => x.id === id ? item : x); else db.folders.push(item);
    persist(); return copy(item);
  },
  async reorderFolder(id, direction) {
    requireOnline();
    const item = db.folders.find(f => f.id === id); if (!item) return;
    const group = db.folders.filter(f => f.parentId === item.parentId && !f.isSystem).sort((a,b) => a.sortOrder - b.sortOrder);
    const index = group.findIndex(f => f.id === id), other = group[index + direction]; if (!other) return;
    [item.sortOrder, other.sortOrder] = [other.sortOrder, item.sortOrder]; item.updatedAt = stamp(); other.updatedAt = stamp(); persist();
  },
  async deleteFolder(id, targetId = null) {
    await pause(); requireOnline(); const folder = db.folders.find(f => f.id === id);
    if (!folder || folder.isSystem) throw new Error("此資料夾不可刪除。");
    const descendants = new Set([id]); let changed = true;
    while (changed) { changed = false; for (const f of db.folders) if (descendants.has(f.parentId) && !descendants.has(f.id)) { descendants.add(f.id); changed = true; } }
    const hasContent = db.resources.some(r => descendants.has(r.folderId)) || db.folders.some(f => f.id !== id && descendants.has(f.id));
    if (hasContent && !targetId) throw new Error("含有內容的資料夾需要指定移轉目標。");
    if (targetId && descendants.has(targetId)) throw new Error("不能移入即將刪除的子資料夾。");
    if (targetId && !db.folders.some(f => f.id === targetId)) throw new Error("找不到移轉目標資料夾。");
    const directChildren = db.folders.filter(f => f.parentId === id);
    for (const child of directChildren) {
      const duplicate = db.folders.some(f => f.id !== id && f.parentId === targetId && f.name.trim().toLocaleLowerCase() === child.name.trim().toLocaleLowerCase());
      if (duplicate) throw new Error(`移轉目標已有名為「${child.name}」的資料夾，請先重新命名或選擇其他目標。`);
    }
    let nextSortOrder = Math.max(0, ...db.folders.filter(f => f.parentId === targetId && !descendants.has(f.id)).map(f => f.sortOrder)) + 1;
    db.resources = db.resources.map(r => descendants.has(r.folderId) ? { ...r, folderId: targetId || "inbox", updatedAt: stamp() } : r);
    // Keep deeper nesting and only reparent the deleted folder's direct children.
    db.folders = db.folders.filter(f => !descendants.has(f.id)).concat(db.folders.filter(f => descendants.has(f.id) && f.id !== id).map(f => {
      const direct = f.parentId === id;
      return { ...f, parentId: direct ? (targetId || "inbox") : f.parentId, sortOrder: direct ? nextSortOrder++ : f.sortOrder, updatedAt: stamp() };
    }));
    persist();
  },
  async saveTag(name, id = null) {
    await pause(); requireOnline(); const now = stamp(), prior = db.tags.find(t => t.id === id);
    if (!name.trim()) throw new Error("請輸入標籤名稱。");
    if (db.tags.some(tag => tag.id !== id && tag.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase())) throw new Error("這個標籤名稱已存在。");
    const item = { id: id || uid("tag"), name: name.trim(), createdAt: prior?.createdAt || now, updatedAt: now };
    if (prior) { db.tags = db.tags.map(t => t.id === id ? item : t); }
    else db.tags.push(item);
    persist(); return copy(item);
  },
  async deleteTag(id) { await pause(); requireOnline(); db.tags = db.tags.filter(t => t.id !== id); db.resources = db.resources.map(r => ({ ...r, tagIds: r.tagIds.filter(x => x !== id) })); db.folders = db.folders.map(f => ({ ...f, tagIds: (f.tagIds || []).filter(x => x !== id) })); persist(); },
  async savePreferences(prefs) { await pause(); requireOnline(); db.preferences = { ...db.preferences, ...prefs, updatedAt: stamp() }; persist(); return copy(db.preferences); },
  async deleteAccountData() { await pause(); requireOnline(); db = emptyAccount(null); persist(); },
  async clearDemoData() { requireOnline(); db = seed(); persist(); },
  async replaceResource(id, updates) { const found = db.resources.find(r => r.id === id); if (!found) throw new Error("找不到這筆收藏。"); return this.saveResource({ ...found, ...updates }, id); }
};

export const statuses = STATUS;
export const localDate = today;
export const makeId = uid;
export const localTimestamp = stamp;
