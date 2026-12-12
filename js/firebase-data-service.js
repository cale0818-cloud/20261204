import { normalizeResourceUrl, parseResourceUrl } from "./url-utils.js";
import { firebaseConfig, FIREBASE_SDK_VERSION, isFirebaseConfigured } from "./firebase-config.js";

const SDK_VERSION = FIREBASE_SDK_VERSION;
const STATUS = ["待閱讀", "進行中", "已完成", "暫不處理"];
const validDueDate = value => value == null || /^\d{4}-\d{2}-\d{2}$/.test(value);
const stamp = () => new Date().toISOString();
const makeId = prefix => `${prefix}_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
const DEFAULT_INBOX = { id: "inbox", name: "收件匣", parentId: null, sortOrder: 0, isSystem: true, status: "待閱讀", dueDate: null, completedAt: null };
let contextPromise;
let activeUser = null;

async function getContext() {
  if (!isFirebaseConfigured()) throw new Error("尚未設定 Firebase 網頁應用程式。");
  if (!contextPromise) {
    contextPromise = Promise.all([
      import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-firestore.js`)
    ]).then(([appSdk, firestoreSdk]) => {
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(firebaseConfig);
      return { db: firestoreSdk.getFirestore(app), ...firestoreSdk };
    }).catch(error => {
      contextPromise = null;
      throw error;
    });
  }
  return contextPromise;
}

function requireUser() {
  if (!activeUser?.uid) throw new Error("請先登入 Google 帳號。");
  if (!navigator.onLine) throw new Error("目前無法連線，雲端資料尚未儲存。請保留內容後重試。");
}

function accountCollection(ctx, name) {
  requireUser();
  return ctx.collection(ctx.db, "users", activeUser.uid, name);
}

function accountDoc(ctx, collectionName, id) {
  return ctx.doc(ctx.db, "users", activeUser.uid, collectionName, id);
}

function storedRecord(item) {
  const { id, ...record } = item;
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function cleanImportedRecord(item, collectionName) {
  if (!item || typeof item.id !== "string" || !item.id || item.id.includes("/")) {
    throw new Error(`本機${collectionName}資料有無效識別碼，尚未上傳。`);
  }
  return { id: item.id, data: storedRecord(item) };
}

async function commitOperations(ctx, operations) {
  const maxBatchSize = 400;
  for (let start = 0; start < operations.length; start += maxBatchSize) {
    const batch = ctx.writeBatch(ctx.db);
    for (const operation of operations.slice(start, start + maxBatchSize)) {
      const ref = accountDoc(ctx, operation.collection, operation.id);
      if (operation.type === "delete") batch.delete(ref);
      else batch.set(ref, operation.data);
    }
    await batch.commit();
  }
}

async function fetchSnapshot(ctx) {
  requireUser();
  const [foldersResult, tagsResult, resourcesResult, preferencesResult] = await Promise.all([
    ctx.getDocs(accountCollection(ctx, "folders")),
    ctx.getDocs(accountCollection(ctx, "tags")),
    ctx.getDocs(accountCollection(ctx, "resources")),
    ctx.getDoc(accountDoc(ctx, "settings", "preferences"))
  ]);
  const folders = foldersResult.docs.map(item => ({ id: item.id, ...item.data() }));
  if (!folders.some(folder => folder.id === "inbox")) folders.unshift({ ...DEFAULT_INBOX, createdAt: stamp(), updatedAt: stamp() });
  const tags = tagsResult.docs.map(item => ({ id: item.id, ...item.data() }));
  const resources = resourcesResult.docs.map(item => ({ id: item.id, ...item.data() }));
  const preferences = preferencesResult.exists() ? preferencesResult.data() : {
    captureDetailsPromptEnabled: false,
    aiEnabled: false,
    aiDataConsentAcceptedAt: null,
    aiDataConsentVersion: 0,
    createdAt: stamp(),
    updatedAt: stamp()
  };
  const hasCloudData = resources.length > 0 || tags.length > 0 || folders.some(folder => !folder.isSystem) || preferencesResult.exists();
  return { user: structuredClone(activeUser), folders, tags, resources, preferences, hasCloudData, hasPreferences: preferencesResult.exists(), lastViewed: "home" };
}

function cloudHasUserData(snapshot) {
  return !!snapshot?.hasCloudData;
}

export const firebaseDataService = {
  async signIn(account) {
    if (!account?.uid) throw new Error("無法確認 Google 帳號。");
    activeUser = {
      uid: account.uid,
      displayName: account.displayName || account.email || "Google 使用者",
      email: account.email || "",
      photoURL: account.photoURL || "",
      isDemo: false
    };
    await fetchSnapshot(await getContext());
    return structuredClone(activeUser);
  },

  async signOut() { activeUser = null; },

  async getSnapshot() { return fetchSnapshot(await getContext()); },

  async hasCloudData() {
    return cloudHasUserData(await fetchSnapshot(await getContext()));
  },

  async importLocalData(localData) {
    requireUser();
    const ctx = await getContext();
    const remote = await fetchSnapshot(ctx);
    const incoming = {
      folders: (localData?.folders || []).map(item => cleanImportedRecord(item, "資料夾")),
      tags: (localData?.tags || []).map(item => cleanImportedRecord(item, "標籤")),
      resources: (localData?.resources || []).map(item => cleanImportedRecord(item, "收藏"))
    };
    for (const [key, collectionName] of [["folders", "folders"], ["tags", "tags"], ["resources", "resources"]]) {
      const incomingById = new Map(incoming[key].map(item => [item.id, item.data]));
      const existing = remote[key].filter(item => key !== "folders" || !item.isSystem);
      if (existing.some(item => !incomingById.has(item.id) || stableStringify(storedRecord(item)) !== stableStringify(incomingById.get(item.id)))) {
        throw new Error("雲端已有其他資料，為避免覆蓋或混合內容，請先整理後再匯入。");
      }
    }
    if (remote.hasPreferences && localData?.preferences) {
      const matchesLocal = Object.entries(localData.preferences).every(([key, value]) => remote.preferences[key] === value);
      if (!matchesLocal) throw new Error("雲端偏好設定與本機不同，為避免覆蓋，請先整理後再匯入。");
    }
    const operations = [];
    for (const collection of ["tags", "folders", "resources"]) {
      for (const item of incoming[collection]) operations.push({ type: "set", collection, id: item.id, data: item.data });
    }
    const preferences = localData?.preferences;
    if (preferences && typeof preferences === "object") {
      const importedPreferences = remote.hasPreferences ? { ...preferences } : {
        ...preferences,
        captureDetailsPromptEnabled: false,
        aiEnabled: false,
        aiDataConsentAcceptedAt: null,
        aiDataConsentVersion: 0
      };
      if (!remote.hasPreferences) delete importedPreferences.accountSetupNoticeSeenAt;
      operations.push({ type: "set", collection: "settings", id: "preferences", data: storedRecord({ ...importedPreferences, id: "preferences" }) });
    }
    await commitOperations(ctx, operations);
    return this.getSnapshot();
  },

  async saveResource(input, id = null) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const storedUrl = String(input.url || "").trim();
    if (!storedUrl || storedUrl.length > 2048) throw new Error("請輸入文字或網址（最多 2048 個字元）。");
    const parsedUrl = parseResourceUrl(input.normalizedUrl || normalizeResourceUrl(storedUrl));
    if (!input.folderId || !snapshot.folders.some(folder => folder.id === input.folderId)) throw new Error("收藏欄位不完整。");
    if (!STATUS.includes(input.status) || !Array.isArray(input.tagIds) || !validDueDate(input.dueDate)) throw new Error("收藏進度、標籤或期限格式不正確。");
    const now = stamp();
    const prior = id ? snapshot.resources.find(item => item.id === id) : null;
    const item = {
      ...input,
      url: storedUrl,
      normalizedUrl: parsedUrl?.url || null,
      sourceHost: parsedUrl?.host || "",
      sourceSite: parsedUrl?.site || "",
      id: id || makeId("resource"),
      createdAt: prior?.createdAt || now,
      updatedAt: now,
      completedAt: input.status === "已完成" ? (prior?.completedAt || now) : null
    };
    await ctx.setDoc(accountDoc(ctx, "resources", item.id), storedRecord(item));
    return item;
  },

  async deleteResource(id) {
    requireUser();
    const ctx = await getContext();
    await ctx.deleteDoc(accountDoc(ctx, "resources", id));
  },

  async saveFolder(input, id = null) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const cleanName = String(input.name || "").trim();
    if (!cleanName) throw new Error("請輸入資料夾名稱。");
    if (input.parentId && !snapshot.folders.some(folder => folder.id === input.parentId)) throw new Error("找不到上層資料夾。");
    if (!STATUS.includes(input.status) || !validDueDate(input.dueDate) || (input.tagIds !== undefined && (!Array.isArray(input.tagIds) || input.tagIds.some(tagId => !snapshot.tags.some(tag => tag.id === tagId))))) throw new Error("資料夾進度、期限或標籤格式不正確。");
    if (snapshot.folders.some(folder => folder.id !== id && folder.parentId === input.parentId && folder.name.trim().toLocaleLowerCase() === cleanName.toLocaleLowerCase())) throw new Error("同一層的資料夾已經有這個名稱。");
    if (id && input.parentId === id) throw new Error("資料夾不能設為自己的上層。");
    if (id) {
      const descendants = new Set([id]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const folder of snapshot.folders) if (descendants.has(folder.parentId) && !descendants.has(folder.id)) { descendants.add(folder.id); changed = true; }
      }
      if (descendants.has(input.parentId)) throw new Error("不能將資料夾移至自己的子資料夾。");
    }
    const prior = snapshot.folders.find(folder => folder.id === id);
    const item = {
      ...input,
      name: prior?.isSystem ? prior.name : cleanName,
      tagIds: Array.isArray(input.tagIds) ? [...new Set(input.tagIds)] : prior?.tagIds || [],
      id: id || makeId("folder"),
      isSystem: prior?.isSystem || false,
      sortOrder: prior?.sortOrder ?? (Math.max(0, ...snapshot.folders.filter(folder => folder.parentId === input.parentId).map(folder => folder.sortOrder)) + 1),
      createdAt: prior?.createdAt || stamp(),
      updatedAt: stamp(),
      completedAt: input.status === "已完成" ? (prior?.completedAt || stamp()) : null
    };
    await ctx.setDoc(accountDoc(ctx, "folders", item.id), storedRecord(item));
    return item;
  },

  async reorderFolder(id, direction) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const item = snapshot.folders.find(folder => folder.id === id);
    if (!item) return;
    const group = snapshot.folders.filter(folder => folder.parentId === item.parentId && !folder.isSystem).sort((a, b) => a.sortOrder - b.sortOrder);
    const index = group.findIndex(folder => folder.id === id);
    const other = group[index + direction];
    if (!other) return;
    const now = stamp();
    const operations = [
      { type: "set", collection: "folders", id: item.id, data: storedRecord({ ...item, sortOrder: other.sortOrder, updatedAt: now }) },
      { type: "set", collection: "folders", id: other.id, data: storedRecord({ ...other, sortOrder: item.sortOrder, updatedAt: now }) }
    ];
    await commitOperations(ctx, operations);
  },

  async deleteFolder(id, targetId = null) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const folder = snapshot.folders.find(item => item.id === id);
    if (!folder || folder.isSystem) throw new Error("此資料夾不可刪除。");
    const descendants = new Set([id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of snapshot.folders) if (descendants.has(item.parentId) && !descendants.has(item.id)) { descendants.add(item.id); changed = true; }
    }
    const directChildren = snapshot.folders.filter(item => item.parentId === id);
    const hasContent = snapshot.resources.some(item => descendants.has(item.folderId)) || directChildren.length > 0;
    if (hasContent && !targetId) throw new Error("含有內容的資料夾需要指定移轉目標。");
    if (targetId && descendants.has(targetId)) throw new Error("不能移入即將刪除的子資料夾。");
    if (targetId && !snapshot.folders.some(item => item.id === targetId)) throw new Error("找不到移轉目標資料夾。");
    for (const child of directChildren) {
      if (snapshot.folders.some(item => item.id !== id && item.parentId === targetId && item.name.trim().toLocaleLowerCase() === child.name.trim().toLocaleLowerCase())) throw new Error(`移轉目標已有名為「${child.name}」的資料夾，請先重新命名或選擇其他目標。`);
    }
    let nextSortOrder = Math.max(0, ...snapshot.folders.filter(item => item.parentId === targetId && !descendants.has(item.id)).map(item => item.sortOrder)) + 1;
    const now = stamp();
    const operations = [];
    for (const resource of snapshot.resources.filter(item => descendants.has(item.folderId))) {
      operations.push({ type: "set", collection: "resources", id: resource.id, data: storedRecord({ ...resource, folderId: targetId || "inbox", updatedAt: now }) });
    }
    for (const child of directChildren) {
      operations.push({ type: "set", collection: "folders", id: child.id, data: storedRecord({ ...child, parentId: targetId || null, sortOrder: nextSortOrder++, updatedAt: now }) });
    }
    operations.push({ type: "delete", collection: "folders", id });
    await commitOperations(ctx, operations);
  },

  async saveTag(name, id = null) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("請輸入標籤名稱。");
    if (snapshot.tags.some(tag => tag.id !== id && tag.name.trim().toLocaleLowerCase() === cleanName.toLocaleLowerCase())) throw new Error("這個標籤名稱已存在。");
    const prior = snapshot.tags.find(tag => tag.id === id);
    const item = { id: id || makeId("tag"), name: cleanName, createdAt: prior?.createdAt || stamp(), updatedAt: stamp() };
    await ctx.setDoc(accountDoc(ctx, "tags", item.id), storedRecord(item));
    return item;
  },

  async deleteTag(id) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const operations = [];
    for (const resource of snapshot.resources.filter(item => item.tagIds?.includes(id))) {
      operations.push({ type: "set", collection: "resources", id: resource.id, data: storedRecord({ ...resource, tagIds: resource.tagIds.filter(tagId => tagId !== id), updatedAt: stamp() }) });
    }
    for (const folder of snapshot.folders.filter(item => item.tagIds?.includes(id))) {
      operations.push({ type: "set", collection: "folders", id: folder.id, data: storedRecord({ ...folder, tagIds: folder.tagIds.filter(tagId => tagId !== id), updatedAt: stamp() }) });
    }
    operations.push({ type: "delete", collection: "tags", id });
    await commitOperations(ctx, operations);
  },

  async savePreferences(preferences) {
    requireUser();
    const ctx = await getContext();
    const snapshot = await fetchSnapshot(ctx);
    const item = { ...snapshot.preferences, ...preferences, updatedAt: stamp() };
    await ctx.setDoc(accountDoc(ctx, "settings", "preferences"), storedRecord(item), { merge: true });
    return item;
  },

  async deleteAccountData() {
    requireUser();
    const ctx = await getContext();
    const [folders, tags, resources, settings] = await Promise.all([
      ctx.getDocs(accountCollection(ctx, "folders")),
      ctx.getDocs(accountCollection(ctx, "tags")),
      ctx.getDocs(accountCollection(ctx, "resources")),
      ctx.getDocs(accountCollection(ctx, "settings"))
    ]);
    const operations = [];
    for (const [collection, result] of [["resources", resources], ["folders", folders], ["tags", tags], ["settings", settings]]) {
      for (const item of result.docs) operations.push({ type: "delete", collection, id: item.id });
    }
    await commitOperations(ctx, operations);
  },

  async clearDemoData() { throw new Error("Firestore 帳號不支援清除示範資料。"); },

  async replaceResource(id, updates) {
    const snapshot = await this.getSnapshot();
    const found = snapshot.resources.find(item => item.id === id);
    if (!found) throw new Error("找不到這筆收藏。");
    return this.saveResource({ ...found, ...updates }, id);
  }
};
