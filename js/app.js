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
};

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
  updateDisplay();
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
  document.addEventListener("keydown", handleKeydown);

  state.soundEnabled = el.soundToggle.checked;
  state.testMode = el.testModeToggle.checked;

  updateDisplay();
}

init();
