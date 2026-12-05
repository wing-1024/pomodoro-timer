// localStorage まわりの読み書きをまとめたモジュール

const STORAGE_KEYS = {
  records: "pomodoro_records",
  taskColors: "pomodoro_task_colors",
  settings: "pomodoro_settings",
  timerState: "pomodoro_timer_state",
};

const DEFAULT_SETTINGS = {
  workMinutes: 25,
  breakMinutes: 5,
  autoStartNextWork: false,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
}

function loadTimerState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.timerState);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveTimerState(timerState) {
  localStorage.setItem(STORAGE_KEYS.timerState, JSON.stringify(timerState));
}

// 代表的な10色
const COLOR_PALETTE = [
  "#e57373", "#64b5f6", "#81c784", "#ffb74d",
  "#ba68c8", "#4db6ac", "#f06292", "#a1887f",
  "#90a4ae", "#7986cb",
];

function generateRecordId() {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function loadRecords() {
  let records;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.records);
    records = raw ? JSON.parse(raw) : [];
  } catch (e) {
    records = [];
  }

  // 古いデータにidが無い場合はここで割り振って保存し直す
  let migrated = false;
  for (const r of records) {
    if (!r.id) {
      r.id = generateRecordId();
      migrated = true;
    }
  }
  if (migrated) {
    saveRecords(records);
  }

  return records;
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEYS.records, JSON.stringify(records));
}

function addRecord(record) {
  const records = loadRecords();
  records.push({ ...record, id: record.id || generateRecordId() });
  saveRecords(records);
  return records;
}

function updateRecord(id, changes) {
  const records = loadRecords();
  const target = records.find((r) => r.id === id);
  if (!target) return null;
  Object.assign(target, changes);
  saveRecords(records);
  return target;
}

function deleteRecord(id) {
  const records = loadRecords().filter((r) => r.id !== id);
  saveRecords(records);
}

function loadTaskColors() {
  let colors;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.taskColors);
    colors = raw ? JSON.parse(raw) : {};
  } catch (e) {
    colors = {};
  }

  // 古いデータ(値が色の文字列そのまま)は { color, hidden } 形式に変換して保存し直す
  let migrated = false;
  for (const name of Object.keys(colors)) {
    if (typeof colors[name] === "string") {
      colors[name] = { color: colors[name], hidden: false };
      migrated = true;
    }
  }
  if (migrated) {
    saveTaskColors(colors);
  }

  return colors;
}

function saveTaskColors(colors) {
  localStorage.setItem(STORAGE_KEYS.taskColors, JSON.stringify(colors));
}

function pickColorForNewTask(colors) {
  const usedColors = new Set(Object.values(colors).map((entry) => entry.color));
  const unused = COLOR_PALETTE.find((c) => !usedColors.has(c));
  if (unused) return unused;
  // 全色使用済みなら、登録済み件数に応じて周回で割り当てる
  return COLOR_PALETTE[Object.keys(colors).length % COLOR_PALETTE.length];
}

// 未登録の作業名に、まだ使われていない色を優先して割り当てて返す(既存ならその色を返す)
function ensureTaskColor(taskName) {
  const colors = loadTaskColors();
  if (colors[taskName]) {
    return colors[taskName].color;
  }
  const color = pickColorForNewTask(colors);
  colors[taskName] = { color, hidden: false };
  saveTaskColors(colors);
  return color;
}

// 保存はせず、新しい作業名に割り当てられるであろう色だけを覗き見する
function peekNextColor() {
  const colors = loadTaskColors();
  return pickColorForNewTask(colors);
}

function setTaskColor(taskName, color) {
  const colors = loadTaskColors();
  colors[taskName] = { color, hidden: colors[taskName]?.hidden || false };
  saveTaskColors(colors);
}

// 候補ドロップダウンの×ボタン用: 色の対応づけは消さず、候補に出さないようにするだけ
function hideTaskSuggestion(taskName) {
  const colors = loadTaskColors();
  if (colors[taskName]) {
    colors[taskName].hidden = true;
    saveTaskColors(colors);
  }
}

function getTaskColor(taskName) {
  const colors = loadTaskColors();
  return colors[taskName] ? colors[taskName].color : "#999999";
}

// これまでに使われたことのある作業名すべて(候補から外したものも含む)
function getAllTaskNames() {
  return Object.keys(loadTaskColors());
}

// 候補ドロップダウンや入力補助に出してよい作業名(候補から外したものは除く)
function getSuggestionTaskNames() {
  const colors = loadTaskColors();
  return Object.keys(colors).filter((name) => !colors[name].hidden);
}

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
