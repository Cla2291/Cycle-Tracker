const STORAGE_KEY = "cycle_calendar_v3";
const SUPABASE_REST_URL = "https://bwlgnqzyceqynabzcjsz.supabase.co/rest/v1/cycle_sync";
const SUPABASE_KEY = "sb_publishable_Gy97lfaRfRNB4nVHWlVEaw_LEkJ7HNZ";

const defaultState = {
  profileCompleted: false,
  colorMode: "light",
  accentColor: "rose",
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
    dailyLogs: {},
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
let partnerSelectedDateISO = todayISO;
let historyYear = today.getFullYear();

const SYMPTOM_LABELS = {
  crampi: "Crampi",
  "mal-di-testa": "Mal di testa",
  gonfiore: "Gonfiore",
  energia: "Alta energia",
  stanchezza: "Stanchezza"
};

const FLOW_LABELS = {
  lieve: "Flusso lieve",
  medio: "Flusso medio",
  abbondante: "Flusso abbondante"
};

const MOOD_LABELS = {
  sereno: "Umore: Sereno",
  energico: "Umore: Energico",
  sensibile: "Umore: Sensibile",
  stanco: "Umore: Stanco"
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw);
    const base = cloneDefaultState();
    let colorMode = parsed.colorMode === "dark" ? "dark" : "light";
    let accentColor = ["rose", "lavender", "sage", "ocean"].includes(parsed.accentColor)
      ? parsed.accentColor
      : "rose";
    if (!parsed.colorMode && parsed.theme) {
      if (parsed.theme === "dark") {
        colorMode = "dark";
      } else if (["rose", "lavender", "sage", "ocean"].includes(parsed.theme)) {
        accentColor = parsed.theme;
      }
    }
    return {
      ...base,
      ...parsed,
      colorMode,
      accentColor,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      partner: {
        ...base.partner,
        ...(parsed.partner || {}),
        dailyLogs:
          parsed.partner && parsed.partner.dailyLogs && typeof parsed.partner.dailyLogs === "object"
            ? parsed.partner.dailyLogs
            : {}
      },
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

function getCleanDailyLogs(rawLogs) {
  if (!rawLogs || typeof rawLogs !== "object") return {};
  const cleaned = {};
  for (const [iso, entry] of Object.entries(rawLogs)) {
    if (!parseISODate(iso) || !entry || typeof entry !== "object") continue;
    const symptoms = Array.isArray(entry.symptoms)
      ? entry.symptoms.filter((s) => typeof s === "string" && s.trim())
      : [];
    const flowLevel = typeof entry.flowLevel === "string" ? entry.flowLevel.trim() : "";
    const mood = typeof entry.mood === "string" && entry.mood.trim() ? entry.mood.trim() : "sereno";
    const notes = typeof entry.notes === "string" ? entry.notes.trim() : "";
    if (symptoms.length || flowLevel || notes || mood !== "sereno") {
      cleaned[iso] = { symptoms, flowLevel, mood, notes };
    }
  }
  return cleaned;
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
    periodDays: cleanDays,
    dailyLogs: getCleanDailyLogs(state.dailyLogs)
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
    periodDays: cleanDays,
    dailyLogs: getCleanDailyLogs(data.dailyLogs)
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
    d: cleanDays.map((iso) => iso.replace(/-/g, "")),
    g: getCleanDailyLogs(state.dailyLogs)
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
      dailyLogs: getCleanDailyLogs(obj.g),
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
// Finestra ovulatoria realistica di 5 giorni: da 3 giorni prima del picco fino a 1 giorno dopo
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
      avgCycle: safeAvgCycle,
      predictedSet: new Set(),
      ovulationSet: new Set(),
      ovulationPeakSet: new Set(),
      lutealSet: new Set(),
      ovulationISO: null,
      ovulationStartISO: null,
      ovulationEndISO: null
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
  const ovulationPeakSet = new Set();
  const lutealSet = new Set();

  const cyclesToProject = 10;
  const baseStart = addDays(currentCycleStart, -safeAvgCycle);
  let primaryOvulationISO = null;
  let primaryOvStartISO = null;
  let primaryOvEndISO = null;

  for (let idx = 0; idx < cyclesToProject; idx++) {
    const cStart = addDays(baseStart, idx * safeAvgCycle);
    const cNext = addDays(cStart, safeAvgCycle);

    for (let i = 0; i < safeAvgPeriod; i++) {
      predictedSet.add(toISODate(addDays(cStart, i)));
    }

    const ovPeakDate = addDays(cNext, -14);
    const ovStartDate = addDays(ovPeakDate, -3);
    const ovEndDate = addDays(ovPeakDate, 1);
    const ovPeakISO = toISODate(ovPeakDate);

    ovulationPeakSet.add(ovPeakISO);
    for (let d = new Date(ovStartDate); diffDays(d, ovEndDate) >= 0; d = addDays(d, 1)) {
      const iso = toISODate(d);
      if (!predictedSet.has(iso)) {
        ovulationSet.add(iso);
      }
    }

    if (!primaryOvulationISO && diffDays(today, ovEndDate) >= 0) {
      primaryOvulationISO = ovPeakISO;
      primaryOvStartISO = toISODate(ovStartDate);
      primaryOvEndISO = toISODate(ovEndDate);
    }

    for (let d = addDays(ovEndDate, 1); diffDays(d, cNext) > 0; d = addDays(d, 1)) {
      lutealSet.add(toISODate(d));
    }
  }

  return {
    hasData: true,
    currentCycleStart,
    nextStart,
    daysUntilNext,
    cycleDay,
    avgCycle: safeAvgCycle,
    predictedSet,
    ovulationSet,
    ovulationPeakSet,
    lutealSet,
    ovulationISO: primaryOvulationISO,
    ovulationStartISO: primaryOvStartISO,
    ovulationEndISO: primaryOvEndISO
  };
}

function getDayPhaseInfo(iso, periodSet, pred) {
  if (periodSet.has(iso)) {
    return {
      code: "period",
      label: "Mestruale (flusso)",
      detail: "Giorno di flusso registrato nel calendario"
    };
  }
  if (!pred || !pred.hasData) {
    return {
      code: "none",
      label: "Nessuna fase stimata",
      detail: "Registra un giorno di flusso per attivare la stima delle fasi"
    };
  }
  if (pred.predictedSet.has(iso)) {
    return {
      code: "predicted",
      label: "Flusso stimato",
      detail: "Inizio o prosecuzione stimata del flusso mestruale"
    };
  }
  if (pred.ovulationSet.has(iso)) {
    const isPeak = Boolean(pred.ovulationPeakSet && pred.ovulationPeakSet.has(iso));
    return {
      code: "ovulation",
      isPeak,
      label: isPeak ? "Ovulazione (picco)" : "Ovulazione",
      detail: isPeak
        ? "Giorno stimato di picco all'interno della finestra ovulatoria (5 giorni)"
        : "Finestra ovulatoria e giorni fertili stimati (durata 5 giorni)"
    };
  }
  if (pred.lutealSet.has(iso)) {
    return {
      code: "luteal",
      label: "Fase luteale",
      detail: "Fase post-ovulatoria che precede il prossimo ciclo"
    };
  }
  return {
    code: "follicular",
    label: "Fase follicolare",
    detail: "Fase tra la fine del flusso e la finestra ovulatoria"
  };
}

// TEMA (CHIARO / SCURO + COLORE ACCENTO)
function applyAppearance(mode = state.colorMode, accent = state.accentColor) {
  const validMode = mode === "dark" ? "dark" : "light";
  const validAccent = ["rose", "lavender", "sage", "ocean"].includes(accent) ? accent : "rose";
  state.colorMode = validMode;
  state.accentColor = validAccent;
  state.theme = validMode === "dark" ? "dark" : validAccent;

  document.documentElement.setAttribute("data-mode", validMode);
  document.documentElement.setAttribute("data-accent", validAccent);

  document.querySelectorAll(".mode-option-btn").forEach((btn) => {
    const isActive = btn.dataset.modeChoice === validMode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  document.querySelectorAll(".accent-choice-btn").forEach((btn) => {
    const isActive = btn.dataset.accentChoice === validAccent;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  saveState();
}

document.querySelectorAll(".mode-option-btn").forEach((btn) => {
  btn.addEventListener("click", () => applyAppearance(btn.dataset.modeChoice, state.accentColor));
});

document.querySelectorAll(".accent-choice-btn").forEach((btn) => {
  btn.addEventListener("click", () => applyAppearance(state.colorMode, btn.dataset.accentChoice));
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
  partnerSelectedDateISO = todayISO;
  historyYear = today.getFullYear();
  closeDeleteAccountModal();
  applyAppearance("light", "rose");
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
  const myPeriodSet = new Set(state.periodDays);
  renderCalendarGrid({
    gridEl: document.getElementById("calendar-days-grid"),
    monthDate: currentMonth,
    pred,
    periodSet: myPeriodSet,
    selectedISO: selectedDateISO,
    showLogs: true,
    logsMap: state.dailyLogs,
    onSelect: (iso) => {
      selectedDateISO = iso;
      renderAll();
    }
  });
  renderMyDayInspector(pred, myPeriodSet);
  renderSelectedDayForm();
  renderYearlyHistoryGrid({
    titleEl: document.getElementById("cycle-history-title"),
    yearPillEl: document.getElementById("my-history-year-pill"),
    toolbarYearEl: document.getElementById("my-history-toolbar-year"),
    compactBadgeEl: document.getElementById("cycle-stats-compact"),
    listEl: document.getElementById("cycle-history-list"),
    summaryEl: document.getElementById("cycle-stats-summary"),
    daysArray: state.periodDays,
    cycles,
    avgCycle,
    prefixLabel: "Storico ciclo"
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

  const ovText =
    pred.ovulationStartISO && pred.ovulationEndISO
      ? ` · Ovulazione: ${formatShortDate(parseISODate(pred.ovulationStartISO))} – ${formatShortDate(parseISODate(pred.ovulationEndISO))}`
      : pred.ovulationISO
        ? ` · Ovulazione: ${formatShortDate(parseISODate(pred.ovulationISO))}`
        : "";
  subEl.textContent = `Prossimo flusso: ${formatShortDate(pred.nextStart)}${ovText} · Previsione 6+ mesi attiva`;
}

function entryHasSavedLog(log) {
  if (!log || typeof log !== "object") return false;
  return Boolean(
    (Array.isArray(log.symptoms) && log.symptoms.length) ||
      (log.notes && log.notes.trim()) ||
      Boolean(log.flowLevel) ||
      (log.mood && log.mood !== "sereno")
  );
}

function dayHasSavedLog(iso, logsMap = state.dailyLogs) {
  return entryHasSavedLog(logsMap ? logsMap[iso] : null);
}

function renderCalendarGrid({
  gridEl,
  monthDate,
  pred,
  periodSet,
  selectedISO,
  showLogs = false,
  logsMap = state.dailyLogs,
  onSelect = null
}) {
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
    const hasLog = showLogs && dayHasSavedLog(iso, logsMap);
    const phaseInfo = getDayPhaseInfo(iso, periodSet, pred);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-cell";
    btn.title = `${formatShortDate(new Date(year, month, day))} — ${phaseInfo.label}`;

    if (phaseInfo.code === "period") {
      btn.classList.add("is-period");
    } else if (phaseInfo.code === "ovulation") {
      btn.classList.add("is-ovulation");
      if (phaseInfo.isPeak) btn.classList.add("is-ovulation-peak");
    } else if (phaseInfo.code === "predicted") {
      btn.classList.add("is-predicted");
    }

    if (iso === todayISO) btn.classList.add("is-today");
    if (selectedISO && iso === selectedISO) btn.classList.add("is-selected");

    const num = document.createElement("span");
    num.className = "day-num";
    num.textContent = String(day);
    btn.appendChild(num);

    if (hasLog) {
      const dot = document.createElement("i");
      dot.className = "note-dot";
      btn.appendChild(dot);
    }

    if (typeof onSelect === "function") {
      btn.addEventListener("click", () => onSelect(iso));
    }

    gridEl.appendChild(btn);
  }
}

function applyPhaseBadge(badgeEl, phaseInfo) {
  badgeEl.className = "phase-badge";
  if (phaseInfo.code && phaseInfo.code !== "none") {
    badgeEl.classList.add(`phase-${phaseInfo.code}`);
  }
  badgeEl.textContent = phaseInfo.label;
}

function renderDayLogSummary(summaryEl, log, emptyText = "Nessuna nota o sintomo registrato per questo giorno.") {
  if (!summaryEl) return;
  summaryEl.innerHTML = "";
  if (!entryHasSavedLog(log)) {
    const emptyMsg = document.createElement("p");
    emptyMsg.className = "day-inspector-empty";
    emptyMsg.textContent = emptyText;
    summaryEl.appendChild(emptyMsg);
    return;
  }

  const tags = [];
  if (log.flowLevel && FLOW_LABELS[log.flowLevel]) {
    tags.push({ text: FLOW_LABELS[log.flowLevel], isFlow: true });
  }
  if (Array.isArray(log.symptoms)) {
    log.symptoms.forEach((sym) => {
      tags.push({ text: SYMPTOM_LABELS[sym] || sym, isFlow: false });
    });
  }
  if (log.mood && MOOD_LABELS[log.mood]) {
    tags.push({ text: MOOD_LABELS[log.mood], isFlow: false });
  }

  if (tags.length) {
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "day-summary-tags";
    tags.forEach((t) => {
      const span = document.createElement("span");
      span.className = `day-summary-tag${t.isFlow ? " tag-flow" : ""}`;
      span.textContent = t.text;
      tagsWrap.appendChild(span);
    });
    summaryEl.appendChild(tagsWrap);
  }

  if (log.notes && log.notes.trim()) {
    const noteEl = document.createElement("p");
    noteEl.className = "day-summary-note";
    noteEl.innerHTML =
      '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>';
    const textSpan = document.createElement("span");
    textSpan.textContent = log.notes.trim();
    noteEl.appendChild(textSpan);
    summaryEl.appendChild(noteEl);
  }
}

function renderMyDayInspector(pred, periodSet) {
  const titleEl = document.getElementById("selected-day-title");
  const detailEl = document.getElementById("selected-day-phase-detail");
  const badgeEl = document.getElementById("selected-day-phase-badge");
  const summaryEl = document.getElementById("selected-day-summary");
  const periodBtn = document.getElementById("toggle-period-btn");
  const periodLabel = document.getElementById("toggle-period-label");

  const dateObj = parseISODate(selectedDateISO) || today;
  const formatted = formatItalianDate(dateObj);
  const capDate = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  titleEl.textContent = capDate;

  const phaseInfo = getDayPhaseInfo(selectedDateISO, periodSet, pred);
  applyPhaseBadge(badgeEl, phaseInfo);
  detailEl.textContent = phaseInfo.detail;

  const isPeriod = periodSet.has(selectedDateISO);
  periodBtn.setAttribute("aria-pressed", String(isPeriod));
  periodLabel.textContent = isPeriod
    ? "Giorno di flusso registrato · Tocca per rimuovere"
    : "Registra giorno di flusso";

  renderDayLogSummary(summaryEl, state.dailyLogs[selectedDateISO]);
}

function renderSelectedDayForm() {
  const formDateEl = document.getElementById("selected-day-form-date");
  const dateObj = parseISODate(selectedDateISO) || today;
  const formatted = formatItalianDate(dateObj);
  formDateEl.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);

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
  const notesEl = document.getElementById("notes");
  if (document.activeElement !== notesEl) {
    notesEl.value = log.notes || "";
  }
}

// STORICO ANNUALE GENNAIO - DICEMBRE (RICHIUDIBILE)
function setHistoryCardExpanded(cardId, toggleBtnId, bodyId, expanded) {
  const card = document.getElementById(cardId);
  const btn = document.getElementById(toggleBtnId);
  const body = document.getElementById(bodyId);
  if (!card || !btn || !body) return;
  card.classList.toggle("is-collapsed", !expanded);
  btn.setAttribute("aria-expanded", String(expanded));
  body.hidden = !expanded;
}

function toggleHistoryCard(cardId, toggleBtnId, bodyId) {
  const btn = document.getElementById(toggleBtnId);
  const isExpanded = btn?.getAttribute("aria-expanded") === "true";
  setHistoryCardExpanded(cardId, toggleBtnId, bodyId, !isExpanded);
}

document.getElementById("toggle-my-history-btn").addEventListener("click", () => {
  toggleHistoryCard("cycle-history-card", "toggle-my-history-btn", "cycle-history-body");
});

document.getElementById("toggle-partner-history-btn").addEventListener("click", () => {
  toggleHistoryCard("partner-history-card", "toggle-partner-history-btn", "partner-history-body");
});

document.getElementById("prev-history-year-btn").addEventListener("click", () => {
  historyYear -= 1;
  setHistoryCardExpanded("cycle-history-card", "toggle-my-history-btn", "cycle-history-body", true);
  renderAll();
});

document.getElementById("next-history-year-btn").addEventListener("click", () => {
  historyYear += 1;
  setHistoryCardExpanded("cycle-history-card", "toggle-my-history-btn", "cycle-history-body", true);
  renderAll();
});

document.getElementById("prev-partner-history-year-btn").addEventListener("click", () => {
  historyYear -= 1;
  setHistoryCardExpanded("partner-history-card", "toggle-partner-history-btn", "partner-history-body", true);
  renderAll();
});

document.getElementById("next-partner-history-year-btn").addEventListener("click", () => {
  historyYear += 1;
  setHistoryCardExpanded("partner-history-card", "toggle-partner-history-btn", "partner-history-body", true);
  renderAll();
});

function renderYearlyHistoryGrid({
  titleEl,
  yearPillEl,
  toolbarYearEl,
  compactBadgeEl,
  listEl,
  summaryEl,
  daysArray,
  cycles,
  avgCycle,
  prefixLabel = "Storico ciclo"
}) {
  if (titleEl) titleEl.textContent = prefixLabel;
  if (yearPillEl) yearPillEl.textContent = String(historyYear);
  if (toolbarYearEl) toolbarYearEl.textContent = `Anno ${historyYear}`;

  const yearPrefix = `${historyYear}-`;
  const yearPeriodDays = getCleanSortedDays(daysArray).filter((iso) => iso.startsWith(yearPrefix));

  const yearCycles = (cycles || []).filter(
    (c) => c.start.getFullYear() === historyYear || c.end.getFullYear() === historyYear
  );

  if (compactBadgeEl) {
    compactBadgeEl.textContent = `${yearPeriodDays.length} gg`;
  }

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
    yearPillEl: document.getElementById("partner-history-year-pill"),
    toolbarYearEl: document.getElementById("partner-history-toolbar-year"),
    compactBadgeEl: document.getElementById("partner-stats-compact"),
    listEl: document.getElementById("partner-history-list"),
    summaryEl: document.getElementById("partner-stats-summary"),
    daysArray: p.linked && p.hasCycle ? pDaysList : [],
    cycles: p.linked && p.hasCycle ? pCycles : [],
    avgCycle: pAvg,
    prefixLabel: `Storico ${pName}`
  });

  const partnerInspector = document.getElementById("partner-day-inspector");

  if (!p.linked) {
    badge.textContent = "Non collegato";
    headline.innerHTML = `Collega un* <strong>partner</strong>`;
    sub.textContent = "Inserisci il codice del/della partner o la data ultimo ciclo qui sotto";
    grid.innerHTML = "";
    if (partnerInspector) partnerInspector.style.display = "none";
    return;
  }

  if (!p.hasCycle) {
    badge.textContent = "Partner senza ciclo";
    headline.innerHTML = `<strong>${pName}</strong> è collegat*`;
    sub.textContent = "Modalità partner attiva senza calendario mestruale";
    grid.innerHTML = "";
    if (partnerInspector) partnerInspector.style.display = "none";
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

  const pLogs = p.dailyLogs || {};
  renderCalendarGrid({
    gridEl: grid,
    monthDate: partnerMonth,
    pred: pPred,
    periodSet: pPeriodSet,
    selectedISO: partnerSelectedDateISO,
    showLogs: true,
    logsMap: pLogs,
    onSelect: (iso) => {
      partnerSelectedDateISO = iso;
      renderPartnerSection();
    }
  });

  if (partnerInspector) {
    partnerInspector.style.display = "flex";
    const pDateObj = parseISODate(partnerSelectedDateISO) || today;
    const pFormatted = formatItalianDate(pDateObj);
    document.getElementById("partner-selected-day-title").textContent =
      pFormatted.charAt(0).toUpperCase() + pFormatted.slice(1);
    const pDayPhase = getDayPhaseInfo(partnerSelectedDateISO, pPeriodSet, pPred);
    applyPhaseBadge(document.getElementById("partner-selected-day-badge"), pDayPhase);
    document.getElementById("partner-selected-day-detail").textContent = pDayPhase.detail;
    renderDayLogSummary(
      document.getElementById("partner-selected-day-summary"),
      pLogs[partnerSelectedDateISO],
      `Nessuna nota o sintomo condiviso da ${pName} per questo giorno.`
    );
  }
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
  document.getElementById("my-day-inspector").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

let autosaveTimer = null;
let supabasePushTimer = null;

function flashAutosaveStatus() {
  const pill = document.getElementById("autosave-status");
  if (!pill) return;
  if (autosaveTimer) clearTimeout(autosaveTimer);
  pill.textContent = "✓ Salvato";
  pill.classList.add("is-saved");
  autosaveTimer = setTimeout(() => {
    pill.textContent = "Salvataggio automatico";
    pill.classList.remove("is-saved");
  }, 1400);
}

function scheduleSupabasePush(immediate = false) {
  if (supabasePushTimer) clearTimeout(supabasePushTimer);
  if (immediate) {
    pushMyDataToSupabase();
  } else {
    supabasePushTimer = setTimeout(() => {
      pushMyDataToSupabase();
    }, 450);
  }
}

function autoSaveCurrentDayLog({ immediatePush = true } = {}) {
  const symptoms = [...document.querySelectorAll('input[name="symptoms"]:checked')].map((c) => c.value);
  const flowLevel = document.getElementById("flow-level").value;
  const mood = document.getElementById("mood").value;
  const rawNotes = document.getElementById("notes").value;
  const notes = rawNotes.trim();

  if (flowLevel && !state.periodDays.includes(selectedDateISO)) {
    state.periodDays.push(selectedDateISO);
  }
  state.periodDays = getCleanSortedDays(state.periodDays);
  state.avgCycleLength = getEffectiveAvgCycle();
  state.profile.currentlyBleeding = state.periodDays.includes(todayISO);
  state.myShareCode = state.profileCompleted ? ensureMySyncId() : generateSyncedCode();

  if (symptoms.length || flowLevel || notes || mood !== "sereno") {
    state.dailyLogs[selectedDateISO] = { symptoms, flowLevel, mood, notes: rawNotes };
  } else {
    delete state.dailyLogs[selectedDateISO];
  }

  saveState();
  scheduleSupabasePush(immediatePush);

  // Aggiorna calendario, visualizzazione giorno e storico senza perdere il focus sulle note
  const cycles = getCycles();
  const { avgCycle, avgPeriod } = getCycleStats(cycles, state.avgCycleLength);
  const lastStart = cycles.length ? cycles[0].start : parseISODate(getEffectiveLastPeriodISO());
  const pred = buildPredictionsFromStart(lastStart, avgCycle, avgPeriod);
  const myPeriodSet = new Set(state.periodDays);

  renderMyBanner(pred);
  renderCalendarGrid({
    gridEl: document.getElementById("calendar-days-grid"),
    monthDate: currentMonth,
    pred,
    periodSet: myPeriodSet,
    selectedISO: selectedDateISO,
    showLogs: true,
    logsMap: state.dailyLogs,
    onSelect: (iso) => {
      selectedDateISO = iso;
      renderAll();
    }
  });
  renderMyDayInspector(pred, myPeriodSet);
  renderYearlyHistoryGrid({
    titleEl: document.getElementById("cycle-history-title"),
    yearPillEl: document.getElementById("my-history-year-pill"),
    toolbarYearEl: document.getElementById("my-history-toolbar-year"),
    compactBadgeEl: document.getElementById("cycle-stats-compact"),
    listEl: document.getElementById("cycle-history-list"),
    summaryEl: document.getElementById("cycle-stats-summary"),
    daysArray: state.periodDays,
    cycles,
    avgCycle,
    prefixLabel: "Storico ciclo"
  });
  flashAutosaveStatus();
}

document.getElementById("toggle-period-btn").addEventListener("click", () => {
  const idx = state.periodDays.indexOf(selectedDateISO);
  if (idx >= 0) {
    state.periodDays.splice(idx, 1);
    if (state.dailyLogs[selectedDateISO]?.flowLevel) {
      state.dailyLogs[selectedDateISO].flowLevel = "";
    }
  } else {
    state.periodDays.push(selectedDateISO);
  }
  state.periodDays = getCleanSortedDays(state.periodDays);
  state.avgCycleLength = getEffectiveAvgCycle();
  state.profile.currentlyBleeding = state.periodDays.includes(todayISO);
  state.myShareCode = state.profileCompleted ? ensureMySyncId() : generateSyncedCode();
  saveState();
  scheduleSupabasePush(true);
  renderAll();
});

document.getElementById("daily-form").addEventListener("submit", (e) => {
  e.preventDefault();
});

document.querySelectorAll('input[name="symptoms"]').forEach((cb) => {
  cb.addEventListener("change", () => autoSaveCurrentDayLog({ immediatePush: true }));
});

document.getElementById("flow-level").addEventListener("change", () => {
  autoSaveCurrentDayLog({ immediatePush: true });
});

document.getElementById("mood").addEventListener("change", () => {
  autoSaveCurrentDayLog({ immediatePush: true });
});

document.getElementById("notes").addEventListener("input", () => {
  autoSaveCurrentDayLog({ immediatePush: false });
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
      dailyLogs: getCleanDailyLogs(data.dailyLogs),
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
      const importedMode = imported.colorMode === "dark" || imported.theme === "dark" ? "dark" : "light";
      const importedAccent = ["rose", "lavender", "sage", "ocean"].includes(imported.accentColor)
        ? imported.accentColor
        : ["rose", "lavender", "sage", "ocean"].includes(imported.theme)
          ? imported.theme
          : "rose";
      applyAppearance(importedMode, importedAccent);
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
applyAppearance(state.colorMode, state.accentColor);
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