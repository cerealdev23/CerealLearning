// Cereal — visual upgrade build
// Features: Hero banner, thumbnail cards, Netflix tabs, Favorites + Recent, Modal, Theme toggle.

async function fetchGames() {
  const res = await fetch("./games.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load games.json");
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("games.json must be an array");
  return data;
}

function placeholderIconDataUri(title = "Game") {
  const letter = (String(title).trim()[0] || "G").toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2a3a66"/>
          <stop offset="1" stop-color="#0b0f17"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="18" fill="url(#g)"/>
      <text x="50%" y="54%" text-anchor="middle" font-family="system-ui,Segoe UI,Arial"
            font-size="56" fill="#e9eefc">${letter}</text>
    </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ---------- Theme toggle ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const btn = document.getElementById("themeToggle");
  if (btn) btn.textContent = theme === "light" ? "☀️" : "🌙";
  try { localStorage.setItem("cereal_theme", theme); } catch {}
}
function initThemeToggle() {
  const btn = document.getElementById("themeToggle");
  if (!btn) return;

  let saved = null;
  try { saved = localStorage.getItem("cereal_theme"); } catch {}
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
  applyTheme(saved || (prefersLight ? "light" : "dark"));

  btn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(current === "light" ? "dark" : "light");
  });
}

/* ---------- Favorites + Recent storage ---------- */
const LS_FAV = "cereal_favorites_v2";
const LS_REC = "cereal_recent_v2";
const RECENT_LIMIT = 12;

const LS_SETTINGS = "cereal_settings_v1";

/* ===== NEW + HOT badges ===== */
const LS_PLAYS = "cereal_plays_v1";
const NEW_DAYS = 14;     // change if you want
const HOT_7DAYS = 3;     // plays in last 7 days to qualify as HOT

function loadPlays() {
  try { return JSON.parse(localStorage.getItem(LS_PLAYS) || "{}"); }
  catch { return {}; }
}
function savePlays(obj) {
  try { localStorage.setItem(LS_PLAYS, JSON.stringify(obj)); } catch {}
}

function trackPlay(id) {
  const plays = loadPlays();
  const now = Date.now();
  const arr = Array.isArray(plays[id]) ? plays[id] : [];
  arr.push(now);
  // keep only last 60 days of timestamps to avoid bloat
  const keepAfter = now - 60 * 24 * 60 * 60 * 1000;
  plays[id] = arr.filter(ts => ts >= keepAfter);
  savePlays(plays);
}

function playsInLastDays(id, days) {
  const plays = loadPlays();
  const arr = Array.isArray(plays[id]) ? plays[id] : [];
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return arr.filter(ts => ts >= cutoff).length;
}

function isNew(game) {
  if (!game.added) return false;
  const t = Date.parse(game.added);
  if (Number.isNaN(t)) return false;
  const ageDays = (Date.now() - t) / (24 * 60 * 60 * 1000);
  return ageDays >= 0 && ageDays <= NEW_DAYS;
}

function isHot(game) {
  // HOT if played at least HOT_7DAYS times in last 7 days
  return playsInLastDays(game.id, 7) >= HOT_7DAYS;
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

function getFavoritesSet() {
  return new Set(loadJson(LS_FAV, []));
}
function toggleFavorite(id) {
  const fav = getFavoritesSet();
  if (fav.has(id)) fav.delete(id); else fav.add(id);
  saveJson(LS_FAV, Array.from(fav));
}
function getRecentList() {
  return loadJson(LS_REC, []);
}
function pushRecent(id) {
  const rec = getRecentList().filter(x => x !== id);
  rec.unshift(id);
  saveJson(LS_REC, rec.slice(0, RECENT_LIMIT));
}
function clearRecent() {
  saveJson(LS_REC, []);
}

function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function lastPlayedTimestamp(id) {
  // prefer plays history if available
  try {
    const plays = JSON.parse(localStorage.getItem(LS_PLAYS) || "{}");
    const arr = Array.isArray(plays[id]) ? plays[id] : [];
    return arr.length ? arr[arr.length - 1] : null;
  } catch {
    return null;
  }
}

function renderContinuePlaying() {
  const card = document.getElementById("continueCard");
  const empty = document.getElementById("continueEmpty");
  const thumbEl = document.getElementById("continueThumb");
  const titleEl = document.getElementById("continueTitle");
  const metaEl = document.getElementById("continueMeta");
  const linkEl = document.getElementById("continueLink");
  const badgesEl = document.getElementById("continueBadges");

  if (!card || !empty) return;

  const recent = getRecentList();
  const id = recent && recent.length ? recent[0] : null;
  const game = id ? ALL_GAMES.find(g => g.id === id) : null;

  if (!game) {
    card.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  const title = game.title || "Untitled";
  const cat = (game.category || "Other").trim() || "Other";
  const img = game.thumb || game.icon || placeholderIconDataUri(title);

  thumbEl.style.backgroundImage = `url("${img}")`;
  titleEl.textContent = title;

  const ts = lastPlayedTimestamp(game.id);
  metaEl.textContent = ts ? `Last played: ${timeAgo(ts)}` : "Last played: recently";

  linkEl.href = `play.html?id=${encodeURIComponent(game.id)}`;

  // badges
  badgesEl.innerHTML = `
    <span class="badge">${cat}</span>
    ${isNew(game) ? `<span class="badge new">NEW</span>` : ``}
    ${isHot(game) ? `<span class="badge hot">HOT</span>` : ``}
    ${game.featured ? `<span class="badge">Featured</span>` : ``}
  `;

  empty.classList.add("hidden");
  card.classList.remove("hidden");
}

/* ---------- Modal ---------- */
function modalApi() {
  const backdrop = document.getElementById("modalBackdrop");
  const closeBtn = document.getElementById("modalClose");
  const iconEl = document.getElementById("modalIcon");
  const titleEl = document.getElementById("modalTitle");
  const descEl = document.getElementById("modalDesc");
  const catEl = document.getElementById("modalCategory");
  const playLink = document.getElementById("modalPlayLink");
  const iframeLink = document.getElementById("modalIframeLink");

  if (!backdrop || !closeBtn) return null;

  let lastFocus = null;

  function open(game) {
    lastFocus = document.activeElement;

    const title = game.title || "Untitled";
    const desc = game.description || "No description";
    const cat = (game.category || "Other").trim() || "Other";
    const url = game.url || "";
    const iconSrc = game.icon ? String(game.icon) : placeholderIconDataUri(title);

    iconEl.src = iconSrc;
    iconEl.onerror = () => { iconEl.src = placeholderIconDataUri(title); };

    titleEl.textContent = title;
    descEl.textContent = desc;
    catEl.textContent = cat;

    playLink.href = `play.html?id=${encodeURIComponent(game.id || "")}`;
    iframeLink.href = `iframe.html?url=${encodeURIComponent(url)}`;

    backdrop.classList.remove("hidden");
    backdrop.setAttribute("aria-hidden", "false");
    closeBtn.focus();
  }

  function close() {
    backdrop.classList.add("hidden");
    backdrop.setAttribute("aria-hidden", "true");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !backdrop.classList.contains("hidden")) close();
  });

  return { open, close };
}

/* ---------- UI State ---------- */
let ALL_GAMES = [];
let ACTIVE_CATEGORY = "All";
let SEARCH_QUERY = "";
let MODAL = null;

/* ---------- Hero ---------- */
function pickFeatured(games) {
  return games.find(g => g.featured === true) || games[0] || null;
}
function renderHero(game) {
  const heroBg = document.getElementById("heroBg");
  const heroTitle = document.getElementById("heroTitle");
  const heroDesc = document.getElementById("heroDesc");
  const heroPill = document.getElementById("heroPill");
  const heroPlay = document.getElementById("heroPlayLink");
  const heroOpen = document.getElementById("heroOpenLink");

  if (!heroTitle || !heroDesc || !heroPlay || !heroOpen) return;
  if (!game) {
    heroTitle.textContent = "No games yet";
    heroDesc.textContent = "Add games to games.json to get started.";
    return;
  }

  const title = game.title || "Untitled";
  const desc = game.description || "No description";
  const cat = (game.category || "Other").trim() || "Other";
  const thumb = game.thumb || game.icon || "";

  heroTitle.textContent = title;
  heroDesc.textContent = desc;

  heroPill.textContent = game.featured ? `Featured • ${cat}` : cat;

  heroPlay.href = `play.html?id=${encodeURIComponent(game.id || "")}`;
  heroOpen.onclick = (e) => { e.preventDefault(); MODAL?.open(game); };

  if (heroBg && thumb) {
    heroBg.style.backgroundImage =
      `radial-gradient(900px 520px at 12% 25%, rgba(106,166,255,.32), transparent 60%),
       radial-gradient(760px 520px at 85% 25%, rgba(255,106,180,.22), transparent 60%),
       linear-gradient(120deg, rgba(11,15,23,.55), rgba(11,15,23,.95)),
       url("${thumb}")`;
    heroBg.style.backgroundSize = "cover";
    heroBg.style.backgroundPosition = "center";
    heroBg.style.backgroundBlendMode = "screen,screen,normal,normal";
  }
}

/* ---------- Categories -> Netflix Tabs ---------- */
function getCategories(games) {
  const set = new Set();
  for (const g of games) set.add(((g.category || "Other").trim() || "Other"));
  return ["All", ...Array.from(set).sort((a,b) => a.localeCompare(b))];
}
function renderTabs(categories) {
  const bar = document.getElementById("categoryBar");
  if (!bar) return;

  bar.innerHTML = "";
  for (const c of categories) {
    const tab = document.createElement("div");
    tab.className = "tab" + (c === ACTIVE_CATEGORY ? " active" : "");
    tab.textContent = c;
    tab.tabIndex = 0;
    tab.setAttribute("role", "button");
    tab.setAttribute("aria-pressed", String(c === ACTIVE_CATEGORY));

    tab.addEventListener("click", () => { ACTIVE_CATEGORY = c; renderAll(); });
    tab.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ACTIVE_CATEGORY = c; renderAll(); }
    });

    bar.appendChild(tab);
  }
}

/* ---------- Filtering ---------- */
function matchGame(g) {
  const cat = (g.category || "Other").trim() || "Other";
  if (ACTIVE_CATEGORY !== "All" && cat !== ACTIVE_CATEGORY) return false;

  const q = SEARCH_QUERY.trim().toLowerCase();
  if (!q) return true;

  const hay = `${g.title || ""} ${g.description || ""} ${cat}`.toLowerCase();
  return hay.includes(q);
}

/* ---------- Cards (thumbnail previews) ---------- */
function makeGameCard(g) {
  const fav = getFavoritesSet();
  const isFav = fav.has(g.id);

  const title = g.title || "Untitled";
  const desc = g.description || "No description";
  const cat = (g.category || "Other").trim() || "Other";
  const thumb = g.thumb || g.icon || "";
  const safeThumb = thumb || placeholderIconDataUri(title);

  const card = document.createElement("div");
  card.className = "gameCard";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `Open ${title}`);

  card.innerHTML = `
    <div class="gameThumb" style="background-image:url('${safeThumb}')"></div>
    <div class="gameShade"></div>

    <div class="gameInfo">
      <div class="gameText">
        <h3 class="gameName">${title}</h3>
        <p class="gameBlurb">${desc}</p>
        <div class="badgeRow">
    <span class="badge">${cat}</span>
  ${isNew(g) ? `<span class="badge new">NEW</span>` : ``}
  ${isHot(g) ? `<span class="badge hot">HOT</span>` : ``}
  ${g.featured ? `<span class="badge">Featured</span>` : ``}
    </div>
      </div>

      <div class="cardActions">
        <button type="button" class="starBtn ${isFav ? "active" : ""}" aria-label="Favorite">
          ${isFav ? "★" : "☆"}
        </button>
        <a href="play.html?id=${encodeURIComponent(g.id || "")}">
          <button type="button">Play</button>
        </a>
      </div>
    </div>
  `;

  // star
  const starBtn = card.querySelector(".starBtn");
  if (starBtn) {
    starBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFavorite(g.id);
      renderAll();
    });
  }

  // card opens modal (not if clicking play/star)
  card.addEventListener("click", (e) => {
    if (e.target.closest("a,button")) return;
    MODAL?.open(g);
  });
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); MODAL?.open(g); }
  });

  return card;
}

/* ---------- Rendering Grids ---------- */
function renderGridInto(selector, games, emptyText) {
  const grid = document.querySelector(selector);
  if (!grid) return;

  grid.innerHTML = "";
  if (!games.length) {
    const div = document.createElement("div");
    div.className = "emptyState";
    div.textContent = emptyText;
    grid.appendChild(div);
    return;
  }
  for (const g of games) grid.appendChild(makeGameCard(g));
}

function renderFavoritesAndRecent() {
  const favSet = getFavoritesSet();
  const favGames = ALL_GAMES.filter(g => favSet.has(g.id));

  const recentIds = getRecentList();
  const recentGames = recentIds.map(id => ALL_GAMES.find(g => g.id === id)).filter(Boolean);

  renderGridInto("#favoritesGrid", favGames, "No favorites yet. Tap ☆ to favorite a game.");
  renderGridInto("#recentGrid", recentGames, "Nothing played yet. Hit Play to start building your history.");
}

function renderLibrary() {
  const filtered = ALL_GAMES.filter(matchGame);
  renderGridInto("#gameGrid", filtered, "No results. Try another category or search.");
}

/* ---------- Search + Buttons ---------- */
function wireSearch() {
  const input = document.getElementById("searchInput");
  if (!input) return;
  input.addEventListener("input", () => {
    SEARCH_QUERY = input.value || "";
    renderLibrary();
  });
}

function loadSettings() {
  const defaults = { theme: null, reduceMotion: false, bgFx: true };
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

function saveSettings(s) {
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); } catch {}
}

function applyMotionSetting(reduce) {
  // Put a flag on <html> so CSS can respond if you want
  document.documentElement.toggleAttribute("data-reduce-motion", !!reduce);

  // Optional: if you have tilt enabled, you can skip it when reduced
  // (we’ll also gate enableCardTilt() call below)
}

function initSettingsUI() {
  const btn = document.getElementById("settingsBtn");
  const backdrop = document.getElementById("settingsBackdrop");
  const close = document.getElementById("settingsClose");

  if (!btn || !backdrop || !close) return;

  const selTheme = document.getElementById("settingTheme");
  const chkMotion = document.getElementById("settingReduceMotion");
  const chkBg = document.getElementById("settingBgFx");

  const clearFavBtn = document.getElementById("clearFavBtn");
  const clearRecentBtn2 = document.getElementById("clearRecentBtn2");
  const clearPlaysBtn = document.getElementById("clearPlaysBtn");

  const exportBtn = document.getElementById("exportBtn");
  const importBtn = document.getElementById("importBtn");
  const importFile = document.getElementById("importFile");

  let settings = loadSettings();

  function open() {
    // Fill UI with current settings
    const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";
    if (selTheme) selTheme.value = settings.theme || currentTheme;
    if (chkMotion) chkMotion.checked = !!settings.reduceMotion;
    if (chkBg) chkBg.checked = settings.bgFx !== false;

    backdrop.classList.remove("hidden");
    backdrop.setAttribute("aria-hidden", "false");
    close.focus();
  }

  function closeModal() {
    backdrop.classList.add("hidden");
    backdrop.setAttribute("aria-hidden", "true");
  }

  btn.addEventListener("click", open);
  close.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !backdrop.classList.contains("hidden")) closeModal();
  });

  // Theme setting
  if (selTheme) {
    selTheme.addEventListener("change", () => {
      settings = { ...settings, theme: selTheme.value };
      saveSettings(settings);
      applyTheme(selTheme.value); // uses your existing applyTheme()
    });
  }

  // Reduce motion
  if (chkMotion) {
    chkMotion.addEventListener("change", () => {
      settings = { ...settings, reduceMotion: chkMotion.checked };
      saveSettings(settings);
      applyMotionSetting(settings.reduceMotion);
      // Re-render so cards can re-bind without tilt if needed
      renderAll?.();
    });
  }

  // Background effects toggle (future-proof)
  if (chkBg) {
    chkBg.addEventListener("change", () => {
      settings = { ...settings, bgFx: chkBg.checked };
      saveSettings(settings);
      // If you later add particles: hide/show canvas here
      const canvas = document.getElementById("bgParticles");
      if (canvas) canvas.style.display = settings.bgFx ? "block" : "none";
    });
  }

  // Clear data buttons
  if (clearFavBtn) clearFavBtn.addEventListener("click", () => {
    try { localStorage.removeItem(LS_FAV); } catch {}
    renderAll?.();
  });

  if (clearRecentBtn2) clearRecentBtn2.addEventListener("click", () => {
    try { localStorage.removeItem(LS_REC); } catch {}
    renderAll?.();
  });

  if (clearPlaysBtn) clearPlaysBtn.addEventListener("click", () => {
    try { localStorage.removeItem(LS_PLAYS); } catch {}
    renderAll?.();
  });

  // Export / Import
  if (exportBtn) exportBtn.addEventListener("click", () => {
    const payload = {
      settings: loadSettings(),
      favorites: (function(){ try { return JSON.parse(localStorage.getItem(LS_FAV) || "[]"); } catch { return []; } })(),
      recent: (function(){ try { return JSON.parse(localStorage.getItem(LS_REC) || "[]"); } catch { return []; } })(),
      plays: (function(){ try { return JSON.parse(localStorage.getItem(LS_PLAYS) || "{}"); } catch { return {}; } })(),
      exportedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cereal-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  if (importBtn && importFile) {
    importBtn.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", async () => {
      const file = importFile.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const data = JSON.parse(text);

        if (data.settings) localStorage.setItem(LS_SETTINGS, JSON.stringify(data.settings));
        if (data.favorites) localStorage.setItem(LS_FAV, JSON.stringify(data.favorites));
        if (data.recent) localStorage.setItem(LS_REC, JSON.stringify(data.recent));
        if (data.plays) localStorage.setItem(LS_PLAYS, JSON.stringify(data.plays));

        // Apply imported settings immediately
        const s = loadSettings();
        if (s.theme) applyTheme(s.theme);
        applyMotionSetting(s.reduceMotion);

        renderAll?.();
        closeModal();
      } catch (e) {
        alert("Import failed. Make sure it’s a valid cereal-backup.json file.");
        console.error(e);
      } finally {
        importFile.value = "";
      }
    });
  }
}

function applySavedSettingsOnBoot() {
  const s = loadSettings();
  if (s.theme) applyTheme(s.theme);
  applyMotionSetting(s.reduceMotion);

  // background effects toggle (future-proof)
  const canvas = document.getElementById("bgParticles");
  if (canvas) canvas.style.display = (s.bgFx !== false) ? "block" : "none";
}

/* ---------- Main render ---------- */
function renderAll() {
  window.__cerealCardIndex = window.__cerealCardIndex || 0;
  window.__cerealCardIndex = 0;
  renderHero(pickFeatured(ALL_GAMES));
  renderTabs(getCategories(ALL_GAMES));
  renderContinuePlaying();     // ✅ add this
  renderFavoritesAndRecent();
  renderLibrary();
}

async function bootIndex() {
  if (!document.getElementById("gameGrid")) return;

  MODAL = modalApi();
  wireSearch();

  const clearBtn = document.getElementById("clearRecentBtn");
  if (clearBtn) clearBtn.addEventListener("click", () => { clearRecent(); renderAll(); });

  try {
    ALL_GAMES = await fetchGames();
    renderAll();

    const refreshBtn = document.getElementById("refreshBtn");
    if (refreshBtn) refreshBtn.addEventListener("click", async () => {
      ALL_GAMES = await fetchGames();
      renderAll();
    });
  } catch (err) {
    const grid = document.getElementById("gameGrid");
    if (grid) grid.innerHTML = `<div class="emptyState">${String(err.message || "Failed to load games")}</div>`;
  }
}

/* ---------- Play page: record recent ---------- */
async function renderPlayPage() {
  const fsBtn = document.getElementById("fsBtn");

 async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    // Fullscreen the iframe container if possible, otherwise the iframe itself
    const wrap = frame.parentElement;
    if (wrap && wrap.requestFullscreen) await wrap.requestFullscreen();
    else if (frame.requestFullscreen) await frame.requestFullscreen();
  } catch (e) {
    console.error("Fullscreen error:", e);
  }
}

if (fsBtn) {
  fsBtn.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    fsBtn.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
  });
}

  const frame = document.getElementById("gameFrame");
  const titleEl = document.getElementById("playTitle");
  const descEl = document.getElementById("playDesc");
  if (!frame || !titleEl) return;

  const params = new URLSearchParams(location.search);
  const id = params.get("id");

  let games;
  try { games = await fetchGames(); }
  catch {
    titleEl.textContent = "Could not load games";
    if (descEl) descEl.textContent = "games.json missing/invalid.";
    return;
  }

  const game = games.find(g => String(g.id) === String(id));
  if (!game) {
    titleEl.textContent = "Game not found";
    if (descEl) descEl.textContent = "Go back and select a game.";
    return;
  }

  pushRecent(game.id);
  trackPlay(game.id);
  titleEl.textContent = game.title || "Untitled";
  if (descEl) descEl.textContent = game.description || "No description";

  frame.src = game.url || "";
}

/* ---------- Boot ---------- */
document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initSettingsUI();        // ✅ add this
  bootIndex();
  if (document.getElementById("gameFrame")) renderPlayPage();
});
