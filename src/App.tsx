import React, { useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import { initAudio, playReveal, playFlag, playUnflag, playCombo, playExplosion, playWin } from './lib/audio';

interface LevelConfig {
  level: number;
  rows: number;
  cols: number;
  mines: number;
}

const generateLevels = (): LevelConfig[] => {
  const levels: LevelConfig[] = [];
  for (let i = 1; i <= 100; i++) {
    const progress = (i - 1) / 99; // 0 to 1
    
    // Cols: 5 to 12 (mobile friendly)
    const cols = Math.floor(5 + progress * 7);
    // Rows: 5 to 20
    const rows = Math.floor(5 + progress * 15);
    
    // Density: 12% to 25%
    const density = 0.12 + progress * 0.13;
    const mines = Math.floor(rows * cols * density);
    
    levels.push({ level: i, rows, cols, mines });
  }
  return levels;
};

const LEVELS: LevelConfig[] = generateLevels();
const ARCADE_CONFIG: LevelConfig = { level: 0, rows: 18, cols: 12, mines: 40 };

type CellState = 'hidden' | 'revealed' | 'flagged' | 'question';

interface Cell {
  row: number;
  col: number;
  isMine: boolean;
  state: CellState;
  neighborMines: number;
  isExploded?: boolean;
  isWrongFlag?: boolean;
}

type GameStatus = 'idle' | 'playing' | 'won' | 'lost';

const NUMBER_COLORS = [
  '',
  '#0000FF', // 1: Blue
  '#008000', // 2: Green
  '#FF0000', // 3: Red
  '#000080', // 4: Dark Blue
  '#800000', // 5: Dark Red
  '#008080', // 6: Teal
  '#000000', // 7: Black
  '#808080', // 8: Gray
];

const MineIcon = () => (
  <svg viewBox="0 0 100 100" className="w-[60%] h-[60%] pointer-events-none">
    <circle cx="50" cy="50" r="30" fill="black" />
    <path d="M50 10 L50 90 M10 50 L90 50 M22 22 L78 78 M22 78 L78 22" stroke="black" strokeWidth="8" />
    <circle cx="40" cy="40" r="8" fill="white" />
  </svg>
);

const FlagIcon = () => (
  <svg viewBox="0 0 100 100" className="w-[60%] h-[60%] pointer-events-none">
    <path d="M30 80 L70 80 M50 80 L50 20 L80 35 L50 50" stroke="black" strokeWidth="6" fill="red" />
    <path d="M50 20 L80 35 L50 50 Z" fill="red" />
  </svg>
);

const WrongCross = () => (
  <svg viewBox="0 0 100 100" className="w-[80%] h-[80%] absolute z-10 pointer-events-none">
    <path d="M20 20 L80 80 M80 20 L20 80" stroke="red" strokeWidth="12" />
  </svg>
);

export default function App() {
  const [appState, setAppState] = useState<'menu' | 'levels' | 'playing'>('menu');
  const [maxUnlockedLevel, setMaxUnlockedLevel] = useState(1);
  
  const [currentLevel, setCurrentLevel] = useState(1);
  const [gameMode, setGameMode] = useState<'campaign' | 'arcade' | 'roguelite'>('campaign');
  
  const config = gameMode === 'arcade' ? ARCADE_CONFIG : gameMode === 'roguelite' ? { rows: 12, cols: 12, mines: Math.min(40, 15 + currentLevel * 2) } : (LEVELS[currentLevel - 1] || LEVELS[LEVELS.length - 1]);
  
  const [grid, setGrid] = useState<Cell[][]>([]);
  const [status, setStatus] = useState<GameStatus>('idle');
  const [minesLeft, setMinesLeft] = useState(config.mines);
  const [time, setTime] = useState(0);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [isCellMouseDown, setIsCellMouseDown] = useState(false);
  const [mode, setMode] = useState<'dig' | 'flag' | 'radar'>('dig');
  
  const [shakeLevel, setShakeLevel] = useState<0 | 1 | 2>(0);
  const [combo, setCombo] = useState(0);
  const [comboKey, setComboKey] = useState(0);
  
  // Arcade Mode State
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  
  // Roguelite Mode State
  const [hp, setHp] = useState(3);
  const [maxHp, setMaxHp] = useState(3);
  const [shields, setShields] = useState(0);
  const [gold, setGold] = useState(0);
  const [radars, setRadars] = useState(1);
  
  const timerRef = useRef<number | null>(null);
  const lastRevealRef = useRef<number>(0);
  const comboTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('minesweeper_max_level');
    if (saved) setMaxUnlockedLevel(parseInt(saved, 10));
  }, []);

  const unlockNextLevel = (current: number) => {
    if (current >= maxUnlockedLevel && current < LEVELS.length) {
      const next = current + 1;
      setMaxUnlockedLevel(next);
      localStorage.setItem('minesweeper_max_level', next.toString());
    }
  };

  const triggerShake = (level: 1 | 2) => {
    setShakeLevel(level);
    setTimeout(() => setShakeLevel(0), level === 1 ? 300 : 500);
  };

  const handleCombo = (count: number) => {
    if (count === 0) return;
    const now = Date.now();
    if (now - lastRevealRef.current < 2000) {
      setCombo(c => {
        const next = c + count;
        if (next > 1) playCombo(next);
        else playReveal();
        
        if (count >= 10) {
          triggerShake(1);
          confetti({ particleCount: 50, spread: 80, origin: { y: 0.8 }, zIndex: 100 });
        } else if (next >= 5 && next % 5 === 0) {
          triggerShake(1);
          confetti({ particleCount: 30, spread: 60, origin: { y: 0.8 }, zIndex: 100 });
        }
        
        if (gameMode === 'arcade') {
          setScore(s => s + (count * 10 * next));
        }
        
        return next;
      });
    } else {
      setCombo(count);
      if (count > 1) playCombo(count);
      else playReveal();
      
      if (count >= 10) {
        triggerShake(1);
        confetti({ particleCount: 50, spread: 80, origin: { y: 0.8 }, zIndex: 100 });
      }
      
      if (gameMode === 'arcade') {
        setScore(s => s + (count * 10));
      }
    }
    lastRevealRef.current = now;
    setComboKey(now);
    
    if (comboTimeoutRef.current) clearTimeout(comboTimeoutRef.current);
    comboTimeoutRef.current = window.setTimeout(() => setCombo(0), 2000);
  };

  const initGrid = useCallback((cfg: LevelConfig) => {
    const newGrid: Cell[][] = [];
    for (let r = 0; r < cfg.rows; r++) {
      const row: Cell[] = [];
      for (let c = 0; c < cfg.cols; c++) {
        row.push({
          row: r,
          col: c,
          isMine: false,
          state: 'hidden',
          neighborMines: 0,
        });
      }
      newGrid.push(row);
    }
    setGrid(newGrid);
    setStatus('idle');
    setMinesLeft(cfg.mines);
    setTime(0);
    setCombo(0);
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const startGame = (level: number, mode: 'campaign' | 'arcade' | 'roguelite' = 'campaign', isNewGame = true) => {
    initAudio();
    setGameMode(mode);
    if (mode === 'arcade' && isNewGame) {
      setScore(0);
      setLives(3);
    } else if (mode === 'roguelite' && isNewGame) {
      setHp(3);
      setMaxHp(3);
      setShields(0);
      setGold(0);
      setRadars(1);
    }
    setCurrentLevel(level);
    setAppState('playing');
    initGrid(mode === 'arcade' ? ARCADE_CONFIG : mode === 'roguelite' ? { rows: 12, cols: 12, mines: Math.min(40, 15 + level * 2) } : LEVELS[level - 1]);
  };

  useEffect(() => {
    if (status === 'playing') {
      timerRef.current = window.setInterval(() => {
        setTime((t) => Math.min(t + 1, 999));
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  const placeMines = (firstRow: number, firstCol: number, cfg: LevelConfig | { rows: number, cols: number, mines: number }, currentGrid: Cell[][]) => {
    let minesPlaced = 0;
    const newGrid = currentGrid.map((r) => r.map((c) => ({ ...c })));

    const isSafeZone = (r: number, c: number) => {
      return Math.abs(r - firstRow) <= 1 && Math.abs(c - firstCol) <= 1;
    };

    const maxMines = (cfg.rows * cfg.cols) - 9;
    const actualMines = Math.min(cfg.mines, maxMines);

    while (minesPlaced < actualMines) {
      const r = Math.floor(Math.random() * cfg.rows);
      const c = Math.floor(Math.random() * cfg.cols);

      if (!newGrid[r][c].isMine && !isSafeZone(r, c)) {
        newGrid[r][c].isMine = true;
        minesPlaced++;
      }
    }

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!newGrid[r][c].isMine) {
          let count = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols && newGrid[nr][nc].isMine) {
                count++;
              }
            }
          }
          newGrid[r][c].neighborMines = count;
        }
      }
    }
    return newGrid;
  };

  const revealCell = (r: number, c: number) => {
    if (status === 'won' || status === 'lost') return;
    if (grid[r][c].state === 'flagged' || grid[r][c].state === 'revealed') return;

    let currentGrid = grid;
    if (status === 'idle') {
      currentGrid = placeMines(r, c, config, grid);
      setStatus('playing');
    }

    const newGrid = currentGrid.map((row) => row.map((cell) => ({ ...cell })));
    let revealedCount = 0;

    if (newGrid[r][c].isMine) {
      if (gameMode === 'roguelite') {
        if (shields > 0) {
          setShields(s => s - 1);
          newGrid[r][c].state = 'revealed';
          newGrid[r][c].isExploded = true;
          setGrid(newGrid);
          playExplosion();
          triggerShake(1);
          return;
        } else if (hp > 1) {
          setHp(h => h - 1);
          newGrid[r][c].state = 'revealed';
          newGrid[r][c].isExploded = true;
          setGrid(newGrid);
          playExplosion();
          triggerShake(2);
          return;
        } else {
          setHp(0);
        }
      }

      playExplosion();
      triggerShake(2);
      newGrid[r][c].isExploded = true;
      newGrid[r][c].state = 'revealed';
      
      for (let ir = 0; ir < config.rows; ir++) {
        for (let ic = 0; ic < config.cols; ic++) {
          const cell = newGrid[ir][ic];
          if (cell.isMine && cell.state !== 'flagged') {
            cell.state = 'revealed';
          } else if (!cell.isMine && cell.state === 'flagged') {
            cell.isWrongFlag = true;
            cell.state = 'revealed';
          }
        }
      }
      setGrid(newGrid);
      setStatus('lost');
      setCombo(0);
      if (gameMode === 'arcade') {
        setLives(l => l - 1);
      }
      return;
    }

    const stack = [[r, c]];
    while (stack.length > 0) {
      const [currR, currC] = stack.pop()!;
      const cell = newGrid[currR][currC];
      
      if (cell.state !== 'hidden' && cell.state !== 'question') continue;
      
      cell.state = 'revealed';
      revealedCount++;
      
      if (cell.neighborMines === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = currR + dr;
            const nc = currC + dc;
            if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
              const nCell = newGrid[nr][nc];
              if ((nCell.state === 'hidden' || nCell.state === 'question') && !nCell.isMine) {
                stack.push([nr, nc]);
              }
            }
          }
        }
      }
    }

    setGrid(newGrid);
    if (gameMode === 'roguelite') {
      const goldMultiplier = 1 + Math.floor(combo / 5) * 0.5;
      setGold(g => g + Math.floor(revealedCount * goldMultiplier));
    }
    handleCombo(revealedCount);
    checkWinCondition(newGrid);
  };

  const toggleFlag = (e: React.MouseEvent | null, r: number, c: number) => {
    if (e) e.preventDefault();
    if (status === 'won' || status === 'lost') return;
    
    const cell = grid[r][c];
    if (cell.state === 'revealed') return;

    const newGrid = grid.map((row) => row.map((c) => ({ ...c })));
    const newCell = newGrid[r][c];

    if (newCell.state === 'hidden' || newCell.state === 'question') {
      newCell.state = 'flagged';
      setMinesLeft((m) => m - 1);
      playFlag();
    } else if (newCell.state === 'flagged') {
      newCell.state = 'hidden';
      setMinesLeft((m) => m + 1);
      playUnflag();
    }

    setGrid(newGrid);
  };

  const handleRadar = (r: number, c: number) => {
    if (status !== 'playing' || radars <= 0) return;
    
    setRadars(prev => prev - 1);
    setMode('dig'); // Switch back to dig mode after using radar
    playReveal();
    
    const newGrid = [...grid.map(row => [...row])];
    let revealedCount = 0;
    
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
          const cell = newGrid[nr][nc];
          if (cell.state === 'hidden') {
            if (cell.isMine) {
              cell.state = 'flagged';
              setMinesLeft(m => m - 1);
            } else {
              cell.state = 'revealed';
              revealedCount++;
              
              if (cell.neighborMines === 0) {
                const stack: number[][] = [[nr, nc]];
                while (stack.length > 0) {
                  const [currR, currC] = stack.pop()!;
                  for (let ddr = -1; ddr <= 1; ddr++) {
                    for (let ddc = -1; ddc <= 1; ddc++) {
                      const nnr = currR + ddr;
                      const nnc = currC + ddc;
                      if (nnr >= 0 && nnr < config.rows && nnc >= 0 && nnc < config.cols) {
                        const nCell = newGrid[nnr][nnc];
                        if (nCell.state === 'hidden' && !nCell.isMine) {
                          nCell.state = 'revealed';
                          revealedCount++;
                          if (nCell.neighborMines === 0) {
                            stack.push([nnr, nnc]);
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    
    setGrid(newGrid);
    if (gameMode === 'roguelite') {
      const goldMultiplier = 1 + Math.floor(combo / 5) * 0.5;
      setGold(g => g + Math.floor(revealedCount * goldMultiplier));
    }
    handleCombo(revealedCount);
    checkWinCondition(newGrid);
  };

  const handleChord = (e: React.MouseEvent | null, r: number, c: number) => {
    if (e) e.preventDefault();
    if (status !== 'playing') return;
    
    const cell = grid[r][c];
    if (cell.state !== 'revealed' || cell.neighborMines === 0) return;

    let flagCount = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
          if (grid[nr][nc].state === 'flagged') {
            flagCount++;
          }
        }
      }
    }

    if (flagCount === cell.neighborMines) {
      let hitMine = false;
      let revealedCount = 0;
      let newGrid = grid.map((row) => row.map((c) => ({ ...c })));
      
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
            const nCell = newGrid[nr][nc];
            if (nCell.state === 'hidden' || nCell.state === 'question') {
              if (nCell.isMine) {
                hitMine = true;
                nCell.isExploded = true;
                nCell.state = 'revealed';
              }
            }
          }
        }
      }

      if (hitMine) {
        if (gameMode === 'roguelite') {
          if (shields > 0) {
            setShields(s => s - 1);
            setGrid(newGrid);
            playExplosion();
            triggerShake(1);
            checkWinCondition(newGrid);
            return;
          } else if (hp > 1) {
            setHp(h => h - 1);
            setGrid(newGrid);
            playExplosion();
            triggerShake(2);
            checkWinCondition(newGrid);
            return;
          } else {
            setHp(0);
          }
        }

        triggerShake(2);
        setCombo(0);
        for (let ir = 0; ir < config.rows; ir++) {
          for (let ic = 0; ic < config.cols; ic++) {
            const cCell = newGrid[ir][ic];
            if (cCell.isMine && cCell.state !== 'flagged') {
              cCell.state = 'revealed';
            } else if (!cCell.isMine && cCell.state === 'flagged') {
              cCell.isWrongFlag = true;
              cCell.state = 'revealed';
            }
          }
        }
        setGrid(newGrid);
        setStatus('lost');
        if (gameMode === 'arcade') {
          setLives(l => l - 1);
        }
      } else {
        const stack: number[][] = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
              const nCell = newGrid[nr][nc];
              if ((nCell.state === 'hidden' || nCell.state === 'question') && !nCell.isMine) {
                stack.push([nr, nc]);
              }
            }
          }
        }

        while (stack.length > 0) {
          const [currR, currC] = stack.pop()!;
          const currCell = newGrid[currR][currC];
          if (currCell.state !== 'hidden' && currCell.state !== 'question') continue;
          
          currCell.state = 'revealed';
          revealedCount++;
          
          if (currCell.neighborMines === 0) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const nr = currR + dr;
                const nc = currC + dc;
                if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
                  const nCell = newGrid[nr][nc];
                  if ((nCell.state === 'hidden' || nCell.state === 'question') && !nCell.isMine) {
                    stack.push([nr, nc]);
                  }
                }
              }
            }
          }
        }
        setGrid(newGrid);
        if (gameMode === 'roguelite') {
          const goldMultiplier = 1 + Math.floor(combo / 5) * 0.5;
          setGold(g => g + Math.floor(revealedCount * goldMultiplier));
        }
        handleCombo(revealedCount);
        checkWinCondition(newGrid);
      }
    }
  };

  const checkWinCondition = (currentGrid: Cell[][]) => {
    let safeUnrevealed = 0;
    for (let r = 0; r < config.rows; r++) {
      for (let c = 0; c < config.cols; c++) {
        if (!currentGrid[r][c].isMine && currentGrid[r][c].state !== 'revealed') {
          safeUnrevealed++;
        }
      }
    }
    if (safeUnrevealed === 0 && status !== 'won') {
      setStatus('won');
      playWin();
      setMinesLeft(0);
      
      if (gameMode === 'campaign') {
        unlockNextLevel(currentLevel);
      } else if (gameMode === 'arcade') {
        const timeBonus = Math.max(0, 1000 - time * 10);
        setScore(s => s + (currentLevel * 100) + timeBonus);
      } else if (gameMode === 'roguelite') {
        setGold(g => g + (currentLevel * 20));
        setTimeout(() => setAppState('shop'), 2500);
      }
      
      const duration = 3000;
      const end = Date.now() + duration;
      const frame = () => {
        confetti({
          particleCount: 5,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'],
          zIndex: 100
        });
        confetti({
          particleCount: 5,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'],
          zIndex: 100
        });
        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };
      frame();

      const newGrid = currentGrid.map(row => row.map(cell => {
        if (cell.isMine) return { ...cell, state: 'flagged' as CellState };
        return cell;
      }));
      setGrid(newGrid);
    }
  };

  const getSmiley = () => {
    if (status === 'lost') return '😵';
    if (status === 'won') return '😎';
    if (isCellMouseDown) return '😮';
    return '🙂';
  };

  const formatNumber = (num: number) => {
    if (num < -99) return '-99';
    if (num > 999) return '999';
    let s = num.toString();
    if (num >= 0) {
      return s.padStart(3, '0');
    } else {
      return '-' + Math.abs(num).toString().padStart(2, '0');
    }
  };

  return (
    <div 
      className={`fixed inset-0 bg-[#008080] flex items-center justify-center p-2 sm:p-4 overflow-hidden select-none ${shakeLevel === 1 ? 'shake' : shakeLevel === 2 ? 'shake-hard' : ''}`}
      onMouseUp={() => { setIsMouseDown(false); setIsCellMouseDown(false); }}
      onMouseLeave={() => { setIsMouseDown(false); setIsCellMouseDown(false); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* COMBO OVERLAY */}
      {combo > 2 && (
        <div key={comboKey} className="pointer-events-none fixed inset-0 flex items-center justify-center z-50">
          <div 
            className="combo-anim text-6xl md:text-8xl font-black italic text-yellow-400 drop-shadow-[0_0_20px_rgba(255,255,0,0.8)]" 
            style={{ WebkitTextStroke: '3px #ff0000', textShadow: '6px 6px 0 #800000' }}
          >
            {combo}x COMBO!
          </div>
        </div>
      )}

      {/* MAIN MENU */}
      {appState === 'menu' && (
        <div className="win95-outset bg-[#c0c0c0] p-1 w-80 max-w-full flex flex-col shadow-2xl">
          <div className="bg-[#000080] text-white font-bold p-1 px-2 flex justify-between items-center">
            <span>Minesweeper 100.exe</span>
            <button className="win95-outset bg-[#c0c0c0] text-black w-6 h-6 flex items-center justify-center font-bold active:win95-inset">X</button>
          </div>
          <div className="p-6 flex flex-col gap-4 items-center">
            <h1 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-red-600 drop-shadow-md mb-4" style={{ WebkitTextStroke: '1px white' }}>
              MINESWEEPER
            </h1>
            <button 
              className="win95-outset bg-[#c0c0c0] px-8 py-3 text-xl font-bold active:win95-inset w-full" 
              onClick={() => startGame(maxUnlockedLevel, 'campaign', true)}
            >
              CAMPAIGN
            </button>
            <button 
              className="win95-outset bg-[#c0c0c0] px-8 py-3 text-xl font-bold active:win95-inset w-full text-red-600" 
              onClick={() => startGame(1, 'arcade', true)}
            >
              ARCADE MODE
            </button>
            <button 
              className="win95-outset bg-[#c0c0c0] px-8 py-3 text-xl font-bold active:win95-inset w-full text-purple-700" 
              onClick={() => startGame(1, 'roguelite', true)}
            >
              ROGUELITE
            </button>
            <button 
              className="win95-outset bg-[#c0c0c0] px-8 py-3 text-xl font-bold active:win95-inset w-full" 
              onClick={() => setAppState('levels')}
            >
              LEVEL SELECT
            </button>
          </div>
        </div>
      )}

      {/* LEVEL SELECT */}
      {appState === 'levels' && (
        <div className="win95-outset bg-[#c0c0c0] p-1 w-[500px] max-w-full flex flex-col shadow-2xl">
          <div className="bg-[#000080] text-white font-bold p-1 px-2 flex justify-between items-center">
            <span>Select Level</span>
            <button 
              className="win95-outset bg-[#c0c0c0] text-black w-6 h-6 flex items-center justify-center font-bold active:win95-inset" 
              onClick={() => setAppState('menu')}
            >
              X
            </button>
          </div>
          <div className="p-4 grid grid-cols-4 sm:grid-cols-5 gap-2 overflow-y-auto max-h-[60vh]">
            {LEVELS.map(l => (
              <button 
                key={l.level}
                disabled={l.level > maxUnlockedLevel}
                className={`win95-outset aspect-square flex items-center justify-center text-xl font-bold
                  ${l.level <= maxUnlockedLevel ? 'bg-[#c0c0c0] active:win95-inset cursor-pointer' : 'bg-[#a0a0a0] text-[#808080] cursor-not-allowed'}
                `}
                onClick={() => startGame(l.level)}
              >
                {l.level}
              </button>
            ))}
          </div>
          <div className="p-2 flex justify-end">
            <button 
              className="win95-outset bg-[#c0c0c0] px-6 py-2 font-bold active:win95-inset" 
              onClick={() => setAppState('menu')}
            >
              Back
            </button>
          </div>
        </div>
      )}

      {/* SHOP WINDOW */}
      {appState === 'shop' && (
        <div className="win95-outset bg-[#c0c0c0] p-1 w-[400px] max-w-full flex flex-col shadow-2xl">
          <div className="bg-[#000080] text-white font-bold p-1 px-2 flex justify-between items-center">
            <span>Roguelite Shop - Floor {currentLevel} Cleared!</span>
          </div>
          <div className="p-4 flex flex-col gap-4">
            <div className="bg-black text-yellow-400 font-mono text-2xl px-2 py-1 text-center border-2 border-[#808080]">
              GOLD: {gold}
            </div>
            
            <div className="grid grid-cols-1 gap-2">
              <button 
                className={`win95-outset p-2 flex justify-between items-center font-bold ${gold >= 50 && hp < maxHp ? 'bg-[#c0c0c0] active:win95-inset' : 'bg-[#a0a0a0] text-[#808080]'}`}
                disabled={gold < 50 || hp >= maxHp}
                onClick={() => { setGold(g => g - 50); setHp(h => h + 1); playReveal(); }}
              >
                <span>❤️ Heal 1 HP</span>
                <span>50g</span>
              </button>
              
              <button 
                className={`win95-outset p-2 flex justify-between items-center font-bold ${gold >= 150 ? 'bg-[#c0c0c0] active:win95-inset' : 'bg-[#a0a0a0] text-[#808080]'}`}
                disabled={gold < 150}
                onClick={() => { setGold(g => g - 150); setMaxHp(m => m + 1); setHp(h => h + 1); playReveal(); }}
              >
                <span>💖 Max HP +1</span>
                <span>150g</span>
              </button>
              
              <button 
                className={`win95-outset p-2 flex justify-between items-center font-bold ${gold >= 100 ? 'bg-[#c0c0c0] active:win95-inset' : 'bg-[#a0a0a0] text-[#808080]'}`}
                disabled={gold < 100}
                onClick={() => { setGold(g => g - 100); setShields(s => s + 1); playReveal(); }}
              >
                <span>🛡️ Shield (Block 1 Mine)</span>
                <span>100g</span>
              </button>
              
              <button 
                className={`win95-outset p-2 flex justify-between items-center font-bold ${gold >= 75 ? 'bg-[#c0c0c0] active:win95-inset' : 'bg-[#a0a0a0] text-[#808080]'}`}
                disabled={gold < 75}
                onClick={() => { setGold(g => g - 75); setRadars(r => r + 1); playReveal(); }}
              >
                <span>📡 Radar (Reveal 3x3)</span>
                <span>75g</span>
              </button>
            </div>
            
            <button 
              className="win95-outset bg-[#c0c0c0] px-8 py-3 text-xl font-bold active:win95-inset w-full mt-4 text-purple-800"
              onClick={() => startGame(currentLevel + 1, 'roguelite', false)}
            >
              Next Floor ➡️
            </button>
          </div>
        </div>
      )}

      {/* GAME WINDOW */}
      {appState === 'playing' && (
        <div className="win95-outset bg-[#c0c0c0] p-1 flex flex-col max-w-full max-h-full shadow-2xl">
          <div className="bg-[#000080] text-white font-bold p-1 px-2 flex justify-between items-center shrink-0 mb-1">
            <span>{gameMode === 'arcade' ? `ARCADE MODE` : gameMode === 'roguelite' ? `ROGUELITE - Floor ${currentLevel}` : `Level ${currentLevel} - Minesweeper 100`}</span>
            <button 
              className="win95-outset bg-[#c0c0c0] text-black w-6 h-6 flex items-center justify-center font-bold active:win95-inset" 
              onClick={() => setAppState('menu')}
            >
              X
            </button>
          </div>

          {gameMode === 'arcade' && (
            <div className="bg-black text-green-500 font-mono text-xl px-2 py-1 mx-2 mb-1 border-2 border-[#808080] flex justify-between items-center">
              <span>SCORE: {score.toString().padStart(6, '0')}</span>
              <span className="text-red-500">
                {Array.from({ length: 3 }).map((_, i) => (
                  <span key={i} className="mr-1">{i < lives ? '❤️' : '🖤'}</span>
                ))}
              </span>
            </div>
          )}

          {gameMode === 'roguelite' && (
            <div className="bg-black text-yellow-400 font-mono text-lg px-2 py-1 mx-2 mb-1 border-2 border-[#808080] flex justify-between items-center flex-wrap gap-2">
              <span className="text-red-500 flex items-center">
                HP: {Array.from({ length: maxHp }).map((_, i) => (
                  <span key={i} className="ml-1">{i < hp ? '❤️' : '🖤'}</span>
                ))}
              </span>
              <span>GOLD: {gold} <span className="text-xs text-yellow-600">(x{1 + Math.floor(combo / 5) * 0.5})</span></span>
              <span className="text-blue-400">SHIELDS: {shields}</span>
              <button 
                className={`win95-outset px-2 py-0.5 text-black font-bold ${radars > 0 ? 'bg-[#c0c0c0] active:win95-inset' : 'bg-[#a0a0a0] text-[#808080]'}`}
                disabled={radars === 0 || status !== 'playing'}
                onClick={() => setMode(m => m === 'radar' ? 'dig' : 'radar')}
              >
                📡 RADAR ({radars})
              </button>
            </div>
          )}

          <div className="win95-inset p-2 m-2 mt-0 flex justify-between items-center bg-[#c0c0c0] shrink-0">
            <div className="bg-black text-red-600 font-mono text-3xl px-2 border-t-2 border-l-2 border-[#808080] border-b-2 border-r-2 border-[#ffffff] leading-none h-[40px] flex items-center justify-center" style={{ fontFamily: "'Courier New', monospace", fontWeight: 'bold' }}>
              {formatNumber(minesLeft)}
            </div>

            <button 
              className="win95-outset w-[40px] h-[40px] flex items-center justify-center text-2xl active:win95-inset active:p-[2px_0_0_2px] focus:outline-none bg-[#c0c0c0]"
              onClick={() => {
                if (gameMode === 'arcade' && status === 'lost' && lives === 0) {
                  setAppState('menu');
                } else if (gameMode === 'arcade' && status === 'lost' && lives > 0) {
                  startGame(currentLevel, 'arcade');
                } else if (gameMode === 'roguelite' && status === 'lost') {
                  setAppState('menu');
                } else {
                  initGrid(config);
                }
              }}
              onMouseDown={() => setIsMouseDown(true)}
            >
              {getSmiley()}
            </button>

            <div className="bg-black text-red-600 font-mono text-3xl px-2 border-t-2 border-l-2 border-[#808080] border-b-2 border-r-2 border-[#ffffff] leading-none h-[40px] flex items-center justify-center" style={{ fontFamily: "'Courier New', monospace", fontWeight: 'bold' }}>
              {formatNumber(time)}
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center px-2 mb-2 gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="win95-inset bg-black text-[#00ff00] font-mono px-2 py-1 text-lg font-bold">
                {gameMode === 'arcade' ? 'ARCADE' : gameMode === 'roguelite' ? `FLOOR ${currentLevel}` : `LEVEL ${currentLevel}`}
              </div>
              {status === 'won' && gameMode === 'campaign' && currentLevel < LEVELS.length && (
                <button 
                  className="px-3 py-1 text-sm sm:text-base win95-outset font-bold bg-[#c0c0c0] text-blue-800 animate-pulse"
                  onClick={() => startGame(currentLevel + 1, 'campaign')}
                >
                  Next Level ➡️
                </button>
              )}
              {status === 'won' && gameMode === 'campaign' && currentLevel === LEVELS.length && (
                <div className="text-sm font-bold text-red-600">YOU BEAT THE GAME!</div>
              )}
              {status === 'won' && gameMode === 'arcade' && (
                <button 
                  className="px-3 py-1 text-sm sm:text-base win95-outset font-bold bg-[#c0c0c0] text-blue-800 animate-pulse"
                  onClick={() => startGame(currentLevel, 'arcade', false)}
                >
                  Next Round ➡️
                </button>
              )}
              {status === 'lost' && gameMode === 'arcade' && lives > 0 && (
                <button 
                  className="px-3 py-1 text-sm sm:text-base win95-outset font-bold bg-[#c0c0c0] text-red-800 animate-pulse"
                  onClick={() => startGame(currentLevel, 'arcade', false)}
                >
                  Try Again (Lives: {lives})
                </button>
              )}
              {status === 'lost' && gameMode === 'arcade' && lives === 0 && (
                <div className="text-sm font-bold text-red-600">GAME OVER</div>
              )}
              {status === 'lost' && gameMode === 'roguelite' && (
                <div className="flex items-center gap-2">
                  <div className="text-sm font-bold text-red-600">RUN OVER</div>
                  <button 
                    className="px-3 py-1 text-sm sm:text-base win95-outset font-bold bg-[#c0c0c0] text-red-800 animate-pulse"
                    onClick={() => startGame(1, 'roguelite', true)}
                  >
                    Try Again
                  </button>
                </div>
              )}
            </div>
            <button 
              className={`px-4 py-2 text-base sm:text-lg win95-outset font-bold flex items-center gap-2 ${mode === 'flag' ? 'win95-inset bg-[#a0a0a0]' : mode === 'radar' ? 'win95-inset bg-blue-300' : 'bg-[#c0c0c0]'}`}
              onClick={() => setMode(m => m === 'dig' ? 'flag' : 'dig')}
            >
              {mode === 'dig' ? '⛏️ Dig Mode' : mode === 'radar' ? '📡 Radar Mode' : '🚩 Flag Mode'}
            </button>
          </div>

          <div className="flex-1 overflow-hidden p-2 flex justify-center items-center w-full">
            <div 
              className="win95-inset bg-[#c0c0c0] grid border-t-2 border-l-2 border-[#808080] border-r-2 border-b-2 border-[#ffffff] mx-auto"
              style={{ 
                gridTemplateColumns: `repeat(${config.cols}, calc(min((100vw - 48px) / ${config.cols}, (100vh - 250px) / ${config.rows})))`,
                gridTemplateRows: `repeat(${config.rows}, calc(min((100vw - 48px) / ${config.cols}, (100vh - 250px) / ${config.rows})))`,
              }}
            >
              {grid.flat().map((cell, idx) => {
                const rIdx = cell.row;
                const cIdx = cell.col;
                const isRevealed = cell.state === 'revealed';
                const isFlagged = cell.state === 'flagged';
                const isQuestion = cell.state === 'question';
                
                let content = null;
                if (isRevealed) {
                  if (cell.isMine) {
                    content = <MineIcon />;
                  } else if (cell.neighborMines > 0) {
                    content = (
                      <span style={{ color: NUMBER_COLORS[cell.neighborMines], fontWeight: 900, fontSize: 'clamp(10px, 4vmin, 24px)' }}>
                        {cell.neighborMines}
                      </span>
                    );
                  }
                } else if (isFlagged) {
                  content = <FlagIcon />;
                } else if (isQuestion) {
                  content = <span className="text-black font-bold" style={{ fontSize: 'clamp(10px, 4vmin, 24px)' }}>?</span>;
                }

                let cellClass = "flex items-center justify-center box-border relative overflow-hidden ";
                if (isRevealed) {
                  cellClass += "pop-in ";
                  if (cell.isExploded) {
                    cellClass += "bg-red-600 border-t border-l border-[#808080]";
                  } else {
                    cellClass += "bg-[#c0c0c0] border-t border-l border-[#808080]";
                  }
                } else {
                  cellClass += "bg-[#c0c0c0] win95-outset active:border-t active:border-l active:border-[#808080] active:bg-[#c0c0c0]";
                }

                return (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    className={cellClass}
                    onMouseDown={(e) => {
                      initAudio();
                      if (e.button === 0) setIsCellMouseDown(true);
                      if (e.buttons === 3 || e.button === 1) {
                        handleChord(e, rIdx, cIdx);
                      }
                    }}
                    onClick={(e) => {
                      if (mode === 'flag' && !isRevealed) {
                        toggleFlag(null, rIdx, cIdx);
                      } else if (mode === 'radar' && !isRevealed && radars > 0) {
                        handleRadar(rIdx, cIdx);
                      } else if (mode === 'dig' && !isRevealed) {
                        if (isFlagged) {
                          toggleFlag(null, rIdx, cIdx); // Allow unflagging in dig mode
                        } else {
                          revealCell(rIdx, cIdx);
                        }
                      } else if (isRevealed) {
                        handleChord(null, rIdx, cIdx);
                      }
                    }}
                    onContextMenu={(e) => toggleFlag(e, rIdx, cIdx)}
                  >
                    {content}
                    {isRevealed && cell.isWrongFlag && <WrongCross />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
