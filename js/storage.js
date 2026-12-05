// localStorage まわりの読み書きをまとめたモジュール

const STORAGE_KEYS = {
  records: "pomodoro_records",
  taskColors: "pomodoro_task_colors",
};

const COLOR_PALETTE = [
  "#e57373", "#64b5f6", "#81c784", "#ffb74d",
  "#ba68c8", "#4db6ac", "#f06292", "#a1887f",
  "#90a4ae", "#dce775", "#7986cb", "#ff8a65",
];

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.records);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEYS.records, JSON.stringify(records));
}

function addRecord(record) {
  const records = loadRecords();
  records.push(record);
  saveRecords(records);
  return records;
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
