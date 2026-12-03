/*
 * AIRPORT RUNWAY — Priority Queue / Min-Heap DSA Game
 * CRUD mapping:
 *   CREATE  -> insert(plane)
 *   READ    -> peek(), getSortedSnapshot(), renderQueue()
 *   UPDATE  -> updateFuelAndRebuild() after every landing turn
 *   DELETE  -> extractMin() for a correct landing, removeById() for a wrong pick/crash
 */
'use strict';

class MinHeapPriorityQueue {
  constructor(compareFn) {
    this.heap = [];
    this.compare = compareFn;
  }

  get size() { return this.heap.length; }
  isEmpty() { return this.heap.length === 0; }

  insert(value) {
    this.heap.push(value);
    this._siftUp(this.heap.length - 1);
    return value;
  }

  peek() { return this.heap.length ? this.heap[0] : null; }

  extractMin() {
    if (!this.heap.length) return null;
    if (this.heap.length === 1) return this.heap.pop();
    const min = this.heap[0];
    this.heap[0] = this.heap.pop();
    this._siftDown(0);
    return min;
  }

  removeById(id) {
    const index = this.heap.findIndex((plane) => plane.id === id);
    if (index === -1) return null;
    const removed = this.heap[index];
    const last = this.heap.pop();
    if (index < this.heap.length) {
      this.heap[index] = last;
      const parent = Math.floor((index - 1) / 2);
      if (index > 0 && this.compare(this.heap[index], this.heap[parent]) < 0) {
        this._siftUp(index);
      } else {
        this._siftDown(index);
      }
    }
    return removed;
  }

  updateFuelAndRebuild(fuelBurn) {
    for (const plane of this.heap) plane.fuel = Math.max(0, plane.fuel - fuelBurn);
    // A plane's priority can change when its fuel changes, so rebuild the heap.
    for (let i = Math.floor(this.heap.length / 2) - 1; i >= 0; i--) this._siftDown(i);
  }

  getSortedSnapshot() {
    // Read-only view: sort a copy so the live heap structure is not modified.
    return [...this.heap].sort(this.compare);
  }

  toArray() { return [...this.heap]; }

  _siftUp(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.compare(this.heap[index], this.heap[parent]) >= 0) break;
      this._swap(index, parent);
      index = parent;
    }
  }

  _siftDown(index) {
    const length = this.heap.length;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      let smallest = index;
      if (left < length && this.compare(this.heap[left], this.heap[smallest]) < 0) smallest = left;
      if (right < length && this.compare(this.heap[right], this.heap[smallest]) < 0) smallest = right;
      if (smallest === index) break;
      this._swap(index, smallest);
      index = smallest;
    }
  }

  _swap(a, b) { [this.heap[a], this.heap[b]] = [this.heap[b], this.heap[a]]; }
}

// Emergency aircraft always outrank normal aircraft. Among equal status,
// lower fuel comes first; ties are resolved by earliest arrival sequence.
function comparePriority(a, b) {
  if (a.emergency !== b.emergency) return a.emergency ? -1 : 1;
  if (a.fuel !== b.fuel) return a.fuel - b.fuel;
  return a.sequence - b.sequence;
}

const FUEL_BURN_PER_TURN = 8;
const ARRIVAL_INTERVAL_SECONDS = 18;
const MAX_AIRCRAFT = 10;
const COLORS = ['#229b79', '#f69b36', '#8c6acb', '#e75a69', '#397fd1', '#17a6b5'];
const INITIAL_PLANES = [
  { callsign: 'MED 901', fuel: 18, emergency: true, color: '#e75a69' },
  { callsign: 'SKY 204', fuel: 25, emergency: false, color: '#f69b36' },
  { callsign: 'AIR 618', fuel: 60, emergency: false, color: '#229b79' },
  { callsign: 'JET 085', fuel: 85, emergency: false, color: '#8c6acb' }
];

const $ = (id) => document.getElementById(id);
const ui = {
  homeScreen: $('homeScreen'), gameScreen: $('gameScreen'), startGameBtn: $('startGameBtn'), howToBtn: $('howToBtn'),
  startFromHowBtn: $('startFromHowBtn'), brandHome: $('brandHome'), topStatus: $('topStatus'),
  pauseBtn: $('pauseBtn'), pauseIcon: $('pauseIcon'), pauseText: $('pauseText'), endShiftBtn: $('endShiftBtn'),
  flightLayer: $('flightLayer'), emptyAirspace: $('emptyAirspace'), queueList: $('queueList'), queueEmpty: $('queueEmpty'),
  queueCount: $('queueCount'), selectedReadout: $('selectedReadout'), turnReadout: $('turnReadout'), arrivalCountdown: $('arrivalCountdown'),
  expectedPlane: $('expectedPlane'), expectedPriority: $('expectedPriority'), landBtn: $('landBtn'), controlHint: $('controlHint'),
  lifeIcons: $('lifeIcons'), scoreValue: $('scoreValue'), correctValue: $('correctValue'), incidentValue: $('incidentValue'),
  operationLog: $('operationLog'), toggleHeapBtn: $('toggleHeapBtn'), heapArray: $('heapArray'), controlSignal: $('controlSignal'),
  addPlaneBtn: $('addPlaneBtn'), addModal: $('addModal'), addPlaneForm: $('addPlaneForm'), callsignInput: $('callsignInput'),
  fuelInput: $('fuelInput'), statusInput: $('statusInput'), howModal: $('howModal'), resultModal: $('resultModal'),
  resultEmblem: $('resultEmblem'), resultEyebrow: $('resultEyebrow'), resultTitle: $('resultTitle'), resultSubtitle: $('resultSubtitle'),
  finalScore: $('finalScore'), finalCorrect: $('finalCorrect'), finalWrong: $('finalWrong'), finalCrashed: $('finalCrashed'),
  finalTurns: $('finalTurns'), resultMessage: $('resultMessage'), playAgainBtn: $('playAgainBtn'), homeFromResultBtn: $('homeFromResultBtn'),
  landingPlane: $('landingPlane'), crashFlash: $('crashFlash'), pausedOverlay: $('pausedOverlay'), resumeOverlayBtn: $('resumeOverlayBtn'),
  toast: $('toast'), soundToggle: $('soundToggle'), soundIcon: $('soundIcon')
};

let game = null;
let arrivalTimerId = null;
let countdownTimerId = null;
let toastTimerId = null;
let soundEnabled = false;
let audioContext = null;

function createGameState() {
  return {
    phase: 'playing',
    queue: new MinHeapPriorityQueue(comparePriority),
    selectedId: null,
    score: 0,
    lives: 3,
    turn: 1,
    sequence: 0,
    correct: 0,
    wrong: 0,
    crashed: 0,
    landedHistory: [],
    incidentHistory: [],
    log: [],
    secondsUntilArrival: ARRIVAL_INTERVAL_SECONDS,
    startedAt: Date.now()
  };
}

function makePlane({ callsign, fuel, emergency = false, color }) {
  game.sequence += 1;
  return {
    id: `AC-${String(game.sequence).padStart(3, '0')}`,
    callsign: callsign.trim().toUpperCase(),
    fuel: Math.max(0, Math.min(100, Number(fuel))),
    emergency: Boolean(emergency),
    color: color || COLORS[(game.sequence - 1) % COLORS.length],
    sequence: game.sequence,
    arrivedTurn: game.turn
  };
}

function startGame() {
  stopTimers();
  game = createGameState();
  for (const planeData of INITIAL_PLANES) {
    const plane = makePlane(planeData);
    game.queue.insert(plane);
    addLog(`INSERT  ${plane.callsign} · ${plane.emergency ? 'EMERGENCY' : `${plane.fuel}% FUEL`}`, 'success');
  }
  game.selectedId = game.queue.peek()?.id ?? null;
  ui.homeScreen.classList.add('hidden');
  ui.gameScreen.classList.remove('hidden');
  ui.topStatus.textContent = 'LIVE OPERATION IN PROGRESS';
  ui.resultModal.classList.add('hidden');
  ui.howModal.classList.add('hidden');
  ui.pausedOverlay.classList.add('hidden');
  renderAll();
  startTimers();
  addLog('MIN-HEAP READY · EMERGENCY FIRST, THEN LOWEST FUEL', 'success');
  showToast('Airspace active. Select the highest-priority aircraft.', 'success');
}

function stopTimers() {
  if (arrivalTimerId !== null) clearInterval(arrivalTimerId);
  if (countdownTimerId !== null) clearInterval(countdownTimerId);
  arrivalTimerId = null;
  countdownTimerId = null;
}

function startTimers() {
  stopTimers();
  if (!game || game.phase !== 'playing') return;
  game.secondsUntilArrival = ARRIVAL_INTERVAL_SECONDS;
  countdownTimerId = setInterval(() => {
    if (!game || game.phase !== 'playing') return;
    game.secondsUntilArrival -= 1;
    ui.arrivalCountdown.textContent = `${game.secondsUntilArrival}s`;
    if (game.secondsUntilArrival <= 0) {
      spawnRandomPlane();
      game.secondsUntilArrival = ARRIVAL_INTERVAL_SECONDS;
      renderAll();
    }
  }, 1000);
  arrivalTimerId = countdownTimerId;
}

function spawnRandomPlane() {
  if (!game || game.phase !== 'playing') return;
  if (game.queue.size >= MAX_AIRCRAFT) {
    addLog('ARRIVAL HOLD · AIRSPACE CAPACITY REACHED', 'warning');
    showToast('Airspace is full. Land an aircraft to accept another arrival.', 'error');
    return;
  }
  const fuelOptions = [20, 25, 35, 45, 60, 70, 85, 95];
  const fuel = fuelOptions[Math.floor(Math.random() * fuelOptions.length)];
  const emergency = Math.random() < 0.16;
  const nextNo = String(Math.floor(100 + Math.random() * 900));
  const plane = makePlane({ callsign: `${emergency ? 'MAYDAY' : 'SKY'} ${nextNo}`, fuel, emergency });
  game.queue.insert(plane);
  if (!game.selectedId) game.selectedId = plane.id;
  addLog(`INSERT  ${plane.callsign} · ${emergency ? 'EMERGENCY' : `${fuel}% FUEL`}`, emergency ? 'danger' : 'success');
  showToast(`${plane.callsign} entered the airspace${emergency ? ' — emergency declared!' : '.'}`, emergency ? 'error' : 'success');
  playTone(emergency ? 520 : 740, 0.08);
}

function selectPlane(id) {
  if (!game || game.phase !== 'playing') return;
  if (!game.queue.toArray().some((plane) => plane.id === id)) return;
  game.selectedId = id;
  renderAll();
}

function authoriseLanding() {
  if (!game || game.phase !== 'playing' || !game.selectedId) return;
  const expected = game.queue.peek();
  if (!expected) {
    showToast('No aircraft is waiting to land.', 'error');
    return;
  }
  const selected = game.queue.toArray().find((plane) => plane.id === game.selectedId);
  if (!selected) return;

  if (selected.id === expected.id) {
    const landed = game.queue.extractMin(); // Correct action: EXTRACT-MIN.
    game.correct += 1;
    const points = 100 + Math.round((100 - landed.fuel) * 1.5);
    game.score += points;
    game.landedHistory.push({ ...landed, points, turn: game.turn });
    game.selectedId = null;
    addLog(`EXTRACT-MIN  ${landed.callsign} · SAFE LANDING +${points}`, 'success');
    showToast(`Correct priority! ${landed.callsign} landed safely. +${points} points`, 'success');
    animateLanding();
    playTone(880, 0.12);
    processFuelTurn();
  } else {
    const removed = game.queue.removeById(selected.id); // Wrong plane is deleted/crashed.
    if (!removed) return;
    game.wrong += 1;
    game.lives -= 1;
    game.incidentHistory.push({ type: 'wrong', callsign: removed.callsign, turn: game.turn });
    addLog(`WRONG LANDING  ${removed.callsign} · PRIORITY WAS ${expected.callsign}`, 'danger');
    showToast(`Incorrect! ${expected.callsign} had priority. One life lost.`, 'error');
    animateCrash();
    playTone(190, 0.22);
    processFuelTurn();
  }

  game.turn += 1;
  if (game.lives <= 0) {
    endGame('lives');
    return;
  }
  if (game.phase === 'playing') {
    if (!game.selectedId && game.queue.peek()) game.selectedId = game.queue.peek().id;
    renderAll();
    assertHeapIntegrity();
  }
}

function processFuelTurn() {
  if (!game) return;
  game.queue.updateFuelAndRebuild(FUEL_BURN_PER_TURN); // UPDATE + heap reordering.
  addLog(`UPDATE  WAITING AIRCRAFT FUEL −${FUEL_BURN_PER_TURN}% · HEAP REBUILT`, 'warning');

  const zeroFuelPlanes = game.queue.toArray().filter((plane) => plane.fuel <= 0);
  for (const plane of zeroFuelPlanes) {
    game.queue.removeById(plane.id); // DELETE aircraft that ran out of fuel.
    game.crashed += 1;
    game.lives -= 1;
    game.incidentHistory.push({ type: 'fuel', callsign: plane.callsign, turn: game.turn });
    addLog(`AUTO CRASH  ${plane.callsign} · FUEL EXHAUSTED`, 'danger');
    showToast(`${plane.callsign} ran out of fuel while waiting. One life lost.`, 'error');
    animateCrash();
  }

  if (game.selectedId && !game.queue.toArray().some((plane) => plane.id === game.selectedId)) game.selectedId = null;
  if (game.lives <= 0) return;
  if (!game.queue.peek()) {
    game.selectedId = null;
    addLog('AIRSPACE CLEAR · AWAITING NEXT ARRIVAL', 'success');
  }
}

function assertHeapIntegrity() {
  if (!game) return;
  const heap = game.queue.toArray();
  for (let i = 1; i < heap.length; i++) {
    const parent = Math.floor((i - 1) / 2);
    if (comparePriority(heap[parent], heap[i]) > 0) {
      console.error('Min-heap invariant violated', heap);
      addLog('HEAP VALIDATION ERROR · CHECK PRIORITY COMPARATOR', 'danger');
      break;
    }
  }
}

function addCustomPlane(event) {
  event.preventDefault();
  if (!game || game.phase !== 'playing') return;
  if (game.queue.size >= MAX_AIRCRAFT) {
    showToast(`Queue limit reached (${MAX_AIRCRAFT} aircraft).`, 'error');
    return;
  }
  const formData = new FormData(ui.addPlaneForm);
  const callsign = String(formData.get('callsign') || '').trim();
  const fuel = Number(formData.get('fuel'));
  const emergency = formData.get('status') === 'emergency';
  if (!callsign || !Number.isFinite(fuel) || fuel < 1 || fuel > 100) {
    showToast('Enter a valid callsign and fuel level.', 'error');
    return;
  }
  const plane = makePlane({ callsign, fuel, emergency });
  game.queue.insert(plane);
  if (!game.selectedId) game.selectedId = plane.id;
  addLog(`INSERT  ${plane.callsign} · ${emergency ? 'EMERGENCY' : `${fuel}% FUEL`}`, emergency ? 'danger' : 'success');
  closeModal('addModal');
  ui.addPlaneForm.reset();
  renderAll();
  showToast(`${plane.callsign} inserted into the min-heap.`, 'success');
  playTone(660, .08);
}

function pauseGame() {
  if (!game) return;
  if (game.phase === 'playing') {
    game.phase = 'paused';
    stopTimers();
    ui.pausedOverlay.classList.remove('hidden');
    ui.pauseIcon.textContent = '▶';
    ui.pauseText.textContent = 'RESUME';
    ui.topStatus.textContent = 'SIMULATION PAUSED';
    addLog('SYSTEM PAUSED BY OPERATOR', 'warning');
  } else if (game.phase === 'paused') {
    resumeGame();
  }
}

function resumeGame() {
  if (!game || game.phase !== 'paused') return;
  game.phase = 'playing';
  ui.pausedOverlay.classList.add('hidden');
  ui.pauseIcon.textContent = 'Ⅱ';
  ui.pauseText.textContent = 'PAUSE';
  ui.topStatus.textContent = 'LIVE OPERATION IN PROGRESS';
  startTimers();
  addLog('SYSTEM RESUMED · AIRSPACE LIVE', 'success');
}

function endGame(reason = 'manual') {
  if (!game || game.phase === 'over') return;
  game.phase = 'over';
  stopTimers();
  ui.pausedOverlay.classList.add('hidden');
  ui.topStatus.textContent = 'SHIFT REPORT GENERATED';
  const isGameOver = reason === 'lives';
  ui.resultEmblem.textContent = isGameOver ? '!' : '✈';
  ui.resultEyebrow.textContent = isGameOver ? 'SAFETY LIMIT REACHED' : 'SHIFT REPORT · COMPLETE';
  ui.resultTitle.innerHTML = isGameOver ? 'Operation <em>over.</em>' : 'Good <em>work.</em>';
  ui.resultSubtitle.textContent = isGameOver
    ? 'All safety lives have been used. Review the report and try another shift.'
    : 'Your air traffic control shift has been closed by the operator.';
  ui.finalScore.textContent = String(game.score).padStart(4, '0');
  ui.finalCorrect.textContent = String(game.correct).padStart(2, '0');
  ui.finalWrong.textContent = String(game.wrong).padStart(2, '0');
  ui.finalCrashed.textContent = String(game.crashed).padStart(2, '0');
  ui.finalTurns.textContent = String(Math.max(0, game.turn - 1)).padStart(2, '0');
  const attempts = game.correct + game.wrong;
  const accuracy = attempts ? Math.round((game.correct / attempts) * 100) : 0;
  ui.resultMessage.textContent = `Priority accuracy: ${accuracy}%. Safe landings: ${game.correct}. Total incidents: ${game.wrong + game.crashed}. ${game.queue.size} aircraft still in the queue.`;
  ui.resultModal.classList.remove('hidden');
  addLog(`SHIFT CLOSED · SCORE ${game.score} · ACCURACY ${accuracy}%`, 'success');
}

function goHome() {
  stopTimers();
  game = null;
  ui.resultModal.classList.add('hidden');
  ui.howModal.classList.add('hidden');
  ui.addModal.classList.add('hidden');
  ui.gameScreen.classList.add('hidden');
  ui.homeScreen.classList.remove('hidden');
  ui.topStatus.textContent = 'SIMULATOR READY';
}

function renderAll() {
  if (!game) return;
  renderAircraft();
  renderQueue();
  renderControls();
  renderStats();
  renderHeapArray();
}

function renderAircraft() {
  ui.flightLayer.innerHTML = '';
  const planes = game.queue.getSortedSnapshot();
  const positions = getAircraftPositions(planes.length);
  planes.forEach((plane, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `aircraft${plane.emergency ? ' emergency' : ''}${plane.id === game.selectedId ? ' selected' : ''}`;
    button.style.left = `${positions[index].x}%`;
    button.style.top = `${positions[index].y}%`;
    button.style.setProperty('--plane-color', plane.color);
    button.style.animationDelay = `${(index % 5) * -0.63}s`;
    button.setAttribute('aria-label', `${plane.callsign}, ${plane.emergency ? 'emergency' : 'normal'}, fuel ${plane.fuel} percent. Select aircraft.`);
    button.title = `${plane.callsign} · ${plane.emergency ? 'EMERGENCY' : `${plane.fuel}% FUEL`}`;
    button.innerHTML = `${plane.emergency ? '<span class="emergency-mark">!</span><span class="mini-emergency">EMERGENCY</span>' : ''}${planeSvg(plane.color)}<span class="plane-name">${escapeHtml(plane.callsign)}</span><span class="fuel-track"><span class="fuel-fill ${fuelClass(plane.fuel)}" style="display:block;width:${plane.fuel}%"></span></span>`;
    button.addEventListener('click', () => selectPlane(plane.id));
    ui.flightLayer.appendChild(button);
  });
  ui.emptyAirspace.classList.toggle('hidden', planes.length > 0);
}

function getAircraftPositions(count) {
  const patterns = [
    { x: 17, y: 25 }, { x: 49, y: 15 }, { x: 79, y: 34 }, { x: 35, y: 61 },
    { x: 66, y: 68 }, { x: 88, y: 12 }, { x: 11, y: 68 }, { x: 54, y: 43 },
    { x: 27, y: 43 }, { x: 73, y: 53 }
  ];
  return Array.from({ length: count }, (_, i) => patterns[i % patterns.length]);
}

function planeSvg(color) {
  return `<svg viewBox="0 0 120 62" role="img" aria-hidden="true">
    <path d="M47 25 L26 4 L42 4 L66 25 Z" fill="${color}" stroke="#24335f" stroke-width="2.7" stroke-linejoin="round"/>
    <path d="M57 34 L84 55 L67 55 L44 35 Z" fill="${color}" stroke="#24335f" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M15 31 L3 20 L16 20 L30 31 Z" fill="${color}" stroke="#24335f" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M14 34 C18 18 44 14 76 20 C99 24 111 31 111 36 C111 43 96 49 70 50 L30 47 C19 45 12 40 14 34Z" fill="${color}" stroke="#24335f" stroke-width="2.7" stroke-linejoin="round"/>
    <path d="M78 24 C88 24 95 29 95 35 C95 41 88 45 77 45" fill="rgba(255,255,255,.28)"/>
    <circle cx="42" cy="34" r="5.2" fill="#b9efff" stroke="#24335f" stroke-width="1.8"/><circle cx="59" cy="35" r="5.2" fill="#b9efff" stroke="#24335f" stroke-width="1.8"/><circle cx="76" cy="36" r="5.2" fill="#b9efff" stroke="#24335f" stroke-width="1.8"/>
    <circle cx="98" cy="36" r="3.1" fill="#fff" stroke="#24335f" stroke-width="1.5"/>
  </svg>`;
}

function renderQueue() {
  const sorted = game.queue.getSortedSnapshot();
  ui.queueList.innerHTML = '';
  sorted.forEach((plane, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `queue-item${plane.emergency ? ' is-emergency' : ''}${plane.id === game.selectedId ? ' selected' : ''}${index === 0 ? ' is-next' : ''}`;
    button.innerHTML = `<span class="queue-rank">${index + 1}</span><span class="queue-info"><strong>${escapeHtml(plane.callsign)}</strong><small>${plane.emergency ? '⚠ EMERGENCY · TOP PRIORITY' : `${fuelDescription(plane.fuel)} · ${plane.id}`}</small></span><span class="queue-fuel"><strong>${plane.fuel}%</strong><small>FUEL</small></span>`;
    button.setAttribute('aria-label', `Priority ${index + 1}: ${plane.callsign}, ${plane.fuel}% fuel. Select.`);
    button.addEventListener('click', () => selectPlane(plane.id));
    ui.queueList.appendChild(button);
  });
  ui.queueCount.textContent = String(sorted.length).padStart(2, '0');
  ui.queueEmpty.classList.toggle('hidden', sorted.length > 0);
  ui.queueList.classList.toggle('hidden', sorted.length === 0);
}

function renderControls() {
  const selected = game.queue.toArray().find((plane) => plane.id === game.selectedId);
  const expected = game.queue.peek();
  ui.selectedReadout.textContent = selected ? `${selected.callsign} · ${selected.fuel}%` : 'None selected';
  ui.expectedPlane.textContent = expected ? expected.callsign : 'No aircraft';
  ui.expectedPriority.textContent = expected ? (expected.emergency ? 'EMERGENCY' : `FUEL ${expected.fuel}%`) : 'CLEAR';
  ui.turnReadout.textContent = String(game.turn).padStart(2, '0');
  ui.arrivalCountdown.textContent = `${game.secondsUntilArrival}s`;
  ui.landBtn.disabled = !selected || game.phase !== 'playing';
  ui.controlSignal.textContent = game.phase === 'paused' ? '● PAUSED' : (expected ? '● READY' : '● CLEAR');
  ui.controlSignal.style.color = game.phase === 'paused' ? '#e7a33f' : 'var(--green)';
  if (!selected) ui.controlHint.textContent = expected ? 'Select an aircraft in the airspace or queue.' : 'No aircraft available. Wait for the next arrival.';
  else if (expected && selected.id === expected.id) ui.controlHint.textContent = 'Correct choice. This aircraft is at the top of the min-heap.';
  else ui.controlHint.textContent = `Priority check: ${expected ? expected.callsign : 'none'} must land first.`;
  ui.lifeIcons.innerHTML = Array.from({ length: 3 }, (_, i) => `<span class="${i >= game.lives ? 'lost' : ''}">♥</span>`).join(' ');
  ui.lifeIcons.setAttribute('aria-label', `${game.lives} of 3 lives remaining`);
  ui.pauseBtn.disabled = game.phase === 'over';
}

function renderStats() {
  ui.scoreValue.textContent = String(game.score).padStart(4, '0');
  ui.correctValue.textContent = String(game.correct).padStart(2, '0');
  ui.incidentValue.textContent = String(game.wrong + game.crashed).padStart(2, '0');
}

function renderHeapArray() {
  const items = game.queue.toArray();
  ui.heapArray.innerHTML = '';
  items.forEach((plane, index) => {
    const node = document.createElement('span');
    node.className = 'heap-node';
    node.textContent = `${index}: ${plane.emergency ? 'E' : ''}${plane.callsign} · ${plane.fuel}%`;
    ui.heapArray.appendChild(node);
  });
  if (!items.length) ui.heapArray.textContent = 'Heap is empty.';
}

function addLog(message, kind = '') {
  if (!game) return;
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  game.log.unshift({ message, kind, time });
  game.log = game.log.slice(0, 28);
  ui.operationLog.innerHTML = game.log.slice(0, 5).map((entry) => `<div class="log-entry ${entry.kind}"><span class="log-dot"></span><span>${escapeHtml(entry.message)}</span><time>${entry.time}</time></div>`).join('');
}

function animateLanding() {
  ui.landingPlane.classList.remove('hidden');
  ui.landingPlane.style.animation = 'none';
  void ui.landingPlane.offsetWidth;
  ui.landingPlane.style.animation = '';
  window.setTimeout(() => ui.landingPlane.classList.add('hidden'), 1550);
}

function animateCrash() {
  ui.crashFlash.classList.remove('hidden');
  ui.crashFlash.style.animation = 'none';
  void ui.crashFlash.offsetWidth;
  ui.crashFlash.style.animation = '';
  window.setTimeout(() => ui.crashFlash.classList.add('hidden'), 850);
}

function showToast(message, type = '') {
  ui.toast.textContent = message;
  ui.toast.className = `toast show ${type}`;
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => ui.toast.classList.remove('show'), 2800);
}

function openModal(id) {
  $(id).classList.remove('hidden');
  if (id === 'addModal') setTimeout(() => ui.callsignInput.focus(), 60);
}
function closeModal(id) { $(id).classList.add('hidden'); }

function fuelClass(fuel) { return fuel <= 15 ? 'critical' : fuel <= 30 ? 'low' : ''; }
function fuelDescription(fuel) { return fuel <= 15 ? 'CRITICAL FUEL' : fuel <= 30 ? 'LOW FUEL' : 'NORMAL'; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

function playTone(frequency, duration) {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioContext = audioContext || new AudioCtx();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.055, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch (error) { console.warn('Audio unavailable:', error); }
}

// Controls and event wiring.
ui.startGameBtn.addEventListener('click', startGame);
ui.startFromHowBtn.addEventListener('click', startGame);
ui.howToBtn.addEventListener('click', () => openModal('howModal'));
ui.addPlaneBtn.addEventListener('click', () => openModal('addModal'));
ui.addPlaneForm.addEventListener('submit', addCustomPlane);
ui.landBtn.addEventListener('click', authoriseLanding);
ui.pauseBtn.addEventListener('click', pauseGame);
ui.resumeOverlayBtn.addEventListener('click', resumeGame);
ui.endShiftBtn.addEventListener('click', () => endGame('manual'));
ui.playAgainBtn.addEventListener('click', startGame);
ui.homeFromResultBtn.addEventListener('click', goHome);
ui.brandHome.addEventListener('click', (event) => { event.preventDefault(); goHome(); });
ui.soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  ui.soundIcon.textContent = soundEnabled ? '♫' : '♪';
  ui.soundToggle.setAttribute('aria-label', soundEnabled ? 'Mute sound' : 'Enable sound');
  showToast(soundEnabled ? 'Sound effects enabled.' : 'Sound effects muted.');
  if (soundEnabled) playTone(660, .08);
});
ui.toggleHeapBtn.addEventListener('click', () => {
  const isHidden = ui.heapArray.classList.contains('hidden');
  ui.heapArray.classList.toggle('hidden', !isHidden);
  ui.operationLog.classList.toggle('hidden', isHidden);
  ui.toggleHeapBtn.innerHTML = isHidden ? 'VIEW OPERATION LOG <span>↗</span>' : 'VIEW HEAP ARRAY <span>↗</span>';
});
document.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', () => closeModal(button.dataset.closeModal)));
document.querySelectorAll('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => {
  if (event.target === backdrop && backdrop.id !== 'resultModal') backdrop.classList.add('hidden');
}));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    ['howModal', 'addModal'].forEach((id) => closeModal(id));
  }
  if (event.key === 'Enter' && game && game.phase === 'playing' && document.activeElement === document.body) authoriseLanding();
});

// Tiny startup self-test: confirms emergency-first and lowest-fuel ordering.
(function runHeapSelfTest() {
  const testHeap = new MinHeapPriorityQueue(comparePriority);
  testHeap.insert({ id: 'n1', emergency: false, fuel: 10, sequence: 1 });
  testHeap.insert({ id: 'e1', emergency: true, fuel: 80, sequence: 2 });
  testHeap.insert({ id: 'n2', emergency: false, fuel: 25, sequence: 3 });
  const passed = testHeap.peek().id === 'e1' && testHeap.extractMin().id === 'e1' && testHeap.peek().id === 'n1';
  console.info(`[Airport Runway] Min-heap self-test: ${passed ? 'PASS' : 'FAIL'}`);
})();
