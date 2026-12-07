const STORAGE_KEY = "cycle_calendar_v3";
const SUPABASE_REST_URL = "https://bwlgnqzyceqynabzcjsz.supabase.co/rest/v1/cycle_sync";
const SUPABASE_KEY = "sb_publishable_Gy97lfaRfRNB4nVHWlVEaw_LEkJ7HNZ";

const defaultState = {
  profileCompleted: false,
  theme: "rose",
  myShareCode: "",
  mySyncId: "",
  profile: {
    name: "",
    pronouns: "",
    age: "",
    userMode: "has-cycle",
    currentlyBleeding: false
  },
  avgCycleLength: 28,
  periodDays: [],
  dailyLogs: {},
  partner: {
    linked: false,
    name: "",
    hasCycle: false,
    lastPeriodISO: "",
    avgCycleLength: 28,
    periodDays: [],
    syncCode: ""
  }
};

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseISODate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function isoToItalianDateInput(iso) {
  const dt = parseISODate(iso);
  if (!dt) return "";
  const d = String(dt.getDate()).padStart(2, "0");
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

function italianDateInputToISO(raw) {
  const val = (raw || "").trim();
  if (!val) return "";
  if (parseISODate(val)) return val;
  const match = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(val);
  if (!match) return "";
  const d = match[1].padStart(2, "0");
  const m = match[2].padStart(2, "0");
  const y = match[3];
  const candidate = `${y}-${m}-${d}`;
  return parseISODate(candidate) ? candidate : "";
}

function setItalianDateFieldValue(inputId, isoValue) {
  const textEl = document.getElementById(inputId);
  const proxyEl = document.querySelector(`.native-date-proxy[data-proxy-for="${inputId}"]`);
  const validISO = parseISODate(isoValue) ? isoValue : "";
  if (textEl) textEl.value = validISO ? isoToItalianDateInput(validISO) : "";
  if (proxyEl) proxyEl.value = validISO;
}

function getItalianDateFieldISO(inputId) {
  const textEl = document.getElementById(inputId);
  if (!textEl) return "";
  return italianDateInputToISO(textEl.value);
}

function initItalianDateInputs() {
  document.querySelectorAll(".date-picker-btn[data-picker-for]").forEach((btn) => {
    const targetId = btn.dataset.pickerFor;
    const textEl = document.getElementById(targetId);
    const proxyEl = document.querySelector(`.native-date-proxy[data-proxy-for="${targetId}"]`);
    if (!textEl || !proxyEl) return;

    textEl.addEventListener("input", () => {
      const digits = textEl.value.replace(/\D/g, "").slice(0, 8);
      let formatted = digits;
      if (digits.length > 4) {
        formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
      } else if (digits.length > 2) {
        formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
      }
      textEl.value = formatted;
      const iso = italianDateInputToISO(formatted);
      proxyEl.value = iso;
    });

    btn.addEventListener("click", () => {
      const currentISO = italianDateInputToISO(textEl.value);
      if (currentISO) proxyEl.value = currentISO;
      if (typeof proxyEl.showPicker === "function") {
        try {
          proxyEl.showPicker();
          return;
        } catch {
          // Fallback al click standard
        }
      }
      proxyEl.focus();
      proxyEl.click();
    });

    proxyEl.addEventListener("change", () => {
      if (proxyEl.value) {
        textEl.value = isoToItalianDateInput(proxyEl.value);
      }
    });
  });
}

function diffDays(a, b) {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      msPerDay
  );
}

function addDays(date, days) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function formatItalianDate(date) {
  return date.toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function formatShortDate(date) {
  return date.toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

function formatMonthYear(date) {
  const label = date.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(defaultState));
}

let state = loadState();
const today = new Date();
const todayISO = toISODate(today);
let currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let partnerMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDateISO = todayISO;
let historyYear = today.getFullYear();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw);
    const base = cloneDefaultState();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      partner: { ...base.partner, ...(parsed.partner || {}) },
      periodDays: Array.isArray(parsed.periodDays) ? parsed.periodDays : [],
      dailyLogs: parsed.dailyLogs && typeof parsed.dailyLogs === "object" ? parsed.dailyLogs : {}
    };
  } catch {
    return cloneDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora errori in contesti con storage limitato
  }
}

function ensureMySyncId() {
  if (!state.mySyncId) {
    const token = sanitizeCodeToken(state.profile.name).slice(0, 6);
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    state.mySyncId = `SYNC-${token}-${rand}`;
    state.myShareCode = state.mySyncId;
    saveState();
  }
  return state.mySyncId;
}

function buildMySyncPayload() {
  const cleanDays = getCleanSortedDays(state.periodDays);
  if (state.profile.currentlyBleeding && !cleanDays.includes(todayISO)) {
    cleanDays.push(todayISO);
    cleanDays.sort();
  }
  return {
    name: state.profile.name || "Partner",
    hasCycle: state.profile.userMode === "has-cycle",
    lastPeriodISO: cleanDays.length ? cleanDays[cleanDays.length - 1] : "",
    avgCycleLength: Math.min(50, Math.max(18, Number(getEffectiveAvgCycle()) || 28)),
    periodDays: cleanDays
  };
}

async function pushMyDataToSupabase() {
  if (!state.profileCompleted) return false;
  const syncId = ensureMySyncId();
  const body = {
    sync_id: syncId,
    payload: buildMySyncPayload(),
    updated_at: new Date().toISOString()
  };

  try {
    const res = await fetch(`${SUPABASE_REST_URL}?on_conflict=sync_id`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      console.error("Errore push Supabase:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("Errore di rete Supabase (push):", err);
    return false;
  }
}

async function pullPartnerFromSupabase(syncId) {
  const cleanId = (syncId || "").trim().toUpperCase();
  if (!cleanId.startsWith("SYNC-")) return null;

  try {
    const url = `${SUPABASE_REST_URL}?sync_id=eq.${encodeURIComponent(cleanId)}&select=payload,updated_at`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        apikey: SUPABASE_KEY,
        Accept: "application/json"
      }
    });
    if (!res.ok) {
      console.error("Errore pull Supabase:", res.status, await res.text());
      return null;
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length || !rows[0].payload) return null;
    return { ...rows[0].payload, syncCode: cleanId };
  } catch (err) {
    console.error("Errore di rete Supabase (pull):", err);
    return null;
  }
}

async function refreshLinkedPartnerFromSupabase() {
  if (!state.partner.linked || !state.partner.syncCode?.toUpperCase().startsWith("SYNC-")) return;
  const data = await pullPartnerFromSupabase(state.partner.syncCode);
  if (!data) return;
  const cleanDays = getCleanSortedDays(data.periodDays);
  const lastISO =
    data.lastPeriodISO && parseISODate(data.lastPeriodISO)
      ? data.lastPeriodISO
      : cleanDays.length
        ? cleanDays[cleanDays.length - 1]
        : state.partner.lastPeriodISO;
  if (lastISO && !cleanDays.includes(lastISO)) {
    cleanDays.push(lastISO);
    cleanDays.sort();
  }
  state.partner = {
    ...state.partner,
    name: data.name || state.partner.name,
    hasCycle: Boolean(data.hasCycle),
    lastPeriodISO: lastISO,
    avgCycleLength: Math.min(50, Math.max(18, Number(data.avgCycleLength) || 28)),
    periodDays: cleanDays
  };
  saveState();
  updateNavigationVisibility();
  renderAll();
}

function pulseButtonSaved(btn, savedLabel = "✓ Salvato", originalLabel = "Salva") {
  if (!btn) return;
  if (btn._savedTimer) clearTimeout(btn._savedTimer);
  btn.textContent = savedLabel;
  btn.classList.add("is-saved");
  btn._savedTimer = setTimeout(() => {
    btn.textContent = originalLabel;
    btn.classList.remove("is-saved");
  }, 1400);
}

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function sanitizeCodeToken(name) {
  const clean = (name || "PARTNER")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 10);
  return clean || "PARTNER";
}

function getCleanSortedDays(daysArray) {
  return [...new Set(Array.isArray(daysArray) ? daysArray : [])]
    .filter((d) => Boolean(parseISODate(d)))
    .sort();
}

function getEffectiveLastPeriodISO() {
  const sorted = getCleanSortedDays(state.periodDays);
  return sorted.length ? sorted[sorted.length - 1] : "";
}

function getEffectiveAvgCycle() {
  const cycles = getCycles();
  return getCycleStats(cycles, state.avgCycleLength || 28).avgCycle;
}

// 1) Codice breve invito: CC-NOME-AAAAMMGG-DURATA-H/N
function generateShortInviteCode() {
  const token = sanitizeCodeToken(state.profile.name);
  const lastISO = getEffectiveLastPeriodISO();
  const compactDate = lastISO ? lastISO.replace(/-/g, "") : "00000000";
  const avg = Math.min(99, Math.max(15, Number(getEffectiveAvgCycle()) || 28));
  const flag = state.profile.userMode === "has-cycle" ? "H" : "N";
  return `CC-${token}-${compactDate}-${avg}-${flag}`;
}

// 2) Codice sincronizzato completo con giorni di flusso: CCS-<base64 compatto>
function generateSyncedCode() {
  const cleanDays = getCleanSortedDays(state.periodDays);
  if (state.profile.currentlyBleeding && !cleanDays.includes(todayISO)) {
    cleanDays.push(todayISO);
    cleanDays.sort();
  }
  const lastISO = cleanDays.length ? cleanDays[cleanDays.length - 1] : "";
  const avg = Math.min(50, Math.max(18, Number(getEffectiveAvgCycle()) || 28));
  const compactPayload = {
    n: state.profile.name || "Partner",
    c: state.profile.userMode === "has-cycle" ? 1 : 0,
    l: lastISO,
    a: avg,
    d: cleanDays.map((iso) => iso.replace(/-/g, ""))
  };
  return `CCS-${encodeBase64Utf8(JSON.stringify(compactPayload))}`;
}

function persistMyShareCode(code) {
  state.myShareCode = code;
  saveState();
  const input = document.getElementById("couple-code-input");
  if (input) input.value = state.myShareCode;
}

function decodeCouplePayload(rawText) {
  const trimmedRaw = (rawText || "").trim();
  if (!trimmedRaw) return null;

  if (trimmedRaw.toUpperCase().startsWith("CCS-")) {
    const encodedPart = trimmedRaw.slice(4);
    const obj = JSON.parse(decodeBase64Utf8(encodedPart));
    const days = Array.isArray(obj.d)
      ? obj.d
          .map((s) =>
            typeof s === "string" && /^\d{8}$/.test(s)
              ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
              : s
          )
          .filter((d) => Boolean(parseISODate(d)))
      : [];
    const sortedDays = getCleanSortedDays(days);
    const lastISO =
      obj.l && parseISODate(obj.l)
        ? obj.l
        : sortedDays.length
          ? sortedDays[sortedDays.length - 1]
          : "";
    if (lastISO && !sortedDays.includes(lastISO)) {
      sortedDays.push(lastISO);
      sortedDays.sort();
    }
    return {
      name: obj.n || "Partner",
      hasCycle: Boolean(obj.c),
      lastPeriodISO: lastISO,
      avgCycleLength: Math.min(50, Math.max(18, Number(obj.a) || 28)),
      periodDays: sortedDays,
      syncCode: trimmedRaw
    };
  }

  const upper = trimmedRaw.toUpperCase();
  const shortMatch = /^CC-([A-Z0-9]{1,12})-(\d{8})-(\d{2})-([HN])$/.exec(upper);
  if (shortMatch) {
    const [, rawName, rawDate, rawAvg, rawFlag] = shortMatch;
    let lastPeriodISO = "";
    if (rawDate !== "00000000") {
      const formatted = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
      if (parseISODate(formatted)) {
        lastPeriodISO = formatted;
      }
    }
    const avgCycleLength = Math.min(50, Math.max(18, Number(rawAvg) || 28));
    const hasCycle = rawFlag === "H";
    const formattedName = rawName.charAt(0) + rawName.slice(1).toLowerCase();
    return {
      name: formattedName,
      hasCycle,
      lastPeriodISO,
      avgCycleLength,
      periodDays: lastPeriodISO ? [lastPeriodISO] : [],
      syncCode: upper
    };
  }

  if (trimmedRaw.startsWith("{")) {
    const parsed = JSON.parse(trimmedRaw);
    return { ...parsed, syncCode: trimmedRaw };
  }
  const decodedObj = JSON.parse(decodeBase64Utf8(trimmedRaw));
  return { ...decodedObj, syncCode: trimmedRaw };
}

function getCyclesFromDays(daysArray) {
  const sorted = getCleanSortedDays(daysArray);
  if (!sorted.length) return [];

  const blocks = [];
  for (const iso of sorted) {
    const date = parseISODate(iso);
    const last = blocks[blocks.length - 1];
    if (!last) {
      blocks.push({ start: date, end: date, days: [iso] });
    } else if (diffDays(last.end, date) <= 2) {
      last.end = date;
      last.days.push(iso);
    } else {
      blocks.push({ start: date, end: date, days: [iso] });
    }
  }

  blocks.reverse();

  return blocks.map((block, idx) => {
    const flowDuration = diffDays(block.start, block.end) + 1;
    let cycleLength = null;
    if (idx < blocks.length - 1) {
      const len = diffDays(blocks[idx + 1].start, block.start);
      if (len >= 15 && len <= 60) cycleLength = len;
    }
    return { start: block.start, end: block.end, flowDuration, cycleLength };
  });
}

function getCycles() {
  return getCyclesFromDays(state.periodDays);
}

function getCycleStats(cycles, fallbackAvg = 28) {
  const lengths = cycles.map((c) => c.cycleLength).filter((n) => typeof n === "number");
  const avgCycle = lengths.length
    ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length)
    : fallbackAvg;
  const avgPeriod = cycles.length
    ? Math.max(1, Math.round(cycles.reduce((a, c) => a + c.flowDuration, 0) / cycles.length))
    : 5;
  return { avgCycle, avgPeriod };
}

// Previsione estesa ad almeno 6 mesi (10 cicli totali: 1 precedente + corrente + 8 futuri)
function buildPredictionsFromStart(anchorStart, avgCycle, avgPeriod) {
  const safeAvgCycle = Math.min(50, Math.max(18, Number(avgCycle) || 28));
  const safeAvgPeriod = Math.min(10, Math.max(3, Number(avgPeriod) || 5));

  if (!anchorStart) {
    return {
      hasData: false,
      currentCycleStart: null,
      nextStart: null,
      daysUntilNext: null,
      cycleDay: null,
      predictedSet: new Set(),
      ovulationSet: new Set(),
      lutealSet: new Set(),
      ovulationISO: null
    };
  }

  let currentCycleStart = new Date(
    anchorStart.getFullYear(),
    anchorStart.getMonth(),
    anchorStart.getDate()
  );
  while (diffDays(currentCycleStart, today) >= safeAvgCycle) {
    currentCycleStart = addDays(currentCycleStart, safeAvgCycle);
  }
  while (diffDays(today, currentCycleStart) > safeAvgCycle) {
    currentCycleStart = addDays(currentCycleStart, -safeAvgCycle);
  }

  let nextStart = addDays(currentCycleStart, safeAvgCycle);
  while (diffDays(today, nextStart) < 0) {
    currentCycleStart = nextStart;
    nextStart = addDays(currentCycleStart, safeAvgCycle);
  }

  const daysUntilNext = diffDays(today, nextStart);
  const cycleDay = Math.max(1, diffDays(currentCycleStart, today) + 1);

  const predictedSet = new Set();
  const ovulationSet = new Set();
  const lutealSet = new Set();

  const cyclesToProject = 10;
  const baseStart = addDays(currentCycleStart, -safeAvgCycle);
  let primaryOvulationISO = null;

  for (let idx = 0; idx < cyclesToProject; idx++) {
    const cStart = addDays(baseStart, idx * safeAvgCycle);
    const cNext = addDays(cStart, safeAvgCycle);

    for (let i = 0; i < safeAvgPeriod; i++) {
      predictedSet.add(toISODate(addDays(cStart, i)));
    }

    const ovDate = addDays(cNext, -14);
    const ovISO = toISODate(ovDate);
    ovulationSet.add(ovISO);
    if (idx === 1 || idx === 2) {
      primaryOvulationISO = ovISO;
    }

    for (let d = addDays(ovDate, 1); diffDays(d, cNext) > 0; d = addDays(d, 1)) {
      lutealSet.add(toISODate(d));
    }
  }

  return {
    hasData: true,
    currentCycleStart,
    nextStart,
    daysUntilNext,
    cycleDay,
    predictedSet,
    ovulationSet,
    lutealSet,
    ovulationISO: primaryOvulationISO
  };
}

function getDayPhaseInfo(iso, periodSet, pred) {
  if (periodSet.has(iso)) {
    return { code: "period", label: "Mestruale (flusso)" };
  }
  if (!pred || !pred.hasData) {
    return { code: "none", label: "Nessuna fase stimata" };
  }
  if (pred.ovulationSet.has(iso)) {
    return { code: "ovulation", label: "Ovulazione stimata" };
  }
  if (pred.predictedSet.has(iso)) {
    return { code: "predicted", label: "Flusso stimato" };
  }
  if (pred.lutealSet.has(iso)) {
    return { code: "luteal", label: "Fase luteale" };
  }
  return { code: "follicular", label: "Fase follicolare" };
}

// TEMA
function applyTheme(themeName) {
  const validTheme = themeName || "rose";
  state.theme = validTheme;
  document.documentElement.setAttribute("data-theme", validTheme);
  document.querySelectorAll(".theme-swatch").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeChoice === validTheme);
  });
  saveState();
}

document.querySelectorAll(".theme-swatch").forEach((btn) => {
  btn.addEventListener("click", () => applyTheme(btn.dataset.themeChoice));
});

// NAVIGAZIONE & VISIBILITA' SCHEDE
function switchTab(targetId) {
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.target === targetId);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === targetId);
  });
  if (targetId === "view-partner-cycle") {
    refreshLinkedPartnerFromSupabase();
  }
}

function updateNavigationVisibility() {
  const userHasCycle = state.profile.userMode === "has-cycle";
  const partnerHasCycle = state.partner.linked && state.partner.hasCycle;

  const navMyCycle = document.getElementById("nav-my-cycle");
  const navPartner = document.getElementById("nav-partner-cycle");

  if (!userHasCycle && partnerHasCycle) {
    navMyCycle.style.display = "none";
    navPartner.style.display = "flex";
    const activeTab = document.querySelector(".tab-panel.active")?.id;
    if (activeTab === "view-my-cycle") {
      switchTab("view-partner-cycle");
    }
  } else {
    navMyCycle.style.display = "flex";
    navPartner.style.display = partnerHasCycle ? "flex" : "none";
    const activeTab = document.querySelector(".tab-panel.active")?.id;
    if (activeTab === "view-partner-cycle" && !partnerHasCycle) {
      switchTab("view-my-cycle");
    }
  }
}

document.querySelectorAll(".nav-item").forEach((navBtn) => {
  navBtn.addEventListener("click", () => switchTab(navBtn.dataset.target));
});

// QUESTIONARIO A POPUP STEP-BY-STEP
const onboardingModal = document.getElementById("onboarding-modal");
const wizardSteps = [...document.querySelectorAll(".wizard-step")];
const prevBtn = document.getElementById("wizard-prev-btn");
const nextBtn = document.getElementById("wizard-next-btn");
const submitBtn = document.getElementById("wizard-submit-btn");

const stepMeta = [
  {
    kicker: "Passo 1 · Profilo",
    title: "Come ti chiami?",
    subtitle: "Inserisci il tuo nome e, se vuoi, pronomi ed età.",
    hint: "Iniziamo dal tuo profilo"
  },
  {
    kicker: "Passo 2 · Modalità",
    title: "Come vuoi usare l'app?",
    subtitle: "Puoi seguire il tuo ciclo oppure affiancare un* partner.",
    hint: "Stai personalizzando l'app"
  },
  {
    kicker: "Passo 3 · Punto di partenza",
    title: "Ultima data e stato attuale",
    subtitle: "Serve per creare una prima stima senza importare dati.",
    hint: "Il tuo profilo è quasi pronto"
  },
  {
    kicker: "Passo 4 · Coppia",
    title: "Collegamento partner",
    subtitle: "Puoi collegare un* partner ora o farlo più tardi.",
    hint: "Il tuo profilo è quasi pronto · Ultimo step"
  }
];

let currentWizardStep = 0;

function renderWizardStep() {
  const total = wizardSteps.length;
  wizardSteps.forEach((el, idx) => {
    el.classList.toggle("active", idx === currentWizardStep);
  });

  const meta = stepMeta[currentWizardStep] || stepMeta[0];
  document.getElementById("wizard-kicker").textContent = meta.kicker;
  document.getElementById("onboarding-title").textContent = meta.title;
  document.getElementById("onboarding-subtitle").textContent = meta.subtitle;
  document.getElementById("wizard-progress-label").textContent = `Passo ${currentWizardStep + 1} di ${total}`;
  document.getElementById("wizard-encouragement").textContent = meta.hint;

  const pct = ((currentWizardStep + 1) / total) * 100;
  document.getElementById("wizard-progress-fill").style.width = `${pct}%`;
  document.getElementById("wizard-progressbar").setAttribute("aria-valuenow", String(currentWizardStep + 1));

  prevBtn.style.visibility = currentWizardStep === 0 ? "hidden" : "visible";
  const isLast = currentWizardStep === total - 1;
  nextBtn.style.display = isLast ? "none" : "inline-flex";
  submitBtn.style.display = isLast ? "inline-flex" : "none";
}

function toggleOnboardingPartnerNameField() {
  const partnerMode = document.getElementById("ob-partner-mode")?.value || "none";
  const partnerNameInput = document.getElementById("ob-partner-name");
  if (!partnerNameInput) return;
  const hasPartner = partnerMode === "has-cycle" || partnerMode === "no-cycle";
  partnerNameInput.style.display = hasPartner ? "" : "none";
  if (!hasPartner) {
    partnerNameInput.value = "";
  }
}

function toggleOnboardingCycleFields() {
  const mode = document.querySelector('input[name="userMode"]:checked')?.value;
  const hasCycle = mode === "has-cycle";
  document.getElementById("ob-period-section").style.display = hasCycle ? "flex" : "none";
  document.getElementById("ob-no-cycle-note").style.display = hasCycle ? "none" : "block";
  document.getElementById("ob-partner-has-cycle-group").style.display = hasCycle ? "flex" : "none";
  document.getElementById("ob-partner-only-group").style.display = hasCycle ? "none" : "flex";
  toggleOnboardingPartnerNameField();
}

function openOnboarding() {
  currentWizardStep = 0;
  const mode = state.profile.userMode || "has-cycle";

  document.getElementById("ob-name").value = state.profile.name || "";
  document.getElementById("ob-pronouns").value = state.profile.pronouns || "";
  document.getElementById("ob-age").value = state.profile.age || "";
  document.getElementById("ob-currently-bleeding").checked = state.periodDays.includes(todayISO);

  document.querySelectorAll('input[name="userMode"]').forEach((r) => {
    r.checked = r.value === mode;
  });

  const latestPeriod = getEffectiveLastPeriodISO();
  setItalianDateFieldValue("ob-last-period", latestPeriod);

  if (mode === "has-cycle") {
    document.getElementById("ob-partner-mode").value = state.partner.linked
      ? state.partner.hasCycle
        ? "has-cycle"
        : "no-cycle"
      : "none";
    document.getElementById("ob-partner-name").value = state.partner.name || "";
  } else {
    document.getElementById("ob-partner-only-name").value = state.partner.name || "";
    setItalianDateFieldValue("ob-partner-only-last-period", state.partner.lastPeriodISO || "");
  }

  toggleOnboardingCycleFields();
  toggleOnboardingPartnerNameField();
  renderWizardStep();
  onboardingModal.classList.add("open");
}

document.querySelectorAll('input[name="userMode"]').forEach((r) => {
  r.addEventListener("change", toggleOnboardingCycleFields);
});

document.getElementById("ob-partner-mode").addEventListener("change", toggleOnboardingPartnerNameField);

nextBtn.addEventListener("click", () => {
  if (currentWizardStep === 0) {
    const nameInput = document.getElementById("ob-name");
    if (!nameInput.value.trim()) {
      nameInput.reportValidity();
      return;
    }
  }
  if (currentWizardStep < wizardSteps.length - 1) {
    currentWizardStep += 1;
    renderWizardStep();
  }
});

prevBtn.addEventListener("click", () => {
  if (currentWizardStep > 0) {
    currentWizardStep -= 1;
    renderWizardStep();
  }
});

document.getElementById("onboarding-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const nameInput = document.getElementById("ob-name");
  const name = nameInput.value.trim();
  if (!name) {
    currentWizardStep = 0;
    renderWizardStep();
    nameInput.reportValidity();
    return;
  }

  const pronouns = document.getElementById("ob-pronouns").value.trim();
  const age = document.getElementById("ob-age").value.trim();
  const userMode = document.querySelector('input[name="userMode"]:checked')?.value || "has-cycle";
  const lastPeriod = getItalianDateFieldISO("ob-last-period");
  const currentlyBleeding = document.getElementById("ob-currently-bleeding").checked;

  state.profile = { name, pronouns, age, userMode, currentlyBleeding };

  if (userMode === "has-cycle") {
    if (lastPeriod && parseISODate(lastPeriod) && !state.periodDays.includes(lastPeriod)) {
      state.periodDays.push(lastPeriod);
    }
    if (currentlyBleeding && !state.periodDays.includes(todayISO)) {
      state.periodDays.push(todayISO);
    }
    state.periodDays = getCleanSortedDays(state.periodDays);

    const partnerMode = document.getElementById("ob-partner-mode").value;
    const partnerName = document.getElementById("ob-partner-name").value.trim();
    if (partnerMode === "none") {
      state.partner.linked = false;
    } else {
      state.partner.linked = true;
      state.partner.hasCycle = partnerMode === "has-cycle";
      if (partnerName) state.partner.name = partnerName;
    }
  } else {
    const pOnlyName = document.getElementById("ob-partner-only-name").value.trim();
    const pOnlyLast = getItalianDateFieldISO("ob-partner-only-last-period");
    state.partner.linked = true;
    state.partner.hasCycle = true;
    if (pOnlyName) state.partner.name = pOnlyName;
    if (pOnlyLast && parseISODate(pOnlyLast)) {
      state.partner.lastPeriodISO = pOnlyLast;
      state.partner.periodDays = getCleanSortedDays([...(state.partner.periodDays || []), pOnlyLast]);
    }
  }

  state.profileCompleted = true;
  state.myShareCode = ensureMySyncId();
  saveState();
  pushMyDataToSupabase();
  onboardingModal.classList.remove("open");
  updateNavigationVisibility();
  renderAll();
});

document.getElementById("edit-profile-btn").addEventListener("click", openOnboarding);

// MODALE CONFERMA CANCELLAZIONE ACCOUNT
const deleteAccountModal = document.getElementById("delete-account-modal");
const cancelDeleteAccountBtn = document.getElementById("cancel-delete-account-btn");
const confirmDeleteAccountBtn = document.getElementById("confirm-delete-account-btn");

function openDeleteAccountModal() {
  onboardingModal.classList.remove("open");
  deleteAccountModal.classList.add("open");
  cancelDeleteAccountBtn.focus();
}

function closeDeleteAccountModal() {
  deleteAccountModal.classList.remove("open");
}

document.getElementById("reset-data-btn").addEventListener("click", openDeleteAccountModal);
cancelDeleteAccountBtn.addEventListener("click", closeDeleteAccountModal);

deleteAccountModal.addEventListener("click", (e) => {
  if (e.target === deleteAccountModal) {
    closeDeleteAccountModal();
  }
});

// MODALE NOTIFICA IN-APP (STESSO STILE DI CANCELLAZIONE ACCOUNT)
const appNoticeModal = document.getElementById("app-notice-modal");
const appNoticeBadge = document.getElementById("app-notice-badge");
const appNoticeTitle = document.getElementById("app-notice-title");
const appNoticeMessage = document.getElementById("app-notice-message");
const closeAppNoticeBtn = document.getElementById("close-app-notice-btn");

function openNoticeModal({ badge = "Notifica", title = "Avviso", message = "", buttonLabel = "Ok" }) {
  appNoticeBadge.textContent = badge;
  appNoticeTitle.textContent = title;
  appNoticeMessage.textContent = message;
  closeAppNoticeBtn.textContent = buttonLabel;
  appNoticeModal.classList.add("open");
  closeAppNoticeBtn.focus();
}

function closeNoticeModal() {
  appNoticeModal.classList.remove("open");
}

closeAppNoticeBtn.addEventListener("click", closeNoticeModal);

appNoticeModal.addEventListener("click", (e) => {
  if (e.target === appNoticeModal) {
    closeNoticeModal();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (deleteAccountModal.classList.contains("open")) {
      closeDeleteAccountModal();
    }
    if (appNoticeModal.classList.contains("open")) {
      closeNoticeModal();
    }
  }
});

confirmDeleteAccountBtn.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  state = cloneDefaultState();
  currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  partnerMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedDateISO = todayISO;
  historyYear = today.getFullYear();
  closeDeleteAccountModal();
  applyTheme("rose");
  updateNavigationVisibility();
  renderAll();
  openOnboarding();
});

// RENDER COMPLETO
function renderAll() {
  renderHeaderAndProfile();
  const cycles = getCycles();
  const { avgCycle, avgPeriod } = getCycleStats(cycles, state.avgCycleLength);
  const lastStart = cycles.length ? cycles[0].start : parseISODate(getEffectiveLastPeriodISO());
  const pred = buildPredictionsFromStart(lastStart, avgCycle, avgPeriod);

  document.getElementById("calendar-month-label").textContent = formatMonthYear(currentMonth);
  renderMyBanner(pred);
  renderCalendarGrid(
    document.getElementById("calendar-days-grid"),
    currentMonth,
    pred,
    new Set(state.periodDays),
    true
  );
  renderSelectedDayForm(pred);
  renderYearlyHistoryGrid({
    titleEl: document.getElementById("cycle-history-title"),
    listEl: document.getElementById("cycle-history-list"),
    summaryEl: document.getElementById("cycle-stats-summary"),
    daysArray: state.periodDays,
    cycles,
    avgCycle
  });
  renderPartnerSection();

  if (state.profileCompleted && !state.mySyncId) {
    ensureMySyncId();
  }
  if (!state.myShareCode) {
    state.myShareCode = state.mySyncId || generateSyncedCode();
    saveState();
  }
  document.getElementById("couple-code-input").value = state.mySyncId || state.myShareCode;
  document.getElementById("connect-partner-code").value = state.partner.syncCode || "";
}

function renderHeaderAndProfile() {
  const { name, pronouns, age, userMode } = state.profile;
  document.getElementById("header-title").textContent = name ? `Ciao, ${name}` : "Cycle Calendar";
  const metaParts = [
    pronouns,
    age ? `${age} anni` : "",
    userMode === "partner-only" ? "Partner" : "Ciclo"
  ]
    .filter(Boolean)
    .join(" · ");
  document.getElementById("header-subtitle").textContent = metaParts || "Locale e privato";

  document.getElementById("profile-summary-text").textContent = name
    ? `${name}${pronouns ? ` (${pronouns})` : ""}${age ? `, ${age} anni` : ""} · ${
        userMode === "partner-only" ? "Modalità partner" : "Tracking ciclo attivo"
      }`
    : "Non configurato";
}

function renderMyBanner(pred) {
  const badgeEl = document.getElementById("my-phase-badge");
  const headlineEl = document.getElementById("my-countdown-headline");
  const subEl = document.getElementById("my-countdown-subtext");

  if (!pred.hasData) {
    badgeEl.textContent = "Stima iniziale";
    headlineEl.innerHTML = `Segna l'ultimo ciclo o tocca <strong>Giorno di flusso</strong>`;
    subEl.textContent = "Appena inserisci una data compariranno fasi, ovulazione e previsione (6+ mesi)";
    return;
  }

  const todayPhase = getDayPhaseInfo(todayISO, new Set(state.periodDays), pred);
  badgeEl.textContent = todayPhase.label;

  if (pred.daysUntilNext > 1) {
    headlineEl.innerHTML = `Prossimo ciclo tra <strong>${pred.daysUntilNext} giorni</strong>`;
  } else if (pred.daysUntilNext === 1) {
    headlineEl.innerHTML = `Prossimo ciclo <strong>domani</strong>`;
  } else if (pred.daysUntilNext === 0) {
    headlineEl.innerHTML = `Prossimo ciclo stimato <strong>oggi</strong>`;
  } else {
    headlineEl.innerHTML = `Stima superata da <strong>${Math.abs(pred.daysUntilNext)} giorni</strong>`;
  }

  const ovText = pred.ovulationISO
    ? ` · Ovulazione: ${formatShortDate(parseISODate(pred.ovulationISO))}`
    : "";
  subEl.textContent = `Prossimo flusso: ${formatShortDate(pred.nextStart)}${ovText} · Previsione 6+ mesi attiva`;
}

function renderCalendarGrid(gridEl, monthDate, pred, periodSet, interactive) {
  gridEl.innerHTML = "";
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7;

  for (let i = 0; i < startWeekday; i++) {
    const empty = document.createElement("span");
    empty.className = "day-cell empty";
    gridEl.appendChild(empty);
  }

  for (let day = 1; day <= lastDay.getDate(); day++) {
    const iso = toISODate(new Date(year, month, day));
    const log = state.dailyLogs[iso];
    const hasLog = Boolean(
      interactive && log && ((log.symptoms && log.symptoms.length) || (log.notes && log.notes.trim()))
    );
    const phaseInfo = getDayPhaseInfo(iso, periodSet, pred);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-cell";
    btn.title = `${formatShortDate(new Date(year, month, day))} — ${phaseInfo.label}`;

    if (phaseInfo.code === "period") {
      btn.classList.add("is-period");
    } else if (phaseInfo.code === "ovulation") {
      btn.classList.add("is-ovulation");
    } else if (phaseInfo.code === "predicted") {
      btn.classList.add("is-predicted");
    } else if (phaseInfo.code === "luteal") {
      btn.classList.add("is-luteal");
    } else if (phaseInfo.code === "follicular") {
      btn.classList.add("is-follicular");
    }

    if (iso === todayISO) btn.classList.add("is-today");
    if (interactive && iso === selectedDateISO) btn.classList.add("is-selected");

    const num = document.createElement("span");
    num.className = "day-num";
    num.textContent = String(day);
    btn.appendChild(num);

    // Lineetta sotto il numero solo per follicolare e luteale
    if (phaseInfo.code === "follicular" || phaseInfo.code === "luteal") {
      const bar = document.createElement("span");
      bar.className = "phase-bar";
      bar.setAttribute("aria-hidden", "true");
      btn.appendChild(bar);
    }

    if (hasLog) {
      const dot = document.createElement("i");
      dot.className = "note-dot";
      btn.appendChild(dot);
    }

    if (interactive) {
      btn.addEventListener("click", () => {
        selectedDateISO = iso;
        renderCalendarGrid(gridEl, currentMonth, pred, periodSet, true);
        renderSelectedDayForm(pred);
      });
    }

    gridEl.appendChild(btn);
  }
}

function renderSelectedDayForm(pred) {
  const titleEl = document.getElementById("selected-day-title");
  const phaseEl = document.getElementById("selected-day-phase");
  const periodBtn = document.getElementById("toggle-period-btn");
  const dateObj = parseISODate(selectedDateISO) || today;
  const formatted = formatItalianDate(dateObj);
  titleEl.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  periodBtn.setAttribute("aria-pressed", String(state.periodDays.includes(selectedDateISO)));

  const phaseInfo = getDayPhaseInfo(selectedDateISO, new Set(state.periodDays), pred);
  phaseEl.textContent = `Giorno selezionato · ${phaseInfo.label}`;

  const log = state.dailyLogs[selectedDateISO] || {
    symptoms: [],
    flowLevel: "",
    mood: "sereno",
    notes: ""
  };

  document.querySelectorAll('input[name="symptoms"]').forEach((cb) => {
    cb.checked = Array.isArray(log.symptoms) && log.symptoms.includes(cb.value);
  });
  document.getElementById("flow-level").value = log.flowLevel || "";
  document.getElementById("mood").value = log.mood || "sereno";
  document.getElementById("notes").value = log.notes || "";
}

// STORICO ANNUALE GENNAIO - DICEMBRE
document.getElementById("prev-history-year-btn").addEventListener("click", () => {
  historyYear -= 1;
  renderAll();
});

document.getElementById("next-history-year-btn").addEventListener("click", () => {
  historyYear += 1;
  renderAll();
});

document.getElementById("prev-partner-history-year-btn").addEventListener("click", () => {
  historyYear -= 1;
  renderAll();
});

document.getElementById("next-partner-history-year-btn").addEventListener("click", () => {
  historyYear += 1;
  renderAll();
});

function renderYearlyHistoryGrid({ titleEl, listEl, summaryEl, daysArray, cycles, avgCycle, prefixLabel = "Storico ciclo" }) {
  titleEl.textContent = `${prefixLabel} per anno ${historyYear}`;

  const yearPrefix = `${historyYear}-`;
  const yearPeriodDays = getCleanSortedDays(daysArray).filter((iso) => iso.startsWith(yearPrefix));

  const yearCycles = (cycles || []).filter(
    (c) => c.start.getFullYear() === historyYear || c.end.getFullYear() === historyYear
  );

  summaryEl.textContent = yearPeriodDays.length
    ? `${yearPeriodDays.length} ${yearPeriodDays.length === 1 ? "giorno" : "giorni"} · Media ${avgCycle} gg`
    : `Nessun flusso · Media ${avgCycle} gg`;

  listEl.innerHTML = "";

  for (let m = 0; m < 12; m++) {
    const monthDays = yearPeriodDays.filter((iso) => {
      const d = parseISODate(iso);
      return d && d.getMonth() === m;
    });

    const monthCycles = yearCycles.filter(
      (c) => c.start.getMonth() === m || (c.start.getFullYear() < historyYear && m === 0)
    );

    const monthLabel = new Date(historyYear, m, 1).toLocaleDateString("it-IT", {
      month: "long"
    });
    const capitalizedMonth = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

    const card = document.createElement("div");
    card.className = `history-month-card${monthDays.length ? " has-activity" : ""}`;

    const top = document.createElement("div");
    top.className = "history-month-top";

    const nameSpan = document.createElement("span");
    nameSpan.className = "history-month-name";
    nameSpan.textContent = capitalizedMonth;

    const countSpan = document.createElement("span");
    countSpan.className = "history-month-count";
    countSpan.textContent = monthDays.length ? `${monthDays.length} gg` : "—";

    top.appendChild(nameSpan);
    top.appendChild(countSpan);

    const detail = document.createElement("div");
    detail.className = "history-month-detail";

    if (!monthDays.length) {
      detail.textContent = "Nessun giorno di flusso registrato";
    } else {
      const dayNums = monthDays.map((iso) => parseISODate(iso).getDate());
      const cycleLenInfo = monthCycles
        .map((c) => c.cycleLength)
        .filter((n) => typeof n === "number");
      const lenText = cycleLenInfo.length ? ` · Ciclo ${cycleLenInfo[0]} gg` : "";
      detail.textContent = `Giorni ${dayNums.join(", ")}${lenText}`;
    }

    card.appendChild(top);
    card.appendChild(detail);

    if (monthDays.length) {
      const bars = document.createElement("div");
      bars.className = "history-month-bars";
      const seg = document.createElement("span");
      seg.className = "history-flow-seg";
      seg.style.width = `${Math.min(100, monthDays.length * 14)}%`;
      bars.appendChild(seg);
      card.appendChild(bars);
    }

    listEl.appendChild(card);
  }
}

function getPartnerDaysList(partner) {
  const list = getCleanSortedDays(partner.periodDays);
  if (partner.lastPeriodISO && parseISODate(partner.lastPeriodISO) && !list.includes(partner.lastPeriodISO)) {
    list.push(partner.lastPeriodISO);
    list.sort();
  }
  return list;
}

function renderPartnerSection() {
  const p = state.partner;
  const pName = p.name || "Partner";
  document.getElementById("partner-calendar-title").textContent = `Calendario di ${pName}`;
  document.getElementById("partner-edit-name").value = p.name || "";
  setItalianDateFieldValue("partner-last-period", p.lastPeriodISO || "");
  document.getElementById("partner-avg-cycle").value = p.avgCycleLength || 28;
  document.getElementById("saved-partner-code-label").textContent = p.syncCode
    ? `Codice partner salvato: ${p.syncCode}`
    : "Codice partner salvato: nessuno";

  const badge = document.getElementById("partner-phase-badge");
  const headline = document.getElementById("partner-countdown-headline");
  const sub = document.getElementById("partner-countdown-subtext");
  const grid = document.getElementById("partner-days-grid");

  document.getElementById("partner-month-label").textContent = formatMonthYear(partnerMonth);

  const pDaysList = getPartnerDaysList(p);
  const pCycles = getCyclesFromDays(pDaysList);
  const pAvg = Math.min(50, Math.max(18, Number(p.avgCycleLength) || 28));

  renderYearlyHistoryGrid({
    titleEl: document.getElementById("partner-history-title"),
    listEl: document.getElementById("partner-history-list"),
    summaryEl: document.getElementById("partner-stats-summary"),
    daysArray: p.linked && p.hasCycle ? pDaysList : [],
    cycles: p.linked && p.hasCycle ? pCycles : [],
    avgCycle: pAvg,
    prefixLabel: `Storico ${pName}`
  });

  if (!p.linked) {
    badge.textContent = "Non collegato";
    headline.innerHTML = `Collega un* <strong>partner</strong>`;
    sub.textContent = "Inserisci il codice del/della partner o la data ultimo ciclo qui sotto";
    grid.innerHTML = "";
    return;
  }

  if (!p.hasCycle) {
    badge.textContent = "Partner senza ciclo";
    headline.innerHTML = `<strong>${pName}</strong> è collegat*`;
    sub.textContent = "Modalità partner attiva senza calendario mestruale";
    grid.innerHTML = "";
    return;
  }

  const startDate = pCycles.length
    ? pCycles[0].start
    : parseISODate(p.lastPeriodISO || (pDaysList.length ? pDaysList[pDaysList.length - 1] : ""));
  const pAvgPeriod = pCycles.length
    ? Math.max(3, Math.round(pCycles.reduce((a, c) => a + c.flowDuration, 0) / pCycles.length))
    : 5;
  const pPred = buildPredictionsFromStart(startDate, pAvg, pAvgPeriod);

  const pPeriodSet = new Set(pDaysList);
  const pTodayPhase = getDayPhaseInfo(todayISO, pPeriodSet, pPred);
  const bleedingToday = pPeriodSet.has(todayISO);

  badge.textContent = bleedingToday
    ? "Flusso attivo oggi"
    : pPred.hasData
      ? pTodayPhase.label
      : `Ciclo di ${pName}`;

  if (!pPred.hasData) {
    headline.innerHTML = `Inserisci l'ultimo ciclo di <strong>${pName}</strong>`;
    sub.textContent = "Avrai subito la stima del prossimo ciclo (6+ mesi)";
  } else if (bleedingToday) {
    headline.innerHTML = `<strong>${pName}</strong> ha il flusso segnato oggi`;
    sub.textContent = `Prossimo flusso stimato: ${formatShortDate(pPred.nextStart)} · Previsione 6+ mesi attiva`;
  } else if (pPred.daysUntilNext > 1) {
    headline.innerHTML = `Prossimo ciclo di ${pName} tra <strong>${pPred.daysUntilNext} giorni</strong>`;
    sub.textContent = `Prossimo flusso: ${formatShortDate(pPred.nextStart)} · Previsione 6+ mesi attiva`;
  } else if (pPred.daysUntilNext === 1) {
    headline.innerHTML = `Prossimo ciclo di ${pName} <strong>domani</strong>`;
    sub.textContent = `Prossimo flusso: ${formatShortDate(pPred.nextStart)} · Previsione 6+ mesi attiva`;
  } else if (pPred.daysUntilNext === 0) {
    headline.innerHTML = `Prossimo ciclo di ${pName} stimato <strong>oggi</strong>`;
    sub.textContent = `Media ${pAvg} giorni · Previsione 6+ mesi attiva`;
  } else {
    headline.innerHTML = `Stima di ${pName} superata da <strong>${Math.abs(pPred.daysUntilNext)} giorni</strong>`;
    sub.textContent = `Ultima stima: ${formatShortDate(pPred.nextStart)} · Previsione 6+ mesi attiva`;
  }

  renderCalendarGrid(grid, partnerMonth, pPred, pPeriodSet, false);
}

// EVENTI CALENDARIO & GIORNO
document.getElementById("prev-month-btn").addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
  renderAll();
});

document.getElementById("next-month-btn").addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
  renderAll();
});

document.getElementById("prev-partner-month-btn").addEventListener("click", () => {
  partnerMonth = new Date(partnerMonth.getFullYear(), partnerMonth.getMonth() - 1, 1);
  renderPartnerSection();
});

document.getElementById("next-partner-month-btn").addEventListener("click", () => {
  partnerMonth = new Date(partnerMonth.getFullYear(), partnerMonth.getMonth() + 1, 1);
  renderPartnerSection();
});

document.getElementById("go-today-btn").addEventListener("click", () => {
  currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedDateISO = todayISO;
  renderAll();
});

document.getElementById("quick-log-btn").addEventListener("click", () => {
  currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedDateISO = todayISO;
  renderAll();
  document.getElementById("selected-day-card").scrollIntoView({ behavior: "smooth" });
});

document.getElementById("toggle-period-btn").addEventListener("click", () => {
  const idx = state.periodDays.indexOf(selectedDateISO);
  if (idx >= 0) state.periodDays.splice(idx, 1);
  else state.periodDays.push(selectedDateISO);
  state.periodDays = getCleanSortedDays(state.periodDays);
  state.avgCycleLength = getEffectiveAvgCycle();
  state.profile.currentlyBleeding = state.periodDays.includes(todayISO);
  state.myShareCode = state.profileCompleted ? ensureMySyncId() : generateSyncedCode();
  saveState();
  pushMyDataToSupabase();
  renderAll();
});

document.getElementById("daily-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const symptoms = [...document.querySelectorAll('input[name="symptoms"]:checked')].map((c) => c.value);
  const flowLevel = document.getElementById("flow-level").value;
  const mood = document.getElementById("mood").value;
  const notes = document.getElementById("notes").value.trim();

  if (flowLevel && !state.periodDays.includes(selectedDateISO)) {
    state.periodDays.push(selectedDateISO);
  }
  state.periodDays = getCleanSortedDays(state.periodDays);

  state.avgCycleLength = getEffectiveAvgCycle();
  state.profile.currentlyBleeding = state.periodDays.includes(todayISO);
  state.myShareCode = state.profileCompleted ? ensureMySyncId() : generateSyncedCode();
  state.dailyLogs[selectedDateISO] = { symptoms, flowLevel, mood, notes };
  saveState();
  pushMyDataToSupabase();
  renderAll();
  pulseButtonSaved(document.getElementById("save-day-btn"), "✓ Salvato", "Salva");
});

// PARTNER & COPPIA
document.getElementById("partner-quick-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const pName = document.getElementById("partner-edit-name").value.trim();
  const lastPeriodISO = getItalianDateFieldISO("partner-last-period");
  const avgCycleLength = Math.min(50, Math.max(18, Number(document.getElementById("partner-avg-cycle").value) || 28));

  state.partner.linked = true;
  state.partner.hasCycle = true;
  if (pName) state.partner.name = pName;
  if (lastPeriodISO && parseISODate(lastPeriodISO)) {
    state.partner.lastPeriodISO = lastPeriodISO;
    state.partner.periodDays = getCleanSortedDays([...(state.partner.periodDays || []), lastPeriodISO]);
  }
  state.partner.avgCycleLength = avgCycleLength;

  saveState();
  updateNavigationVisibility();
  renderAll();
  pulseButtonSaved(document.getElementById("save-partner-btn"), "✓ Aggiornato", "Aggiorna stima partner");
});

// 1) Copia codice cloud Supabase (SYNC-...)
document.getElementById("copy-code-btn").addEventListener("click", async () => {
  const code = ensureMySyncId();
  persistMyShareCode(code);
  const pushed = await pushMyDataToSupabase();
  try {
    await navigator.clipboard.writeText(code);
    openNoticeModal({
      badge: "Sincronizzazione",
      title: "Codice partner copiato",
      message: pushed
        ? `Il tuo codice ${code} è stato copiato negli appunti e sincronizzato online. Invialo al/alla partner per collegarvi.`
        : `Il codice ${code} è stato copiato negli appunti, ma la sincronizzazione online non è riuscita al momento: controlla la connessione.`
    });
  } catch {
    openNoticeModal({
      badge: "Sincronizzazione",
      title: "Copia il tuo codice",
      message: `Seleziona e copia manualmente il codice dalla casella: ${code}`
    });
  }
});

// 2) Copia codice snapshot offline completo (CCS-... con giorni di flusso)
document.getElementById("share-partner-snapshot-btn").addEventListener("click", async () => {
  const code = generateSyncedCode();
  try {
    await navigator.clipboard.writeText(code);
    openNoticeModal({
      badge: "Condivisione offline",
      title: "Codice sincronizzato copiato",
      message: "Il codice completo con i giorni di flusso è stato copiato negli appunti: invialo al/alla partner."
    });
  } catch {
    document.getElementById("connect-partner-code").value = code;
    openNoticeModal({
      badge: "Condivisione offline",
      title: "Codice pronto",
      message: "Copia il codice generato dalla casella e invialo al/alla partner."
    });
  }
});

document.getElementById("link-partner-btn").addEventListener("click", async () => {
  const raw = document.getElementById("connect-partner-code").value.trim();
  if (!raw) return;

  try {
    const isCloudCode = raw.toUpperCase().startsWith("SYNC-");
    const data = isCloudCode
      ? await pullPartnerFromSupabase(raw)
      : decodeCouplePayload(raw);

    if (!data) {
      openNoticeModal({
        badge: "Attenzione",
        title: "Codice non trovato",
        message: isCloudCode
          ? "Codice non trovato su Supabase. Assicurati che il/la partner abbia completato il profilo e sincronizzato."
          : "Il codice partner inserito non è valido."
      });
      return;
    }

    const cleanDays = getCleanSortedDays(data.periodDays);
    const lastISO =
      data.lastPeriodISO && parseISODate(data.lastPeriodISO)
        ? data.lastPeriodISO
        : cleanDays.length
          ? cleanDays[cleanDays.length - 1]
          : "";
    if (lastISO && !cleanDays.includes(lastISO)) {
      cleanDays.push(lastISO);
      cleanDays.sort();
    }

    state.partner = {
      linked: true,
      name: data.name || state.partner.name || "Partner",
      hasCycle: Boolean(data.hasCycle),
      lastPeriodISO: lastISO,
      avgCycleLength: Math.min(50, Math.max(18, Number(data.avgCycleLength) || 28)),
      periodDays: cleanDays,
      syncCode: data.syncCode || raw
    };
    partnerMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    saveState();
    updateNavigationVisibility();
    renderAll();
    if (state.partner.hasCycle) switchTab("view-partner-cycle");
  } catch {
    openNoticeModal({
      badge: "Attenzione",
      title: "Codice non valido",
      message: "Controlla di aver incollato correttamente l'intero codice del/della partner."
    });
  }
});

// EXPORT / IMPORT JSON
document.getElementById("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cycle-tracker-backup-${todayISO}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("import-file").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(String(reader.result));
      const base = cloneDefaultState();
      state = {
        ...base,
        ...imported,
        profile: { ...base.profile, ...(imported.profile || {}) },
        partner: { ...base.partner, ...(imported.partner || {}) },
        periodDays: Array.isArray(imported.periodDays) ? imported.periodDays : [],
        dailyLogs:
          imported.dailyLogs && typeof imported.dailyLogs === "object" ? imported.dailyLogs : {}
      };
      saveState();
      applyTheme(state.theme || "rose");
      updateNavigationVisibility();
      renderAll();
    } catch {
      openNoticeModal({
        badge: "Attenzione",
        title: "File non valido",
        message: "Il file selezionato non è un backup JSON valido."
      });
    } finally {
      e.target.value = "";
    }
  };
  reader.readAsText(file);
});

// AVVIO
initItalianDateInputs();
applyTheme(state.theme || "rose");
updateNavigationVisibility();
renderAll();
if (!state.profileCompleted) {
  openOnboarding();
} else {
  pushMyDataToSupabase();
}
refreshLinkedPartnerFromSupabase();

setInterval(() => {
  if (!document.hidden) {
    refreshLinkedPartnerFromSupabase();
  }
}, 15000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refreshLinkedPartnerFromSupabase();
  }
});