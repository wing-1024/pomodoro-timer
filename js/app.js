// ポモドーロタイマー: タイマー本体・キーボード操作・記録

const PHASE_LABELS = {
  work: "作業中",
  shortBreak: "休憩中",
};

const settings = loadSettings();

const state = {
  phase: "work",
  running: false,
  endTime: null, // ms epoch: タイマーが0になる予定時刻 (running中のみ有効)
  remainingMs: settings.workMinutes * 60 * 1000,
  sessionTaskName: null, // 現在の作業セッションに確定した作業名(未確定ならnull)
  selectedColor: COLOR_PALETTE[0], // パレットで選択中の色
  sessionWorkMinutes: settings.workMinutes, // 現在の作業フェーズが開始した時点の作業時間(記録に使う値)
  phaseStarted: false, // 現在のフェーズが一度でもカウントダウンを開始したか(一時停止中の再開では再取得しない)
};

let tickIntervalId = null;

const el = {
  statusLabel: document.getElementById("status-label"),
  timerDisplay: document.getElementById("timer-display"),
  startPauseBtn: document.getElementById("start-pause-btn"),
  resetBtn: document.getElementById("reset-btn"),
  skipBtn: document.getElementById("skip-btn"),
  taskNameField: document.getElementById("task-name-field"),
  taskNameInput: document.getElementById("task-name-input"),
  taskSuggestions: document.getElementById("task-suggestions"),
  taskColorPalette: document.getElementById("task-color-palette"),
  taskNameError: document.getElementById("task-name-error"),
  taskNameList: document.getElementById("task-name-list"),
  todayCount: document.getElementById("today-count"),
  todayMinutes: document.getElementById("today-minutes"),
  todayTaskList: document.getElementById("today-task-list"),
  weekPrevBtn: document.getElementById("week-prev-btn"),
  weekNextBtn: document.getElementById("week-next-btn"),
  weekRangeLabel: document.getElementById("week-range-label"),
  weekChartCanvas: document.getElementById("week-chart"),
  weekTotalMinutes: document.getElementById("week-total-minutes"),
  weekTaskList: document.getElementById("week-task-list"),
  historyAdd: document.getElementById("history-add"),
  historyList: document.getElementById("history-list"),
  workMinutesInput: document.getElementById("work-minutes-input"),
  breakMinutesInput: document.getElementById("break-minutes-input"),
  autoStartToggle: document.getElementById("auto-start-toggle"),
};

const WEEK_LENGTH = 7;
let weekOffset = 0; // 0 = 直近7日間, 負の値ほど過去の週
let weekChart = null;

function getDurationSeconds(phase) {
  return (phase === "work" ? settings.workMinutes : settings.breakMinutes) * 60;
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function currentRemainingMs() {
  if (state.running && state.endTime !== null) {
    return state.endTime - Date.now();
  }
  return state.remainingMs;
}

function updateDisplay() {
  const remainingMs = currentRemainingMs();
  const timeText = formatTime(remainingMs);

  el.timerDisplay.textContent = timeText;
  el.statusLabel.textContent = PHASE_LABELS[state.phase];
  el.startPauseBtn.textContent = state.running ? "一時停止" : "スタート";

  document.body.className = `phase-${state.phase}`;
  document.title = `${timeText} ${PHASE_LABELS[state.phase]} - ポモドーロ`;
}

function tick() {
  const remainingMs = currentRemainingMs();
  if (remainingMs <= 0) {
    completePhase(true);
    return;
  }
  updateDisplay();
}

function startTickLoop() {
  stopTickLoop();
  tickIntervalId = setInterval(tick, 250);
}

function stopTickLoop() {
  if (tickIntervalId !== null) {
    clearInterval(tickIntervalId);
    tickIntervalId = null;
  }
}

function lockInTaskName(name) {
  el.taskNameError.textContent = "";
  setTaskColor(name, state.selectedColor);
  state.sessionTaskName = name;
  el.taskNameInput.value = name;
  el.taskNameInput.disabled = true;
  setColorPaletteDisabled(true);
  refreshTaskNameList();
  hideTaskSuggestions();
}

function syncDurationInputsDisabled() {
  el.workMinutesInput.disabled = state.running;
  el.breakMinutesInput.disabled = state.running;
}

function persistTimerState() {
  saveTimerState({
    phase: state.phase,
    running: state.running,
    endTime: state.endTime,
    remainingMs: state.remainingMs,
    sessionTaskName: state.sessionTaskName,
    sessionWorkMinutes: state.sessionWorkMinutes,
    phaseStarted: state.phaseStarted,
  });
}

function beginTicking(fromTime) {
  if (!state.phaseStarted) {
    if (state.phase === "work") {
      state.sessionWorkMinutes = settings.workMinutes;
    }
    state.phaseStarted = true;
  }
  const base = fromTime != null ? fromTime : Date.now();
  state.endTime = base + state.remainingMs;
  state.running = true;
  startTickLoop();
  syncDurationInputsDisabled();
  persistTimerState();
  updateDisplay();
}

function startTimer() {
  if (state.running) return;

  if (state.phase === "work" && state.sessionTaskName === null) {
    const name = el.taskNameInput.value.trim();
    if (!name) {
      el.taskNameError.textContent = "作業名を入力してください";
      el.taskNameInput.focus();
      return;
    }
    lockInTaskName(name);
  }

  beginTicking();
}

function pauseTimer() {
  if (!state.running) return;
  state.remainingMs = Math.max(0, state.endTime - Date.now());
  state.endTime = null;
  state.running = false;
  stopTickLoop();
  syncDurationInputsDisabled();
  persistTimerState();
  updateDisplay();
}

function toggleStartPause() {
  if (state.running) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function setPhase(phase, { autoStart, from }) {
  state.phase = phase;
  state.remainingMs = getDurationSeconds(phase) * 1000;
  const base = from != null ? from : Date.now();
  state.endTime = autoStart ? base + state.remainingMs : null;
  state.running = autoStart;
  state.phaseStarted = autoStart;
  if (autoStart) {
    startTickLoop();
  } else {
    stopTickLoop();
  }
  syncDurationInputsDisabled();

  if (phase === "work" && !autoStart) {
    unlockTaskNameInput();
  }

  persistTimerState();
  updateDisplay();
}

function unlockTaskNameInput() {
  state.sessionTaskName = null;
  el.taskNameError.textContent = "";
  el.taskNameInput.disabled = false;
  setColorPaletteDisabled(false);
  syncTaskColorPreview();
  hideTaskSuggestions();
}

function syncTaskColorPreview() {
  const name = el.taskNameInput.value.trim();
  state.selectedColor = name ? ensureColorPreview(name) : peekNextColor();
  updateColorPaletteSelection();
}

function ensureColorPreview(name) {
  const colors = loadTaskColors();
  return colors[name] ? colors[name].color : peekNextColor();
}

function buildColorPalette() {
  el.taskColorPalette.innerHTML = "";
  for (const color of COLOR_PALETTE) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "color-swatch";
    button.style.backgroundColor = color;
    button.dataset.color = color;
    button.title = color;
    button.addEventListener("click", () => handleColorSwatchClick(color));
    el.taskColorPalette.appendChild(button);
  }
}

function updateColorPaletteSelection() {
  for (const button of el.taskColorPalette.children) {
    button.classList.toggle("selected", button.dataset.color === state.selectedColor);
  }
}

function setColorPaletteDisabled(disabled) {
  for (const button of el.taskColorPalette.children) {
    button.disabled = disabled;
  }
}

function handleColorSwatchClick(color) {
  if (el.taskNameInput.disabled) return;
  state.selectedColor = color;
  updateColorPaletteSelection();

  const name = el.taskNameInput.value.trim();
  if (name && getAllTaskNames().includes(name)) {
    setTaskColor(name, color);
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  }
}

function refreshTaskNameList() {
  const names = getSuggestionTaskNames();
  el.taskNameList.innerHTML = "";
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    el.taskNameList.appendChild(option);
  }
}

function getFilteredSuggestions(query) {
  const q = query.trim().toLowerCase();
  const names = getSuggestionTaskNames();
  if (!q) return names;
  return names.filter((name) => name.toLowerCase().includes(q));
}

function renderTaskSuggestions() {
  if (el.taskNameInput.disabled) {
    hideTaskSuggestions();
    return;
  }

  const matches = getFilteredSuggestions(el.taskNameInput.value);
  if (matches.length === 0) {
    hideTaskSuggestions();
    return;
  }

  el.taskSuggestions.innerHTML = "";
  for (const name of matches) {
    el.taskSuggestions.appendChild(buildSuggestionItem(name));
  }
  el.taskSuggestions.classList.add("visible");
}

function buildSuggestionItem(name) {
  const item = document.createElement("div");
  item.className = "suggestion-item";

  const label = document.createElement("span");
  label.className = "suggestion-name";
  label.textContent = name;
  label.addEventListener("mousedown", (e) => {
    // input のblurより先に発火させ、選択処理中にフォーカスが外れないようにする
    e.preventDefault();
    el.taskNameInput.value = name;
    syncTaskColorPreview();
    hideTaskSuggestions();
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "suggestion-delete";
  deleteBtn.textContent = "×";
  deleteBtn.title = `${name} を候補から削除`;
  deleteBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  deleteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    hideTaskSuggestion(name);
    refreshTaskNameList();
    renderTaskSuggestions();
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  item.appendChild(label);
  item.appendChild(deleteBtn);
  return item;
}

function hideTaskSuggestions() {
  el.taskSuggestions.classList.remove("visible");
  el.taskSuggestions.innerHTML = "";
}

function handleWorkMinutesChange() {
  const value = Math.round(parseFloat(el.workMinutesInput.value));
  if (!value || value < 1) {
    el.workMinutesInput.value = settings.workMinutes;
    return;
  }
  const clamped = Math.min(180, value);
  settings.workMinutes = clamped;
  el.workMinutesInput.value = clamped;
  saveSettings(settings);
  if (!state.running && state.phase === "work" && !state.phaseStarted) {
    state.remainingMs = clamped * 60 * 1000;
    updateDisplay();
  }
}

function handleBreakMinutesChange() {
  const value = Math.round(parseFloat(el.breakMinutesInput.value));
  if (!value || value < 1) {
    el.breakMinutesInput.value = settings.breakMinutes;
    return;
  }
  const clamped = Math.min(60, value);
  settings.breakMinutes = clamped;
  el.breakMinutesInput.value = clamped;
  saveSettings(settings);
  if (!state.running && state.phase === "shortBreak" && !state.phaseStarted) {
    state.remainingMs = clamped * 60 * 1000;
    updateDisplay();
  }
}

function handleAutoStartToggle() {
  settings.autoStartNextWork = el.autoStartToggle.checked;
  saveSettings(settings);
}

function completePhase(natural) {
  stopTickLoop();
  const completedAt = state.endTime; // このフェーズが本来終わるはずだった予定時刻

  if (state.phase === "work") {
    if (natural) {
      recordCompletedWork();
    }
    // 休憩は自動でスタートする(予定終了時刻を起点にし、処理が遅れてもずれないようにする)
    setPhase("shortBreak", { autoStart: true, from: completedAt });
  } else {
    // 休憩が終わったら、次の作業はスタートボタンを押すまで待機する(設定でオンにした場合は自動で始める)
    setPhase("work", { autoStart: false });

    if (settings.autoStartNextWork) {
      const name = el.taskNameInput.value.trim();
      if (name) {
        lockInTaskName(name);
        beginTicking(completedAt);
      }
    }
  }
}

function resetTimer() {
  stopTickLoop();
  state.phase = "work";
  state.remainingMs = getDurationSeconds("work") * 1000;
  state.endTime = null;
  state.running = false;
  state.phaseStarted = false;
  unlockTaskNameInput();
  syncDurationInputsDisabled();
  persistTimerState();
  updateDisplay();
}

function skipTimer() {
  // スキップでは現在のフェーズを完了していないものとして次へ進む
  completePhase(false);
}

function recordCompletedWork() {
  const minutes = Math.round(state.sessionWorkMinutes * 100) / 100;
  const now = new Date();
  addRecord({
    date: formatDateKey(now),
    taskName: state.sessionTaskName,
    minutes,
    timestamp: now.toISOString(),
  });
  renderTodaySummary();
  renderWeekChart();
  renderHistoryList();
}

function formatMinutesLabel(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function renderTodaySummary() {
  const todayKey = formatDateKey(new Date());
  const records = loadRecords().filter((r) => r.date === todayKey);

  const totalMinutes = records.reduce((sum, r) => sum + r.minutes, 0);
  el.todayCount.textContent = String(records.length);
  el.todayMinutes.textContent = formatMinutesLabel(Math.round(totalMinutes * 10) / 10);

  const byTask = new Map();
  for (const r of records) {
    const entry = byTask.get(r.taskName) || { count: 0, minutes: 0 };
    entry.count += 1;
    entry.minutes += r.minutes;
    byTask.set(r.taskName, entry);
  }

  el.todayTaskList.innerHTML = "";
  if (byTask.size === 0) {
    const li = document.createElement("li");
    li.className = "today-empty";
    li.textContent = "まだ記録がありません";
    el.todayTaskList.appendChild(li);
    return;
  }

  for (const [taskName, entry] of byTask) {
    const li = document.createElement("li");

    const dot = document.createElement("span");
    dot.className = "task-color-dot";
    dot.style.backgroundColor = getTaskColor(taskName);

    const text = document.createElement("span");
    text.className = "task-name-text";
    text.textContent = taskName;

    const count = document.createElement("span");
    count.textContent = `${entry.count}回`;

    li.appendChild(dot);
    li.appendChild(text);
    li.appendChild(count);
    el.todayTaskList.appendChild(li);
  }
}

function getWeekDates(offset) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDate = new Date(today);
  endDate.setDate(endDate.getDate() + offset * WEEK_LENGTH);

  const dates = [];
  for (let i = WEEK_LENGTH - 1; i >= 0; i--) {
    const d = new Date(endDate);
    d.setDate(d.getDate() - i);
    dates.push(d);
  }
  return dates;
}

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

function formatDayLabel(date) {
  return `${date.getMonth() + 1}/${date.getDate()}(${WEEKDAY_LABELS[date.getDay()]})`;
}

function formatFullDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}/${m}/${d}`;
}

function renderWeekChart() {
  const dates = getWeekDates(weekOffset);
  const dateKeys = dates.map(formatDateKey);

  el.weekRangeLabel.textContent = `${formatFullDate(dates[0])} 〜 ${formatFullDate(dates[dates.length - 1])}`;
  el.weekNextBtn.disabled = weekOffset >= 0;

  const records = loadRecords().filter((r) => dateKeys.includes(r.date));

  const taskMinutesByDay = new Map();
  const taskTotal = new Map();
  for (const r of records) {
    const dayIndex = dateKeys.indexOf(r.date);
    if (!taskMinutesByDay.has(r.taskName)) {
      taskMinutesByDay.set(r.taskName, new Array(WEEK_LENGTH).fill(0));
    }
    taskMinutesByDay.get(r.taskName)[dayIndex] += r.minutes;
    taskTotal.set(r.taskName, (taskTotal.get(r.taskName) || 0) + r.minutes);
  }

  const labels = dates.map(formatDayLabel);
  const datasets = [];
  for (const [taskName, minutesArr] of taskMinutesByDay) {
    datasets.push({
      label: taskName,
      data: minutesArr.map((v) => Math.round(v * 10) / 10),
      backgroundColor: getTaskColor(taskName),
    });
  }

  if (weekChart) {
    weekChart.data.labels = labels;
    weekChart.data.datasets = datasets;
    weekChart.update();
  } else {
    weekChart = new Chart(el.weekChartCanvas, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        scales: {
          x: { stacked: true },
          y: {
            stacked: true,
            beginAtZero: true,
            title: { display: true, text: "分" },
          },
        },
        plugins: {
          legend: { position: "bottom" },
        },
      },
    });
  }

  const weekTotalMinutes = records.reduce((sum, r) => sum + r.minutes, 0);
  el.weekTotalMinutes.textContent = formatMinutesLabel(Math.round(weekTotalMinutes * 10) / 10);

  el.weekTaskList.innerHTML = "";
  if (taskTotal.size === 0) {
    const li = document.createElement("li");
    li.className = "today-empty";
    li.textContent = "まだ記録がありません";
    el.weekTaskList.appendChild(li);
    return;
  }

  for (const [taskName, minutes] of taskTotal) {
    const li = document.createElement("li");

    const dot = document.createElement("span");
    dot.className = "task-color-dot";
    dot.style.backgroundColor = getTaskColor(taskName);

    const text = document.createElement("span");
    text.className = "task-name-text";
    text.textContent = taskName;

    const mins = document.createElement("span");
    mins.textContent = `${formatMinutesLabel(Math.round(minutes * 10) / 10)}分`;

    li.appendChild(dot);
    li.appendChild(text);
    li.appendChild(mins);
    el.weekTaskList.appendChild(li);
  }
}

function handleWeekPrev() {
  weekOffset -= 1;
  renderWeekChart();
}

function handleWeekNext() {
  if (weekOffset >= 0) return;
  weekOffset += 1;
  renderWeekChart();
}

function buildHistoryAddForm() {
  const row = document.createElement("div");
  row.className = "history-row";

  const topRow = document.createElement("div");
  topRow.className = "history-row-top";

  const bottomRow = document.createElement("div");
  bottomRow.className = "history-row-bottom";

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.value = formatDateKey(new Date());

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "作業名(例: 英単語)";
  nameInput.setAttribute("list", "task-name-list");

  const minutesInput = document.createElement("input");
  minutesInput.type = "number";
  minutesInput.min = "0.1";
  minutesInput.step = "0.1";
  minutesInput.placeholder = "分";

  const minutesLabel = document.createElement("span");
  minutesLabel.className = "history-minutes-label";
  minutesLabel.textContent = "分";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "add-btn";
  addBtn.textContent = "追加";
  addBtn.addEventListener("click", () => {
    const date = dateInput.value;
    const name = nameInput.value.trim();
    const minutes = Math.round(parseFloat(minutesInput.value) * 10) / 10;

    if (!date) return;
    if (!name) {
      nameInput.focus();
      return;
    }
    if (!minutes || minutes <= 0) {
      minutesInput.focus();
      return;
    }

    ensureTaskColor(name);
    addRecord({
      date,
      taskName: name,
      minutes,
      timestamp: new Date().toISOString(),
    });

    nameInput.value = "";
    minutesInput.value = "";
    dateInput.value = formatDateKey(new Date());
    nameInput.focus();

    refreshTaskNameList();
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  topRow.appendChild(dateInput);
  topRow.appendChild(addBtn);

  bottomRow.appendChild(nameInput);
  bottomRow.appendChild(minutesInput);
  bottomRow.appendChild(minutesLabel);

  row.appendChild(topRow);
  row.appendChild(bottomRow);
  return row;
}

function renderHistoryList() {
  const records = loadRecords()
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp));

  el.historyList.innerHTML = "";
  if (records.length === 0) {
    const empty = document.createElement("p");
    empty.className = "today-empty";
    empty.textContent = "まだ記録がありません";
    el.historyList.appendChild(empty);
    return;
  }

  for (const record of records) {
    el.historyList.appendChild(buildHistoryRow(record));
  }
}

function buildHistoryRow(record) {
  const row = document.createElement("div");
  row.className = "history-row";

  const topRow = document.createElement("div");
  topRow.className = "history-row-top";

  const bottomRow = document.createElement("div");
  bottomRow.className = "history-row-bottom";

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.value = record.date;
  dateInput.addEventListener("change", () => {
    if (!dateInput.value) return;
    updateRecord(record.id, { date: dateInput.value });
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.value = record.taskName;
  nameInput.setAttribute("list", "task-name-list");
  nameInput.addEventListener("change", () => {
    const newName = nameInput.value.trim();
    if (!newName) {
      nameInput.value = record.taskName;
      return;
    }
    ensureTaskColor(newName);
    updateRecord(record.id, { taskName: newName });
    refreshTaskNameList();
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  const minutesInput = document.createElement("input");
  minutesInput.type = "number";
  minutesInput.min = "0.1";
  minutesInput.step = "0.1";
  minutesInput.value = record.minutes;
  minutesInput.addEventListener("change", () => {
    const value = Math.round(parseFloat(minutesInput.value) * 10) / 10;
    if (!value || value <= 0) {
      minutesInput.value = record.minutes;
      return;
    }
    updateRecord(record.id, { minutes: value });
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  const minutesLabel = document.createElement("span");
  minutesLabel.className = "history-minutes-label";
  minutesLabel.textContent = "分";

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "削除";
  deleteBtn.addEventListener("click", () => {
    if (!window.confirm("この記録を削除しますか?")) return;
    deleteRecord(record.id);
    renderTodaySummary();
    renderWeekChart();
    renderHistoryList();
  });

  topRow.appendChild(dateInput);
  topRow.appendChild(deleteBtn);

  bottomRow.appendChild(nameInput);
  bottomRow.appendChild(minutesInput);
  bottomRow.appendChild(minutesLabel);

  row.appendChild(topRow);
  row.appendChild(bottomRow);
  return row;
}

function handleTaskNameInput() {
  if (!el.taskNameInput.disabled) {
    syncTaskColorPreview();
    renderTaskSuggestions();
  }
}

function handleTaskNameFocus() {
  if (!el.taskNameInput.disabled) {
    renderTaskSuggestions();
  }
}

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

function handleKeydown(e) {
  if (isTypingTarget(e.target)) return;

  switch (e.key) {
    case " ":
      e.preventDefault();
      toggleStartPause();
      break;
    case "r":
    case "R":
      resetTimer();
      break;
    case "s":
    case "S":
      skipTimer();
      break;
  }
}

function restoreTimerState() {
  const saved = loadTimerState();
  if (!saved) return;

  state.phase = saved.phase;
  state.running = saved.running;
  state.endTime = saved.endTime;
  state.remainingMs = saved.remainingMs;
  state.sessionTaskName = saved.sessionTaskName;
  state.sessionWorkMinutes = saved.sessionWorkMinutes;
  state.phaseStarted = saved.phaseStarted;

  if (state.sessionTaskName) {
    el.taskNameInput.value = state.sessionTaskName;
    el.taskNameInput.disabled = true;
    setColorPaletteDisabled(true);
  }

  syncDurationInputsDisabled();

  if (state.running) {
    startTickLoop();
    tick(); // 離れている間に完了予定時刻を過ぎていれば即座に反映する
  }
}

function init() {
  el.startPauseBtn.addEventListener("click", toggleStartPause);
  el.resetBtn.addEventListener("click", resetTimer);
  el.skipBtn.addEventListener("click", skipTimer);
  el.taskNameInput.addEventListener("input", handleTaskNameInput);
  el.taskNameInput.addEventListener("focus", handleTaskNameFocus);
  el.weekPrevBtn.addEventListener("click", handleWeekPrev);
  el.weekNextBtn.addEventListener("click", handleWeekNext);
  el.workMinutesInput.addEventListener("change", handleWorkMinutesChange);
  el.breakMinutesInput.addEventListener("change", handleBreakMinutesChange);
  el.autoStartToggle.addEventListener("change", handleAutoStartToggle);
  document.addEventListener("keydown", handleKeydown);
  document.addEventListener("click", (e) => {
    if (!el.taskNameField.contains(e.target)) {
      hideTaskSuggestions();
    }
  });
  document.addEventListener("visibilitychange", () => {
    // バックグラウンドでsetIntervalが間引かれていても、タブに戻った瞬間に判定し直す
    if (document.visibilityState === "visible" && state.running) {
      tick();
    }
  });

  el.workMinutesInput.value = settings.workMinutes;
  el.breakMinutesInput.value = settings.breakMinutes;
  el.autoStartToggle.checked = settings.autoStartNextWork;
  syncDurationInputsDisabled();

  buildColorPalette();
  restoreTimerState();
  refreshTaskNameList();
  syncTaskColorPreview();
  renderTodaySummary();
  renderWeekChart();
  el.historyAdd.appendChild(buildHistoryAddForm());
  renderHistoryList();
  updateDisplay();
}

init();
