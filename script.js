(function () {
  'use strict';
  var DIFFICULTIES = {
    easy:   { name: '初级', rows: 9,  cols: 9,  mines: 10 },
    medium: { name: '中级', rows: 16, cols: 16, mines: 40 },
    hard:   { name: '高级', rows: 16, cols: 30, mines: 99 }
  };
  var BASE_SIZES = { easy: 40, medium: 32, hard: 26 };
  var level = 'easy';
  var rows, cols, mineCount;
  var grid = [], cellEls = [];
  var flags = 0, revealedCount = 0;
  var state = 'ready';
  var firstClickDone = false;
  var time = 0, timerInterval = null, toastTimer = null;
  var boardEl  = document.getElementById('board');
  var minesLcd = document.getElementById('mines');
  var timeLcd  = document.getElementById('time');
  var resetBtn = document.getElementById('reset');
  var toastEl  = document.getElementById('toast');

  function idx(r, c) { return r * cols + c; }
  function inB(r, c) { return r >= 0 && r < rows && c >= 0 && c < cols; }
  function neighbors(r, c) {
    var out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (inB(r + dr, c + dc)) out.push([r + dr, c + dc]);
    }
    return out;
  }
  function cellSize() {
    var conf = DIFFICULTIES[level];
    var maxW = Math.min(window.innerWidth - 36, 1100);
    var maxH = window.innerHeight - 260;
    return Math.max(18, Math.min(BASE_SIZES[level], Math.floor(maxW / conf.cols), Math.floor(maxH / conf.rows)));
  }
  function startGame(lv) {
    level = lv;
    var conf = DIFFICULTIES[level];
    rows = conf.rows; cols = conf.cols; mineCount = conf.mines;
    state = 'ready'; firstClickDone = false; flags = 0; revealedCount = 0; time = 0;
    clearInterval(timerInterval); timerInterval = null;
    grid = [];
    for (var i = 0; i < rows * cols; i++)
      grid.push({ mine: false, revealed: false, flagged: false, adj: 0, exploded: false });
    buildBoard();
    resetBtn.textContent = '🙂';
    updateLcd();
    var btns = document.querySelectorAll('#difficulty button');
    for (var j = 0; j < btns.length; j++) btns[j].classList.toggle('active', btns[j].dataset.level === lv);
  }
  function buildBoard() {
    boardEl.innerHTML = '';
    var sz = cellSize();
    boardEl.style.gridTemplateColumns = 'repeat(' + cols + ', ' + sz + 'px)';
    boardEl.style.setProperty('--bd', sz < 24 ? '2px' : '3px');
    cellEls = [];
    for (var i = 0; i < rows * cols; i++) {
      var el = document.createElement('div');
      el.className = 'cell';
      el.style.width = sz + 'px'; el.style.height = sz + 'px';
      el.style.fontSize = Math.round(sz * 0.58) + 'px';
      var r = Math.floor(i / cols), c = i % cols;
      el.addEventListener('click', function (rr, cc) { return function () { onLeft(rr, cc); }; }(r, c));
      el.addEventListener('contextmenu', function (rr, cc) { return function (e) { e.preventDefault(); onRight(rr, cc); }; }(r, c));
      el.addEventListener('touchstart', function (rr, cc) { return function (e) { touchStart(e, rr, cc); }; }(r, c), { passive: false });
      el.addEventListener('touchend', function (rr, cc) { return function (e) { touchEnd(e, rr, cc); }; }(r, c), { passive: false });
      el.addEventListener('touchcancel', function () { clearPress(); });
      boardEl.appendChild(el); cellEls.push(el);
    }
  }
  function placeMines(safeR, safeC) {
    var excluded = new Set([idx(safeR, safeC)]);
    var nb = neighbors(safeR, safeC);
    for (var i = 0; i < nb.length; i++) excluded.add(idx(nb[i][0], nb[i][1]));
    var candidates = [];
    for (var k = 0; k < rows * cols; k++) if (!excluded.has(k)) candidates.push(k);
    for (var m = candidates.length - 1; m > 0; m--) {
      var j = Math.floor(Math.random() * (m + 1));
      var t = candidates[m]; candidates[m] = candidates[j]; candidates[j] = t;
    }
    for (var n = 0; n < mineCount; n++) grid[candidates[n]].mine = true;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (grid[idx(r, c)].mine) continue;
      var cnt = 0, adj = neighbors(r, c);
      for (var a = 0; a < adj.length; a++) if (grid[idx(adj[a][0], adj[a][1])].mine) cnt++;
      grid[idx(r, c)].adj = cnt;
    }
  }
  function onLeft(r, c) {
    if (state === 'won' || state === 'lost') return;
    var cell = grid[idx(r, c)];
    if (cell.flagged) return;
    if (!firstClickDone) { firstClickDone = true; placeMines(r, c); state = 'playing'; startTimer(); }
    if (cell.mine) { lose(r, c); return; }
    revealArea(r, c);
    if (revealedCount === rows * cols - mineCount) win();
    updateAll();
  }
  function onRight(r, c) {
    if (state === 'won' || state === 'lost') return;
    var cell = grid[idx(r, c)];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    flags += cell.flagged ? 1 : -1;
    updateCell(idx(r, c)); updateLcd();
  }
  function revealArea(sr, sc) {
    var stack = [[sr, sc]];
    while (stack.length) {
      var p = stack.pop(), i = idx(p[0], p[1]), cell = grid[i];
      if (cell.revealed || cell.flagged || cell.mine) continue;
      cell.revealed = true; revealedCount++;
      if (cell.adj === 0) {
        var nb = neighbors(p[0], p[1]);
        for (var k = 0; k < nb.length; k++) {
          var n = grid[idx(nb[k][0], nb[k][1])];
          if (!n.revealed && !n.flagged) stack.push([nb[k][0], nb[k][1]]);
        }
      }
    }
  }
  function win() {
    state = 'won'; clearInterval(timerInterval); flags = 0;
    for (var i = 0; i < grid.length; i++) if (grid[i].mine) { grid[i].flagged = true; flags++; }
    resetBtn.textContent = '😎'; updateAll(); updateLcd();
    showToast('🎉 恭喜通关！用时 ' + time + ' 秒', 'win');
  }
  function lose(r, c) {
    state = 'lost'; clearInterval(timerInterval);
    grid[idx(r, c)].exploded = true;
    for (var i = 0; i < grid.length; i++) if (grid[i].mine) grid[i].revealed = true;
    resetBtn.textContent = '😵'; updateAll(); updateLcd();
    showToast('💥 踩到地雷了！', 'lose');
  }
  function updateCell(i) {
    var cell = grid[i], el = cellEls[i];
    el.className = 'cell'; el.textContent = '';
    if (cell.revealed) {
      el.classList.add('revealed');
      if (cell.mine) { el.textContent = '💣'; if (cell.exploded) el.classList.add('exploded'); }
      else if (cell.adj > 0) { el.textContent = cell.adj; el.classList.add('n' + cell.adj); }
    } else if (cell.flagged) { el.textContent = '🚩'; el.classList.add('flagged'); }
  }
  function updateAll() { for (var i = 0; i < grid.length; i++) updateCell(i); }
  function pad(n) { return String(Math.max(0, Math.min(999, n))).padStart(3, '0'); }
  function updateLcd() { minesLcd.textContent = pad(mineCount - flags); timeLcd.textContent = pad(time); }
  function startTimer() { time = 0; updateLcd(); timerInterval = setInterval(function () { if (time < 999) { time++; updateLcd(); } }, 1000); }
  var pressTimer = null, longPressFired = false;
  function clearPress() { clearTimeout(pressTimer); pressTimer = null; }
  function touchStart(e, r, c) {
    e.preventDefault(); longPressFired = false; clearPress();
    pressTimer = setTimeout(function () { longPressFired = true; onRight(r, c); }, 450);
  }
  function touchEnd(e, r, c) { e.preventDefault(); clearPress(); if (!longPressFired) onLeft(r, c); }
  function showToast(msg, type) {
    toastEl.textContent = msg; toastEl.className = 'toast ' + type + ' show';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }
  resetBtn.addEventListener('click', function () { startGame(level); });
  var diffBtns = document.querySelectorAll('#difficulty button');
  for (var i = 0; i < diffBtns.length; i++) diffBtns[i].addEventListener('click', function (lv) { return function () { startGame(lv); }; }(diffBtns[i].dataset.level));
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { buildBoard(); updateAll(); }, 150);
  });
  startGame('easy');
})();
