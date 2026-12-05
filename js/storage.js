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
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.taskColors);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveTaskColors(colors) {
  localStorage.setItem(STORAGE_KEYS.taskColors, JSON.stringify(colors));
}

// 未登録の作業名にパレットから色を割り当てて返す(既存ならその色を返す)
function ensureTaskColor(taskName) {
  const colors = loadTaskColors();
  if (colors[taskName]) {
    return colors[taskName];
  }
  const usedCount = Object.keys(colors).length;
  const color = COLOR_PALETTE[usedCount % COLOR_PALETTE.length];
  colors[taskName] = color;
  saveTaskColors(colors);
  return color;
}

// 保存はせず、新しい作業名に割り当てられるであろう色だけを覗き見する
function peekNextColor() {
  const colors = loadTaskColors();
  const usedCount = Object.keys(colors).length;
  return COLOR_PALETTE[usedCount % COLOR_PALETTE.length];
}

function setTaskColor(taskName, color) {
  const colors = loadTaskColors();
  colors[taskName] = color;
  saveTaskColors(colors);
}

function deleteTaskColor(taskName) {
  const colors = loadTaskColors();
  delete colors[taskName];
  saveTaskColors(colors);
}

function getTaskColor(taskName) {
  const colors = loadTaskColors();
  return colors[taskName] || "#999999";
}

function getKnownTaskNames() {
  return Object.keys(loadTaskColors());
}

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
