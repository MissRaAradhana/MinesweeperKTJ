let config = { rows: 9, cols: 9, mines: 10, mode: 'easy' };
let boardData = [];
let minesList = [];
let isFirstClick = true;
let isGameOver = false;
let flagsPlaced = 0;
let cellsRevealed = 0;

// Timer State
let timerInterval = null;
let timeElapsed = 0;

// DOM Elements
const boardEl = document.getElementById('board');
const minesCountEl = document.getElementById('mines-count');
const timerEl = document.getElementById('timer');
const statusEl = document.getElementById('game-status');

// Initialize on Load
window.onload = () => {
    loadStats();
    setupEventListeners();
    initGame();
};

function setupEventListeners() {
    document.getElementById('new-game-btn').addEventListener('click', () => {
        applySettings();
        initGame();
    });
    document.getElementById('board-theme').addEventListener('change', function(e) {
    // This changes <html> to <html data-theme="ocean">
    document.documentElement.setAttribute('data-theme', e.target.value);
});
    document.getElementById('reset-btn').addEventListener('click', initGame);
    document.getElementById('clear-stats-btn').addEventListener('click', resetStats);
    document.getElementById('difficulty').addEventListener('change', function() {
        applySettings();
        initGame();
    })
    document.getElementById('cell-size-slider').addEventListener('input', function(e) {
    document.documentElement.style.setProperty('--cell-size', e.target.value + 'px');
});
    
    // Keyboard Navigation
    boardEl.addEventListener('keydown', handleKeyboard);
    
    // Status click to restart
    statusEl.addEventListener('click', initGame);
}
function applySettings() {
    const diff = document.getElementById('difficulty').value;
    if (diff === 'easy') config = { rows: 9, cols: 9, mines: 10, mode: 'easy' };
    else if (diff === 'medium') config = { rows: 16, cols: 16, mines: 40, mode: 'medium' };
    else if (diff === 'hard') config = { rows: 16, cols: 30, mines: 99, mode: 'hard' };
    else if (diff === 'custom') {
        let w = parseInt(document.getElementById('custom-w').value) || 9;
        let h = parseInt(document.getElementById('custom-h').value) || 9;
        let m = parseInt(document.getElementById('custom-m').value) || 10;
        
        // 1. Warning for sizes above 100
        if (w > 100 || h > 100) {
            alert("Warning: Grid sizes above 100 are too large! Your input has been limited to 100x100 to prevent the browser from crashing.");
        }
        
        // Strictly limit dimensions: Minimum 4x4, Maximum 100x100
        const clampedCols = Math.max(4, Math.min(100, w));
        const clampedRows = Math.max(4, Math.min(100, h));
        
        // 2. Warning and limit for too many mines
        // Limits the maximum mines to 50% of the total board size
        const maxMines = Math.floor((clampedCols * clampedRows) * 0.50);
        if (m > maxMines) {
            alert(`Warning: Too many mines! For a ${clampedCols}x${clampedRows} grid, the maximum number of mines allowed is ${maxMines}.`);
        }
        const clampedMines = Math.max(1, Math.min(m, maxMines));

        // Update the input fields so the user sees their values were corrected
        document.getElementById('custom-w').value = clampedCols;
        document.getElementById('custom-h').value = clampedRows;
        document.getElementById('custom-m').value = clampedMines;

        // Apply to config
        config = { 
            rows: clampedRows, 
            cols: clampedCols, 
            mines: clampedMines, 
            mode: 'custom' 
        };
    }
}

function initGame() {
    clearInterval(timerInterval);
    timeElapsed = 0;
    timerEl.innerText = '0';
    flagsPlaced = 0;
    cellsRevealed = 0;
    isFirstClick = true;
    isGameOver = false;
    boardData = [];
    minesList = [];
    statusEl.innerText = '😊';
    updateMineCounter();
    document.documentElement.style.setProperty('--cell-size', '32px');
    document.getElementById('cell-size-slider').value = 32;

    // Setup CSS Grid variable
    boardEl.style.setProperty('--cols', config.cols);
    boardEl.innerHTML = '';

    // Create a DocumentFragment to prevent the "growing" visual bug
    const fragment = document.createDocumentFragment();

    for (let r = 0; r < config.rows; r++) {
        let rowArray = [];
        for (let c = 0; c < config.cols; c++) {
            const cellEl = document.createElement('div');
            cellEl.classList.add('cell');
            cellEl.tabIndex = 0; 
            cellEl.dataset.r = r;
            cellEl.dataset.c = c;

            cellEl.addEventListener('mousedown', handleMouseClick);
            cellEl.addEventListener('contextmenu', (e) => e.preventDefault());

            fragment.appendChild(cellEl);

            rowArray.push({
                r, c,
                el: cellEl,
                isMine: false,
                isRevealed: false,
                state: 'hidden', 
                adjacent: 0
            });
        }
        boardData.push(rowArray);
    }
    
    // Append all cells to the screen instantly
    boardEl.appendChild(fragment); 
}
// ---- INTERACTIONS ----

function handleMouseClick(e) {
    if (isGameOver) return;
    const r = parseInt(this.dataset.r);
    const c = parseInt(this.dataset.c);
    const cell = boardData[r][c];

    // Right Click
    if (e.button === 2) {
        handleRightClick(cell);
        return;
    }

    // Left Click on revealed cell = Chord Action
    if (e.button === 0 && cell.isRevealed) {
        attemptChord(cell);
        return;
    }

    // Left Click on hidden cell
    if (e.button === 0 && cell.state === 'hidden') {
        if (isFirstClick) {
            startTimer();
            placeMinesSafeFirstClick(r, c);
            isFirstClick = false;
        }
        revealCell(cell);
    }
}

function handleRightClick(cell) {
    if (cell.isRevealed) return;
    
    // Cycle: hidden -> flag -> question -> hidden
    if (cell.state === 'hidden') {
        if (flagsPlaced >= config.mines) return; // Optional restriction
        cell.state = 'flag';
        cell.el.innerText = '🚩';
        flagsPlaced++;
    } else if (cell.state === 'flag') {
        cell.state = 'question';
        cell.el.innerText = '❓';
        flagsPlaced--;
    } else if (cell.state === 'question') {
        cell.state = 'hidden';
        cell.el.innerText = '';
    }
    updateMineCounter();
}

// ---- LOGIC ----

function placeMinesSafeFirstClick(firstR, firstC) {
    let allCoords = [];
    for (let r = 0; r < config.rows; r++) {
        for (let c = 0; c < config.cols; c++) {
            // Exclude the clicked cell and its 8 neighbors from mines
            if (Math.abs(r - firstR) <= 1 && Math.abs(c - firstC) <= 1) continue;
            allCoords.push({ r, c });
        }
    }

    // Shuffle and pick
    allCoords.sort(() => Math.random() - 0.5);
    minesList = allCoords.slice(0, config.mines);

    minesList.forEach(m => {
        boardData[m.r][m.c].isMine = true;
    });

    // Compute Adjacencies
    for (let r = 0; r < config.rows; r++) {
        for (let c = 0; c < config.cols; c++) {
            if (!boardData[r][c].isMine) {
                boardData[r][c].adjacent = countSurroundingMines(r, c);
            }
        }
    }
}

function countSurroundingMines(r, c) {
    let count = 0;
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            const nr = r + i, nc = c + j;
            if (isValid(nr, nc) && boardData[nr][nc].isMine) count++;
        }
    }
    return count;
}

// Flood Fill Algorithm (BFS) - Optimized for 100x100 Grids!
function revealCell(cell) {
    if (cell.isRevealed || cell.state === 'flag') return;

    if (cell.isMine) {
        triggerGameOver(cell);
        return;
    }

    // BFS Queue setup
    let queue = [cell];
    let head = 0;
    
    // CRITICAL FIX: Mark true BEFORE processing to prevent duplicate memory explosions
    cell.isRevealed = true; 

    while (head < queue.length) {
        let current = queue[head++]; // Much faster than queue.shift()

        // Reveal the cell in the DOM
        current.el.classList.add('revealed');
        current.el.innerText = current.adjacent > 0 ? current.adjacent : '';
        if (current.adjacent > 0) current.el.classList.add(`x${current.adjacent}`);
        
        cellsRevealed++;

        // If 0 adjacent, add valid neighbors to queue
        if (current.adjacent === 0) {
            for (let i = -1; i <= 1; i++) {
                for (let j = -1; j <= 1; j++) {
                    const nr = current.r + i, nc = current.c + j;
                    if (isValid(nr, nc)) {
                        let neighbor = boardData[nr][nc];
                        
                        if (!neighbor.isRevealed && neighbor.state !== 'flag') {
                            neighbor.isRevealed = true; // Mark BEFORE pushing
                            queue.push(neighbor);
                        }
                    }
                }
            }
        }
    }
    checkWinCondition();
}

// Chord Action: Auto-reveal if adjacent flags match number
function attemptChord(cell) {
    if (cell.adjacent === 0) return;
    
    let flaggedCount = 0;
    let hiddenNeighbors = [];

    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            const nr = cell.r + i, nc = cell.c + j;
            if (isValid(nr, nc)) {
                let neighbor = boardData[nr][nc];
                if (neighbor.state === 'flag') flaggedCount++;
                else if (!neighbor.isRevealed) hiddenNeighbors.push(neighbor);
            }
        }
    }

    if (flaggedCount === cell.adjacent) {
        hiddenNeighbors.forEach(n => revealCell(n));
    }
}

// ---- GAME STATE & UI ----

function triggerGameOver(clickedMine) {
    isGameOver = true;
    clearInterval(timerInterval);
    statusEl.innerText = '😵';

    // Sort mines by distance from the clicked mine for sequential explosion
    minesList.sort((a, b) => {
        let distA = Math.hypot(a.r - clickedMine.r, a.c - clickedMine.c);
        let distB = Math.hypot(b.r - clickedMine.r, b.c - clickedMine.c);
        return distA - distB;
    });

    // Animate Mines
    minesList.forEach((m, index) => {
        let cell = boardData[m.r][m.c];
        if (cell.state !== 'flag') {
            setTimeout(() => {
                cell.el.innerText = '💣';
                cell.el.classList.add('revealed', 'explode');
            }, index * 40); // 40ms stagger
        }
    });

    // Find incorrect flags
    for (let r = 0; r < config.rows; r++) {
        for (let c = 0; c < config.cols; c++) {
            let cell = boardData[r][c];
            if (cell.state === 'flag' && !cell.isMine) {
                cell.el.classList.add('incorrect-flag');
            }
        }
    }
    
    updateStatsRecord(false);
}

function checkWinCondition() {
    const totalSafeCells = (config.rows * config.cols) - config.mines;
    if (cellsRevealed === totalSafeCells) {
        isGameOver = true;
        clearInterval(timerInterval);
        statusEl.innerText = '😎';

        // Flag remaining mines
        minesList.forEach(m => {
            let cell = boardData[m.r][m.c];
            if (cell.state !== 'flag') {
                cell.state = 'flag';
                cell.el.innerText = '🚩';
            }
        });
        flagsPlaced = config.mines;
        updateMineCounter();
        
        setTimeout(() => alert(`Congratulations! You won in ${timeElapsed} seconds!`), 300);
        updateStatsRecord(true);
    }
}

function isValid(r, c) {
    return r >= 0 && r < config.rows && c >= 0 && c < config.cols;
}

function updateMineCounter() {
    minesCountEl.innerText = config.mines - flagsPlaced;
}

function startTimer() {
    timerInterval = setInterval(() => {
        timeElapsed++;
        timerEl.innerText = timeElapsed;
    }, 1000);
}

// ---- KEYBOARD NAVIGATION ----

function handleKeyboard(e) {
    if (isGameOver) return;
    
    let active = document.activeElement;
    if (!active.classList.contains('cell')) return;

    let r = parseInt(active.dataset.r);
    let c = parseInt(active.dataset.c);

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
        if (e.key === 'ArrowDown') r = Math.min(config.rows - 1, r + 1);
        if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
        if (e.key === 'ArrowRight') c = Math.min(config.cols - 1, c + 1);
        boardData[r][c].el.focus();
    } else if (e.key === 'Enter') {
        e.preventDefault();
        // Simulate Left Click
        handleMouseClick.call(active, { button: 0 });
    } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        // Simulate Right Click
        handleMouseClick.call(active, { button: 2 });
    }
}

// ---- STATS & LEADERBOARD (LocalStorage) ----

function loadStats() {
    let stats = JSON.parse(localStorage.getItem('ms_stats')) || { played: 0, won: 0 };
    document.getElementById('stat-played').innerText = stats.played;
    document.getElementById('stat-won').innerText = stats.won;
    document.getElementById('stat-rate').innerText = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;

    let lb = JSON.parse(localStorage.getItem('ms_leaderboard')) || { easy: [], medium: [], hard: [] };
    renderLeaderboardList('easy', lb.easy);
    renderLeaderboardList('medium', lb.medium);
    renderLeaderboardList('hard', lb.hard);
}

function updateStatsRecord(isWin) {
    let stats = JSON.parse(localStorage.getItem('ms_stats')) || { played: 0, won: 0 };
    stats.played++;
    if (isWin) stats.won++;
    localStorage.setItem('ms_stats', JSON.stringify(stats));

    if (isWin && config.mode !== 'custom') {
        let lb = JSON.parse(localStorage.getItem('ms_leaderboard')) || { easy: [], medium: [], hard: [] };
        lb[config.mode].push(timeElapsed);
        lb[config.mode].sort((a, b) => a - b);
        lb[config.mode] = lb[config.mode].slice(0, 3); // Keep top 3
        localStorage.setItem('ms_leaderboard', JSON.stringify(lb));
    }
    loadStats();
}

function renderLeaderboardList(difficulty, times) {
    const ul = document.getElementById(`lb-${difficulty}`);
    ul.innerHTML = '';
    if (times.length === 0) {
        ul.innerHTML = '<li>No records yet</li>';
        return;
    }
    times.forEach((time, index) => {
        let li = document.createElement('li');
        li.innerText = `#${index + 1} - ${time}s`;
        ul.appendChild(li);
    });
}

function resetStats() {
    if (confirm("Are you sure you want to erase all statistics and leaderboards?")) {
        localStorage.removeItem('ms_stats');
        localStorage.removeItem('ms_leaderboard');
        loadStats();
    }
}