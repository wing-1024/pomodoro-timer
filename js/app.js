// ポモドーロタイマー: タイマー本体・通知音・キーボード操作

const DURATIONS_NORMAL = {
  work: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

const DURATIONS_TEST = {
  work: 10,
  shortBreak: 10,
  longBreak: 10,
};

const PHASE_LABELS = {
  work: "作業中",
  shortBreak: "休憩中",
  longBreak: "長い休憩中",
};

const WORK_SESSIONS_PER_CYCLE = 4;

const state = {
  phase: "work",
  running: false,
  endTime: null, // ms epoch: タイマーが0になる予定時刻 (running中のみ有効)
  remainingMs: DURATIONS_NORMAL.work * 1000,
  completedWorkCount: 0, // 長い休憩の判定用 (4で長い休憩)
  testMode: false,
  soundEnabled: true,
  sessionTaskName: null, // 現在の作業セッションに確定した作業名(未確定ならnull)
};

let tickIntervalId = null;

const el = {
  statusLabel: document.getElementById("status-label"),
  timerDisplay: document.getElementById("timer-display"),
  sessionInfo: document.getElementById("session-info"),
  startPauseBtn: document.getElementById("start-pause-btn"),
  resetBtn: document.getElementById("reset-btn"),
  skipBtn: document.getElementById("skip-btn"),
  soundToggle: document.getElementById("sound-toggle"),
  testModeToggle: document.getElementById("test-mode-toggle"),
  chimeSound: document.getElementById("chime-sound"),
  taskNameInput: document.getElementById("task-name-input"),
  taskColorInput: document.getElementById("task-color-input"),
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
};

const WEEK_LENGTH = 7;
let weekOffset = 0; // 0 = 直近7日間, 負の値ほど過去の週
let weekChart = null;

function getDurationSeconds(phase) {
  const table = state.testMode ? DURATIONS_TEST : DURATIONS_NORMAL;
  return table[phase];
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
  el.sessionInfo.textContent = `セッション ${(state.completedWorkCount % WORK_SESSIONS_PER_CYCLE) + 1} / ${WORK_SESSIONS_PER_CYCLE}`;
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

function startTimer() {
  if (state.running) return;

  if (state.phase === "work" && state.sessionTaskName === null) {
    const name = el.taskNameInput.value.trim();
    if (!name) {
      el.taskNameError.textContent = "作業名を入力してください";
      el.taskNameInput.focus();
      return;
    }
    el.taskNameError.textContent = "";
    setTaskColor(name, el.taskColorInput.value);
    state.sessionTaskName = name;
    el.taskNameInput.value = name;
    el.taskNameInput.disabled = true;
    el.taskColorInput.disabled = true;
    refreshTaskNameList();
  }

  state.endTime = Date.now() + state.remainingMs;
  state.running = true;
  startTickLoop();
  updateDisplay();
}

function pauseTimer() {
  if (!state.running) return;
  state.remainingMs = Math.max(0, state.endTime - Date.now());
  state.endTime = null;
  state.running = false;
  stopTickLoop();
  updateDisplay();
}

function toggleStartPause() {
  if (state.running) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function setPhase(phase, { autoStart }) {
  state.phase = phase;
  state.remainingMs = getDurationSeconds(phase) * 1000;
  state.endTime = autoStart ? Date.now() + state.remainingMs : null;
  state.running = autoStart;
  if (autoStart) {
    startTickLoop();
  } else {
    stopTickLoop();
  }

  if (phase === "work" && !autoStart) {
    unlockTaskNameInput();
  }

  updateDisplay();
}

function unlockTaskNameInput() {
  state.sessionTaskName = null;
  el.taskNameError.textContent = "";
  el.taskNameInput.disabled = false;
  el.taskColorInput.disabled = false;
  syncTaskColorPreview();
}

function syncTaskColorPreview() {
  const name = el.taskNameInput.value.trim();
  el.taskColorInput.value = name ? ensureColorPreview(name) : peekNextColor();
}

function ensureColorPreview(name) {
  const colors = loadTaskColors();
  return colors[name] || peekNextColor();
}

function refreshTaskNameList() {
  const names = getKnownTaskNames();
  el.taskNameList.innerHTML = "";
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    el.taskNameList.appendChild(option);
  }
}

function nextPhaseAfterWork() {
  state.completedWorkCount += 1;
  if (state.completedWorkCount % WORK_SESSIONS_PER_CYCLE === 0) {
    return "longBreak";
  }
  return "shortBreak";
}

function completePhase(natural) {
  stopTickLoop();

  if (natural && state.soundEnabled) {
    playChime();
  }

  if (state.phase === "work") {
    if (natural) {
      recordCompletedWork();
    }
    const next = nextPhaseAfterWork();
    // 休憩は自動でスタートする
    setPhase(next, { autoStart: true });
  } else {
    // 休憩が終わったら、次の作業はスタートボタンを押すまで待機する
    setPhase("work", { autoStart: false });
  }
}

function resetTimer() {
  stopTickLoop();
  state.phase = "work";
  state.completedWorkCount = 0;
  state.remainingMs = getDurationSeconds("work") * 1000;
  state.endTime = null;
  state.running = false;
  unlockTaskNameInput();
  updateDisplay();
}

function skipTimer() {
  // スキップでは通知音を鳴らさず、現在のフェーズを完了していないものとして次へ進む
  completePhase(false);
}

function playChime() {
  try {
    el.chimeSound.currentTime = 0;
    el.chimeSound.play().catch(() => {});
  } catch (e) {
    // 再生に失敗しても処理は継続する
  }
}

function handleTestModeToggle() {
  state.testMode = el.testModeToggle.checked;
  // モード切替時は現在のフェーズの残り時間を新しい長さに合わせてリセットする
  if (!state.running) {
    state.remainingMs = getDurationSeconds(state.phase) * 1000;
    updateDisplay();
  }
}

function handleSoundToggle() {
  state.soundEnabled = el.soundToggle.checked;
}

function recordCompletedWork() {
  const minutes = Math.round((getDurationSeconds("work") / 60) * 100) / 100;
  const now = new Date();
  addRecord({
    date: formatDateKey(now),
    taskName: state.sessionTaskName,
    minutes,
    timestamp: now.toISOString(),
  });
  renderTodaySummary();
  renderWeekChart();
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

function handleTaskNameInput() {
  if (!el.taskNameInput.disabled) {
    syncTaskColorPreview();
  }
}

function handleTaskColorChange() {
  const name = el.taskNameInput.value.trim();
  if (name && getKnownTaskNames().includes(name)) {
    setTaskColor(name, el.taskColorInput.value);
    renderTodaySummary();
    renderWeekChart();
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

function init() {
  el.startPauseBtn.addEventListener("click", toggleStartPause);
  el.resetBtn.addEventListener("click", resetTimer);
  el.skipBtn.addEventListener("click", skipTimer);
  el.soundToggle.addEventListener("change", handleSoundToggle);
  el.testModeToggle.addEventListener("change", handleTestModeToggle);
  el.taskNameInput.addEventListener("input", handleTaskNameInput);
  el.taskColorInput.addEventListener("change", handleTaskColorChange);
  el.weekPrevBtn.addEventListener("click", handleWeekPrev);
  el.weekNextBtn.addEventListener("click", handleWeekNext);
  document.addEventListener("keydown", handleKeydown);

  state.soundEnabled = el.soundToggle.checked;
  state.testMode = el.testModeToggle.checked;

  refreshTaskNameList();
  syncTaskColorPreview();
  renderTodaySummary();
  renderWeekChart();
  updateDisplay();
}

init();
