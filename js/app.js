import { mockDataService, localDate, readLocalDataForCloudMigration } from "./data-service.js";
import { geminiAiService } from "./ai-service.js?v=assistant-folder-hierarchy-20261212";
import { getDailyMotto, clearMottoSession } from "./motivational-motto.js?v=daily-motto-combined-nouns-20261212";
import { parseResourceUrl, normalizeResourceUrl } from "./url-utils.js?v=source-labels-20261213";
import { isFirebaseConfigured } from "./firebase-config.js";
import { getCurrentGoogleUser, signInWithGoogle, signOutGoogle } from "./firebase-auth.js";
import { firebaseDataService } from "./firebase-data-service.js";

const app = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");
const RESOURCE_STATUS_TABS = ["待閱讀", "進行中", "已完成", "暫不處理"];
const DEFAULT_RESOURCE_STATUS = "待閱讀";
const AI_CONSENT_VERSION = 4;
const data = isFirebaseConfigured() ? firebaseDataService : mockDataService;
const RECENT_FOLDERS_KEY = "linkkeeper.recent-folders.v1";
const cloudImportSkipKey = uid => `linkkeeper.cloud-import-skipped.${encodeURIComponent(uid)}`;
function readRecentFolderIds() { try { const value=JSON.parse(localStorage.getItem(RECENT_FOLDERS_KEY)||"[]");return Array.isArray(value)?value.filter(id=>typeof id==="string"):[]; } catch { return []; } }
const state = { snapshot: null, route: "home", routeHistory: [], query: "", filters: { folder: "", tags: [], source: "", status: DEFAULT_RESOURCE_STATUS, createdFrom: "", createdTo: "", dueFrom: "", dueTo: "", overdue: false }, modal: null, busy: false, assistantBusy: false, aiMessages: [], assistantIncludeLibrary: false, online: navigator.onLine, searchOpen: false, recentFolderIds: readRecentFolderIds(), folderResultsExpanded: false, pendingCloudImport: null, pendingAccountSetupNotice: false, pendingProgressGuideNotice: false, dailyMotto: "" };
let accountMenuOpen = false;
let mottoRefreshTimer = null;
let mottoMarqueeStartedAt = null;
let workspaceNavScrollLeft = 0;
const mobileFilterTapTimes = new WeakMap();
const homeNoteEnterState = new WeakMap();
const HOME_NOTE_DOUBLE_ENTER_MS = 450;
function startDailyMotto(freshLogin = false) {
  if (mottoRefreshTimer) clearTimeout(mottoRefreshTimer);
  if (freshLogin) clearMottoSession();
  state.dailyMotto = getDailyMotto();
  mottoMarqueeStartedAt = performance.now();
  const tomorrow = new Date();
  tomorrow.setHours(24, 0, 1, 0);
  mottoRefreshTimer = setTimeout(() => { startDailyMotto(); render(); }, tomorrow.getTime() - Date.now());
}
function stopDailyMotto() {
  if (mottoRefreshTimer) clearTimeout(mottoRefreshTimer);
  mottoRefreshTimer = null;
  state.dailyMotto = "";
  clearMottoSession();
}
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const icon = (name, size = 20) => {
  const paths = { home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', tag: '<path d="M20 13 13 20 3 10V4h6z"/><circle cx="7.5" cy="7.5" r=".5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8z"/>', close: '<path d="m18 6-12 12M6 6l12 12"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 18l-6-6 6-6"/>', external: '<path d="M14 3h7v7M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>', edit: '<path d="m16 4 4 4L9 19H5v-4z"/><path d="m14 6 4 4"/>', check: '<path d="m5 12 4 4L19 6"/>', chevron: '<path d="m9 18 6-6-6-6"/>', spark: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1z"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>' };
  paths.settings = '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1m0-13.4-2.1 2.1m-9.2 9.2-2.1 2.1"/>';
  paths.logout = '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.more}</svg>`;
};
const fmtDate = value => value ? new Intl.DateTimeFormat("zh-TW", { year: "numeric", month: "short", day: "numeric" }).format(new Date(`${value.slice(0, 10)}T12:00:00`)) : "未設定期限";
const fmtStamp = value => value ? new Intl.DateTimeFormat("zh-TW", { month: "short", day: "numeric" }).format(new Date(value)) : "";
const statusClass = status => ({ "待閱讀": "status-unread", "進行中": "status-progress", "已完成": "status-done", "暫不處理": "status-paused" })[status] || "";
const normalizedStatus = status => { const value = String(status || "").trim(); return RESOURCE_STATUS_TABS.includes(value) ? value : DEFAULT_RESOURCE_STATUS; };
const folderById = id => state.snapshot?.folders.find(f => f.id === id);
const tagById = id => state.snapshot?.tags.find(t => t.id === id);
const isPastDue = item => !!item.dueDate && item.dueDate < localDate();
const isOverdue = item => isPastDue(item) && !["已完成", "暫不處理"].includes(item.status);
const rootFolders = () => state.snapshot.folders.filter(f => !f.parentId).sort((a,b) => a.sortOrder - b.sortOrder);
const childrenOf = id => state.snapshot.folders.filter(f => f.parentId === id).sort((a,b) => a.sortOrder - b.sortOrder);
function descendantIds(id) { const out = new Set([id]); let changed = true; while (changed) { changed = false; for (const f of state.snapshot.folders) if (out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); changed = true; } } return out; }
function pathForFolder(id) { const path = []; let item = folderById(id); while (item) { path.unshift(item.name); item = folderById(item.parentId); } return path.join(" > "); }
function sourceFor(value) { const parsed = parseResourceUrl(normalizeResourceUrl(value)); return parsed ? { host: parsed.host, site: parsed.site } : { host: "", site: "" }; }
function sourceForResource(item) { const source=sourceFor(item?.normalizedUrl||item?.url||""); return {host:source.host||item?.sourceHost||"",site:source.host?source.site:(item?.sourceSite||"")}; }
function sourceHintHTML(source) { if(!source.host)return ""; const domain=source.site&&source.site.toLowerCase()!==source.host.toLowerCase()?` <span class="source-domain-label">網域：${esc(source.host)}</span>`:""; return `來源網站：<span class="source-chip">${esc(source.site||source.host)}</span>${domain}`; }
function sourcePreviewHTML(source, value="") { if(source.host)return `${icon("external",15)}<span>來源網站</span><strong>${esc(source.site||source.host)}</strong>${source.site&&source.site.toLowerCase()!==source.host.toLowerCase()?`<small class="source-preview-domain">網域：${esc(source.host)}</small>`:""}`; return `${icon(value?"book":"external",15)}<span>${value?"文字內容":"來源網站"}</span><small>${value?"將以文字保存":"輸入網址或文字"}</small>`; }
function resourceNotes(item) {
  const title = String(item?.title || "").trim();
  const notes = [...new Set([item?.description, item?.notes, item?.note]
    .map(value => String(value || "").trim())
    .filter(Boolean))];
  if (title && !notes.some(note => note === title || note.startsWith(`${title}\n`))) notes.unshift(title);
  return notes.join("\n");
}

async function refresh() {
  try { state.snapshot = await data.getSnapshot(); state.assistantIncludeLibrary = !!state.snapshot.preferences?.assistantIncludeLibrary; state.online = navigator.onLine; render(); }
  catch (error) { state.loadError = error.message; render(); }
}
function maybePromptCloudImport(uid) {
  if (data !== firebaseDataService || state.snapshot?.hasCloudData) return;
  let skipped = false;
  try { skipped = localStorage.getItem(cloudImportSkipKey(uid)) === "1"; } catch {}
  if (skipped) return;
  const localData = readLocalDataForCloudMigration(uid);
  if (!localData || (!localData.resources.length && !localData.tags.length && !localData.folders.some(folder => !folder.isSystem))) return;
  state.pendingCloudImport = localData;
  state.modal = { type: "cloud-import" };
}
function queueAccountSetupNotice() {
  const newAccount = data === firebaseDataService && !!state.snapshot && !state.snapshot.hasPreferences;
  state.pendingAccountSetupNotice = newAccount && !state.snapshot.preferences?.accountSetupNoticeSeenAt;
  state.pendingProgressGuideNotice = data === firebaseDataService && !!state.snapshot && !state.snapshot.preferences?.progressGuideSeenAt;
}
function showPendingAccountSetupNotice() {
  if (state.modal) return false;
  if (state.pendingAccountSetupNotice) {
    state.pendingAccountSetupNotice = false;
    state.modal = { type: "account-setup" };
    return true;
  }
  if (state.pendingProgressGuideNotice) {
    state.pendingProgressGuideNotice = false;
    state.modal = { type: "progress-guide", onboarding: true };
    return true;
  }
  return false;
}
async function finishAccountSetupNotice(openSettings = false) {
  state.modal = null;
  state.pendingAccountSetupNotice = false;
  if (openSettings) {
    state.route = "settings";
    location.hash = "/settings";
  }
  render();
  try {
    await data.savePreferences({ accountSetupNoticeSeenAt: new Date().toISOString() });
    await refresh();
    showPendingAccountSetupNotice();
    if (state.modal) render();
  } catch (error) {
    toast(`提醒狀態無法同步：${error.message || "請稍後重試。"}`, "error");
  }
}
async function finishProgressGuide() {
  const shouldSave = !!state.modal?.onboarding;
  state.modal = null;
  render();
  if (!shouldSave) return;
  try {
    const preferences = await data.savePreferences({ progressGuideSeenAt: new Date().toISOString() });
    state.snapshot.preferences = { ...state.snapshot.preferences, ...preferences };
  } catch (error) {
    toast(`進度說明狀態無法同步：${error.message || "請稍後再試。"}`, "error");
  }
}
function toast(message, type = "success") {
  const el = document.createElement("div"); el.className = `toast toast-${type}`; el.innerHTML = `${icon(type === "success" ? "check" : "close", 18)}<span>${esc(message)}</span>`; toastRegion.append(el); setTimeout(() => el.remove(), 3600);
}
function markFormPending(form, message) {
  form.dataset.pending = "true";
  form.setAttribute("aria-busy", "true");
  const status = form.querySelector("[data-operation-status]") || document.createElement("p");
  if (!status.parentElement) {
    status.className = "operation-status";
    status.dataset.operationStatus = "";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const anchor = form.querySelector(".modal-footer, .home-classify-button");
    form.insertBefore(status, anchor || null);
  }
  status.textContent = message;
  status.hidden = false;
  const modalClose = form.closest(".modal-card")?.querySelector(".modal-close");
  const controls = [...new Set([...form.querySelectorAll("button, input, textarea, select"), ...(modalClose ? [modalClose] : [])])];
  const disabledBefore = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  return () => {
    if (!form.isConnected) return;
    form.removeAttribute("aria-busy");
    delete form.dataset.pending;
    controls.forEach((control, index) => { control.disabled = disabledBefore[index]; });
    status.hidden = true;
  };
}
function markButtonPending(button, message) {
  const originalHTML = button.innerHTML;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = message;
  return () => {
    if (!button.isConnected) return;
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.innerHTML = originalHTML;
  };
}
function recordFolderVisit(id) { if(!id||!state.snapshot?.folders.some(folder=>folder.id===id&&!folder.isSystem))return;state.recentFolderIds=[id,...state.recentFolderIds.filter(folderId=>folderId!==id&&state.snapshot.folders.some(folder=>folder.id===folderId&&!folder.isSystem))];try{localStorage.setItem(RECENT_FOLDERS_KEY,JSON.stringify(state.recentFolderIds));}catch{} }
function setRoute(route, recordHistory = true) { if (recordHistory && route !== state.route) { state.routeHistory.push(state.route); if (state.routeHistory.length > 30) state.routeHistory.shift(); } state.route = route; accountMenuOpen = false; if(route.startsWith("folder/"))recordFolderVisit(route.split("/")[1]); state.modal = null; state.query = ""; state.filters = { folder: "", tags: [], source: "", status: DEFAULT_RESOURCE_STATUS, createdFrom: "", createdTo: "", dueFrom: "", dueTo: "", overdue: false }; location.hash = `/${route}`; render(); if(route==="home")setTimeout(()=>document.querySelector("#home-capture")?.focus(),0); }
const user = () => state.snapshot?.user;
function authUserData(account) { return { uid:account.uid, displayName:account.displayName||account.email||"Google 使用者", email:account.email||"", photoURL:account.photoURL||"" }; }
function authErrorMessage(error) {
  if (error?.code === "auth/unauthorized-domain") return "這個網站網址尚未加入 Firebase 的授權網域。";
  if (error?.code === "auth/operation-not-allowed") return "Firebase 尚未啟用 Google 登入 provider。";
  if (error?.code === "auth/network-request-failed") return "網路連線失敗，Google 登入尚未完成。";
  if (error?.code === "auth/popup-closed-by-user") return "Google 登入視窗已關閉。";
  return error?.message || "Google 登入暫時無法完成，請稍後再試。";
}

function accountMenuHTML() {
  const account = user();
  const name = String(account?.displayName || "Google 使用者").trim();
  return `<div class="account-menu"><button class="avatar" type="button" data-action="toggle-account-menu" aria-label="帳號選單" aria-haspopup="true" aria-expanded="${accountMenuOpen}" aria-controls="account-popover" title="帳號與登出">${esc(name.slice(0, 1) || "示")}</button>${accountMenuOpen ? `<section class="account-popover" id="account-popover" aria-label="登入帳號"><div class="account-popover-user"><strong>${esc(name)}</strong><span>${esc(account?.email || "登入帳號")}</span></div><button class="account-logout" type="button" data-action="logout">${icon("logout", 16)}<span>登出</span></button></section>` : ""}</div>`;
}
function render() {
  if (state.loadError && !state.snapshot) { app.innerHTML = `<main class="center-state"><section class="error-panel"><div class="brand-mark">${icon("book", 25)}</div><h1>暫時無法載入資料</h1><p>${esc(state.loadError)}</p><button class="button button-primary" data-action="retry">重新載入</button></section></main>`; return; }
  if (!state.snapshot?.user) { renderLogin(); return; }
  if (mottoMarqueeStartedAt == null) mottoMarqueeStartedAt = performance.now();
  const currentWorkspaceNav = app.querySelector(".workspace-nav");
  if (currentWorkspaceNav) workspaceNavScrollLeft = currentWorkspaceNav.scrollLeft;
  const routeTheme = state.route.startsWith("folder/") ? "folders" : state.route.startsWith("tag/") ? "tags" : state.route;
  const homeSky = routeTheme === "home" ? `<div class="home-sky-clouds" aria-hidden="true"><span class="home-cloud home-cloud-one"></span><span class="home-cloud home-cloud-two"></span><span class="home-cloud home-cloud-three"></span></div>` : "";
  app.innerHTML = `${state.online ? "" : `<div class="offline-banner">${icon("clock", 16)} 離線中：操作不會保存，請在重新連線後重試。</div>`}<div class="app-shell"><main class="main-area route-${routeTheme}">${homeSky}<header class="topbar"><button class="topbar-brand" data-route="home" aria-label="回到首頁"><span class="brand-mark">${icon("book", 21)}</span><span>拾鏈 <small>LINKKEEPER</small></span></button><div class="motto-marquee" role="status" aria-label="勵志小語：${esc(state.dailyMotto)}"><div class="motto-track"><span>勵志小語：${esc(state.dailyMotto)}</span><span aria-hidden="true">勵志小語：${esc(state.dailyMotto)}</span></div></div><div class="top-actions">${accountMenuHTML()}</div></header><nav class="workspace-nav" aria-label="工作區選單">${workspaceNav()}</nav><section class="page-content">${pageContent()}</section></main></div>${state.modal ? modalHTML() : ""}`;
  syncCompactFilterInputs();
  const mottoTrack = app.querySelector(".motto-track");
  if (mottoTrack) mottoTrack.style.animationDelay = `-${((performance.now() - mottoMarqueeStartedAt) % 30000)}ms`;
  const workspaceNavElement = app.querySelector(".workspace-nav");
  if (workspaceNavElement) workspaceNavElement.scrollLeft = workspaceNavScrollLeft;
  if (state.route === "assistant") assistantContextPreview();
}
function renderLogin() {
  const firebaseReady=isFirebaseConfigured();
  app.innerHTML = `<main class="login-layout"><div class="login-art"><div class="login-art-orb orb-one"></div><div class="login-art-orb orb-two"></div><div class="login-art-content"><span class="brand-lockup"><span class="brand-mark">${icon("book", 25)}</span><span>拾鏈 <small>LINKKEEPER</small></span></span><div class="login-illustration"><div class="illus-card illus-main"><span class="illus-label" aria-hidden="true"></span><div class="illus-title-art" aria-hidden="true">${icon("book", 22)}<span><i></i><i></i></span></div><span class="illus-url" aria-hidden="true"></span><span class="illus-note" aria-hidden="true"><i></i><i></i></span><div class="illus-tags" aria-hidden="true"><b></b><b></b></div></div><div class="illus-card illus-small">${icon("folder", 19)}<span class="illus-folder-lines" aria-hidden="true"><i></i><i></i></span></div><div class="illus-dot">${icon("spark", 19)}</div></div><p class="login-art-copy">把散落各處的網址，整理成下一步行動。</p></div></div><section class="login-panel"><div class="login-panel-inner"><span class="eyebrow">你的個人收藏工作台</span><h1>收藏從未停止，<br><em>行動永不開始</em></h1><p class="login-subtitle">把網址集中在這裡，方便尋找。加上期限和進度，提醒你定時回顧整理收藏庫！</p><button class="google-button" data-action="login" ${state.busy ? "disabled" : ""}><span class="google-g">G</span>${state.busy ? "正在登入…" : firebaseReady ? "使用 Google 登入" : "Google 登入尚未設定"}${icon("arrow", 17)}</button><div class="demo-notice"><span class="demo-dot"></span><span><strong>${firebaseReady?"Firebase 網頁設定已就緒":"需要設定 Firebase"}</strong><br>${firebaseReady?"請先在 Firebase 啟用 Google provider 並授權此網域；收藏資料目前保存在這部裝置。":"先在 Firebase 啟用 Google provider，並填入 js/firebase-config.js。"}</span></div><div class="login-points"><span>${icon("check", 16)} 私人整理空間</span><span>${icon("check", 16)} 手機與桌面都好用</span></div><p class="login-footer">${firebaseReady?"登入後資料目前只保存在本機，Firestore 雲端同步尚未接上。":"完成 Firebase 設定後，即可使用 Google 登入。"}</p></div></section></main>${state.modal ? modalHTML() : ""}`;
}
function workspaceNav() {
  const nav = [
    { id: "home", label: "首頁", ico: "home" },
    { id: "resources", label: "所有收藏", ico: "book" },
    { id: "folders", label: "資料夾", ico: "folder" },
    { id: "overdue", label: "逾期清單", ico: "clock" },
    { id: "tags", label: "標籤", ico: "tag" },
    { id: "assistant", label: "AI 助理", ico: "spark" },
    { id: "settings", label: "設定", ico: "settings" }
  ];
  return nav.map(item => {
    const active = state.route === item.id || (state.route.startsWith("folder/") && item.id === "folders") || (state.route.startsWith("tag/") && item.id === "tags");
    return `<button class="workspace-tab ${active ? "active" : ""}" data-route="${item.id}" ${active ? 'aria-current="page"' : ""}>${icon(item.ico, 17)}<span>${item.label}</span></button>`;
  }).join("");
}
function breadcrumb() {
  if (state.route.startsWith("folder/")) { const folder = folderById(state.route.split("/")[1]); return `資料夾 <span>/</span> ${esc(folder?.name || "資料夾 خ")}`; }
  if (state.route.startsWith("tag/")) { const tag = tagById(state.route.split("/")[1]); return `標籤 <span>›</span> #${esc(tag?.name || "標籤")}`; }
  return ({ home: "工作區", resources: "所有收藏", overdue: "逾期清單", folders: "資料夾管理", tags: "標籤管理", settings: "設定" })[state.route] || "工作區";
}
function pageContent() {
  if (state.route === "home") return dashboard();
  if (state.route === "resources") return resourcePage();
  if (state.route === "overdue") return overduePage();
  if (state.route === "folders") return foldersPage();
  if (state.route.startsWith("folder/")) return folderPage(state.route.split("/")[1]);
  if (state.route.startsWith("tag/")) return tagPage(state.route.split("/")[1]);
  if (state.route === "tags") return tagsPage();
  if (state.route === "settings") return settingsPage();
  if (state.route === "assistant") return assistantPage();
  return dashboard();
}
function pageHeader(eyebrow, title, description, action = "") { const backButton = state.route.startsWith("folder/") || state.route.startsWith("tag/") ? `<button class="page-back" data-action="back-route" aria-label="返回上一頁" title="返回上一頁">${icon("back", 18)}</button>` : ""; const pathLabel = eyebrow; const landscapeClass = state.route === "home" ? "" : " page-heading-landscape"; return `<div class="page-heading${landscapeClass}"><div class="page-heading-main">${backButton}<div class="page-heading-copy"><span class="eyebrow">${pathLabel}</span><h1>${title}</h1><p>${description}</p></div></div>${action}</div>`; }
function dashboard() {
  const name = esc(user().displayName?.split(" ")[0] || "朋友");
  return `<div class="home-welcome"><span class="eyebrow">你好 :D，${name}</span><h1>今天要開始行動了嗎？</h1><p>輸入網址後按 Enter，或點空白處再按 Enter 儲存；筆記欄單按 Enter 換行，快速連按兩次可儲存。開啟自動分類時，儲存後會接著顯示分類表單。</p><form id="home-capture-form" class="home-capture-form"><input id="home-capture" name="capture" type="text" autocomplete="off" placeholder="貼上網址，或輸入一段文字…" aria-label="輸入網址或文字新增收藏" autofocus><kbd>Enter</kbd><textarea id="home-description" name="description" rows="3" maxlength="2000" placeholder="筆記（選填）" aria-label="筆記，選填"></textarea><button type="button" class="button button-quiet home-classify-button" data-action="home-classify">進入分類 ${icon("arrow", 16)}</button></form></div>`;
}
function resourceCount(folderId) { const ids = descendantIds(folderId); return state.snapshot.resources.filter(r => ids.has(r.folderId)).length; }
function directResourceCount(folderId) { return state.snapshot.resources.filter(resource => resource.folderId === folderId).length; }
function emptyState(title, desc, cta, action) { return `<div class="empty-state"><div class="empty-art">${icon("book", 30)}</div><h3>${title}</h3><p>${desc}</p>${cta ? `<button class="button button-primary button-small" data-action="${action}">${icon("plus", 16)}${cta}</button>` : ""}</div>`; }
function overdueItems() { return [...state.snapshot.resources, ...state.snapshot.folders.filter(f => !f.isSystem)].filter(isOverdue).sort((a,b) => a.dueDate.localeCompare(b.dueDate) || b.createdAt.localeCompare(a.createdAt)); }
function overdueRow(item) {
  const isFolder = "parentId" in item;
  const label = isFolder ? item.name : resourceNotes(item) || sourceFor(item.url).host || item.url;
  return `<button class="overdue-row" ${isFolder ? `data-folder="${item.id}"` : `data-action="detail" data-id="${item.id}"`}><span class="overdue-mark">${icon(isFolder ? "folder" : "clock", 17)}</span><span class="overdue-info"><strong>${esc(label)}</strong><small><span class="item-kind">${isFolder ? "資料夾" : "收藏"}</span> ${isFolder ? "" : `· ${esc(item.sourceSite)} · `}${esc(isFolder ? pathForFolder(item.id) : (folderById(item.folderId)?.name || "收件匣"))}</small></span><span class="meta-date overdue-date">期限： ${fmtDate(item.dueDate)}</span>${icon("chevron", 17)}</button>`;
}
function resourceRow(item) {
  const folder = folderById(item.folderId), tags = item.tagIds.map(tagById).filter(Boolean);
  const parsedUrl = parseResourceUrl(item.normalizedUrl) || parseResourceUrl(normalizeResourceUrl(item.url));
  const folderPath = folder ? pathForFolder(folder.id) : "收件匣";
  const displayUrl = parsedUrl ? item.url.replace(/^https?:\/\//i, "").replace(/^www\./i, "") : item.url;
  const notes = resourceNotes(item);
  const overdue = isOverdue(item);
  const dueText = item.dueDate && !overdue ? `期限 · ${fmtDate(item.dueDate)}` : "";
  return `<article class="resource-row ${statusClass(item.status)}"><button class="resource-main" data-action="detail" data-id="${item.id}"><span class="sr-only">進度：${esc(item.status)}</span><span class="resource-copy"><small class="resource-url"><span class="resource-url-note"><span class="resource-url-text">${esc(displayUrl)}</span></span></small><small class="resource-folder-path"><span aria-hidden="true">→</span><span>${esc(folderPath)}</span></small>${dueText ? `<span class="resource-date-line"><span class="meta-date">${esc(dueText)}</span></span>` : ""}${notes ? `<span class="resource-description">${esc(notes)}</span>` : ""}${tags.length ? `<span class="resource-tags">${tags.map(t => `<span class="tag-chip">#${esc(t.name)}</span>`).join("")}</span>` : ""}${overdue ? `<span class="resource-bottom-meta"><span class="meta-date overdue-date">期限： ${fmtDate(item.dueDate)}</span></span>` : ""}</span></button></article>`;
}
function hasResourceFilters() {
  return !!state.query.trim() || Object.entries(state.filters).some(([key, value]) => key !== "status" && (Array.isArray(value) ? value.length > 0 : !!value));
}
function resourcesForStatus(status) {
  const q = state.query.trim().toLocaleLowerCase();
  const f = state.filters;
  return state.snapshot.resources.filter(r => {
    const folder = folderById(r.folderId);
    const tags = r.tagIds.map(tagById).filter(Boolean);
    const source = sourceForResource(r);
    const inFolder = !f.folder || descendantIds(f.folder).has(r.folderId);
    const text = [r.url, resourceNotes(r), folder?.name, pathForFolder(r.folderId), source.site, source.host, ...tags.map(tag => tag.name)].join(" ").toLocaleLowerCase();
    return (!q || text.includes(q))
      && inFolder
      && (!f.tags.length || f.tags.some(id => r.tagIds.includes(id)))
      && (!f.source || source.site === f.source)
      && r.status === status
      && (!f.createdFrom || r.createdAt.slice(0, 10) >= f.createdFrom)
      && (!f.createdTo || r.createdAt.slice(0, 10) <= f.createdTo)
      && (!f.dueFrom || (r.dueDate && r.dueDate >= f.dueFrom))
      && (!f.dueTo || (r.dueDate && r.dueDate <= f.dueTo))
      && (!f.overdue || isOverdue(r));
  });
}
function resourceStatusCount(status) { return resourcesForStatus(status).length; }
function resourceFilterOptions(key) {
  if (key === "folder") return [{ value: "", label: "所有資料夾" }, ...state.snapshot.folders.map(folder => ({ value: folder.id, label: pathForFolder(folder.id) }))];
  if (key === "source") return [{ value: "", label: "所有來源" }, ...[...new Set(state.snapshot.resources.map(resource => sourceForResource(resource).site).filter(Boolean))].sort().map(source => ({ value: source, label: source }))];
  return state.snapshot.tags.map(tag => ({ value: tag.id, label: `#${tag.name}` }));
}
function resourceFilterOptionsHTML(key) {
  return resourceFilterOptions(key).map((option, index) => {
    const selected = key === "tags" ? state.filters.tags.includes(option.value) : state.filters[key] === option.value;
    return `<button type="button" class="filter-option" id="filter-${key}-option-${index}" role="option" tabindex="-1" aria-selected="${selected}" data-action="select-search-filter" data-filter-key="${key}" data-filter-value="${esc(option.value)}"><span>${esc(option.label)}</span><span class="filter-option-check" aria-hidden="true">${selected ? icon("check", 15) : ""}</span></button>`;
  }).join("") + `<p class="filter-empty" role="status" hidden>沒有符合的選項</p>`;
}
function searchableResourceFilter(key, label, placeholder) {
  const selected = key === "tags" ? "" : resourceFilterOptions(key).find(option => option.value === state.filters[key] && option.value)?.label || "";
  return `<div class="filter-field"><label for="${key}-filter">${label}</label><div class="filter-combobox"><div class="filter-combobox-control"><input id="${key}-filter" type="text" data-search-filter="${key}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${key}-filter-options" autocomplete="off" spellcheck="false" placeholder="${placeholder}" value="${esc(selected)}"><button type="button" class="filter-dropdown-toggle" data-action="toggle-search-filter" data-filter-key="${key}" tabindex="-1" aria-label="展開${label}選單" aria-controls="${key}-filter-options" aria-expanded="false">${icon("chevron", 15)}</button></div><div id="${key}-filter-options" class="filter-options" role="listbox" aria-label="${label}" ${key === "tags" ? 'aria-multiselectable="true"' : ""} hidden>${resourceFilterOptionsHTML(key)}</div></div></div>`;
}
function isCompactFilterViewport() { return window.matchMedia("(max-width: 1024px)").matches; }
function syncCompactFilterInputs() {
  const compact = isCompactFilterViewport();
  document.querySelectorAll("[data-search-filter]").forEach(input => {
    if (!compact) {
      input.readOnly = false;
      delete input.dataset.mobileTyping;
      mobileFilterTapTimes.delete(input);
      return;
    }
    input.readOnly = input.dataset.mobileTyping !== "true";
  });
}
function lockCompactFilterInput(input) {
  if (!isCompactFilterViewport()) return;
  input.readOnly = true;
  delete input.dataset.mobileTyping;
  mobileFilterTapTimes.delete(input);
}
function selectedResourceTagsHTML() {
  return state.filters.tags.map(tagById).filter(Boolean).map(tag => `<button type="button" class="active-filter-tag" data-action="remove-tag-filter" data-tag="${esc(tag.id)}" aria-label="移除標籤篩選 ${esc(tag.name)}">#${esc(tag.name)} ${icon("close", 13)}</button>`).join("");
}
function tagEditorHTML(selectedIds = []) {
  return `<fieldset class="tag-fieldset" data-tag-editor><legend>使用者標籤 <span class="optional-mark">可複選</span></legend><div class="tag-select-list" data-tag-list>${state.snapshot.tags.map(tag => `<label class="tag-option"><input type="checkbox" name="tagIds" value="${esc(tag.id)}" ${selectedIds.includes(tag.id)?"checked":""}>#${esc(tag.name)}</label>`).join("")||`<small class="field-hint">還沒有標籤，可在這裡新增。</small>`}</div><div class="inline-tag-create"><input type="text" data-inline-tag-name maxlength="40" placeholder="輸入新標籤名稱" aria-label="新標籤名稱"><button type="button" class="button button-quiet button-small" data-action="create-inline-tag">新增並加入</button></div><small class="field-error" data-inline-tag-error></small></fieldset>`;
}
function resourceStatusTabs() {
  return `<div class="resource-status-tabs" role="tablist" aria-label="依進度切換收藏">${RESOURCE_STATUS_TABS.map((status, index) => {
    const selected = state.filters.status === status;
    const count = resourceStatusCount(status);
    return `<button type="button" id="resource-status-tab-${index}" class="resource-status-tab ${statusClass(status)} ${selected ? "is-active" : ""}" role="tab" aria-label="${status}，${count} 個網址" aria-selected="${selected}" aria-controls="resource-results" tabindex="${selected ? 0 : -1}" data-action="resource-status-tab" data-status="${esc(status)}"><i aria-hidden="true"></i><span class="resource-status-label">${status}</span><span class="resource-status-count">${count}</span></button>`;
  }).join("")}</div>`;
}
function resourcePage() {
  const filters = state.filters;
  return `${pageHeader("你的資料庫", "所有收藏", "搜尋網址、筆記或標籤，快速找回需要的內容。", "")}
    <div class="search-panel">
      <label class="search-input">${icon("search", 20)}<input id="main-search" type="search" placeholder="搜尋網址、筆記、資料夾…" value="${esc(state.query)}"><kbd>⌘ K</kbd></label>
      <div class="filter-grid">
        ${searchableResourceFilter("folder", "資料夾", "搜尋或選擇資料夾")}
        ${searchableResourceFilter("source", "來源網站", "搜尋或選擇網站")}
        ${searchableResourceFilter("tags", "使用者標籤", "搜尋標籤（可多選）")}
      </div>
      <small class="mobile-filter-hint">點一下開啟選單；快速連點兩下可輸入文字搜尋。</small>
      <div id="active-filter-tags" class="active-filter-tags" ${filters.tags.length ? "" : "hidden"}>${selectedResourceTagsHTML()}</div>
      <details class="advanced-filters" ${filters.createdFrom || filters.createdTo || filters.dueFrom || filters.dueTo || filters.overdue ? "open" : ""}>
        <summary>日期與期限篩選 <span data-date-filter-summary>${filters.overdue || filters.createdFrom || filters.createdTo || filters.dueFrom || filters.dueTo ? "已套用條件" : "選填"}</span></summary>
        <div class="advanced-filter-grid">
          ${[["createdFrom", "建立日期（起）"], ["createdTo", "建立日期（迄）"], ["dueFrom", "期限（起）"], ["dueTo", "期限（迄）"]].map(([key, label]) => `<label><span>${label}</span><input type="date" data-filter="${key}" value="${esc(filters[key])}"></label>`).join("")}
          <label class="checkbox-filter"><input type="checkbox" data-filter="overdue" ${filters.overdue ? "checked" : ""}><span>只看逾期項目</span></label>
        </div>
      </details>
      <button type="button" class="clear-filters" data-action="clear-filters" ${hasResourceFilters() ? "" : "hidden"}>清除所有篩選</button>
    </div>
    <div id="resource-folders">${resourceFolderResults()}</div>
    ${resourceStatusTabs()}
    <div id="resource-results" role="tabpanel" aria-labelledby="resource-status-tab-${RESOURCE_STATUS_TABS.indexOf(filters.status)}" aria-live="polite">${resourceResults()}</div>`;
}
function updateResourceResults() {
  const results = document.querySelector("#resource-results");
  if (!results) return;
  document.querySelector("#resource-folders").innerHTML = resourceFolderResults();
  results.innerHTML = resourceResults();
  document.querySelectorAll(".resource-status-tab").forEach(tab => {
    const count = resourceStatusCount(tab.dataset.status);
    tab.querySelector(".resource-status-count").textContent = count;
    tab.setAttribute("aria-label", `${tab.dataset.status}，${count} 個網址`);
  });
  const selectedTags = document.querySelector("#active-filter-tags");
  selectedTags.innerHTML = selectedResourceTagsHTML();
  selectedTags.hidden = !state.filters.tags.length;
  document.querySelector(".search-panel .clear-filters").hidden = !hasResourceFilters();
  const filters = state.filters;
  document.querySelector("[data-date-filter-summary]").textContent = filters.overdue || filters.createdFrom || filters.createdTo || filters.dueFrom || filters.dueTo ? "已套用條件" : "選填";
}
function closeResourceFilter(input) {
  const key = input.dataset.searchFilter, combo = input.closest(".filter-combobox");
  combo.querySelector(".filter-options").hidden = true;
  combo.querySelector(".filter-dropdown-toggle").setAttribute("aria-expanded", "false");
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  input.value = key === "tags" ? "" : resourceFilterOptions(key).find(option => option.value === state.filters[key] && option.value)?.label || "";
}
function openResourceFilter(input, query = input.value) {
  document.querySelectorAll("[data-search-filter]").forEach(other => { if (other !== input) closeResourceFilter(other); });
  const combo = input.closest(".filter-combobox"), options = combo.querySelector(".filter-options");
  const search = query.trim().replace(/^#/, "").toLocaleLowerCase();
  let matches = 0;
  options.querySelectorAll(".filter-option").forEach(option => {
    option.hidden = !!option.dataset.filterValue && !option.querySelector("span").textContent.toLocaleLowerCase().includes(search);
    option.classList.remove("is-active");
    if (!option.hidden && option.dataset.filterValue) matches++;
  });
  options.querySelector(".filter-empty").hidden = matches > 0;
  options.hidden = false;
  input.setAttribute("aria-expanded", "true");
  input.removeAttribute("aria-activedescendant");
  combo.querySelector(".filter-dropdown-toggle").setAttribute("aria-expanded", "true");
}
function selectResourceFilter(key, value) {
  const input = document.querySelector(`[data-search-filter="${key}"]`);
  if (key === "tags") {
    state.filters.tags = state.filters.tags.includes(value) ? state.filters.tags.filter(tagId => tagId !== value) : [...state.filters.tags, value];
    input.value = "";
  } else {
    state.filters[key] = value;
    input.value = resourceFilterOptions(key).find(option => option.value === value && value)?.label || "";
  }
  lockCompactFilterInput(input);
  input.closest(".filter-combobox").querySelector(".filter-options").innerHTML = resourceFilterOptionsHTML(key);
  updateResourceResults();
  input.focus({ preventScroll: true });
  if (key === "tags") openResourceFilter(input, ""); else closeResourceFilter(input);
}
function handleResourceSearchInput(input) {
  if (input.dataset.searchComposing === "true") return;
  if (input.id === "main-search") {
    if (state.query === input.value) return;
    state.query = input.value;
    updateResourceResults();
  } else if (input.matches("[data-search-filter]")) {
    const key = input.dataset.searchFilter;
    if (key !== "tags" && !input.value.trim() && state.filters[key]) {
      state.filters[key] = "";
      input.closest(".filter-combobox").querySelector(".filter-options").innerHTML = resourceFilterOptionsHTML(key);
      updateResourceResults();
    }
    openResourceFilter(input);
  }
}
function handleResourceFilterKeydown(event) {
  const input = event.target;
  if (!input.matches?.("[data-search-filter]")) return false;
  const options = input.closest(".filter-combobox").querySelector(".filter-options");
  if (event.key === "Tab" || event.key === "Escape") {
    if (event.key === "Escape" && !options.hidden) event.preventDefault();
    closeResourceFilter(input);
    return event.key === "Escape";
  }
  if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return false;
  if (event.key === "Enter" && options.hidden) return false;
  event.preventDefault();
  if (options.hidden) openResourceFilter(input, "");
  const visible = [...options.querySelectorAll(".filter-option")].filter(option => !option.hidden);
  if (!visible.length) return true;
  const current = visible.findIndex(option => option.id === input.getAttribute("aria-activedescendant"));
  if (event.key === "Enter") {
    const option = visible[current] || (input.value.trim() ? visible.find(candidate => candidate.dataset.filterValue) : visible[0]);
    if (option) selectResourceFilter(input.dataset.searchFilter, option.dataset.filterValue);
    return true;
  }
  const next = current < 0 ? (event.key === "ArrowDown" ? 0 : visible.length - 1) : (current + (event.key === "ArrowDown" ? 1 : -1) + visible.length) % visible.length;
  visible.forEach(option => option.classList.remove("is-active"));
  visible[next].classList.add("is-active");
  input.setAttribute("aria-activedescendant", visible[next].id);
  visible[next].scrollIntoView({ block: "nearest" });
  return true;
}
function resourceFolderResults() {
  const query = state.query.trim().toLocaleLowerCase(), filters = state.filters;
  const matchingFolders = state.snapshot.folders.filter(folder => {const tags=(folder.tagIds||[]).map(tagById).filter(Boolean);return !folder.isSystem && (!query || [folder.name,...tags.map(tag=>tag.name)].join(" ").toLocaleLowerCase().includes(query)) && (!filters.folder || descendantIds(filters.folder).has(folder.id)) && (!filters.tags.length || filters.tags.some(tagId=>(folder.tagIds||[]).includes(tagId))) && !filters.source && (!filters.overdue || isOverdue(folder)) && (!filters.dueFrom || (folder.dueDate && folder.dueDate >= filters.dueFrom)) && (!filters.dueTo || (folder.dueDate && folder.dueDate <= filters.dueTo)) && (!filters.createdFrom || folder.createdAt.slice(0,10) >= filters.createdFrom) && (!filters.createdTo || folder.createdAt.slice(0,10) <= filters.createdTo);});
  const recentRank=new Map(state.recentFolderIds.map((id,index)=>[id,index]));
  const folders=matchingFolders.map((folder,index)=>({folder,index})).sort((a,b)=>(recentRank.get(a.folder.id)??Number.MAX_SAFE_INTEGER)-(recentRank.get(b.folder.id)??Number.MAX_SAFE_INTEGER)||a.index-b.index).map(item=>item.folder);
  const shown=state.folderResultsExpanded?folders:folders.slice(0,3),moreCount=folders.length-shown.length;
  return folders.length ? `<div class="folder-results"><div class="list-section-label folder-results-heading">資料夾 <span>${folders.length}</span></div><div class="folder-results-list">${shown.map(folderCard).join("")}</div>${folders.length>3?`<button type="button" class="folder-results-more" data-action="toggle-folder-results" aria-expanded="${state.folderResultsExpanded}" aria-label="${state.folderResultsExpanded?"收合資料夾":"顯示其餘資料夾"}">${icon("chevron",16)}<span>${state.folderResultsExpanded?"收合資料夾":`顯示其餘 ${moreCount} 個資料夾`}</span></button>`:""}</div>` : "";
}
function resourceResults() {
  const resources = resourcesForStatus(state.filters.status);
  resources.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const filtered = hasResourceFilters();
  return `<div class="results-toolbar"><span>${filtered ? "符合目前搜尋條件" : "依最近加入排序"}</span><button type="button" class="progress-guide-help" data-action="show-progress-guide" aria-label="查看進度說明" title="進度說明"><span>?</span></button></div>${resources.length ? `<div class="resource-list">${resources.map(resourceRow).join("")}</div>` : emptyState(filtered ? "沒有符合的結果" : "這個進度還沒有收藏", filtered ? "試試調整關鍵字或篩選條件。" : "收藏變更為這個進度後，就會出現在這裡。", "", "")}`;
}
function folderCard(folder) { const childCount = childrenOf(folder.id).length,tags=(folder.tagIds||[]).map(tagById).filter(Boolean),progress=normalizedStatus(folder.status),overdue=isOverdue(folder); return `<button class="folder-card" data-folder="${folder.id}"><span class="folder-tile">${icon("folder", 20)}</span><span class="folder-card-copy"><strong>${esc(folder.name)}</strong><small>${esc(folder.parentId ? pathForFolder(folder.parentId) : "頂層資料夾")} · ${childCount} 個子資料夾 · ${directResourceCount(folder.id)} 個網址</small>${tags.length?`<span class="folder-card-tags">${tags.map(tag=>`<span class="tag-chip">#${esc(tag.name)}</span>`).join("")}</span>`:""}</span>${folder.dueDate ? `<span class="meta-date ${overdue?"overdue-date":""}">${overdue?`期限： ${fmtDate(folder.dueDate)}`:fmtDate(folder.dueDate)}</span>` : ""}<span class="status-pill ${statusClass(progress)}"><i></i>${esc(progress)}</span>${icon("chevron", 17)}</button>`; }
function overduePage() { const items = overdueItems(); const resourceCount = state.snapshot.resources.filter(isOverdue).length; const folderCount = state.snapshot.folders.filter(f => !f.isSystem && isOverdue(f)).length; const title = `逾期清單 <span style="display:inline-block;vertical-align:middle;margin-left:8px;padding:5px 10px;border-radius:20px;background:#eaf3ed;color:#39785d;font-size:13px;letter-spacing:0;font-weight:600">網址 ${resourceCount} · 資料夾 ${folderCount}</span>`; const clearState = `<div class="empty-state overdue-empty-state"><div class="empty-art overdue-empty-art"><svg viewBox="0 0 64 64" width="42" height="42" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 25V11l12 8c5-3 11-3 16 0l12-8v14c0 14-8 24-20 24S12 39 12 25Z"/><circle cx="24" cy="29" r="1.5" fill="currentColor" stroke="none"/><circle cx="40" cy="29" r="1.5" fill="currentColor" stroke="none"/><path d="M29 36c2 2 4 2 6 0M32 34v2M20 35l-8-2m8 6-8 1m32-5 8-2m-8 6 8 1"/></svg></div><h3>太棒了，沒有逾期項目喔!</h3></div>`; return `${pageHeader("需要你的注意", title, "只列出期限已過且仍待處理的收藏與資料夾。", `<button class="button button-quiet" data-route="resources">${icon("search", 17)}搜尋收藏</button>`)}${items.length ? `<div class="overdue-full-list">${items.map(item => "parentId" in item ? overdueRow(item) : resourceRow(item)).join("")}</div>` : clearState}`; }
function folderTree(folder, depth = 0) { return `<div class="tree-item" style="--depth:${depth}"><button class="tree-folder" data-folder="${folder.id}"><span class="tree-indent"></span>${icon("folder", 17)}<span>${esc(folder.name)}</span><small>${childrenOf(folder.id).length} 個子資料夾 · ${directResourceCount(folder.id)} 個網址</small></button><div class="tree-actions">${!folder.isSystem ? `<button class="tiny-icon" data-action="edit-folder" data-id="${folder.id}" aria-label="編輯">${icon("edit", 15)}</button><button class="tiny-icon" data-action="folder-up" data-id="${folder.id}" aria-label="向上">↑</button><button class="tiny-icon" data-action="folder-down" data-id="${folder.id}" aria-label="向下">↓</button><button class="tiny-icon danger-text" data-action="delete-folder" data-id="${folder.id}" aria-label="刪除">${icon("trash", 15)}</button>` : `<span class="system-badge">系統</span>`}</div></div>${childrenOf(folder.id).map(c => folderTree(c, depth + 1)).join("")}`; }
function foldersPage() { return `${pageHeader("整理你的收藏", "資料夾管理", "建立自己的分類層級；資料夾進度與期限獨立管理。", `<button class="button button-primary" data-action="new-folder">${icon("plus", 18)}新增資料夾</button>`)}<div class="folder-explainer">${icon("folder", 18)}<span>資料夾可以建立多層階層，狀態和期限不會連動到裡面的項目。</span></div><div class="folder-tree-panel"><div class="tree-header"><strong>資料夾階層</strong><span>${state.snapshot.folders.length} 個資料夾</span></div>${rootFolders().map(f => folderTree(f)).join("")}</div>`; }
function folderPage(id) {
  const folder = folderById(id); if (!folder) return `${pageHeader("資料夾", "找不到資料夾", "這個資料夾可能已被刪除。", `<button class="button button-primary" data-route="folders">返回資料夾</button>` )}`;
  const resources = state.snapshot.resources.filter(r => r.folderId === id).sort((a,b) => b.createdAt.localeCompare(a.createdAt)); const subfolders = childrenOf(id),folderTags=(folder.tagIds||[]).map(tagById).filter(Boolean);
  const folderProgress = normalizedStatus(folder.status);
  const status = `<span class="status-pill ${statusClass(folderProgress)}" style="display:inline-flex;vertical-align:middle;margin-left:10px;font-size:12px"><i></i>${esc(folderProgress)}</span>`;
  const due = folder.dueDate ? ` · 期限 ${fmtDate(folder.dueDate)}` : " · 未設定期限";
  return `${pageHeader(esc(pathForFolder(id)), `${esc(folder.name)} ${status}`, `${resources.length} 個網址 · ${subfolders.length} 個子資料夾${due}`, `<button class="button button-quiet" data-action="edit-folder" data-id="${id}">${icon("edit", 17)}編輯資料夾</button>`)}${folderTags.length?`<div class="folder-detail-tags">${folderTags.map(tag=>`<span class="tag-chip">#${esc(tag.name)}</span>`).join("")}</div>`:""}${subfolders.length ? `<div class="folder-subfolders"><div class="list-section-label">子資料夾 <span>${subfolders.length}</span></div>${subfolders.map(folderCard).join("")}</div>` : ""}<div class="section-heading folder-items-heading"><div><span class="eyebrow">資料庫內容</span><h2>收藏 <span class="inline-count">${resources.length}</span></h2></div><button class="text-button" data-action="new-folder" data-parent="${id}">${icon("plus", 16)}新增子資料夾</button></div>${resources.length ? `<div class="resource-list">${resources.map(resourceRow).join("")}</div>` : emptyState("這裡還沒有收藏", "可回首頁新增收藏，或把收藏移到這個資料夾。", "", "")}`;
}
function tagsPage() { return `${pageHeader("好找的分類", "標籤管理", "點選標籤查看套用的收藏；刪除標籤會從收藏與資料夾移除。", `<button class="button button-primary" data-action="new-tag">${icon("plus", 18)}新增標籤</button>`)}${state.snapshot.tags.length ? `<div class="tag-manager">${state.snapshot.tags.map(t => {const usage=state.snapshot.resources.filter(r=>(r.tagIds||[]).includes(t.id)).length+state.snapshot.folders.filter(folder=>(folder.tagIds||[]).includes(t.id)).length;return `<div class="tag-manager-row"><button class="tag-manager-link" data-route="tag/${esc(t.id)}">#${esc(t.name)}</button><span class="tag-usage">${usage} 個項目</span><button class="tiny-icon" data-action="edit-tag" data-id="${esc(t.id)}" aria-label="重新命名">${icon("edit", 16)}</button><button class="tiny-icon danger-text" data-action="delete-tag" data-id="${esc(t.id)}" aria-label="刪除">${icon("trash", 16)}</button></div>`}).join("")}</div>` : emptyState("還沒有標籤", "新增標籤，讓收藏多一種整理方式。", "新增標籤", "new-tag")}`; }
function tagPage(id) {
  const tag = tagById(id);
  if (!tag) return `${pageHeader("標籤收藏", "找不到標籤", "這個標籤可能已被刪除。", "")}`;
  const resources = state.snapshot.resources.filter(resource => (resource.tagIds || []).includes(id)).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const folders = state.snapshot.folders.filter(folder => !folder.isSystem && (folder.tagIds || []).includes(id));
  const folderSection = folders.length ? `<section class="tag-folder-results"><div class="list-section-label">套用此標籤的資料夾 <span>${folders.length}</span></div><div class="folder-results-list">${folders.map(folderCard).join("")}</div></section>` : "";
  return `${pageHeader("標籤收藏", `#${esc(tag.name)}`, `${resources.length} 筆網址收藏${folders.length ? ` · ${folders.length} 個資料夾` : ""}`, "")}<div class="section-heading tag-resources-heading"><div><span class="eyebrow">標籤結果</span><h2>網址收藏 <span class="inline-count">${resources.length}</span></h2></div></div>${resources.length ? `<div class="resource-list">${resources.map(resourceRow).join("")}</div>` : emptyState("沒有使用此標籤的網址收藏", "套用這個標籤的收藏會顯示在這裡。", "", "")}${folderSection}`;
}
function aiConsentIsCurrent() { return Number(state.snapshot?.preferences.aiDataConsentVersion || 0) >= AI_CONSENT_VERSION; }
function isGeminiEnabled() { return !!state.snapshot?.preferences.aiEnabled && aiConsentIsCurrent(); }
function assistantLibraryForGemini() {
  const userFolders = state.snapshot.folders.filter(folder => !folder.isSystem);
  return {
    folderSummary: {
      userFolderCount: userFolders.length,
      topLevelFolderCount: userFolders.filter(folder => !folder.parentId || folderById(folder.parentId)?.isSystem).length,
      systemFolders: state.snapshot.folders.filter(folder => folder.isSystem).map(folder => String(folder.name || ""))
    },
    folders: userFolders.map(folder => {
      const directSubfolders = userFolders.filter(child => child.parentId === folder.id);
      const descendants = descendantIds(folder.id);
      return {
        name: String(folder.name || ""),
        path: pathForFolder(folder.id),
        parentPath: folder.parentId && !folderById(folder.parentId)?.isSystem ? pathForFolder(folder.parentId) : "",
        directSubfolders: directSubfolders.map(child => ({ name: String(child.name || ""), path: pathForFolder(child.id) })),
        directSubfolderCount: directSubfolders.length,
        allDescendantSubfolderCount: userFolders.filter(candidate => candidate.id !== folder.id && descendants.has(candidate.id)).length,
        directResourceCount: state.snapshot.resources.filter(resource => resource.folderId === folder.id).length,
        totalResourceCount: resourceCount(folder.id)
      };
    }),
    resources: state.snapshot.resources.map(item => ({
      title: String(item.title || ""),
      url: String(item.url || ""),
      notes: String(item.description || ""),
      folder: pathForFolder(item.folderId) || "收件匣",
      tags: (item.tagIds || []).map(tagById).filter(Boolean).map(tag => tag.name),
      status: String(item.status || ""),
      savedAt: item.createdAt ? fmtDate(item.createdAt.slice(0, 10)) : "",
      dueDate: item.dueDate ? fmtDate(item.dueDate) : "未設定"
    }))
  };
}
function assistantContextPreview() {
  const input = document.querySelector("#ai-chat-input"), checkbox = document.querySelector("#assistant-include-library"), panel = document.querySelector("#assistant-context-preview");
  if (!input || !checkbox || !panel) return;
  panel.innerHTML = checkbox.checked
    ? `<p>本次會將全部 ${state.snapshot.resources.length} 筆收藏和 ${state.snapshot.folders.filter(folder => !folder.isSystem).length} 個使用者資料夾的階層與子資料夾數，傳送至 Google Gemini 進行語意搜尋；問題與最近 8 則對話也會一併送出。</p>`
    : "";
}
function assistantPage() {
  const enabled = isGeminiEnabled();
  const messages = state.aiMessages.map(message => `<article class="assistant-message assistant-message-${message.role}"><span>${message.role === "assistant" ? "Gemini" : "你"}</span><p>${esc(message.text).replace(/\n/g, "<br>")}</p>${message.sharedCount ? `<small>本次將 ${message.sharedCount} 筆收藏送交 Gemini 搜尋</small>` : ""}</article>`).join("");
  return `${pageHeader("Gemini", "AI 小助理", "直接提問；開啟收藏搜尋後會持續生效，直到你關閉。", `<button class="button button-quiet" data-action="clear-ai-chat" ${state.aiMessages.length ? "" : "disabled"}>清除此對話</button>`)}${!enabled
    ? `<section class="assistant-disabled"><div class="modal-icon modal-icon-ai">${icon("spark", 22)}</div><h2>Gemini 目前關閉</h2><p>前往設定閱讀資料使用說明並啟用後，就能使用 AI 小助理和收藏建議。</p><button class="button button-primary" data-route="settings">前往 AI 設定 ${icon("arrow", 16)}</button></section>`
    : `<section class="assistant-panel"><div id="ai-chat-messages" class="assistant-messages" role="log" aria-live="polite">${messages || `<div class="assistant-welcome"><span class="assistant-spark">${icon("spark", 21)}</span><strong>你好，我是拾鏈 Gemini 小助理。</strong><p>你可以問我一般問題，或開啟收藏搜尋，讓我搜尋你的全部收藏。</p><div class="assistant-starters"><button type="button" data-action="assistant-prompt" data-prompt="幫我整理最近收藏的閱讀重點">整理閱讀重點</button><button type="button" data-action="assistant-prompt" data-prompt="我有哪些和設計靈感相關的收藏？">找設計靈感</button></div></div>`}${state.assistantBusy ? `<article class="assistant-message assistant-message-assistant"><span>Gemini</span><p>正在整理回覆…</p></article>` : ""}</div><form id="ai-chat-form"><label class="field-label assistant-question-label" for="ai-chat-input">傳送訊息<textarea id="ai-chat-input" name="message" rows="3" maxlength="2000" placeholder="輸入想問 Gemini 的內容…" required></textarea></label><label class="assistant-library-toggle"><input id="assistant-include-library" name="includeLibrary" type="checkbox" ${state.assistantIncludeLibrary ? "checked" : ""}><span><strong>讓 Gemini 搜尋我的收藏</strong><small>開啟後，會保持勾選直到你關閉；期間每次送出都會把全部收藏與完整資料夾階層（含子資料夾數）傳送到 Google Gemini 做語意搜尋。關閉後只傳送問題和最近 8 則對話。</small></span></label><div id="assistant-context-preview" class="assistant-context-preview" aria-live="polite"></div><div class="assistant-submit-row"><span>每次送出都會連線至 Gemini。</span><button class="button button-primary" type="submit" ${state.assistantBusy ? "disabled" : ""}>${state.assistantBusy ? "回覆中…" : "送出"} ${icon("arrow", 16)}</button></div></form></section>`}`;
}
function settingsPage() {
  const p = state.snapshot.preferences;
  const localImport = readLocalDataForCloudMigration(user().uid);
  const canReviewLocalImport = data === firebaseDataService && !!localImport && (localImport.resources.length > 0 || localImport.tags.length > 0 || localImport.folders.some(folder => !folder.isSystem));
  const consentStatus = p.aiEnabled && !aiConsentIsCurrent() ? "需重新同意" : p.aiEnabled ? "已啟用" : "預設關閉";
  return `${pageHeader("個人化你的體驗", "設定", "管理收藏流程、Gemini 助理與帳號資料。", "")}<div class="settings-layout"><div class="settings-main"><section class="settings-card"><div class="settings-card-heading"><span class="settings-icon">${icon("plus", 19)}</span><div><h2>新增收藏</h2><p>選擇儲存後的整理方式</p></div></div><label class="setting-row"><span><strong>新增後自動開啟分類表單</strong><small>儲存網址後，可立即補上資料夾、標籤、進度和期限。</small></span><input class="switch" type="checkbox" data-setting="captureDetailsPromptEnabled" ${p.captureDetailsPromptEnabled ? "checked" : ""}></label></section><section class="settings-card"><div class="settings-card-heading"><span class="settings-icon settings-ai-icon">${icon("spark", 19)}</span><div><h2>Gemini AI 助理與建議</h2><p>對話問答、收藏查找、摘要與標籤建議</p></div><span class="settings-status">${consentStatus}</span></div><div class="ai-information"><strong>啟用前請先了解資料使用方式</strong><p>啟用後，新增收藏時會傳送該筆網址或文字、筆記至 Firebase AI Logic 的 Gemini Developer API，產生摘要與標籤建議。AI 小助理預設只收到你的問題和最近 8 則對話訊息；開啟「讓 Gemini 搜尋我的收藏」後，選項會保持開啟，直到你手動關閉；每次送出對話都會將全部收藏的網址或文字、筆記、資料夾階層與子資料夾數、標籤、進度、加入日期與期限傳送到 Google Gemini 進行語意搜尋。關閉時只會傳送問題和最近 8 則對話，不會傳送收藏資料。系統不會抓取網頁本文，聊天紀錄不會存入 Firestore；收藏很多時可能遇到單次輸入或免費額度限制。</p><p>Gemini Developer API 免費方案可在不連結 Cloud Billing 的 Spark 專案使用部分模型，但有使用量限制，且免費方案送出的提示和回覆可能用於改善 Google 產品。請勿傳送密碼、驗證碼、私人訊息或敏感資料；AI 回覆可能不正確。</p><p>Firebase AI Logic 會強制 App Check。用量或免費額度用盡時，AI 功能會暫停，不影響收藏功能。</p></div><label class="setting-row"><span><strong>允許 Gemini AI 功能</strong><small>${isGeminiEnabled() ? "摘要建議和 AI 小助理已開啟；完整收藏只會在對話時勾選後送出。" : p.aiEnabled ? "先關閉再開啟，重新閱讀並同意最新的資料使用方式。" : "預設關閉，不會呼叫 Gemini 或傳送內容。"}</small></span><input class="switch" type="checkbox" data-setting="aiEnabled" ${p.aiEnabled ? "checked" : ""}></label>${p.aiDataConsentAcceptedAt ? `<div class="consent-record">${icon("check", 15)}已於 ${fmtStamp(p.aiDataConsentAcceptedAt)} 同意 AI 資料使用說明</div>` : ""}</section><section class="settings-card account-card"><div class="settings-card-heading"><span class="settings-icon">${icon("settings", 19)}</span><div><h2>帳號與資料</h2><p>${data === firebaseDataService ? "收藏保存在 Firebase Firestore" : "收藏目前只保存在這部裝置"}</p></div></div><div class="account-summary"><div class="avatar avatar-large">${esc(user().displayName?.slice(0, 1) || "示")}</div><div><strong>${esc(user().displayName || "示範使用者")}</strong><small>${esc(user().email || "demo@example.com")}</small></div><span class="demo-chip">${user().isDemo ? "模擬帳號" : "Google 帳號"}</span></div><div class="account-actions">${canReviewLocalImport ? `<button class="button button-quiet" data-action="review-cloud-import">匯入本機資料</button>` : ""}<button class="button button-quiet" data-action="logout">登出</button><button class="button button-danger-outline" data-action="delete-account">刪除帳號資料</button></div></section></div><aside class="settings-side"><div class="demo-warning"><span class="warning-icon">!</span><div><strong>${user().isDemo ? "本機示範模式" : "Google 登入已連接"}</strong><p>${user().isDemo ? "目前使用本機模擬帳號。" : "已透過 Firebase Authentication 使用 Google 登入。"}收藏資料${data === firebaseDataService ? "已儲存在 Firebase Firestore" : "仍保存在這部裝置"}。Gemini 連線需先在 Firebase Console 啟用 Firebase AI Logic，並完成 App Check。</p></div></div><div class="settings-help"><strong>雲端資料保護</strong><p>Firestore 規則限定各帳號只讀寫自己的資料。首次匯入本機收藏前會先徵求同意。</p></div></aside></div>`;
}
function modalHTML() {
  const m=state.modal; const foot=x=>`<div class="modal-footer">${x}</div>`; let body="";
  if(m.type==="resource") body=resourceForm(m);
  if(m.type==="folder") body=folderForm(m);
  if(m.type==="tag") body=tagForm(m);
  if(m.type==="details") body=detailModal(m);
  if(m.type==="delete-resource") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><h2>刪除這筆收藏？</h2><p class="modal-copy">「${esc(state.snapshot.resources.find(r=>r.id===m.id)?.url||"未命名收藏")}」將會永久刪除，資料夾和標籤會保留。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-resource" data-id="${m.id}">刪除收藏</button>`)}`;
  if(m.type==="delete-folder") body=folderDeleteForm(m,foot);
  if(m.type==="delete-tag") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><h2>刪除這個標籤？</h2><p class="modal-copy">「${esc(tagById(m.id)?.name)}」會從已套用的網址與資料夾移除，其他資料會保留。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-tag" data-id="${m.id}">刪除標籤</button>`)}`;
  if(m.type==="account-setup") body=`<div class="modal-icon modal-icon-ai">${icon("settings",22)}</div><span class="eyebrow">初次登入</span><h2>設定你的使用偏好</h2><p class="modal-copy">為保護你的資料，新帳號預設關閉「新增後自動開啟分類表單」和 Gemini AI。你可以前往設定查看並自行選擇是否開啟；未開啟前不會呼叫 Gemini 或傳送收藏內容。</p>${foot(`<button class="button button-quiet" data-action="dismiss-account-setup">稍後再說</button><button class="button button-primary" data-action="open-account-settings">前往設定 ${icon("arrow",16)}</button>`)}`;
  if(m.type==="progress-guide") body=`<div class="modal-icon modal-icon-ai">${icon("clock",22)}</div><span class="eyebrow">進度說明</span><h2>用進度安排回顧節奏</h2><p class="modal-copy">新增網址預設為「待閱讀」。依照目前的狀態移到合適的分頁，讓收藏更容易整理與找回。</p><ul class="progress-guide-list"><li><span class="status-pill status-unread"><i></i>待閱讀</span><span>已收藏，還沒開始閱讀或處理。</span></li><li><span class="status-pill status-progress"><i></i>進行中</span><span>正在閱讀、研究或處理。</span></li><li><span class="status-pill status-done"><i></i>已完成</span><span>已看完或處理完，仍會保留在收藏中。</span></li><li><span class="status-pill status-paused"><i></i>暫不處理</span><span>無期限擱置，近期不安排；不會列入逾期提醒。</span></li></ul>${foot(`<button class="button button-primary" data-action="close-progress-guide">${m.onboarding?"了解，開始使用":"關閉"}</button>`)}`;
  if(m.type==="consent") body=`<div class="modal-icon modal-icon-ai">${icon("spark",22)}</div><span class="eyebrow">啟用前請閱讀</span><h2>Gemini 資料使用說明</h2><div class="consent-scroll"><p>啟用後，新增收藏時會將該筆<strong>網址或文字內容、筆記</strong>傳送至 Firebase AI Logic 的 Gemini Developer API，產生摘要與標籤建議；系統不會擷取網頁本文。</p><p>AI 小助理每次會傳送你的問題和最近 8 則對話訊息。開啟「讓 Gemini 搜尋我的收藏」後，選項會保持開啟，直到你手動關閉；每次送出對話都會把全部收藏（網址或文字、筆記、完整資料夾階層與各資料夾的子資料夾數、標籤、進度、加入日期和期限）送到 Firebase AI Logic 的 Gemini Developer API，由 Gemini 依語意搜尋並回答，不是只傳送命中的幾筆。關閉時只會傳送問題和最近 8 則對話，不會傳送收藏資料。聊天紀錄只留在目前頁面記憶體，不存入 Firestore；已傳給 Google 的內容無法由本頁撤回。</p><p>Gemini Developer API 免費方案可在不連結 Cloud Billing 的 Spark 專案使用部分模型，但有使用量限制；免費方案提示和回覆可能用於改善 Google 產品。請勿傳送密碼、驗證碼、私人訊息或敏感資料。AI 回覆可能不正確。</p><p>Firebase AI Logic 會強制 App Check。本機測試需要自行將 Firebase Console 顯示的 debug token 登錄至 App Check；不要分享或提交這個 token。</p></div>${foot(`<button class="button button-quiet" data-action="close-modal">先不要</button><button class="button button-primary" data-action="accept-ai-consent">我已了解並同意</button>`)}`;
  if(m.type==="cloud-import") {
    const localData=state.pendingCloudImport||{resources:[],folders:[],tags:[]};
    const folderCount=localData.folders.filter(folder=>!folder.isSystem).length;
    const preferenceNote=state.snapshot?.hasPreferences?"收藏流程偏好設定也會一併傳送到你的 Firestore 帳戶資料區。":"新帳號的自動分類與 Gemini AI 會維持關閉，不會沿用本機設定。";
    body=`<div class="modal-icon modal-icon-ai">${icon("external",22)}</div><span class="eyebrow">首次雲端同步</span><h2>要把本機資料上傳嗎？</h2><p class="modal-copy">你目前有 ${localData.resources.length} 筆收藏、${folderCount} 個資料夾和 ${localData.tags.length} 個標籤。本機資料目前仍留在這部裝置。</p><div class="consent-scroll"><p>選擇上傳後，收藏資料會傳送到 Linkkeeper 的 Firebase Firestore 帳戶資料區。${preferenceNote}安全規則會限制每個帳號只讀寫自己的資料。若雲端已有其他內容，系統會阻止匯入以免覆蓋。選擇略過，本機原資料會保留，但不會自動上傳。</p></div>${foot(`<button class="button button-quiet" data-action="skip-cloud-import" ${state.busy?"disabled":""}>先不匯入</button><button class="button button-primary" data-action="import-cloud-data" ${state.busy?"disabled":""}>${state.busy?"上傳中…":"同意並上傳"}</button>`)}`;
  }
  if(m.type==="saved") body=`<div class="modal-icon modal-icon-success">${icon("check",22)}</div><h2>收藏已儲存</h2><p class="modal-copy">${data===firebaseDataService?"已儲存至你的 Firebase 雲端帳戶。":"已保存在本機示範資料中。"}</p>${foot(`<button class="button button-quiet" data-action="close-modal">完成</button><button class="button button-primary" data-action="open-saved" data-id="${m.id}">開啟收藏 ${icon("arrow",16)}</button>`)}`;
  if(m.type==="delete-account") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><span class="eyebrow">刪除${data===firebaseDataService?"雲端":"此裝置"}的資料</span><h2>確定刪除收藏資料？</h2><p class="modal-copy">這會刪除此 Google 帳號${data===firebaseDataService?"在 Firebase Firestore 的":"在目前瀏覽器中的"}收藏、資料夾、標籤及設定，並登出。Google 帳號本身不會被刪除；此操作無法復原。${data===firebaseDataService?"若本機仍有原始副本，不會一併刪除。":""}</p><form id="delete-account-form"><label class="field-label">請輸入「刪除」確認<input name="confirmText" required autocomplete="off" placeholder="刪除"></label>${foot(`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" type="submit">刪除${data===firebaseDataService?"雲端":"本機"}資料</button>`)}</form>`;
  return `<div class="modal-backdrop" data-action="backdrop"><section class="modal-card ${m.type==="resource"?"modal-wide":""}" role="dialog" aria-modal="true"><button class="modal-close" data-action="close-modal" aria-label="關閉">${icon("close",19)}</button>${body}</section></div>`;
}
function resourceForm(m) {
  const item=m.id?state.snapshot.resources.find(r=>r.id===m.id):null, edit=!!item, classify=m.mode==="classify", classifyNew=m.mode==="classify-new", full=edit||classify||classifyNew;
  const c=item?{...item,description:resourceNotes(item)}:{url:m.url||"",description:m.description||"",folderId:m.folderId||"inbox",tagIds:[],status:"待閱讀",dueDate:null}; const src=sourceFor(c.url);
  return `<form id="resource-form" data-id="${item?.id||""}" data-target-folder="${m.folderId||"inbox"}" data-mode="${m.mode||(edit?"edit":"quick")}" novalidate>
    <span class="eyebrow">${classify?"再整理一下":classifyNew?"新增並分類":edit?"更新收藏資料":"快速收好"}</span>
    <h2>${classify?"補上分類與進度":classifyNew?"進入分類":edit?"編輯收藏":"新增收藏"}</h2>
    <p class="modal-copy">${classify?"也可以略過，之後再到收藏詳情編輯。":classifyNew?"設定資料夾、標籤、進度和期限，再儲存收藏。":"先保存網址，想記下的內容都寫在筆記裡。"}</p>
    <label class="field-label">網址 <span class="required-mark">必填</span><div class="url-entry"><span class="url-auto-prefix" hidden><span data-prefix-text></span><span class="url-prefix-remove" data-action="remove-url-prefix" role="button" tabindex="0" aria-label="移除系統補上的網址前綴" title="移除系統補上的前綴">${icon("close",13)}</span></span><input name="url" type="text" required maxlength="2048" inputmode="text" placeholder="網址或文字內容，例如 username.github.io/project/" value="${esc(c.url)}"></div>
    <small class="field-hint">${c.url?(src.host?sourceHintHTML(src):"未辨識為網址，將以原文保存。") :"可輸入網址或一般文字；網址可省略 http:// 或 https://"}</small><span class="field-error" data-error="url"></span></label>
    <label class="field-label">筆記 <span class="optional-mark">選填</span><textarea name="description" rows="4" maxlength="2000" placeholder="可寫用途、重點、提醒或想記下的內容…">${esc(c.description)}</textarea></label>
    ${full?`<div class="form-two-col"><label class="field-label">資料夾<select name="folderId">${state.snapshot.folders.map(f=>`<option value="${f.id}" ${c.folderId===f.id?"selected":""}>${esc(pathForFolder(f.id))}</option>`).join("")}</select></label><label class="field-label">進度<select name="status">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option ${c.status===s?"selected":""}>${s}</option>`).join("")}</select></label><label class="field-label">期限 <span class="optional-mark">選填</span><input name="dueDate" type="date" value="${esc(c.dueDate||"")}"></label></div>${tagEditorHTML(c.tagIds)}`:""}
    <div class="source-preview">${sourcePreviewHTML(src,c.url)}</div>
    <div class="modal-footer">${classify?`<button type="button" class="button button-quiet" data-action="skip-classification" data-id="${item.id}">略過分類</button><button type="submit" class="button button-primary">儲存分類 ${icon("arrow",16)}</button>`:classifyNew?`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button type="submit" class="button button-primary">儲存收藏 ${icon("check",16)}</button>`:edit?`<span class="footer-spacer"></span><button type="button" class="button button-quiet" data-action="close-modal">取消</button><button type="submit" class="button button-primary">儲存變更</button>`:`<button type="submit" class="button button-quiet" data-save-action="stash">暫存進收藏</button><button type="submit" class="button button-primary" data-save-action="classify">進行分類 ${icon("arrow",16)}</button>`}</div>
  </form>`;
}

function folderForm(m) {
  const f=m.id?folderById(m.id):null, edit=!!f, excluded=edit?descendantIds(f.id):new Set(), selectedStatus=normalizedStatus(f?.status);
  return `<form id="folder-form" data-id="${f?.id||""}"><span class="eyebrow">資料夾設定</span><h2>${edit?(f.isSystem?"收件匣設定":"編輯資料夾"):"建立資料夾"}</h2><p class="modal-copy">資料夾的進度和期限各自獨立，不會連動裡面的項目。</p><label class="field-label">名稱 ${f?.isSystem?"<span class=\"optional-mark\">系統資料夾不可修改</span>":""}<input name="name" required maxlength="80" value="${esc(f?.name||"")}" placeholder="例如：閱讀清單" ${f?.isSystem?"disabled":""}><span class="field-error" data-error="name"></span></label><label class="field-label">上層資料夾<select name="parentId" ${f?.isSystem?"disabled":""}><option value="" ${!f?.parentId&&!m.parentId?"selected":""}>頂層資料夾</option>${state.snapshot.folders.filter(x=>(x.id==="inbox"||!x.isSystem)&&!excluded.has(x.id)).map(x=>`<option value="${x.id}" ${(f?.parentId||m.parentId)===x.id?"selected":""}>${esc(pathForFolder(x.id))}</option>`).join("")}</select></label><div class="form-two-col"><label class="field-label">進度<select name="status">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option value="${esc(s)}" ${selectedStatus===s?"selected":""}>${s}</option>`).join("")}</select></label><label class="field-label">期限 <span class="optional-mark">選填</span><input name="dueDate" type="date" value="${esc(f?.dueDate||"")}"></label></div>${tagEditorHTML(f?.tagIds||[])}${f?.isSystem?`<p class="inline-note">收件匣無法重新命名、移動或刪除。</p>`:""}<div class="modal-footer"><button type="button" class="button button-quiet" data-action="close-modal">取消</button>${f&&!f.isSystem?`<button type="button" class="button button-danger-outline" data-action="delete-folder" data-id="${f.id}">刪除資料夾</button>`:""}<button class="button button-primary" type="submit">${edit?"儲存變更":"建立資料夾"}</button></div></form>`;
}
function tagForm(m) { const t=m.id?tagById(m.id):null; return `<form id="tag-form" data-id="${t?.id||""}"><span class="eyebrow">標籤管理</span><h2>${t?"重新命名標籤":"新增標籤"}</h2><p class="modal-copy">名稱在你的帳號中不可重複。</p><label class="field-label">標籤名稱<input name="name" required maxlength="40" value="${esc(t?.name||"")}" placeholder="例如：待研究"><span class="field-error" data-error="name"></span></label><div class="modal-footer"><button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${t?"儲存標籤":"建立標籤"}</button></div></form>`; }
function folderDeleteForm(m, foot) { const f=folderById(m.id), ids=descendantIds(m.id), has=state.snapshot.resources.some(r=>ids.has(r.folderId))||state.snapshot.folders.some(x=>x.id!==m.id&&ids.has(x.id)); const opts=state.snapshot.folders.filter(x=>!ids.has(x.id)&&!x.isSystem); return `<div class="modal-icon modal-icon-danger">${icon("folder",21)}</div><span class="eyebrow">刪除資料夾</span><h2>刪除「${esc(f?.name)}」？</h2>${has?`<p class="modal-copy">這個資料夾包含收藏或子資料夾。請選擇移轉目標；收藏會移至目標，子資料夾會保留並移至目標下。</p><form id="delete-folder-form" data-id="${m.id}"><label class="field-label">移轉至<select name="targetId"><option value="inbox">收件匣</option>${opts.map(x=>`<option value="${x.id}">${esc(pathForFolder(x.id))}</option>`).join("")}</select></label>${foot(`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" type="submit">移轉並刪除</button>`)}</form>`:`<p class="modal-copy">此資料夾沒有內容，刪除後無法復原。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-folder" data-id="${m.id}">刪除資料夾</button>`)}`}`; }
function detailModal(m) {
  const r=state.snapshot.resources.find(x=>x.id===m.id); if(!r)return `<h2>找不到這筆收藏</h2>`; const tags=r.tagIds.map(tagById).filter(Boolean), ai=isGeminiEnabled();
  const openUrl=r.normalizedUrl||parseResourceUrl(normalizeResourceUrl(r.url))?.url||"", notes=resourceNotes(r);
  const source=sourceForResource(r);
  const overdue=isOverdue(r);
  return `<div class="detail-topline">${source.site?`<span class="source-chip">${esc(source.site)}</span>`:`<span class="source-chip">文字內容</span>`}<span class="status-pill ${statusClass(r.status)}"><i></i>${esc(r.status)}</span></div>${openUrl?`<a class="detail-url" href="${esc(openUrl)}" target="_blank" rel="noopener noreferrer">${esc(r.url)} ${icon("external",15)}</a>`:`<span class="detail-url detail-url-text">${esc(r.url)}</span>`}<div class="detail-grid"><div><span>資料夾</span><button type="button" class="detail-folder-link" data-folder="${esc(r.folderId || "inbox")}">${esc(pathForFolder(r.folderId)||"收件匣")}</button></div><div class="${overdue?"overdue-deadline":""}"><span>期限${overdue?"：":""}</span><strong>${r.dueDate?fmtDate(r.dueDate):"未設定"}</strong></div><div><span>加入日期</span><strong>${fmtDate(r.createdAt.slice(0,10))}</strong></div><div><span>來源網域</span><strong>${esc(source.host||"純文字內容")}</strong></div>${notes?`<div class="detail-summary"><span>筆記</span><p>${esc(notes)}</p></div>`:""}</div><div class="detail-tags"><span>使用者標籤</span>${tags.length?tags.map(t=>`<button type="button" class="tag-chip tag-link" data-route="tag/${esc(t.id)}">#${esc(t.name)}</button>`).join(""):`<small class="muted-text">尚未套用標籤</small>`}</div>${r.aiSummary||r.aiSuggestedTags.length?`<section class="ai-result"><div class="ai-result-heading">${icon("spark",17)}<strong>AI 建議</strong><span>僅供參考</span></div>${r.aiSummary?`<div class="ai-suggestion-block"><strong class="ai-suggestion-label">摘要建議</strong><button type="button" class="suggested-tag ai-summary-apply" data-action="adopt-summary" data-id="${r.id}" title="將 AI 摘要套用為筆記">套用：${esc(r.aiSummary)}</button></div>`:""}${r.aiSuggestedTags.length?`<div class="ai-suggestion-block"><strong class="ai-suggestion-label">標籤建議</strong><div class="ai-suggested-tags">${r.aiSuggestedTags.map(t=>`<button type="button" class="suggested-tag" data-action="adopt-ai-tag" data-id="${r.id}" data-tag="${esc(t)}">套用 #${esc(t)}</button>`).join("")}</div></div>`:""}</section>`:""}${ai?"":`<p class="ai-disabled-note">AI 建議目前關閉，可至設定查看資料使用說明。</p>`}<div class="detail-footer"><select class="status-quick-select" data-action="quick-status" data-id="${r.id}">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option ${r.status===s?"selected":""}>${s}</option>`).join("")}</select><button class="button button-quiet" data-action="edit-resource" data-id="${r.id}">${icon("edit",16)}編輯</button><button class="button button-danger-outline" data-action="delete-resource" data-id="${r.id}">${icon("trash",16)}刪除</button></div>`;
}

async function handleClick(event) {
  if (accountMenuOpen && !event.target.closest(".account-menu")) {
    accountMenuOpen = false;
    document.querySelector(".account-popover")?.remove();
    document.querySelector("[data-action='toggle-account-menu']")?.setAttribute("aria-expanded", "false");
  }
  const backdrop = event.target.closest(".modal-backdrop");
  if (backdrop && event.target === backdrop) { if(state.busy)return; if(state.modal?.type==="account-setup"){await finishAccountSetupNotice();return;} if(state.modal?.type==="progress-guide"){await finishProgressGuide();return;} state.modal = null; render(); return; }
  const routeEl=event.target.closest("[data-route]"); if(routeEl){ setRoute(routeEl.dataset.route); document.querySelector("#sidebar")?.classList.remove("open"); return; }
  const folderEl=event.target.closest("button[data-folder]"); if(folderEl){ setRoute(`folder/${folderEl.dataset.folder}`); return; }
  const actionEl=event.target.closest("[data-action]"); if(!actionEl)return; const a=actionEl.dataset.action, id=actionEl.dataset.id;
  if(a==="toggle-folder-results"){state.folderResultsExpanded=!state.folderResultsExpanded;document.querySelector("#resource-folders").innerHTML=resourceFolderResults();return;}
  if(a==="show-progress-guide"){state.modal={type:"progress-guide",onboarding:false};render();return;}
  if(a==="close-progress-guide"){await finishProgressGuide();return;}
  if(a==="backdrop"&&event.target!==actionEl)return;
  if(a==="back-route"){const parentId=state.route.startsWith("folder/")?folderById(state.route.split("/")[1])?.parentId:null;const fallback=state.route.startsWith("tag/")?"tags":parentId?`folder/${parentId}`:"folders";setRoute(state.routeHistory.pop()||fallback,false);return;}
  if(a==="login"){
    if(!isFirebaseConfigured()){toast("Google 登入尚未設定，請先完成 Firebase 設定。","error");return;}
    state.busy=true;render();
    try{
      const account=await signInWithGoogle();if(!account)return;
      const accountData=authUserData(account);
      await data.signIn(accountData);startDailyMotto(true);state.busy=false;state.route="home";location.hash="/home";await refresh();
      queueAccountSetupNotice();
      maybePromptCloudImport(accountData.uid);
      if(!state.modal)showPendingAccountSetupNotice();
      render();
    }
    catch(error){state.busy=false;toast(authErrorMessage(error),"error");render();}
    return;
  }
  if(a==="retry"){ state.loadError=null; await refresh(); return; }
  if(a==="toggle-account-menu"){accountMenuOpen=!accountMenuOpen;render();document.querySelector("[data-action='toggle-account-menu']")?.focus();return;}
  if(a==="logout"){accountMenuOpen=false;stopDailyMotto();state.assistantIncludeLibrary=false;if(isFirebaseConfigured())await signOutGoogle();await data.signOut();state.snapshot=null;state.aiMessages=[];state.assistantBusy=false;state.route="home";state.modal=null;state.pendingAccountSetupNotice=false;state.pendingProgressGuideNotice=false;renderLogin();return;}
  if(a==="skip-cloud-import"){
    try{localStorage.setItem(cloudImportSkipKey(user()?.uid),"1");}catch{}
    state.pendingCloudImport=null;state.modal=null;showPendingAccountSetupNotice();render();toast("本機資料保留在此裝置，尚未上傳雲端。","success");return;
  }
  if(a==="review-cloud-import"){
    const localData=readLocalDataForCloudMigration(user()?.uid);
    if(!localData){toast("找不到可匯入的本機資料。","error");return;}
    state.pendingCloudImport=localData;state.modal={type:"cloud-import"};render();return;
  }
  if(a==="import-cloud-data"){
    const localData=state.pendingCloudImport;if(!localData)return;
    state.busy=true;render();
    try{await data.importLocalData(localData);try{localStorage.removeItem(cloudImportSkipKey(user()?.uid));}catch{}state.pendingCloudImport=null;state.modal=null;state.busy=false;await refresh();showPendingAccountSetupNotice();if(state.modal)render();toast("本機資料已上傳至 Firestore。","success");}
    catch(error){state.busy=false;render();toast(error.message||"雲端匯入失敗，請重試。","error");}
    return;
  }
  if(a==="go-settings"){setRoute("settings");return;}
  if(a==="menu"){document.querySelector("#sidebar")?.classList.add("open");document.querySelector(".mobile-scrim")?.classList.add("show");return;}
  if(a==="close-menu"){document.querySelector("#sidebar")?.classList.remove("open");document.querySelector(".mobile-scrim")?.classList.remove("show");return;}
  if(a==="home-classify"){const form=document.querySelector("#home-capture-form"),url=String(form?.elements.namedItem("capture")?.value||"").trim(),description=String(form?.elements.namedItem("description")?.value||"").trim();if(!url){form?.elements.namedItem("capture")?.focus();return;}state.modal={type:"resource",mode:"classify-new",folderId:"inbox",url,description};render();return;}
  if(a==="new-resource"){state.modal={type:"resource",mode:"quick",folderId:actionEl.dataset.targetFolder||"inbox"};render();setTimeout(()=>document.querySelector('[name="url"]')?.focus(),20);return;}
  if(a==="edit-resource"){state.modal={type:"resource",id,mode:"edit"};render();return;}
  if(a==="create-inline-tag"){
    const editor=actionEl.closest("[data-tag-editor]"),input=editor?.querySelector("[data-inline-tag-name]"),error=editor?.querySelector("[data-inline-tag-error]"),name=String(input?.value||"").trim();
    if(!name){if(error)error.textContent="請先輸入標籤名稱。";input?.focus();return;}
    if(error)error.textContent="";
    try{
      let tag=state.snapshot.tags.find(item=>item.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase()),created=false;
      if(!tag){tag=await data.saveTag(name);state.snapshot.tags=[...state.snapshot.tags,tag];created=true;}
      const list=editor.querySelector("[data-tag-list]");let checkbox=[...list.querySelectorAll('input[name="tagIds"]')].find(item=>item.value===tag.id);
      if(!checkbox){list.querySelector(".field-hint")?.remove();list.insertAdjacentHTML("beforeend",`<label class="tag-option"><input type="checkbox" name="tagIds" value="${esc(tag.id)}">#${esc(tag.name)}</label>`);checkbox=[...list.querySelectorAll('input[name="tagIds"]')].find(item=>item.value===tag.id);}
      checkbox.checked=true;input.value="";toast(created?"已建立並加入標籤":"已加入既有標籤");
    }catch(exception){if(error)error.textContent=exception.message||"新增標籤失敗。";else toast(exception.message||"新增標籤失敗。","error");}
    return;
  }
  if(a==="detail"){state.modal={type:"details",id};render();return;}
  if(a==="delete-resource"){state.modal={type:"delete-resource",id};render();return;}
  if(a==="confirm-delete-resource"){
    if(state.busy)return;state.busy=true;const restoreButton=markButtonPending(actionEl,"正在刪除…");
    try{await data.deleteResource(id);state.snapshot.resources=state.snapshot.resources.filter(item=>item.id!==id);state.modal=null;state.busy=false;render();toast("收藏已刪除");}
    catch(error){state.busy=false;restoreButton();toast(error.message||"刪除失敗，請重試。","error");}return;
  }
  if(a==="new-folder"){state.modal={type:"folder",parentId:actionEl.dataset.parent||null};render();return;}
  if(a==="edit-folder"){state.modal={type:"folder",id};render();return;}
  if(a==="folder-up"||a==="folder-down"){await data.reorderFolder(id,a==="folder-up"?-1:1);await refresh();return;}
  if(a==="delete-folder"){state.modal={type:"delete-folder",id};render();return;}
  if(a==="confirm-delete-folder"){
    if(state.busy)return;state.busy=true;const restoreButton=markButtonPending(actionEl,"正在刪除…");
    try{await data.deleteFolder(id);state.modal=null;if(state.route===`folder/${id}`)state.route="folders";location.hash="/folders";state.busy=false;await refresh();toast("資料夾已刪除");}
    catch(error){state.busy=false;restoreButton();toast(error.message||"刪除失敗，請重試。","error");}return;
  }
  if(a==="new-tag"){state.modal={type:"tag"};render();return;}
  if(a==="edit-tag"){state.modal={type:"tag",id};render();return;}
  if(a==="delete-tag"){state.modal={type:"delete-tag",id};render();return;}
  if(a==="confirm-delete-tag"){
    if(state.busy)return;state.busy=true;const restoreButton=markButtonPending(actionEl,"正在刪除…");
    try{await data.deleteTag(id);state.snapshot.tags=state.snapshot.tags.filter(tag=>tag.id!==id);state.snapshot.resources=state.snapshot.resources.map(item=>({...item,tagIds:item.tagIds.filter(tagId=>tagId!==id)}));state.snapshot.folders=state.snapshot.folders.map(folder=>({...folder,tagIds:(folder.tagIds||[]).filter(tagId=>tagId!==id)}));state.modal=null;state.busy=false;render();toast("標籤已刪除");}
    catch(error){state.busy=false;restoreButton();toast(error.message||"刪除失敗，請重試。","error");}return;
  }
  if(a==="dismiss-account-setup"){await finishAccountSetupNotice();return;}
  if(a==="open-account-settings"){await finishAccountSetupNotice(true);return;}
  if(a==="close-modal"){if(state.busy)return;if(state.modal?.type==="account-setup"){await finishAccountSetupNotice();return;}if(state.modal?.type==="progress-guide"){await finishProgressGuide();return;}state.modal=null;render();return;}
  if(a==="remove-url-prefix"){
    const field=actionEl.closest(".url-entry")?.querySelector('input[name="url"]'), prefix=field?.dataset.autoPrefix;
    if(!field||!prefix)return;
    if(field.value.toLowerCase().startsWith(prefix.toLowerCase()))field.value=field.value.slice(prefix.length);
    delete field.dataset.autoPrefix;delete field.dataset.keepPrefixChip;
    actionEl.closest(".url-auto-prefix").hidden=true;field.focus();field.setSelectionRange(0,0);
    field.dispatchEvent(new Event("input",{bubbles:true}));return;
  }
  if(a==="accept-ai-consent"){await data.savePreferences({aiEnabled:true,aiDataConsentAcceptedAt:new Date().toISOString(),aiDataConsentVersion:AI_CONSENT_VERSION});state.modal=null;await refresh();toast("已啟用 Gemini AI 功能");return;}
  if(a==="skip-classification"){state.modal={type:"saved",id};render();return;}
  if(a==="open-saved"){state.modal={type:"details",id};render();return;}
  if(a==="remove-tag-filter"){state.filters.tags=state.filters.tags.filter(x=>x!==actionEl.dataset.tag);document.querySelector("#tags-filter-options").innerHTML=resourceFilterOptionsHTML("tags");updateResourceResults();return;}
  if(a==="toggle-search-filter"){const input=document.querySelector(`[data-search-filter="${actionEl.dataset.filterKey}"]`),open=input.getAttribute("aria-expanded")==="false";lockCompactFilterInput(input);input.focus({preventScroll:true});if(open)openResourceFilter(input,"");else closeResourceFilter(input);return;}
  if(a==="select-search-filter"){selectResourceFilter(actionEl.dataset.filterKey,actionEl.dataset.filterValue);return;}
  if(a==="resource-status-tab"){
    state.filters.status=actionEl.dataset.status;
    document.querySelectorAll(".resource-status-tab").forEach(tab=>{
      const selected=tab===actionEl;
      tab.classList.toggle("is-active",selected);
      tab.setAttribute("aria-selected",String(selected));
      tab.tabIndex=selected?0:-1;
    });
    document.querySelector("#resource-results").setAttribute("aria-labelledby",actionEl.id);
    updateResourceResults();
    return;
  }
  if(a==="clear-filters"){state.query="";state.filters={folder:"",tags:[],source:"",status:state.filters.status,createdFrom:"",createdTo:"",dueFrom:"",dueTo:"",overdue:false};render();return;}
  if(a==="home"){setRoute("home");return;}
  if(a==="clear-ai-chat"){state.aiMessages=[];render();return;}
  if(a==="assistant-prompt"){const input=document.querySelector("#ai-chat-input");if(input){input.value=actionEl.dataset.prompt||"";input.focus();assistantContextPreview();}return;}
  if(a==="delete-account"){state.modal={type:"delete-account"};render();return;}
  if(a==="adopt-summary"){const r=state.snapshot.resources.find(x=>x.id===id);if(r?.aiSummary){await data.replaceResource(id,{description:r.aiSummary});await refresh();state.modal={type:"details",id};render();toast("AI 摘要已採用為筆記");}return;}
  if(a==="adopt-ai-tag"){const label=actionEl.dataset.tag;let tag=state.snapshot.tags.find(t=>t.name.trim().toLowerCase()===label.trim().toLowerCase());if(!tag)tag=await data.saveTag(label);const r=state.snapshot.resources.find(x=>x.id===id);await data.replaceResource(id,{tagIds:[...new Set([...(r?.tagIds||[]),tag.id])]});await refresh();state.modal={type:"details",id};render();toast(`已套用「${label}」標籤`);return;}
}
async function generateAiSuggestions(id) {
  if(!isGeminiEnabled())return;
  const resource=state.snapshot.resources.find(item=>item.id===id);if(!resource)return;
  try{
    const suggestion=await geminiAiService.suggest({url:resource.normalizedUrl||resource.url,description:resourceNotes(resource)});
    const updated=await data.replaceResource(id,{aiSummary:suggestion.summary,aiSuggestedTags:suggestion.tags,aiGeneratedAt:suggestion.generatedAt});
    state.snapshot.resources=state.snapshot.resources.map(item=>item.id===id?updated:item);
    if(state.modal?.type==="details"&&state.modal.id===id)render();
  }catch(error){toast(`收藏已儲存；AI 建議暫時無法產生：${error.message||"請稍後再試。"}`,"error");}
}
function duplicateName(name, id, parentId, type) {
  const norm=name.trim().toLocaleLowerCase();
  return type==="tag"?state.snapshot.tags.some(t=>t.id!==id&&t.name.trim().toLocaleLowerCase()===norm):state.snapshot.folders.some(f=>f.id!==id&&f.parentId===parentId&&f.name.trim().toLocaleLowerCase()===norm);
}
function formValue(form,name){return new FormData(form).get(name)||"";}
async function handleSubmit(event) {
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  if(form.id==="ai-chat-form"){
    event.preventDefault();
    if(state.assistantBusy)return;
    if(!isGeminiEnabled()){toast("請先至設定啟用 Gemini AI 功能。","error");setRoute("settings");return;}
    const message=String(form.elements.message?.value||"").trim();
    if(!message)return;
    const includeLibrary=!!form.elements.includeLibrary?.checked;
    state.assistantIncludeLibrary=includeLibrary;
    const library=includeLibrary?assistantLibraryForGemini():null;
    const history=state.aiMessages.slice(-8).map(item=>({role:item.role,text:item.text}));
    state.aiMessages.push({role:"user",text:message,sharedCount:library?.resources.length||0});
    state.aiMessages=state.aiMessages.slice(-24);
    state.assistantBusy=true;form.reset();render();
    try{
      const answer=await geminiAiService.chat({message,history,library});
      state.aiMessages.push({role:"assistant",text:answer});
      state.aiMessages=state.aiMessages.slice(-24);
    }catch(error){
      state.aiMessages.push({role:"assistant",text:`目前無法取得 Gemini 回覆：${error.message||"請稍後再試。"}`});
      state.aiMessages=state.aiMessages.slice(-24);
      toast(error.message||"Gemini 暫時無法回覆。","error");
    }finally{
      state.assistantBusy=false;render();
      const log=document.querySelector("#ai-chat-messages");if(log)log.scrollTop=log.scrollHeight;
    }
    return;
  }
  if(form.id==="home-capture-form"){
    event.preventDefault();if(state.busy||form.dataset.pending==="true")return;const url=String(form.elements.namedItem("capture")?.value||"").trim(),description=String(form.elements.namedItem("description")?.value||"").trim();if(!url){form.elements.namedItem("capture")?.focus();return;}
    const parsedUrl=parseResourceUrl(normalizeResourceUrl(url)),source=parsedUrl?{host:parsedUrl.host,site:parsedUrl.site}:{host:"",site:""},openClassification=state.snapshot.preferences.captureDetailsPromptEnabled;
    const payload={url,normalizedUrl:parsedUrl?.url||null,sourceHost:source.host,sourceSite:source.site,title:"",description,folderId:"inbox",tagIds:[],status:"待閱讀",dueDate:null,aiSummary:null,aiSuggestedTags:[],aiGeneratedAt:null};
    state.busy=true;const clearPending=markFormPending(form,"正在儲存收藏…");try{
      const saved=await data.saveResource(payload);state.snapshot.resources.unshift(saved);
      state.busy=false;state.modal=openClassification?{type:"resource",id:saved.id,mode:"classify"}:{type:"saved",id:saved.id};render();
      if(!openClassification)toast("收藏已儲存");
      if(isGeminiEnabled())void generateAiSuggestions(saved.id);
    }catch(error){state.busy=false;clearPending();toast(error.message||"儲存失敗，請重試。","error");}return;
  }
  if(form.id==="resource-form"){
    event.preventDefault();if(state.busy||form.dataset.pending==="true")return;const fd=new FormData(form), urlField=form.elements.url, rawUrl=String(fd.get("url")||"").trim(), prefix=urlField.dataset.autoPrefix||"", isUrlInput=!!parseResourceUrl(normalizeResourceUrl(rawUrl)), storedUrl=prefix&&isUrlInput&&!/^https?:\/\//i.test(rawUrl)?`${prefix}${rawUrl}`:rawUrl, mode=form.dataset.mode, id=form.dataset.id||null, saveAction=event.submitter?.dataset.saveAction||"";
    form.querySelector('[data-error="url"]').textContent="";
    if(!storedUrl){form.querySelector('[data-error="url"]').textContent="請輸入網址或文字內容。";form.elements.url.focus();return;}
    const parsedUrl=parseResourceUrl(normalizeResourceUrl(storedUrl)), source=parsedUrl?{host:parsedUrl.host,site:parsedUrl.site}:{host:"",site:""}, previous=id?state.snapshot.resources.find(r=>r.id===id):null;
    const payload={url:storedUrl,normalizedUrl:parsedUrl?.url||null,sourceHost:source.host,sourceSite:source.site,title:"",description:String(fd.get("description")||"").trim(),folderId:String(fd.get("folderId")||previous?.folderId||"inbox"),tagIds:fd.getAll("tagIds"),status:String(fd.get("status")||previous?.status||"待閱讀"),dueDate:String(fd.get("dueDate")||"")||null,aiSummary:previous?.aiSummary||null,aiSuggestedTags:previous?.aiSuggestedTags||[],aiGeneratedAt:previous?.aiGeneratedAt||null};
    if(mode==="quick") payload.folderId=form.dataset.targetFolder||"inbox";
    if(duplicateFolderInvalid(payload.folderId)){toast("請選擇有效的資料夾。","error");return;}
    state.busy=true;const clearPending=markFormPending(form,mode==="classify"||mode==="classify-new"?"正在儲存分類…":id?"正在儲存變更…":"正在儲存收藏…");try{const saved=await data.saveResource(payload,id);state.snapshot.resources=id?state.snapshot.resources.map(item=>item.id===id?saved:item):[saved,...state.snapshot.resources];state.busy=false;
      if(mode==="quick"&&(saveAction==="classify"||(!saveAction&&state.snapshot.preferences.captureDetailsPromptEnabled))){state.modal={type:"resource",id:saved.id,mode:"classify"};render();}
      else if(mode==="quick"||mode==="classify-new"){state.modal={type:"saved",id:saved.id};render();toast("收藏已儲存");}
      else {state.modal={type:"details",id:saved.id};render();toast("收藏已更新");}
      if(!id&&isGeminiEnabled())void generateAiSuggestions(saved.id);
    }catch(e){state.busy=false;clearPending();toast(e.message||"儲存失敗，請重試。","error");}return;
  }
  if(form.id==="folder-form"){
    event.preventDefault();const id=form.dataset.id||null, prior=id?folderById(id):null;let name=prior?.isSystem?prior.name:String(formValue(form,"name")).trim();const parentId=prior?.isSystem?prior.parentId:(String(formValue(form,"parentId"))||null);const nameError=form.querySelector('[data-error="name"]');
    nameError.textContent="";if(!name){nameError.textContent="請輸入資料夾名稱。";return;}if(!prior?.isSystem&&duplicateName(name,id,parentId,"folder")){nameError.textContent="同一層的資料夾已經有這個名稱。";return;}
    const status=normalizedStatus(formValue(form,"status")||prior?.status),dueDate=String(formValue(form,"dueDate"))||null,tagIds=new FormData(form).getAll("tagIds");
    if(state.busy||form.dataset.pending==="true")return;state.busy=true;const clearPending=markFormPending(form,id?"正在儲存資料夾…":"正在建立資料夾…");
    try{await data.saveFolder({name,parentId,status,dueDate,tagIds},id);state.modal=null;state.busy=false;await refresh();toast(id?"資料夾已更新":"資料夾已建立");}catch(e){state.busy=false;clearPending();toast(e.message,"error");}return;
  }
  if(form.id==="tag-form"){
    event.preventDefault();const id=form.dataset.id||null,name=String(formValue(form,"name")).trim(),err=form.querySelector('[data-error="name"]');err.textContent="";if(!name){err.textContent="請輸入標籤名稱。";return;}if(duplicateName(name,id,null,"tag")){err.textContent="這個標籤名稱已存在。";return;}
    if(state.busy||form.dataset.pending==="true")return;state.busy=true;const clearPending=markFormPending(form,id?"正在儲存標籤…":"正在建立標籤…");
    try{await data.saveTag(name,id);state.modal=null;state.busy=false;await refresh();toast(id?"標籤已更新":"標籤已建立");}catch(e){state.busy=false;clearPending();toast(e.message,"error");}return;
  }
  if(form.id==="delete-folder-form"){
    event.preventDefault();const targetId=formValue(form,"targetId")||"inbox";if(state.busy||form.dataset.pending==="true")return;state.busy=true;const clearPending=markFormPending(form,"正在移轉並刪除資料夾…");try{await data.deleteFolder(form.dataset.id,targetId);state.modal=null;if(state.route===`folder/${form.dataset.id}`)state.route="folders";location.hash="/folders";state.busy=false;await refresh();toast("內容已移轉，資料夾已刪除");}catch(e){state.busy=false;clearPending();toast(e.message,"error");}return;
  }
  if(form.id==="delete-account-form"){
    event.preventDefault();if(formValue(form,"confirmText").trim()!=="刪除"){toast("請輸入「刪除」以確認。","error");return;}if(state.busy||form.dataset.pending==="true")return;state.busy=true;const clearPending=markFormPending(form,"正在刪除帳號資料…");try{await data.deleteAccountData();if(isFirebaseConfigured())await signOutGoogle();await data.signOut();state.modal=null;state.snapshot=null;state.aiMessages=[];state.assistantBusy=false;state.busy=false;renderLogin();toast(data===firebaseDataService?"雲端資料已刪除":"本機資料已刪除");}catch(e){state.busy=false;clearPending();toast(authErrorMessage(e),"error");}return;
  }
}
function duplicateFolderInvalid(id){return !state.snapshot.folders.some(f=>f.id===id);}
document.addEventListener("click",event=>{handleClick(event).catch(error=>toast(error.message||"操作失敗，請重試。","error"));});
document.addEventListener("keydown",event=>{if(event.key!=="Escape"||!accountMenuOpen)return;accountMenuOpen=false;document.querySelector(".account-popover")?.remove();document.querySelector("[data-action='toggle-account-menu']")?.setAttribute("aria-expanded","false");document.querySelector("[data-action='toggle-account-menu']")?.focus();});
document.addEventListener("keydown",event=>{
  if(!event.isComposing&&event.key==="Enter"&&event.target.matches?.("[data-inline-tag-name]")){event.preventDefault();event.target.closest("[data-tag-editor]")?.querySelector('[data-action="create-inline-tag"]')?.click();return;}
  if(!event.target.matches?.(".resource-status-tab")||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
  const tabs=[...document.querySelectorAll(".resource-status-tab")],current=tabs.indexOf(event.target);
  const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(current+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
  event.preventDefault();tabs[next].click();tabs[next].focus();
});
document.addEventListener("submit",handleSubmit);
document.addEventListener("change",async event=>{
  const el=event.target;
  if(el.matches("#assistant-include-library")){
    const previous=state.assistantIncludeLibrary;
    state.assistantIncludeLibrary=el.checked;
    assistantContextPreview();
    try{await data.savePreferences({assistantIncludeLibrary:el.checked});}
    catch(error){state.assistantIncludeLibrary=previous;el.checked=previous;assistantContextPreview();toast(error.message||"收藏搜尋偏好無法儲存。","error");}
    return;
  }
  if(el.matches("[data-setting]")){
    const key=el.dataset.setting;
    if(key==="aiEnabled"&&el.checked&&!aiConsentIsCurrent()){state.modal={type:"consent"};render();return;}
    try{await data.savePreferences({[key]:el.checked});await refresh();toast(key==="aiEnabled"?(el.checked?"已啟用 Gemini AI":"已停用 Gemini AI"):(el.checked?"新增後會顯示分類表單":"已關閉自動分類"));}catch(e){toast(e.message,"error");}return;
  }
  if(el.matches("[data-filter]")){const key=el.dataset.filter;state.filters[key]=el.type==="checkbox"?el.checked:el.value;updateResourceResults();return;}
  if(el.matches("[data-action='quick-status']")){const id=el.dataset.id,r=state.snapshot.resources.find(x=>x.id===id);if(r){try{await data.replaceResource(id,{status:el.value});await refresh();state.modal={type:"details",id};render();toast("進度已更新");}catch(error){el.value=r.status;toast(error.message,"error");}}return;}
});
document.addEventListener("pointerdown",event=>{
  const filterInput=event.target.closest?.("[data-search-filter]");
  if(isCompactFilterViewport()&&filterInput?.readOnly){
    const now=performance.now(),previous=mobileFilterTapTimes.get(filterInput)||0;
    if(previous&&now-previous<=500){
      mobileFilterTapTimes.delete(filterInput);filterInput.readOnly=false;filterInput.dataset.mobileTyping="true";filterInput.dataset.mobileFilterRefocusing="true";filterInput.blur();filterInput.value="";delete filterInput.dataset.mobileFilterRefocusing;
    }else{
      mobileFilterTapTimes.set(filterInput,now);
      if(document.activeElement===filterInput)openResourceFilter(filterInput,filterInput.value);
    }
  }
  document.querySelectorAll('[data-search-filter][aria-expanded="true"]').forEach(input=>{
    if(!input.closest(".filter-combobox").contains(event.target))closeResourceFilter(input);
  });
  if(!event.target.closest(".url-prefix-remove"))return;
  const input=event.target.closest(".url-entry")?.querySelector('input[name="url"]');
  if(input)input.dataset.keepPrefixChip="true";
});
document.addEventListener("focusin",event=>{
  const input=event.target;
  if(input.matches?.("[data-search-filter]")){openResourceFilter(input,"");return;}
  if(!(input instanceof HTMLInputElement)||input.name!=="url"||input.form?.id!=="resource-form")return;
  const prefix=input.dataset.autoPrefix;if(!prefix)return;
  if(input.value.slice(0,prefix.length).toLowerCase()===prefix.toLowerCase())input.value=input.value.slice(prefix.length);
  const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");
  if(chip){chip.hidden=false;chip.querySelector("[data-prefix-text]").textContent=prefix;}
});
document.addEventListener("focusout",event=>{
  const input=event.target;
  if(input.matches?.("[data-search-filter]")){if(input.dataset.mobileFilterRefocusing==="true")return;if(!input.closest(".filter-combobox").contains(event.relatedTarget))closeResourceFilter(input);if(isCompactFilterViewport())lockCompactFilterInput(input);return;}
  if(!(input instanceof HTMLInputElement)||input.name!=="url"||input.form?.id!=="resource-form")return;
  const prefix=input.dataset.autoPrefix;if(!prefix)return;
  if(input.dataset.keepPrefixChip==="true"||event.relatedTarget?.closest(".url-prefix-remove")){delete input.dataset.keepPrefixChip;return;}
  const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");
  if(/^https?:\/\//i.test(input.value)){delete input.dataset.autoPrefix;if(chip)chip.hidden=true;return;}
  input.value=`${prefix}${input.value}`;if(chip)chip.hidden=true;
});
document.addEventListener("paste",event=>{
  const input=event.target;
  if(!(input instanceof HTMLInputElement)||input.name!=="url"||input.form?.id!=="resource-form")return;
  const pasted=event.clipboardData?.getData("text");if(!pasted)return;
  event.preventDefault();const text=pasted.trim(), start=input.selectionStart??input.value.length, end=input.selectionEnd??start;
  if(/\s/.test(text)&&!/^https?:\/\//i.test(text)&&!parseResourceUrl(normalizeResourceUrl(text))){
    input.setRangeText(text,start,end,"end");delete input.dataset.autoPrefix;delete input.dataset.keepPrefixChip;
    const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");if(chip)chip.hidden=true;
    input.dispatchEvent(new Event("input",{bubbles:true}));return;
  }
  const normalized=normalizeResourceUrl(text), match=normalized.match(/^https?:\/\//i);
  const prefix=!/^https?:\/\//i.test(text)&&match?match[0]:"", replacement=prefix?normalized.slice(prefix.length):normalized;
  input.setRangeText(replacement,start,end,"end");
  const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");
  if(prefix){input.dataset.autoPrefix=prefix;if(chip){chip.hidden=false;chip.querySelector("[data-prefix-text]").textContent=prefix;}}
  else{delete input.dataset.autoPrefix;if(chip)chip.hidden=true;}
  input.dispatchEvent(new Event("input",{bubbles:true}));
});
document.addEventListener("compositionstart",event=>{
  if(event.target.matches?.("#main-search, [data-search-filter]"))event.target.dataset.searchComposing="true";
});
document.addEventListener("compositionend",event=>{
  if(!event.target.matches?.("#main-search, [data-search-filter]"))return;
  delete event.target.dataset.searchComposing;
  handleResourceSearchInput(event.target);
});
document.addEventListener("input",event=>{
  if(event.isComposing||event.target.dataset.searchComposing==="true")return;
  if(event.target.matches?.("#ai-chat-input"))assistantContextPreview();
  handleResourceSearchInput(event.target);
  if(event.target.name==="url"&&event.target.form?.id==="resource-form"){
    const input=event.target;
    if(input.dataset.autoPrefix&&(/^https?:\/\//i.test(input.value)||!parseResourceUrl(normalizeResourceUrl(input.value)))){delete input.dataset.autoPrefix;const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");if(chip)chip.hidden=true;}
    const hint=input.closest(".field-label")?.querySelector(".field-hint"), source=sourceFor(input.value), hasValue=!!input.value.trim();
    if(hint)hint.innerHTML=source.host?sourceHintHTML(source):hasValue?"未辨識為網址，將以原文保存。":"可輸入網址或一般文字；網址可省略 http:// 或 https://";
    const preview=input.form.querySelector(".source-preview");if(preview)preview.innerHTML=sourcePreviewHTML(source,input.value);
  }
});
window.addEventListener("hashchange",()=>{const route=location.hash.replace(/^#\/?/,"")||"home";state.route=route;if(route.startsWith("folder/"))recordFolderVisit(route.split("/")[1]);state.modal=null;render();});
window.addEventListener("resize",syncCompactFilterInputs);
window.addEventListener("online",()=>{state.online=true;render();});window.addEventListener("offline",()=>{state.online=false;render();});
document.addEventListener("keydown",event=>{if(event.isComposing||event.keyCode===229||event.target.dataset.searchComposing==="true")return;if(state.modal?.type==="saved"&&event.key==="Enter"){event.preventDefault();if(state.busy)return;state.modal=null;render();return;}if(handleResourceFilterKeydown(event))return;const remove=event.target.closest?.(".url-prefix-remove");if(remove&&(event.key==="Enter"||event.key===" ")){event.preventDefault();remove.click();return;}if(event.key==="Escape"&&state.modal){event.preventDefault();if(state.busy)return;if(state.modal.type==="account-setup")finishAccountSetupNotice();else if(state.modal.type==="progress-guide")finishProgressGuide();else{state.modal=null;render();}return;}if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){event.preventDefault();if(state.route!=="resources")setRoute("resources");setTimeout(()=>document.querySelector("#main-search")?.focus(),20);}});
document.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing || event.keyCode === 229 || event.repeat || event.defaultPrevented
      || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
      || state.route !== "home" || state.modal) return;

  const form = document.querySelector("#home-capture-form");
  const note = event.target instanceof Element ? event.target.closest("#home-description") : null;
  if (!form || state.busy || form.dataset.pending === "true") return;

  if (note instanceof HTMLTextAreaElement) {
    const now = performance.now();
    const previous = homeNoteEnterState.get(note);
    if (previous && now - previous.at <= HOME_NOTE_DOUBLE_ENTER_MS
        && note.value === previous.expectedValue
        && note.selectionStart === previous.start + 1
        && note.selectionEnd === previous.start + 1) {
      event.preventDefault();
      homeNoteEnterState.delete(note);
      note.value = previous.value;
      note.setSelectionRange(previous.start, previous.start);
      form.requestSubmit();
      return;
    }

    const value = note.value;
    const start = note.selectionStart;
    const end = note.selectionEnd;
    const record = { at: now, value, start, expectedValue: `${value.slice(0, start)}\n${value.slice(end)}` };
    homeNoteEnterState.set(note, record);
    setTimeout(() => {
      if (homeNoteEnterState.get(note) === record) homeNoteEnterState.delete(note);
    }, HOME_NOTE_DOUBLE_ENTER_MS);
    return;
  }

  if (event.target instanceof Element
      && event.target.closest("input, textarea, select, button, a, [role='button'], [contenteditable='true']")) return;
  if (!String(form.elements.namedItem("capture")?.value || "").trim()) return;
  event.preventDefault();
  form.requestSubmit();
});
async function init(){state.route=location.hash.replace(/^#\/?/,"")||"home";try{if(isFirebaseConfigured()){const account=await getCurrentGoogleUser();if(!account){await data.signOut();state.snapshot=null;renderLogin();return;}const accountData=authUserData(account);await data.signIn(accountData);state.snapshot=await data.getSnapshot();queueAccountSetupNotice();maybePromptCloudImport(accountData.uid);}else state.snapshot=await data.getSnapshot();startDailyMotto();state.assistantIncludeLibrary=!!state.snapshot.preferences?.assistantIncludeLibrary;if(state.route.startsWith("folder/"))recordFolderVisit(state.route.split("/")[1]);if(!state.modal)showPendingAccountSetupNotice();render();if(state.route==="home")setTimeout(()=>document.querySelector("#home-capture")?.focus(),0);}catch(e){state.loadError=authErrorMessage(e);render();}}
init();
