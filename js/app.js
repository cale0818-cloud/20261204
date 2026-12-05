import { mockDataService as data, localDate } from "./data-service.js";
import { mockAiService } from "./ai-service.js";
import { parseResourceUrl, normalizeResourceUrl } from "./url-utils.js";

const app = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");
const state = { snapshot: null, route: "home", routeHistory: [], query: "", filters: { folder: "", tags: [], source: "", status: "", createdFrom: "", createdTo: "", dueFrom: "", dueTo: "", overdue: false }, modal: null, busy: false, online: navigator.onLine, searchOpen: false };
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const icon = (name, size = 20) => {
  const paths = { home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', tag: '<path d="M20 13 13 20 3 10V4h6z"/><circle cx="7.5" cy="7.5" r=".5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8z"/>', close: '<path d="m18 6-12 12M6 6l12 12"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 18l-6-6 6-6"/>', external: '<path d="M14 3h7v7M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>', edit: '<path d="m16 4 4 4L9 19H5v-4z"/><path d="m14 6 4 4"/>', check: '<path d="m5 12 4 4L19 6"/>', chevron: '<path d="m9 18 6-6-6-6"/>', spark: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1z"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>' };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.more}</svg>`;
};
const fmtDate = value => value ? new Intl.DateTimeFormat("zh-TW", { year: "numeric", month: "short", day: "numeric" }).format(new Date(`${value.slice(0, 10)}T12:00:00`)) : "未設定期限";
const fmtStamp = value => value ? new Intl.DateTimeFormat("zh-TW", { month: "short", day: "numeric" }).format(new Date(value)) : "";
const statusClass = status => ({ "待閱讀": "status-unread", "進行中": "status-progress", "已完成": "status-done", "暫不處理": "status-paused" })[status] || "";
const folderById = id => state.snapshot?.folders.find(f => f.id === id);
const tagById = id => state.snapshot?.tags.find(t => t.id === id);
const isPastDue = item => !!item.dueDate && item.dueDate < localDate();
const isOverdue = item => isPastDue(item) && !["已完成", "暫不處理"].includes(item.status);
const rootFolders = () => state.snapshot.folders.filter(f => !f.parentId).sort((a,b) => a.sortOrder - b.sortOrder);
const childrenOf = id => state.snapshot.folders.filter(f => f.parentId === id).sort((a,b) => a.sortOrder - b.sortOrder);
function descendantIds(id) { const out = new Set([id]); let changed = true; while (changed) { changed = false; for (const f of state.snapshot.folders) if (out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); changed = true; } } return out; }
function pathForFolder(id) { const path = []; let item = folderById(id); while (item) { path.unshift(item.name); item = folderById(item.parentId); } return path.join(" / "); }
function sourceFor(value) { const parsed = parseResourceUrl(normalizeResourceUrl(value)); return parsed ? { host: parsed.host, site: parsed.site } : { host: "", site: "" }; }
function resourceNotes(item) {
  const title = String(item?.title || "").trim(), description = String(item?.description || "").trim();
  if (!title || description === title || description.startsWith(`${title}\n`)) return description || title;
  return [title, description].filter(Boolean).join("\n");
}

async function refresh() {
  try { state.snapshot = await data.getSnapshot(); state.online = navigator.onLine; render(); }
  catch (error) { state.loadError = error.message; render(); }
}
function toast(message, type = "success") {
  const el = document.createElement("div"); el.className = `toast toast-${type}`; el.innerHTML = `${icon(type === "success" ? "check" : "close", 18)}<span>${esc(message)}</span>`; toastRegion.append(el); setTimeout(() => el.remove(), 3600);
}
function setRoute(route, recordHistory = true) { if (recordHistory && route !== state.route) { state.routeHistory.push(state.route); if (state.routeHistory.length > 30) state.routeHistory.shift(); } state.route = route; state.modal = null; state.query = ""; state.filters = { folder: "", tags: [], source: "", status: "", createdFrom: "", createdTo: "", dueFrom: "", dueTo: "", overdue: false }; location.hash = `/${route}`; render(); if(route==="home")setTimeout(()=>document.querySelector("#home-capture")?.focus(),0); }
const user = () => state.snapshot?.user;

function render() {
  if (state.loadError && !state.snapshot) { app.innerHTML = `<main class="center-state"><section class="error-panel"><div class="brand-mark">${icon("book", 25)}</div><h1>暫時無法載入資料</h1><p>${esc(state.loadError)}</p><button class="button button-primary" data-action="retry">重新載入</button></section></main>`; return; }
  if (!state.snapshot?.user) { renderLogin(); return; }
  app.innerHTML = `${state.online ? "" : `<div class="offline-banner">${icon("clock", 16)} 離線中：操作不會保存，請在重新連線後重試。</div>`}<div class="app-shell"><main class="main-area"><header class="topbar"><button class="topbar-brand" data-route="home" aria-label="回到首頁"><span class="brand-mark">${icon("book", 21)}</span><span>拾鏈 <small>LINKKEEPER</small></span></button><div class="top-actions"><button class="avatar" data-action="go-settings" title="帳號設定">${esc(user().displayName?.slice(0, 1) || "示")}</button></div></header><nav class="workspace-nav" aria-label="工作區選單">${workspaceNav()}</nav><section class="page-content">${pageContent()}</section></main></div>${state.modal ? modalHTML() : ""}`;
}
function renderLogin() {
  app.innerHTML = `<main class="login-layout"><div class="login-art"><div class="login-art-orb orb-one"></div><div class="login-art-orb orb-two"></div><div class="login-art-content"><span class="brand-lockup"><span class="brand-mark">${icon("book", 25)}</span><span>拾鏈 <small>LINKKEEPER</small></span></span><div class="login-illustration"><div class="illus-card illus-main"><span class="illus-label">稍後閱讀</span><strong>好內容，值得被找回</strong><div class="illus-lines"><i></i><i></i><i></i></div><div class="illus-tags"><b>設計靈感</b><b>待整理</b></div></div><div class="illus-card illus-small">${icon("folder", 19)}<span>靈感資料夾</span></div><div class="illus-dot">${icon("spark", 19)}</div></div><p class="login-art-copy">把散落各處的網址，整理成下一步行動。</p></div></div><section class="login-panel"><div class="login-panel-inner"><span class="eyebrow">你的個人收藏工作台</span><h1>把值得保存的，<br><em>好好收起來。</em></h1><p class="login-subtitle">集中收藏、清楚分類，讓每一份靈感和待辦都能在需要時再次找到。</p><button class="google-button" data-action="login" ${state.busy ? "disabled" : ""}><span class="google-g">G</span>${state.busy ? "正在登入…" : "使用 Google 登入"}${icon("arrow", 17)}</button><div class="demo-notice"><span class="demo-dot"></span><span><strong>前端示範模式</strong><br>此按鈕使用模擬登入；資料保存在這部裝置的瀏覽器。</span></div><div class="login-points"><span>${icon("check", 16)} 私人整理空間</span><span>${icon("check", 16)} 手機與桌面都好用</span></div><p class="login-footer">登入即表示你了解此階段尚未連接 Firebase。<br>請勿輸入真實帳號密碼或敏感資料。</p></div></section></main>${state.modal ? modalHTML() : ""}`;
}
function workspaceNav() {
  const nav = [
    { id: "home", label: "首頁", ico: "home", key: "F1" },
    { id: "resources", label: "所有收藏", ico: "book", key: "F2" },
    { id: "overdue", label: "逾期清單", ico: "clock", key: "F3" },
    { id: "folders", label: "資料夾", ico: "folder", key: "F4" },
    { id: "tags", label: "標籤", ico: "tag", key: "F5" },
    { id: "settings", label: "設定", ico: "settings", key: "F6" }
  ];
  return nav.map(item => {
    const active = state.route === item.id || (state.route.startsWith("folder/") && item.id === "folders");
    return `<button class="workspace-tab ${active ? "active" : ""}" data-route="${item.id}" ${active ? 'aria-current="page"' : ""}><kbd>${item.key}</kbd>${icon(item.ico, 17)}<span>${item.label}</span></button>`;
  }).join("");
}
function breadcrumb() {
  if (state.route.startsWith("folder/")) { const folder = folderById(state.route.split("/")[1]); return `資料夾 <span>/</span> ${esc(folder?.name || "資料夾 خ")}`; }
  return ({ home: "工作區", resources: "所有收藏", overdue: "逾期清單", folders: "資料夾管理", tags: "標籤管理", settings: "設定" })[state.route] || "工作區";
}
function pageContent() {
  if (state.route === "home") return dashboard();
  if (state.route === "resources") return resourcePage();
  if (state.route === "overdue") return overduePage();
  if (state.route === "folders") return foldersPage();
  if (state.route.startsWith("folder/")) return folderPage(state.route.split("/")[1]);
  if (state.route === "tags") return tagsPage();
  if (state.route === "settings") return settingsPage();
  return dashboard();
}
function pageHeader(eyebrow, title, description, action = "") { const backButton = state.route.startsWith("folder/") ? `<button class="page-back" data-action="back-route" aria-label="返回上一頁" title="返回上一頁">${icon("back", 18)}</button>` : ""; return `<div class="page-heading"><div class="page-heading-main">${backButton}<div class="page-heading-copy"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div></div>${action}</div>`; }
function dashboard() {
  const name = esc(user().displayName?.split(" ")[0] || "朋友");
  return `<div class="home-welcome"><span class="eyebrow">星期好，${name}</span><h1>今天，想整理什麼？</h1><p>貼上網址後按 Enter，就會直接存進收藏；也可以補上描述再進入分類。</p><form id="home-capture-form" class="home-capture-form"><input id="home-capture" name="capture" type="text" autocomplete="off" placeholder="貼上網址，或輸入一段文字…" aria-label="輸入網址或文字新增收藏" autofocus><kbd>Enter</kbd><textarea id="home-description" name="description" rows="3" maxlength="2000" placeholder="描述與筆記（選填）" aria-label="描述與筆記，選填"></textarea><button type="button" class="button button-quiet home-classify-button" data-action="home-classify">進入分類 ${icon("arrow", 16)}</button></form></div>`;
}
function resourceCount(folderId) { const ids = descendantIds(folderId); return state.snapshot.resources.filter(r => ids.has(r.folderId)).length; }
function emptyState(title, desc, cta, action) { return `<div class="empty-state"><div class="empty-art">${icon("book", 30)}</div><h3>${title}</h3><p>${desc}</p>${cta ? `<button class="button button-primary button-small" data-action="${action}">${icon("plus", 16)}${cta}</button>` : ""}</div>`; }
function overdueItems() { return [...state.snapshot.resources, ...state.snapshot.folders.filter(f => !f.isSystem)].filter(isOverdue).sort((a,b) => a.dueDate.localeCompare(b.dueDate) || b.createdAt.localeCompare(a.createdAt)); }
function overdueRow(item) {
  const isFolder = "parentId" in item;
  const label = isFolder ? item.name : resourceNotes(item) || sourceFor(item.url).host || item.url;
  return `<button class="overdue-row" ${isFolder ? `data-folder="${item.id}"` : `data-action="detail" data-id="${item.id}"`}><span class="overdue-mark">${icon(isFolder ? "folder" : "clock", 17)}</span><span class="overdue-info"><strong>${esc(label)}</strong><small><span class="item-kind">${isFolder ? "資料夾" : "收藏"}</span> ${isFolder ? "" : `· ${esc(item.sourceSite)} · `}${esc(isFolder ? pathForFolder(item.id) : (folderById(item.folderId)?.name || "收件匣"))}</small></span><span class="due-pill overdue-date">期限： ${fmtDate(item.dueDate)}</span>${icon("chevron", 17)}</button>`;
}
function resourceRow(item) {
  const folder = folderById(item.folderId), tags = item.tagIds.map(tagById).filter(Boolean);
  const parsedUrl = parseResourceUrl(item.normalizedUrl) || parseResourceUrl(normalizeResourceUrl(item.url));
  const host = parsedUrl?.host || "";
  const displayUrl = parsedUrl ? item.url.replace(/^https?:\/\//i, "").replace(/^www\./i, "") : item.url;
  const notes = resourceNotes(item);
  const overdue = isPastDue(item);
  const dueText = item.dueDate && !overdue ? `期限 · ${fmtDate(item.dueDate)}` : "";
  return `<article class="resource-row ${statusClass(item.status)}"><button class="resource-main" data-action="detail" data-id="${item.id}"><span class="sr-only">進度：${esc(item.status)}</span><span class="resource-copy"><small class="resource-url"><span class="resource-url-note"><span class="resource-url-text">${esc(displayUrl)}</span><span class="resource-folder">${esc(folder?.name || "收件匣")}</span></span></small><span class="resource-heading">${host ? `<span class="resource-domain">${esc(host)}</span>` : ""}${overdue ? `<span class="meta-date overdue-date">期限： ${fmtDate(item.dueDate)}</span>` : dueText ? `<span class="meta-date">${esc(dueText)}</span>` : ""}</span>${notes ? `<span class="resource-description">${esc(notes)}</span>` : ""}${tags.length ? `<span class="resource-tags">${tags.map(t => `<span class="tag-chip">#${esc(t.name)}</span>`).join("")}</span>` : ""}</span></button></article>`;
}
function hasResourceFilters() {
  return !!state.query.trim() || Object.values(state.filters).some(value => Array.isArray(value) ? value.length > 0 : !!value);
}
function resourceFilterOptions(key) {
  if (key === "folder") return [{ value: "", label: "所有資料夾" }, ...state.snapshot.folders.map(folder => ({ value: folder.id, label: pathForFolder(folder.id) }))];
  if (key === "source") return [{ value: "", label: "所有來源" }, ...[...new Set(state.snapshot.resources.map(resource => resource.sourceSite).filter(Boolean))].sort().map(source => ({ value: source, label: source }))];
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
function selectedResourceTagsHTML() {
  return state.filters.tags.map(tagById).filter(Boolean).map(tag => `<button type="button" class="active-filter-tag" data-action="remove-tag-filter" data-tag="${esc(tag.id)}" aria-label="移除標籤篩選 ${esc(tag.name)}">#${esc(tag.name)} ${icon("close", 13)}</button>`).join("");
}
function resourcePage() {
  const filters = state.filters;
  return `${pageHeader("你的資料庫", "所有收藏", "搜尋網址、敘述或標籤，快速找回需要的內容。", "")}
    <div class="search-panel">
      <label class="search-input">${icon("search", 20)}<input id="main-search" type="search" placeholder="搜尋網址、敘述、資料夾…" value="${esc(state.query)}"><kbd>⌘ K</kbd></label>
      <div class="filter-grid">
        ${searchableResourceFilter("folder", "資料夾", "搜尋或選擇資料夾")}
        ${searchableResourceFilter("source", "來源網站", "搜尋或選擇網站")}
        <label><span>進度</span><select data-filter="status"><option value="">所有進度</option>${["待閱讀", "進行中", "已完成", "暫不處理"].map(status => `<option ${filters.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label>
        ${searchableResourceFilter("tags", "使用者標籤", "搜尋標籤（可多選）")}
      </div>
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
    <div id="resource-results" aria-live="polite">${resourceResults()}</div>`;
}
function updateResourceResults() {
  const results = document.querySelector("#resource-results");
  if (!results) return;
  results.innerHTML = resourceResults();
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
function resourceResults() {
  const q = state.query.trim().toLocaleLowerCase(); const f = state.filters;
  let resources = [...state.snapshot.resources].filter(r => {
    const folder = folderById(r.folderId); const tags = r.tagIds.map(tagById).filter(Boolean);
    const inFolder = !f.folder || descendantIds(f.folder).has(r.folderId);
    const text = [r.url, resourceNotes(r), folder?.name, pathForFolder(r.folderId), r.sourceSite, ...tags.map(t => t.name)].join(" ").toLocaleLowerCase();
    return (!q || text.includes(q)) && inFolder && (!f.tags.length || f.tags.some(id => r.tagIds.includes(id))) && (!f.source || r.sourceSite === f.source) && (!f.status || r.status === f.status) && (!f.createdFrom || r.createdAt.slice(0,10) >= f.createdFrom) && (!f.createdTo || r.createdAt.slice(0,10) <= f.createdTo) && (!f.dueFrom || (r.dueDate && r.dueDate >= f.dueFrom)) && (!f.dueTo || (r.dueDate && r.dueDate <= f.dueTo)) && (!f.overdue || isOverdue(r));
  });
  resources.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const folders = state.snapshot.folders.filter(folder => !folder.isSystem && (!q || folder.name.toLocaleLowerCase().includes(q)) && (!f.folder || descendantIds(f.folder).has(folder.id)) && (!f.tags.length && !f.source) && (!f.status || folder.status === f.status) && (!f.overdue || isOverdue(folder)) && (!f.dueFrom || (folder.dueDate && folder.dueDate >= f.dueFrom)) && (!f.dueTo || (folder.dueDate && folder.dueDate <= f.dueTo)) && (!f.createdFrom || folder.createdAt.slice(0,10) >= f.createdFrom) && (!f.createdTo || folder.createdAt.slice(0,10) <= f.createdTo));
  const active = q || Object.values(f).some(v => Array.isArray(v) ? v.length : !!v);
  const visibleResources = active ? resources : resources.filter(r => r.folderId === "inbox" || r.tagIds.length === 0);
  return `<div class="results-toolbar"><span>找到 <strong>${visibleResources.length + folders.length}</strong> 個項目</span><div class="status-legend" aria-label="進度顏色說明"><span class="status-legend-item status-unread"><i></i>待閱讀</span><span class="status-legend-item status-progress"><i></i>進行中</span><span class="status-legend-item status-done"><i></i>已完成</span><span class="status-legend-item status-paused"><i></i>暫不處理</span></div><span>${active ? "符合目前搜尋條件" : "依最近加入排序"}</span></div>${folders.length ? `<div class="folder-results"><div class="list-section-label">資料夾 <span>${folders.length}</span></div>${folders.map(folderCard).join("")}</div>` : ""}${visibleResources.length ? `<div class="list-section-label">尚未歸檔或加標籤 <span>${visibleResources.length}</span></div><div class="resource-list">${visibleResources.map(resourceRow).join("")}</div>` : (!folders.length ? active ? emptyState("沒有符合的結果", "試試調整關鍵字或篩選條件。", "清除篩選", "clear-filters") : emptyState("還沒有收藏", "回首頁 F1 新增收藏，就能開始整理。", "", "") : "")}`;
}
function folderCard(folder) { const childCount = childrenOf(folder.id).length; return `<button class="folder-card" data-folder="${folder.id}"><span class="folder-tile">${icon("folder", 20)}</span><span class="folder-card-copy"><strong>${esc(folder.name)}</strong><small>${esc(folder.parentId ? pathForFolder(folder.parentId) : "頂層資料夾")} · ${childCount} 個子資料夾 · ${resourceCount(folder.id)} 個網址</small></span><span class="status-pill ${statusClass(folder.status)}"><i></i>${esc(folder.status)}</span>${folder.dueDate ? `<span class="meta-date ${isPastDue(folder)?"overdue-date":""}">${isPastDue(folder)?`期限： ${fmtDate(folder.dueDate)}`:fmtDate(folder.dueDate)}</span>` : ""}${icon("chevron", 17)}</button>`; }
function overduePage() { const items = overdueItems(); const resourceCount = state.snapshot.resources.filter(isOverdue).length; const folderCount = state.snapshot.folders.filter(f => !f.isSystem && isOverdue(f)).length; const title = `逾期清單 <span style="display:inline-block;vertical-align:middle;margin-left:8px;padding:5px 10px;border-radius:20px;background:#eaf3ed;color:#39785d;font-size:13px;letter-spacing:0;font-weight:600">網址 ${resourceCount} · 資料夾 ${folderCount}</span>`; return `${pageHeader("需要你的注意", title, "只列出期限已過且仍待處理的收藏與資料夾。", `<button class="button button-quiet" data-route="resources">${icon("search", 17)}搜尋收藏</button>`)}${items.length ? `<div class="overdue-full-list">${items.map(overdueRow).join("")}</div>` : emptyState("逾期清單是空的", "目前沒有需要優先處理的項目。", "回到首頁", "home")}`; }
function folderTree(folder, depth = 0) { return `<div class="tree-item" style="--depth:${depth}"><button class="tree-folder" data-folder="${folder.id}"><span class="tree-indent"></span>${icon("folder", 17)}<span>${esc(folder.name)}</span><small>${childrenOf(folder.id).length} 個子資料夾 · ${resourceCount(folder.id)} 個網址</small></button><div class="tree-actions">${!folder.isSystem ? `<button class="tiny-icon" data-action="edit-folder" data-id="${folder.id}" aria-label="編輯">${icon("edit", 15)}</button><button class="tiny-icon" data-action="folder-up" data-id="${folder.id}" aria-label="向上">↑</button><button class="tiny-icon" data-action="folder-down" data-id="${folder.id}" aria-label="向下">↓</button><button class="tiny-icon danger-text" data-action="delete-folder" data-id="${folder.id}" aria-label="刪除">${icon("trash", 15)}</button>` : `<span class="system-badge">系統</span>`}</div></div>${childrenOf(folder.id).map(c => folderTree(c, depth + 1)).join("")}`; }
function foldersPage() { return `${pageHeader("整理你的收藏", "資料夾管理", "建立自己的分類層級；資料夾進度與期限獨立管理。", `<button class="button button-primary" data-action="new-folder">${icon("plus", 18)}新增資料夾</button>`)}<div class="folder-explainer">${icon("folder", 18)}<span>資料夾可以建立多層階層，狀態和期限不會連動到裡面的項目。</span></div><div class="folder-tree-panel"><div class="tree-header"><strong>資料夾階層</strong><span>${state.snapshot.folders.length} 個資料夾</span></div>${rootFolders().map(f => folderTree(f)).join("")}</div>`; }
function folderPage(id) {
  const folder = folderById(id); if (!folder) return `${pageHeader("資料夾", "找不到資料夾", "這個資料夾可能已被刪除。", `<button class="button button-primary" data-route="folders">返回資料夾</button>` )}`;
  const ids = descendantIds(id); const resources = state.snapshot.resources.filter(r => ids.has(r.folderId)).sort((a,b) => b.createdAt.localeCompare(a.createdAt)); const subfolders = childrenOf(id);
  const status = `<span class="status-pill ${statusClass(folder.status)}" style="display:inline-flex;vertical-align:middle;margin-left:10px;font-size:12px"><i></i>${esc(folder.status)}</span>`;
  const due = folder.dueDate ? ` · 期限 ${fmtDate(folder.dueDate)}` : " · 未設定期限";
  return `${pageHeader(esc(pathForFolder(id)), `${esc(folder.name)} ${status}`, `${resourceCount(id)} 個網址 · ${subfolders.length} 個子資料夾${due}`, `<button class="button button-quiet" data-action="edit-folder" data-id="${id}">${icon("edit", 17)}編輯資料夾</button>`)}${subfolders.length ? `<div class="folder-subfolders"><div class="list-section-label">子資料夾 <span>${subfolders.length}</span></div>${subfolders.map(folderCard).join("")}</div>` : ""}<div class="section-heading folder-items-heading"><div><span class="eyebrow">資料庫內容</span><h2>收藏 <span class="inline-count">${resources.length}</span></h2></div><button class="text-button" data-action="new-folder" data-parent="${id}">${icon("plus", 16)}新增子資料夾</button></div>${resources.length ? `<div class="resource-list">${resources.map(resourceRow).join("")}</div>` : emptyState("這裡還沒有收藏", "可回首頁 F1 新增收藏，或把收藏移到這個資料夾。", "", "")}`;
}
function tagsPage() { return `${pageHeader("好找的分類", "標籤管理", "用標籤補充分類，刪除標籤不會刪除收藏。", `<button class="button button-primary" data-action="new-tag">${icon("plus", 18)}新增標籤</button>`)}${state.snapshot.tags.length ? `<div class="tag-manager">${state.snapshot.tags.map(t => `<div class="tag-manager-row"><strong>#${esc(t.name)}</strong><span class="tag-usage">${state.snapshot.resources.filter(r => r.tagIds.includes(t.id)).length} 筆收藏</span><button class="tiny-icon" data-action="edit-tag" data-id="${t.id}" aria-label="重新命名">${icon("edit", 16)}</button><button class="tiny-icon danger-text" data-action="delete-tag" data-id="${t.id}" aria-label="刪除">${icon("trash", 16)}</button></div>`).join("")}</div>` : emptyState("還沒有標籤", "新增標籤，讓收藏多一種整理方式。", "新增標籤", "new-tag")}`; }
function settingsPage() { const p = state.snapshot.preferences; return `${pageHeader("個人化你的體驗", "設定", "管理收藏流程、AI 建議與帳號資料。", "")}<div class="settings-layout"><div class="settings-main"><section class="settings-card"><div class="settings-card-heading"><span class="settings-icon">${icon("plus", 19)}</span><div><h2>新增收藏</h2><p>選擇儲存後的整理方式</p></div></div><label class="setting-row"><span><strong>新增後自動開啟分類表單</strong><small>儲存網址後，可立即補上資料夾、標籤、進度和期限。</small></span><input class="switch" type="checkbox" data-setting="captureDetailsPromptEnabled" ${p.captureDetailsPromptEnabled ? "checked" : ""}></label></section><section class="settings-card"><div class="settings-card-heading"><span class="settings-icon settings-ai-icon">${icon("spark", 19)}</span><div><h2>Gemini AI 建議</h2><p>以你輸入的文字產生摘要與標籤建議</p></div><span class="settings-status">${p.aiEnabled ? "已啟用" : "預設關閉"}</span></div><div class="ai-information"><strong>啟用前請先了解資料使用方式</strong><p>啟用後，新增收藏時會傳送你提供的網址或文字內容、敘述與筆記至 Firebase AI Logic 的 Gemini Developer API，產生摘要及標籤建議。系統不會讀取網頁本文。Gemini 免費層的提示和回覆可能被 Google 用於改善產品；請勿傳送密碼、私人訊息或敏感內容。AI 建議可能不正確，可選擇採用、修改或忽略。</p><p>正式版會使用 Firebase App Check 保護 AI 請求；用量或免費額度用盡時，AI 建議會暫停，不影響其他收藏功能。</p></div><label class="setting-row"><span><strong>允許 AI 產生建議</strong><small>${p.aiEnabled ? "新增收藏後，會依照上述範圍請求 AI 建議。" : "AI 預設關閉，不會傳送資料。"}</small></span><input class="switch" type="checkbox" data-setting="aiEnabled" ${p.aiEnabled ? "checked" : ""}></label>${p.aiDataConsentAcceptedAt ? `<div class="consent-record">${icon("check", 15)}已於 ${fmtStamp(p.aiDataConsentAcceptedAt)} 同意 AI 資料使用說明</div>` : ""}</section><section class="settings-card account-card"><div class="settings-card-heading"><span class="settings-icon">${icon("settings", 19)}</span><div><h2>帳號與資料</h2><p>目前資料只保存在這部裝置</p></div></div><div class="account-summary"><div class="avatar avatar-large">${esc(user().displayName?.slice(0, 1) || "示")}</div><div><strong>${esc(user().displayName || "示範使用者")}</strong><small>${esc(user().email || "demo@example.com")}</small></div><span class="demo-chip">模擬帳號</span></div><div class="account-actions"><button class="button button-quiet" data-action="logout">登出</button><button class="button button-danger-outline" data-action="delete-account">刪除帳號資料</button></div></section></div><aside class="settings-side"><div class="demo-warning"><span class="warning-icon">!</span><div><strong>前端示範模式</strong><p>目前使用本機模擬資料與模擬 AI，尚未連接 Google 登入、Firebase 或 Gemini API。資料只存在目前瀏覽器的本機儲存空間。</p></div></div><div class="settings-help"><strong>未來正式串接</strong><p>Firebase Authentication、Firestore、Security Rules、Firebase AI Logic 與 App Check 需在後續整合階段設定。</p></div></aside></div>`; }
function modalHTML() {
  const m=state.modal; const foot=x=>`<div class="modal-footer">${x}</div>`; let body="";
  if(m.type==="resource") body=resourceForm(m);
  if(m.type==="folder") body=folderForm(m);
  if(m.type==="tag") body=tagForm(m);
  if(m.type==="details") body=detailModal(m);
  if(m.type==="delete-resource") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><h2>刪除這筆收藏？</h2><p class="modal-copy">「${esc(state.snapshot.resources.find(r=>r.id===m.id)?.url||"未命名收藏")}」將會永久刪除，資料夾和標籤會保留。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-resource" data-id="${m.id}">刪除收藏</button>`)}`;
  if(m.type==="delete-folder") body=folderDeleteForm(m,foot);
  if(m.type==="delete-tag") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><h2>刪除這個標籤？</h2><p class="modal-copy">「${esc(tagById(m.id)?.name)}」會從所有收藏移除，收藏本身會保留。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-tag" data-id="${m.id}">刪除標籤</button>`)}`;
  if(m.type==="consent") body=`<div class="modal-icon modal-icon-ai">${icon("spark",22)}</div><span class="eyebrow">啟用前請閱讀</span><h2>AI 建議的資料使用說明</h2><div class="consent-scroll"><p>啟用後，新增收藏時會將你輸入的<strong>網址或文字內容、敘述與筆記</strong>傳送至 Firebase AI Logic 的 Gemini Developer API，產生摘要與標籤建議。系統不會擷取網頁本文。</p><p>Gemini 免費層的提示和回覆可能被 Google 用於改善產品。AI 建議可能有誤；不要傳送密碼、私人訊息或敏感資料。用量或免費額度用盡時，AI 建議會暫停，不影響收藏功能。</p><p class="consent-demo-note">目前這是前端示範：同意只會啟用模擬 AI，不會傳送資料至 Google。</p></div>${foot(`<button class="button button-quiet" data-action="close-modal">先不要</button><button class="button button-primary" data-action="accept-ai-consent">我已了解並同意</button>`)}`;
  if(m.type==="saved") body=`<div class="modal-icon modal-icon-success">${icon("check",22)}</div><h2>收藏已儲存</h2><p class="modal-copy">已保存在本機示範資料中。</p>${foot(`<button class="button button-quiet" data-action="close-modal">完成</button><button class="button button-primary" data-action="open-saved" data-id="${m.id}">開啟收藏 ${icon("arrow",16)}</button>`)}`;
  if(m.type==="delete-account") body=`<div class="modal-icon modal-icon-danger">${icon("trash",21)}</div><span class="eyebrow">刪除示範帳號資料</span><h2>確定刪除所有資料？</h2><p class="modal-copy">這會刪除目前瀏覽器中的收藏、資料夾、標籤及設定，並登出示範帳號。此操作無法復原。</p><form id="delete-account-form"><label class="field-label">請輸入「刪除」確認<input name="confirmText" required autocomplete="off" placeholder="刪除"></label>${foot(`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" type="submit">刪除帳號資料</button>`)}</form>`;
  return `<div class="modal-backdrop" data-action="backdrop"><section class="modal-card ${m.type==="resource"?"modal-wide":""}" role="dialog" aria-modal="true"><button class="modal-close" data-action="close-modal" aria-label="關閉">${icon("close",19)}</button>${body}</section></div>`;
}
function resourceForm(m) {
  const item=m.id?state.snapshot.resources.find(r=>r.id===m.id):null, edit=!!item, classify=m.mode==="classify", classifyNew=m.mode==="classify-new", full=edit||classify||classifyNew;
  const c=item?{...item,description:resourceNotes(item)}:{url:m.url||"",description:m.description||"",folderId:m.folderId||"inbox",tagIds:[],status:classifyNew?"待閱讀":"暫不處理",dueDate:null}; const src=sourceFor(c.url);
  return `<form id="resource-form" data-id="${item?.id||""}" data-target-folder="${m.folderId||"inbox"}" data-mode="${m.mode||(edit?"edit":"quick")}" novalidate>
    <span class="eyebrow">${classify?"再整理一下":classifyNew?"新增並分類":edit?"更新收藏資料":"快速收好"}</span>
    <h2>${classify?"補上分類與進度":classifyNew?"進入分類":edit?"編輯收藏":"新增收藏"}</h2>
    <p class="modal-copy">${classify?"也可以略過，之後再到收藏詳情編輯。":classifyNew?"設定資料夾、標籤、進度和期限，再儲存收藏。":"先保存網址，想記下的內容都寫在敘述裡。"}</p>
    <label class="field-label">網址 <span class="required-mark">必填</span><div class="url-entry"><span class="url-auto-prefix" hidden><span data-prefix-text></span><span class="url-prefix-remove" data-action="remove-url-prefix" role="button" tabindex="0" aria-label="移除系統補上的網址前綴" title="移除系統補上的前綴">${icon("close",13)}</span></span><input name="url" type="text" required maxlength="2048" inputmode="text" placeholder="網址或文字內容，例如 example.com/article" value="${esc(c.url)}"></div>
    <small class="field-hint">${c.url?(src.host?`來源網站：<span class="source-chip">${esc(src.site)}</span> ${esc(src.host)}`:"未辨識為網址，將以原文保存。") :"可輸入網址或一般文字；網址可省略 http:// 或 https://"}</small><span class="field-error" data-error="url"></span></label>
    <label class="field-label">描述與筆記 <span class="optional-mark">選填</span><textarea name="description" rows="4" maxlength="2000" placeholder="可寫用途、重點、提醒或想記下的內容…">${esc(c.description)}</textarea></label>
    ${full?`<div class="form-two-col"><label class="field-label">資料夾<select name="folderId">${state.snapshot.folders.map(f=>`<option value="${f.id}" ${c.folderId===f.id?"selected":""}>${esc(pathForFolder(f.id))}</option>`).join("")}</select></label><label class="field-label">進度<select name="status">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option ${c.status===s?"selected":""}>${s}</option>`).join("")}</select></label><label class="field-label">期限 <span class="optional-mark">選填</span><input name="dueDate" type="date" value="${esc(c.dueDate||"")}"></label></div><fieldset class="tag-fieldset"><legend>使用者標籤 <span class="optional-mark">可複選</span></legend><div class="tag-select-list">${state.snapshot.tags.map(t=>`<label class="tag-option"><input type="checkbox" name="tagIds" value="${t.id}" ${c.tagIds.includes(t.id)?"checked":""}>#${esc(t.name)}</label>`).join("")||`<small class="field-hint">還沒有標籤，可至標籤管理新增。</small>`}</div></fieldset>`:""}
    <div class="source-preview">${icon(src.site?"external":"book",15)}<span>${src.site?"來源網站":c.url?"文字內容":"來源網站"}</span>${src.site?`<strong>${esc(src.site)}</strong>`:`<small>${c.url?"將以文字保存":"輸入網址或文字"}</small>`}</div>
    <div class="modal-footer">${classify?`<button type="button" class="button button-quiet" data-action="skip-classification" data-id="${item.id}">略過分類</button><button type="submit" class="button button-primary">儲存分類 ${icon("arrow",16)}</button>`:classifyNew?`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button type="submit" class="button button-primary">儲存收藏 ${icon("check",16)}</button>`:edit?`<span class="footer-spacer"></span><button type="button" class="button button-quiet" data-action="close-modal">取消</button><button type="submit" class="button button-primary">儲存變更</button>`:`<button type="submit" class="button button-quiet" data-save-action="stash">暫存進收藏</button><button type="submit" class="button button-primary" data-save-action="classify">進行分類 ${icon("arrow",16)}</button>`}</div>
  </form>`;
}

function folderForm(m) {
  const f=m.id?folderById(m.id):null, edit=!!f, excluded=edit?descendantIds(f.id):new Set();
  return `<form id="folder-form" data-id="${f?.id||""}"><span class="eyebrow">資料夾設定</span><h2>${edit?(f.isSystem?"收件匣設定":"編輯資料夾"):"建立資料夾"}</h2><p class="modal-copy">資料夾的進度和期限各自獨立，不會連動裡面的項目。</p><label class="field-label">名稱 ${f?.isSystem?"<span class=\"optional-mark\">系統資料夾不可修改</span>":""}<input name="name" required maxlength="80" value="${esc(f?.name||"")}" placeholder="例如：閱讀清單" ${f?.isSystem?"disabled":""}><span class="field-error" data-error="name"></span></label><label class="field-label">上層資料夾<select name="parentId" ${f?.isSystem?"disabled":""}><option value="" ${!f?.parentId&&!m.parentId?"selected":""}>頂層資料夾</option>${state.snapshot.folders.filter(x=>(x.id==="inbox"||!x.isSystem)&&!excluded.has(x.id)).map(x=>`<option value="${x.id}" ${(f?.parentId||m.parentId)===x.id?"selected":""}>${esc(pathForFolder(x.id))}</option>`).join("")}</select></label><div class="form-two-col"><label class="field-label">進度<select name="status">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option ${(f?.status||"待閱讀")===s?"selected":""}>${s}</option>`).join("")}</select></label><label class="field-label">期限 <span class="optional-mark">選填</span><input name="dueDate" type="date" value="${esc(f?.dueDate||"")}"></label></div>${f?.isSystem?`<p class="inline-note">收件匣無法重新命名、移動或刪除。</p>`:""}<div class="modal-footer"><button type="button" class="button button-quiet" data-action="close-modal">取消</button>${f&&!f.isSystem?`<button type="button" class="button button-danger-outline" data-action="delete-folder" data-id="${f.id}">刪除資料夾</button>`:""}<button class="button button-primary" type="submit">${edit?"儲存變更":"建立資料夾"}</button></div></form>`;
}
function tagForm(m) { const t=m.id?tagById(m.id):null; return `<form id="tag-form" data-id="${t?.id||""}"><span class="eyebrow">標籤管理</span><h2>${t?"重新命名標籤":"新增標籤"}</h2><p class="modal-copy">名稱在你的帳號中不可重複。</p><label class="field-label">標籤名稱<input name="name" required maxlength="40" value="${esc(t?.name||"")}" placeholder="例如：待研究"><span class="field-error" data-error="name"></span></label><div class="modal-footer"><button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${t?"儲存標籤":"建立標籤"}</button></div></form>`; }
function folderDeleteForm(m, foot) { const f=folderById(m.id), ids=descendantIds(m.id), has=state.snapshot.resources.some(r=>ids.has(r.folderId))||state.snapshot.folders.some(x=>x.id!==m.id&&ids.has(x.id)); const opts=state.snapshot.folders.filter(x=>!ids.has(x.id)&&!x.isSystem); return `<div class="modal-icon modal-icon-danger">${icon("folder",21)}</div><span class="eyebrow">刪除資料夾</span><h2>刪除「${esc(f?.name)}」？</h2>${has?`<p class="modal-copy">這個資料夾包含收藏或子資料夾。請選擇移轉目標；收藏會移至目標，子資料夾會保留並移至目標下。</p><form id="delete-folder-form" data-id="${m.id}"><label class="field-label">移轉至<select name="targetId"><option value="inbox">收件匣</option>${opts.map(x=>`<option value="${x.id}">${esc(pathForFolder(x.id))}</option>`).join("")}</select></label>${foot(`<button type="button" class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" type="submit">移轉並刪除</button>`)}</form>`:`<p class="modal-copy">此資料夾沒有內容，刪除後無法復原。</p>${foot(`<button class="button button-quiet" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-delete-folder" data-id="${m.id}">刪除資料夾</button>`)}`}`; }
function detailModal(m) {
  const r=state.snapshot.resources.find(x=>x.id===m.id); if(!r)return `<h2>找不到這筆收藏</h2>`; const tags=r.tagIds.map(tagById).filter(Boolean), ai=state.snapshot.preferences.aiEnabled;
  const openUrl=r.normalizedUrl||parseResourceUrl(normalizeResourceUrl(r.url))?.url||"", notes=resourceNotes(r);
  return `<div class="detail-topline"><span class="source-chip">${esc(r.sourceSite||"文字內容")}</span><span class="status-pill ${statusClass(r.status)}"><i></i>${esc(r.status)}</span></div>${openUrl?`<a class="detail-url" href="${esc(openUrl)}" target="_blank" rel="noopener noreferrer">${esc(r.url)} ${icon("external",15)}</a>`:`<span class="detail-url detail-url-text">${esc(r.url)}</span>`}<div class="detail-grid"><div><span>資料夾</span><strong>${esc(pathForFolder(r.folderId)||"收件匣")}</strong></div><div class="${isPastDue(r)?"overdue-deadline":""}"><span>期限${isPastDue(r)?"：":""}</span><strong>${r.dueDate?fmtDate(r.dueDate):"未設定"}</strong></div><div><span>加入日期</span><strong>${fmtDate(r.createdAt.slice(0,10))}</strong></div><div><span>來源網域</span><strong>${esc(r.sourceHost||"純文字內容")}</strong></div>${notes?`<div class="detail-summary"><span>簡述與筆記</span><p>${esc(notes)}</p></div>`:""}</div><div class="detail-tags"><span>使用者標籤</span>${tags.length?tags.map(t=>`<span class="tag-chip">#${esc(t.name)}</span>`).join(""):`<small class="muted-text">尚未套用標籤</small>`}</div>${r.aiSummary||r.aiSuggestedTags.length?`<section class="ai-result"><div class="ai-result-heading">${icon("spark",17)}<strong>AI 建議</strong><span>僅供參考</span></div>${r.aiSummary?`<p>${esc(r.aiSummary)}</p><button class="text-button" data-action="adopt-summary" data-id="${r.id}">採用摘要至描述 ${icon("arrow",14)}</button>`:""}${r.aiSuggestedTags.map(t=>`<button class="suggested-tag" data-action="adopt-ai-tag" data-id="${r.id}" data-tag="${esc(t)}">+#${esc(t)}</button>`).join("")}</section>`:""}${ai?"":`<p class="ai-disabled-note">AI 建議目前關閉，可至設定查看資料使用說明。</p>`}<div class="detail-footer"><select class="status-quick-select" data-action="quick-status" data-id="${r.id}">${["待閱讀","進行中","已完成","暫不處理"].map(s=>`<option ${r.status===s?"selected":""}>${s}</option>`).join("")}</select><button class="button button-quiet" data-action="edit-resource" data-id="${r.id}">${icon("edit",16)}編輯</button><button class="button button-danger-outline" data-action="delete-resource" data-id="${r.id}">${icon("trash",16)}刪除</button>${ai?`<button class="button button-quiet" data-action="regenerate-ai" data-id="${r.id}">${icon("spark",16)}${m.generating?"產生中…":"重新產生建議"}</button>`:""}</div>`;
}

async function handleClick(event) {
  const backdrop = event.target.closest(".modal-backdrop");
  if (backdrop && event.target === backdrop) { state.modal = null; render(); return; }
  const routeEl=event.target.closest("[data-route]"); if(routeEl){ setRoute(routeEl.dataset.route); document.querySelector("#sidebar")?.classList.remove("open"); return; }
  const folderEl=event.target.closest("button[data-folder]"); if(folderEl){ setRoute(`folder/${folderEl.dataset.folder}`); return; }
  const actionEl=event.target.closest("[data-action]"); if(!actionEl)return; const a=actionEl.dataset.action, id=actionEl.dataset.id;
  if(a==="backdrop"&&event.target!==actionEl)return;
  if(a==="back-route"){const parentId=folderById(state.route.split("/")[1])?.parentId;setRoute(state.routeHistory.pop()||(parentId?`folder/${parentId}`:"folders"),false);return;}
  if(a==="login"){ state.busy=true; render(); try{await data.signIn();state.busy=false;state.route="home";location.hash="/home";await refresh();}catch(e){state.busy=false;toast(e.message,"error");render();}return; }
  if(a==="retry"){ state.loadError=null; await refresh(); return; }
  if(a==="logout"){await data.signOut();state.snapshot=null;state.route="home";state.modal=null;await refresh();return;}
  if(a==="go-settings"){setRoute("settings");return;}
  if(a==="menu"){document.querySelector("#sidebar")?.classList.add("open");document.querySelector(".mobile-scrim")?.classList.add("show");return;}
  if(a==="close-menu"){document.querySelector("#sidebar")?.classList.remove("open");document.querySelector(".mobile-scrim")?.classList.remove("show");return;}
  if(a==="home-classify"){const form=document.querySelector("#home-capture-form"),url=String(form?.elements.namedItem("capture")?.value||"").trim(),description=String(form?.elements.namedItem("description")?.value||"").trim();if(!url){form?.elements.namedItem("capture")?.focus();return;}state.modal={type:"resource",mode:"classify-new",folderId:"inbox",url,description};render();return;}
  if(a==="new-resource"){state.modal={type:"resource",mode:"quick",folderId:actionEl.dataset.targetFolder||"inbox"};render();setTimeout(()=>document.querySelector('[name="url"]')?.focus(),20);return;}
  if(a==="edit-resource"){state.modal={type:"resource",id,mode:"edit"};render();return;}
  if(a==="detail"){state.modal={type:"details",id};render();return;}
  if(a==="delete-resource"){state.modal={type:"delete-resource",id};render();return;}
  if(a==="confirm-delete-resource"){await data.deleteResource(id);state.modal=null;await refresh();toast("收藏已刪除");return;}
  if(a==="new-folder"){state.modal={type:"folder",parentId:actionEl.dataset.parent||null};render();return;}
  if(a==="edit-folder"){state.modal={type:"folder",id};render();return;}
  if(a==="folder-up"||a==="folder-down"){await data.reorderFolder(id,a==="folder-up"?-1:1);await refresh();return;}
  if(a==="delete-folder"){state.modal={type:"delete-folder",id};render();return;}
  if(a==="confirm-delete-folder"){await data.deleteFolder(id);state.modal=null;if(state.route===`folder/${id}`)state.route="folders";location.hash="/folders";await refresh();toast("資料夾已刪除");return;}
  if(a==="new-tag"){state.modal={type:"tag"};render();return;}
  if(a==="edit-tag"){state.modal={type:"tag",id};render();return;}
  if(a==="delete-tag"){state.modal={type:"delete-tag",id};render();return;}
  if(a==="confirm-delete-tag"){await data.deleteTag(id);state.modal=null;await refresh();toast("標籤已刪除");return;}
  if(a==="close-modal"){state.modal=null;render();return;}
  if(a==="remove-url-prefix"){
    const field=actionEl.closest(".url-entry")?.querySelector('input[name="url"]'), prefix=field?.dataset.autoPrefix;
    if(!field||!prefix)return;
    if(field.value.toLowerCase().startsWith(prefix.toLowerCase()))field.value=field.value.slice(prefix.length);
    delete field.dataset.autoPrefix;delete field.dataset.keepPrefixChip;
    actionEl.closest(".url-auto-prefix").hidden=true;field.focus();field.setSelectionRange(0,0);
    field.dispatchEvent(new Event("input",{bubbles:true}));return;
  }
  if(a==="accept-ai-consent"){await data.savePreferences({aiEnabled:true,aiDataConsentAcceptedAt:new Date().toISOString()});state.modal=null;await refresh();toast("已啟用模擬 AI 建議");return;}
  if(a==="skip-classification"){state.modal={type:"saved",id};render();return;}
  if(a==="open-saved"){state.modal={type:"details",id};render();return;}
  if(a==="remove-tag-filter"){state.filters.tags=state.filters.tags.filter(x=>x!==actionEl.dataset.tag);document.querySelector("#tags-filter-options").innerHTML=resourceFilterOptionsHTML("tags");updateResourceResults();return;}
  if(a==="toggle-search-filter"){const input=document.querySelector(`[data-search-filter="${actionEl.dataset.filterKey}"]`),open=input.getAttribute("aria-expanded")==="false";input.focus({preventScroll:true});if(open)openResourceFilter(input,"");else closeResourceFilter(input);return;}
  if(a==="select-search-filter"){selectResourceFilter(actionEl.dataset.filterKey,actionEl.dataset.filterValue);return;}
  if(a==="clear-filters"){state.query="";state.filters={folder:"",tags:[],source:"",status:"",createdFrom:"",createdTo:"",dueFrom:"",dueTo:"",overdue:false};render();return;}
  if(a==="home"){setRoute("home");return;}
  if(a==="delete-account"){state.modal={type:"delete-account"};render();return;}
  if(a==="regenerate-ai"){await runAi(id,true);return;}
  if(a==="adopt-summary"){const r=state.snapshot.resources.find(x=>x.id===id);if(r?.aiSummary){await data.replaceResource(id,{description:r.aiSummary});await refresh();state.modal={type:"details",id};render();toast("摘要已採用至描述");}return;}
  if(a==="adopt-ai-tag"){const label=actionEl.dataset.tag;let tag=state.snapshot.tags.find(t=>t.name.trim().toLowerCase()===label.trim().toLowerCase());if(!tag)tag=await data.saveTag(label);const r=state.snapshot.resources.find(x=>x.id===id);await data.replaceResource(id,{tagIds:[...new Set([...(r?.tagIds||[]),tag.id])]});await refresh();state.modal={type:"details",id};render();toast(`已套用「${label}」標籤`);return;}
}
async function runAi(id, reopen=false) {
  if(!state.snapshot.preferences.aiEnabled){toast("請先至設定啟用 AI 建議", "error");return;}
  const r=state.snapshot.resources.find(x=>x.id===id);if(!r)return; state.busy=true;state.modal={type:"details",id,generating:true};render();
  try{const suggestion=await mockAiService.suggest({url:r.normalizedUrl||r.url,description:resourceNotes(r)});await data.replaceResource(id,{aiSummary:suggestion.summary,aiSuggestedTags:suggestion.tags,aiGeneratedAt:suggestion.generatedAt});await refresh();state.modal={type:"details",id};render();toast("已產生模擬 AI 建議");}
  catch(e){state.modal={type:"details",id};render();toast(`AI 建議暫時無法產生：${e.message}`,"error");}
  finally{state.busy=false;}
}
function duplicateName(name, id, parentId, type) {
  const norm=name.trim().toLocaleLowerCase();
  return type==="tag"?state.snapshot.tags.some(t=>t.id!==id&&t.name.trim().toLocaleLowerCase()===norm):state.snapshot.folders.some(f=>f.id!==id&&f.parentId===parentId&&f.name.trim().toLocaleLowerCase()===norm);
}
function formValue(form,name){return new FormData(form).get(name)||"";}
async function handleSubmit(event) {
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  if(form.id==="home-capture-form"){
    event.preventDefault();const url=String(form.elements.namedItem("capture")?.value||"").trim(),description=String(form.elements.namedItem("description")?.value||"").trim();if(!url){form.elements.namedItem("capture")?.focus();return;}state.modal={type:"resource",mode:"quick",folderId:"inbox",url,description};render();requestAnimationFrame(()=>document.querySelector('#resource-form')?.requestSubmit(document.querySelector('#resource-form [data-save-action="stash"]')));return;
  }
  if(form.id==="resource-form"){
    event.preventDefault();const fd=new FormData(form), urlField=form.elements.url, rawUrl=String(fd.get("url")||"").trim(), prefix=urlField.dataset.autoPrefix||"", isUrlInput=!!parseResourceUrl(normalizeResourceUrl(rawUrl)), storedUrl=prefix&&isUrlInput&&!/^https?:\/\//i.test(rawUrl)?`${prefix}${rawUrl}`:rawUrl, mode=form.dataset.mode, id=form.dataset.id||null, saveAction=event.submitter?.dataset.saveAction||"";
    form.querySelector('[data-error="url"]').textContent="";
    if(!storedUrl){form.querySelector('[data-error="url"]').textContent="請輸入網址或文字內容。";form.elements.url.focus();return;}
    const parsedUrl=parseResourceUrl(normalizeResourceUrl(storedUrl)), source=parsedUrl?{host:parsedUrl.host,site:parsedUrl.site}:{host:"",site:""}, previous=id?state.snapshot.resources.find(r=>r.id===id):null;
    const payload={url:storedUrl,normalizedUrl:parsedUrl?.url||null,sourceHost:source.host,sourceSite:source.site,title:"",description:String(fd.get("description")||"").trim(),folderId:String(fd.get("folderId")||previous?.folderId||"inbox"),tagIds:fd.getAll("tagIds"),status:String(fd.get("status")||previous?.status||"暫不處理"),dueDate:String(fd.get("dueDate")||"")||null,aiSummary:previous?.aiSummary||null,aiSuggestedTags:previous?.aiSuggestedTags||[],aiGeneratedAt:previous?.aiGeneratedAt||null};
    if(mode==="quick") payload.folderId=form.dataset.targetFolder||"inbox";
    if(duplicateFolderInvalid(payload.folderId)){toast("請選擇有效的資料夾。","error");return;}
    state.busy=true;try{const saved=await data.saveResource(payload,id);state.busy=false;await refresh();
      if(!id&&state.snapshot.preferences.aiEnabled) await runAi(saved.id,false);
      if(mode==="quick"&&(saveAction==="classify"||(!saveAction&&state.snapshot.preferences.captureDetailsPromptEnabled))){state.modal={type:"resource",id:saved.id,mode:"classify"};render();}
      else if(mode==="quick"||mode==="classify-new"){state.modal={type:"saved",id:saved.id};render();toast("收藏已儲存");}
      else {state.modal={type:"details",id:saved.id};render();toast("收藏已更新");}
    }catch(e){state.busy=false;const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=false;toast(e.message||"儲存失敗，請重試。","error");}return;
  }
  if(form.id==="folder-form"){
    event.preventDefault();const id=form.dataset.id||null, prior=id?folderById(id):null;let name=prior?.isSystem?prior.name:String(formValue(form,"name")).trim();const parentId=prior?.isSystem?prior.parentId:(String(formValue(form,"parentId"))||null);const nameError=form.querySelector('[data-error="name"]');
    nameError.textContent="";if(!name){nameError.textContent="請輸入資料夾名稱。";return;}if(!prior?.isSystem&&duplicateName(name,id,parentId,"folder")){nameError.textContent="同一層的資料夾已經有這個名稱。";return;}
    try{await data.saveFolder({name,parentId,status:formValue(form,"status")||prior?.status||"待閱讀",dueDate:String(formValue(form,"dueDate"))||null},id);state.modal=null;await refresh();toast(id?"資料夾已更新":"資料夾已建立");}catch(e){toast(e.message,"error");}return;
  }
  if(form.id==="tag-form"){
    event.preventDefault();const id=form.dataset.id||null,name=String(formValue(form,"name")).trim(),err=form.querySelector('[data-error="name"]');err.textContent="";if(!name){err.textContent="請輸入標籤名稱。";return;}if(duplicateName(name,id,null,"tag")){err.textContent="這個標籤名稱已存在。";return;}
    try{await data.saveTag(name,id);state.modal=null;await refresh();toast(id?"標籤已更新":"標籤已建立");}catch(e){toast(e.message,"error");}return;
  }
  if(form.id==="delete-folder-form"){
    event.preventDefault();try{await data.deleteFolder(form.dataset.id,formValue(form,"targetId")||"inbox");state.modal=null;if(state.route===`folder/${form.dataset.id}`)state.route="folders";location.hash="/folders";await refresh();toast("內容已移轉，資料夾已刪除");}catch(e){toast(e.message,"error");}return;
  }
  if(form.id==="delete-account-form"){
    event.preventDefault();if(formValue(form,"confirmText").trim()!=="刪除"){toast("請輸入「刪除」以確認。","error");return;}try{await data.deleteAccountData();state.modal=null;state.snapshot=null;await refresh();toast("示範資料已刪除");}catch(e){toast(e.message,"error");}return;
  }
}
function duplicateFolderInvalid(id){return !state.snapshot.folders.some(f=>f.id===id);}
document.addEventListener("click",event=>{handleClick(event).catch(error=>toast(error.message||"操作失敗，請重試。","error"));});
document.addEventListener("submit",handleSubmit);
document.addEventListener("change",async event=>{
  const el=event.target;
  if(el.matches("[data-setting]")){
    const key=el.dataset.setting;
    if(key==="aiEnabled"&&el.checked&&!state.snapshot.preferences.aiDataConsentAcceptedAt){state.modal={type:"consent"};render();return;}
    try{await data.savePreferences({[key]:el.checked});await refresh();toast(key==="aiEnabled"?(el.checked?"已啟用模擬 AI":"已停用 AI"):(el.checked?"新增後會顯示分類表單":"已關閉自動分類"));}catch(e){toast(e.message,"error");}return;
  }
  if(el.matches("[data-filter]")){const key=el.dataset.filter;state.filters[key]=el.type==="checkbox"?el.checked:el.value;updateResourceResults();return;}
  if(el.matches("[data-action='quick-status']")){const id=el.dataset.id,r=state.snapshot.resources.find(x=>x.id===id);if(r){try{await data.replaceResource(id,{status:el.value});await refresh();state.modal={type:"details",id};render();toast("進度已更新");}catch(error){el.value=r.status;toast(error.message,"error");}}return;}
});
document.addEventListener("pointerdown",event=>{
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
  if(input.matches?.("[data-search-filter]")){if(!input.closest(".filter-combobox").contains(event.relatedTarget))closeResourceFilter(input);return;}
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
  handleResourceSearchInput(event.target);
  if(event.target.name==="url"&&event.target.form?.id==="resource-form"){
    const input=event.target;
    if(input.dataset.autoPrefix&&(/^https?:\/\//i.test(input.value)||!parseResourceUrl(normalizeResourceUrl(input.value)))){delete input.dataset.autoPrefix;const chip=input.closest(".url-entry")?.querySelector(".url-auto-prefix");if(chip)chip.hidden=true;}
    const hint=input.closest(".field-label")?.querySelector(".field-hint"), source=sourceFor(input.value), hasValue=!!input.value.trim();
    if(hint)hint.innerHTML=source.host?`來源網站：<span class="source-chip">${esc(source.site)}</span> ${esc(source.host)}`:hasValue?"未辨識為網址，將以原文保存。":"可輸入網址或一般文字；網址可省略 http:// 或 https://";
    const preview=input.form.querySelector(".source-preview");if(preview)preview.innerHTML=`${icon(source.site?"external":hasValue?"book":"external",15)}<span>${source.site?"來源網站":hasValue?"文字內容":"來源網站"}</span>${source.site?`<strong>${esc(source.site)}</strong>`:`<small>${hasValue?"將以文字保存":"輸入網址或文字"}</small>`}`;
  }
});
window.addEventListener("hashchange",()=>{const route=location.hash.replace(/^#\/?/,"")||"home";state.route=route;state.modal=null;render();});
window.addEventListener("online",()=>{state.online=true;render();});window.addEventListener("offline",()=>{state.online=false;render();});
document.addEventListener("keydown",event=>{if(event.isComposing||event.keyCode===229||event.target.dataset.searchComposing==="true")return;if(state.modal?.type==="saved"&&event.key==="Enter"){event.preventDefault();state.modal=null;render();return;}if(handleResourceFilterKeydown(event))return;const remove=event.target.closest?.(".url-prefix-remove");if(remove&&(event.key==="Enter"||event.key===" ")){event.preventDefault();remove.click();return;}if(event.key==="Escape"&&state.modal){state.modal=null;render();}if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){event.preventDefault();if(state.route!=="resources")setRoute("resources");setTimeout(()=>document.querySelector("#main-search")?.focus(),20);}});
async function init(){state.route=location.hash.replace(/^#\/?/,"")||"home";try{state.snapshot=await data.getSnapshot();render();if(state.route==="home")setTimeout(()=>document.querySelector("#home-capture")?.focus(),0);}catch(e){state.loadError=e.message;render();}}
init();
