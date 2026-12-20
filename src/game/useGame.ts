import { useState, useEffect, useMemo, useCallback, useRef, useReducer } from 'react';
import { GameStateRecord, GameAction, GameMode, SowSpeed, CoachSensitivity, TutorWarning, AnimatingState } from './gameTypes';
import { gameReducer, createInitialGameState } from './gameReducer';
import { P1_STORE, P2_STORE, P1_PITS, P2_PITS, simulateMove, RulesConfig, MoveSimulationResult, EvaluatedMove } from '../engine';
import { kalahRuleSet, createKalahRuleSet, kalahVariantId, KALAH_MATCH_OPTIONS } from '../rules';
import { searchClient } from '../workers/searchClient';
import { runAnalysis } from '../workers/analyze';

/** Coach analysis: deepest iteration allowed, and its time budget per position (ms). */
const COACH_MAX_DEPTH = 24;
const COACH_TIME_MS = 400;
/** Safety cap for the bot's own (depth-limited) search. */
const BOT_TIME_MS = 2500;
import { saveGameSession, loadGameSession, clearSavedGame, replayGameFromHistory, SavedGameV1 } from '../lib/storage';
import { generateTacticalExplanation } from '../tactics';
import { explainHouseRuleMove } from '../match/explain';
import { leakTags } from '../match/tags';
import { appendEvent } from '../stats/events';
import { sounds } from '../sound';
import { haptics } from '../haptics';
import { BOT_PERSONAS, DEFAULT_BOT_ID, getBotReaction, BotReactionEvent } from '../bots';
import { LensState } from '../lenses';

interface UseGameOptions {
  lenses: LensState;
  onGameOver?: () => void;
  isReducedMotion?: boolean;
}

const RULES_KEY = 'mancala_rules_v1';

/** A reply counts as a real threat only if the opponent would play it (within a stone of their best, quick check). */
const plausibleReply = (me: 0 | 1) => (afterBoard: number[], oppMove: number) => {
  const res = runAnalysis({ id: -4, rules: 'kalah-match', state: { board: afterBoard, turn: me === 0 ? 1 : 0, over: false }, depth: 4, timeMs: 120 });
  const m = res.evaluatedMoves.find((x) => x.pit === oppMove);
  return Boolean(m && m.scoreDiff <= 1);
};
const NO_RESULTS: EvaluatedMove[] = [];

/** Options for a save that has none: follow its rulesId instead of assuming plain Kalah (B2.3). */
function fallbackOptions(rulesId: string) {
  return rulesId === 'kalah-match'
    ? { stonesPerPit: 4, ...KALAH_MATCH_OPTIONS }
    : { stonesPerPit: 4, freeTurn: true, captureOpposite: true, matchFreeTurn: false };
}

export function useGame({ lenses, onGameOver, isReducedMotion = false }: UseGameOptions) {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => {
    const initial = createInitialGameState(4);
    try {
      const savedDepth = localStorage.getItem('mancala_search_depth');
      if (savedDepth) {
        const d = parseInt(savedDepth, 10);
        if (!isNaN(d) && d >= 1 && d <= 10) initial.searchDepth = d;
      }
      const savedBot = localStorage.getItem('mancala_bot_id');
      if (savedBot && savedBot in BOT_PERSONAS) {
        initial.selectedBotId = savedBot;
        const bot = BOT_PERSONAS[savedBot];
        if (bot) initial.searchDepth = bot.depth;
      }
      const savedSpeed = localStorage.getItem('mancala_sow_speed') as SowSpeed;
      if (savedSpeed && ['slow', 'normal', 'fast', 'instant'].includes(savedSpeed)) {
        initial.sowSpeed = savedSpeed;
      }
      // The chosen variant persists across reloads and finished games (B2.2).
      const savedRules = localStorage.getItem(RULES_KEY);
      if (savedRules) {
        const r = JSON.parse(savedRules);
        if (r && typeof r === 'object') {
          initial.rules = r.matchFreeTurn
            ? { ...KALAH_MATCH_OPTIONS }
            : { freeTurn: r.freeTurn !== false, captureOpposite: r.captureOpposite !== false, matchFreeTurn: false };
        }
      }
      const savedSens = localStorage.getItem('mancala_coach_sensitivity') as CoachSensitivity;
      if (savedSens && ['all', 'blunders_only'].includes(savedSens)) {
        initial.coachSensitivity = savedSens;
      }
    } catch {}
    return initial;
  });

  // Autosave & Resume state
  const [savedGamePrompt, setSavedGamePrompt] = useState<SavedGameV1 | null>(null);

  useEffect(() => {
    const saved = loadGameSession();
    if (saved && saved.history.length > 0) {
      const options = saved.options ?? fallbackOptions(saved.rulesId);
      const stonesPerPit = typeof options.stonesPerPit === 'number' && options.stonesPerPit > 0
        ? options.stonesPerPit
        : 4;
      const ruleSet = createKalahRuleSet({ ...options, stonesPerPit });
      const replay = replayGameFromHistory(ruleSet, saved.history);
      if (replay.valid && !replay.state.over) {
        setSavedGamePrompt(saved);
      } else {
        clearSavedGame();
      }
    }
  }, []);

  // Auto-resume (playtest finding): a board that accepts taps under a "Continue?" banner let one careless tap start
  // a new game and overwrite the unfinished one. Re-opening the app now simply continues; New Game stays one tap away.
  useEffect(() => {
    if (savedGamePrompt) handleResumeSavedGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedGamePrompt]);

  const handleResumeSavedGame = () => {
    if (!savedGamePrompt) return;
    const options = savedGamePrompt.options ?? fallbackOptions(savedGamePrompt.rulesId);
    const stonesPerPit = typeof options.stonesPerPit === 'number' && options.stonesPerPit > 0
      ? options.stonesPerPit
      : 4;
    const rulesConfig: RulesConfig = {
      freeTurn: options.freeTurn !== false,
      captureOpposite: options.captureOpposite !== false,
      matchFreeTurn: options.matchFreeTurn === true
    };
    const ruleSet = createKalahRuleSet({ ...rulesConfig, stonesPerPit });
    const replay = replayGameFromHistory(ruleSet, savedGamePrompt.history);
    if (replay.valid) {
      let replayedState = createInitialGameState(stonesPerPit);
      let currentBoard = [...replayedState.board];
      let currentPlayer = replayedState.currentPlayer;
      let isGameOver = false;
      let winner: number | null = null;
      const historyItems: typeof state.moveHistory = [];

      for (const pit of savedGamePrompt.history) {
        const sim = simulateMove(currentBoard, currentPlayer, pit, rulesConfig);
        historyItems.push({
          player: currentPlayer,
          pit,
          freeTurn: sim.earnedFreeTurn,
          captures: sim.capturedStones
        });
        currentBoard = sim.newBoard;
        currentPlayer = sim.nextPlayer;
        isGameOver = sim.isGameOver;
        winner = sim.winner;
      }

      dispatch({
        type: 'RESTORE_SAVED_GAME',
        payload: {
          board: currentBoard,
          currentPlayer,
          isGameOver,
          winner,
          moveHistory: historyItems,
          lastMovedPit: savedGamePrompt.history[savedGamePrompt.history.length - 1],
          gameMode: savedGamePrompt.mode,
          humanPlayer: savedGamePrompt.humanPlayer ?? 0,
          selectedBotId: savedGamePrompt.botLevel ?? DEFAULT_BOT_ID,
          stonesConfig: stonesPerPit,
          rules: rulesConfig
        }
      });
    }
    setSavedGamePrompt(null);
  };

  const handleDismissSavedGame = () => {
    clearSavedGame();
    setSavedGamePrompt(null);
  };

  // Sync settings to localStorage
  useEffect(() => {
    try { localStorage.setItem('mancala_search_depth', String(state.searchDepth)); } catch {}
  }, [state.searchDepth]);
  useEffect(() => {
    try { localStorage.setItem('mancala_bot_id', state.selectedBotId); } catch {}
  }, [state.selectedBotId]);
  useEffect(() => {
    try { localStorage.setItem('mancala_sow_speed', state.sowSpeed); } catch {}
  }, [state.sowSpeed]);
  useEffect(() => {
    try { localStorage.setItem(RULES_KEY, JSON.stringify(state.rules)); } catch {}
  }, [state.rules]);
  useEffect(() => {
    try { localStorage.setItem('mancala_coach_sensitivity', state.coachSensitivity); } catch {}
  }, [state.coachSensitivity]);

  // Persist game state on moves
  useEffect(() => {
    if (state.moveHistory.length > 0 && !state.isGameOver) {
      const history = state.moveHistory.map(m => m.pit);
      saveGameSession({
        version: 1,
        rulesId: kalahVariantId(state.rules),
        options: {
          stonesPerPit: state.stonesConfig,
          freeTurn: state.rules.freeTurn,
          captureOpposite: state.rules.captureOpposite,
          matchFreeTurn: state.rules.matchFreeTurn === true
        },
        history,
        mode: state.gameMode,
        botLevel: state.selectedBotId,
        humanPlayer: state.humanPlayer,
        savedAt: Date.now()
      });
    } else if (state.isGameOver) {
      clearSavedGame();
    }
  }, [state.moveHistory, state.isGameOver, state.stonesConfig, state.rules, state.gameMode, state.selectedBotId, state.humanPlayer]);

  // Animation & visual board state
  const [animatingState, setAnimatingState] = useState<AnimatingState | null>(null);
  const [visualBoard, setVisualBoard] = useState<number[] | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [hoveredPit, setHoveredPit] = useState<number | null>(null);
  const [rawAnalysisResults, setAnalysisResults] = useState<EvaluatedMove[]>([]);
  // B1: every result is bound to the exact position it was computed for; results for any other position are
  // treated as missing (never read stale moves after a free turn or a turn change).
  const [analysisKey, setAnalysisKey] = useState<string | null>(null);
  /** Depth the last analysis actually reached (shown in the estimate label, not the bot's nominal depth). */
  const [analysisDepth, setAnalysisDepth] = useState(0);
  const positionKey = `${kalahVariantId(state.rules)}|${state.board.join(',')}|${state.currentPlayer}`;
  const analysisReady = analysisKey === positionKey;
  const analysisResults = analysisReady ? rawAnalysisResults : NO_RESULTS;
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [tutorWarning, setTutorWarning] = useState<TutorWarning | null>(null);
  const [showCoachDetails, setShowCoachDetails] = useState(false);
  const [botDialogue, setBotDialogue] = useState<{ text: string; id: number } | null>(null);

  const activeAnimationId = useRef(0);
  const isMoveLocked = useRef(false);
  const lastPitClickTimeRef = useRef(0);

  const getSpeedDelays = (speed: SowSpeed) => {
    switch (speed) {
      case 'slow':
        return { lift: 550, step: 340, capture: 650, freeTurn: 550, thinking: 1600 };
      case 'fast':
        return { lift: 180, step: 100, capture: 280, freeTurn: 220, thinking: 400 };
      case 'instant':
        return { lift: 0, step: 0, capture: 0, freeTurn: 0, thinking: 20 };
      case 'normal':
      default:
        return { lift: 400, step: 240, capture: 500, freeTurn: 400, thinking: 1200 };
    }
  };

  const triggerBotDialogue = useCallback((event: BotReactionEvent, customText?: string) => {
    if (state.gameMode !== 'pve') return;
    const text = customText || getBotReaction(state.selectedBotId, event);
    const id = Date.now();
    setBotDialogue({ text, id });
    const timer = setTimeout(() => {
      setBotDialogue(prev => (prev?.id === id ? null : prev));
    }, 4500);
    return () => clearTimeout(timer);
  }, [state.selectedBotId, state.gameMode]);

  // Asynchronous Search via Web Worker Client
  useEffect(() => {
    if (state.isGameOver) {
      setAnalysisResults([]);
      return;
    }

    let isSubscribed = true;
    setIsAnalyzing(true);
    const requestKey = `${kalahVariantId(state.rules)}|${state.board.join(',')}|${state.currentPlayer}`;

    // The bot plays at its persona's strength; the coach always analyses the human's positions at full
    // strength (deepest search that fits the time budget), so advice never weakens against easy bots.
    const isEngineTurnNow =
      state.gameMode === 'ai_vs_ai' || (state.gameMode === 'pve' && state.currentPlayer !== state.humanPlayer);

    const promise = searchClient.analyze({
      rules: kalahVariantId(state.rules),
      rulesOptions: state.rules,
      state: {
        board: state.board,
        turn: state.currentPlayer as 0 | 1,
        over: state.isGameOver
      },
      depth: isEngineTurnNow ? state.searchDepth : COACH_MAX_DEPTH,
      timeMs: isEngineTurnNow ? BOT_TIME_MS : COACH_TIME_MS
    });
    const reqId = searchClient.getCurrentRequestId();

    promise.then(res => {
      if (isSubscribed) {
        setAnalysisResults(res.evaluatedMoves);
        setAnalysisDepth(res.depth);
        setAnalysisKey(requestKey);
        setIsAnalyzing(false);
      }
    }).catch(err => {
      console.warn('Worker search error:', err);
      if (isSubscribed) {
        setAnalysisResults([]);
        setAnalysisKey(requestKey); // ready (empty) so a queued tap still plays
        setIsAnalyzing(false);
      }
    });

    return () => {
      isSubscribed = false;
      searchClient.cancel(reqId);
    };
  }, [state.board, state.currentPlayer, state.isGameOver, state.searchDepth, state.rules, state.gameMode, state.humanPlayer]);

  // House-rule trainer: log the human's mistakes (regret >= 2 stones) to the event log, once per position.
  const loggedMistakeKey = useRef<string | null>(null);
  /** Regret of the move the player first chose in each position this game (board key -> stones). */
  const firstChoiceRegret = useRef(new Map<string, number>());
  /** Latched true if ANY coaching aid (any lens, the best-move star included) was on for any human move this game. */
  const wasCoached = useRef(false);
  const anyCoachingAid = Object.values(lenses).some(Boolean);
  const logMistake = useCallback((board: number[], player: number, pit: number, moveEval: EvaluatedMove, best: EvaluatedMove | undefined) => {
    if (!state.rules.matchFreeTurn || state.gameMode !== 'pve' || player !== state.humanPlayer) return;
    if (!best || moveEval.scoreDiff < 2) return;
    // One drill per turn: the first bad choice is the gap in instinct; take-backs on the same turn don't add more.
    const key = `${board.join(',')}|${player}|${state.moveHistory.length}`;
    if (loggedMistakeKey.current === key) return;
    loggedMistakeKey.current = key;
    appendEvent({
      type: 'mistake_logged',
      position: [...board],
      turn: player as 0 | 1,
      played: pit,
      best: best.pit,
      regret: moveEval.scoreDiff,
      exact: Boolean(moveEval.exact),
      tags: leakTags({
        board, player: player as 0 | 1, played: pit, best: best.pit, regret: moveEval.scoreDiff, exact: Boolean(moveEval.exact),
        bestPv: best.pv, playedPv: moveEval.pv, isPlausible: plausibleReply(player as 0 | 1),
      }),
    });
  }, [state.rules.matchFreeTurn, state.gameMode, state.humanPlayer, state.moveHistory.length]);

  // Move execution pipeline
  const executeMove = useCallback(async (pitIndex: number, force = false) => {
    if (state.isGameOver) return;
    if (isMoveLocked.current && !force) return;
    isMoveLocked.current = true;

    try {
      const legalPits = state.currentPlayer === 0 ? P1_PITS : P2_PITS;
      if (!(legalPits as readonly number[]).includes(pitIndex) || state.board[pitIndex] === 0) {
        isMoveLocked.current = false;
        return;
      }

      // Coach/Tutor warning interception
      const isCoachActive = Boolean(lenses.explanations || lenses.coach);
      if (!force && isCoachActive && state.gameMode === 'pve' && state.currentPlayer === state.humanPlayer) {
        const moveEval = analysisResults.find(m => m.pit === pitIndex);
        const shouldWarn = state.coachSensitivity === 'blunders_only'
          ? moveEval?.classification === 'Blunder'
          : (moveEval?.classification === 'Mistake' || moveEval?.classification === 'Blunder');

        if (moveEval && shouldWarn && analysisResults[0]) {
          // The coach caught it before it was played; it's still a gap in the player's instincts, so it counts.
          logMistake(state.board, state.currentPlayer, pitIndex, moveEval, analysisResults[0]);
          // Progress is judged on the player's FIRST choice: a blunder the coach caught still counts.
          if (!firstChoiceRegret.current.has(state.board.join(','))) {
            firstChoiceRegret.current.set(state.board.join(','), moveEval.scoreDiff);
          }
          const explanation = state.rules.matchFreeTurn
            ? explainHouseRuleMove(state.board, state.currentPlayer, moveEval, analysisResults[0])
            : generateTacticalExplanation(state.board, state.currentPlayer, moveEval, analysisResults[0], state.rules);
          setTutorWarning({
            pit: pitIndex,
            eval: moveEval,
            bestMove: analysisResults[0],
            explanation
          });
          setShowCoachDetails(false);
          haptics.blunder();
          // No bot taunt here: the coach is teaching this moment, and a roast over it undercuts the lesson.
          isMoveLocked.current = false;
          return;
        }
      }

      // Record evaluation PR stats
      const currentBoard = [...state.board];
      const player = state.currentPlayer;
      const initialStones = currentBoard[pitIndex];
      const result = simulateMove(currentBoard, player, pitIndex, state.rules);

      let chosenEval = analysisResults.find(m => m.pit === pitIndex);
      let bestMovePit = analysisResults[0]?.pit;
      if (!chosenEval) {
        const fastEvals = runAnalysis({
          id: -1,
          rules: kalahVariantId(state.rules),
          rulesOptions: state.rules,
          state: { board: currentBoard, turn: player as 0 | 1, over: false },
          depth: 2,
          timeMs: 50
        }).evaluatedMoves;
        chosenEval = fastEvals.find(m => m.pit === pitIndex) || fastEvals[0];
        if (bestMovePit === undefined && fastEvals[0]) {
          bestMovePit = fastEvals[0].pit;
        }
      }

      if (chosenEval) {
        if (state.gameMode === 'pve' && player === state.humanPlayer && anyCoachingAid) wasCoached.current = true;
        logMistake(currentBoard, player, pitIndex, chosenEval, analysisResults[0]);
        const activeBot = BOT_PERSONAS[state.selectedBotId];
        dispatch({
          type: 'RECORD_MOVE_EVALUATION',
          payload: {
            chosenEval,
            player,
            pitIndex,
            capturedStones: result.capturedStones,
            earnedFreeTurn: result.earnedFreeTurn,
            activeBotName: activeBot?.name,
            boardBeforeMove: currentBoard,
            bestPit: bestMovePit ?? pitIndex
          }
        });
      }

      const isInstant = state.sowSpeed === 'instant' || isReducedMotion;

      if (isInstant) {
        sounds.playSow(initialStones);
        haptics.sowStep();

        if (result.capturedStones > 0) {
          sounds.playCapture();
          haptics.capture();
          if (player === 0) triggerBotDialogue('player_capture');
          else triggerBotDialogue('bot_capture');
        }

        if (result.earnedFreeTurn && !result.isGameOver) {
          sounds.playFreeTurn();
          haptics.freeTurn();
          if (player === 0) triggerBotDialogue('player_free_turn');
          else triggerBotDialogue('bot_free_turn');
        }

        if (result.isGameOver) {
          sounds.playGameOver();
          if (result.winner === 0) {
            haptics.victory();
            triggerBotDialogue('bot_loss');
          } else if (result.winner === 1) {
            triggerBotDialogue('bot_win');
          }
          if (onGameOver) onGameOver();
        } else if (player === 1 && result.capturedStones === 0 && !result.earnedFreeTurn) {
          triggerBotDialogue('bot_move');
        }

        dispatch({
          type: 'APPLY_MOVE',
          payload: {
            newBoard: result.newBoard,
            nextPlayer: result.nextPlayer,
            isGameOver: result.isGameOver,
            winner: result.winner,
            earnedFreeTurn: result.earnedFreeTurn,
            capturedStones: result.capturedStones,
            pitIndex,
            initialStones,
            lastLanding: result.lastLanding,
            capturedFromPit: result.capturedFromPit
          }
        });

        isMoveLocked.current = false;
        setTutorWarning(null);
        return;
      }

      // Animated Sowing Pipeline
      const animId = ++activeAnimationId.current;
      const delays = getSpeedDelays(state.sowSpeed);

      // Phase 1: Lift stones into hand
      haptics.tap();
      const intermediate = [...currentBoard];
      intermediate[pitIndex] = 0;
      setVisualBoard([...intermediate]);
      setAnimatingState({
        sourcePit: pitIndex,
        currentPit: pitIndex,
        player,
        stonesInHand: initialStones,
        initialStones,
        phase: 'lift',
        capturedPit: result.capturedFromPit,
        capturedStones: result.capturedStones,
        earnedFreeTurn: result.earnedFreeTurn
      });
      sounds.playSow(0);

      await new Promise(r => setTimeout(r, delays.lift));
      if (activeAnimationId.current !== animId) return;

      // Phase 2: Sowing stones step-by-step
      for (let i = 0; i < result.path.length; i++) {
        const target = result.path[i];
        intermediate[target]++;
        setVisualBoard([...intermediate]);
        setAnimatingState({
          sourcePit: pitIndex,
          currentPit: target,
          player,
          stonesInHand: initialStones - (i + 1),
          initialStones,
          phase: 'sow',
          capturedPit: result.capturedFromPit,
          capturedStones: result.capturedStones,
          earnedFreeTurn: result.earnedFreeTurn
        });
        sounds.playSow(i + 1);
        haptics.sowStep();

        await new Promise(r => setTimeout(r, delays.step));
        if (activeAnimationId.current !== animId) return;
      }

      // Phase 3: Resolution (Capture or Free Turn)
      if (result.capturedStones > 0) {
        setAnimatingState(prev => prev ? { ...prev, phase: 'capture', currentPit: result.lastLanding } : null);
        sounds.playCapture();
        haptics.capture();
        if (player === 0) triggerBotDialogue('player_capture');
        else triggerBotDialogue('bot_capture');

        await new Promise(r => setTimeout(r, delays.capture));
        if (activeAnimationId.current !== animId) return;

        intermediate[result.capturedFromPit!] = 0;
        intermediate[result.lastLanding] = 0;
        intermediate[player === 0 ? P1_STORE : P2_STORE] += result.capturedStones;
        setVisualBoard([...intermediate]);
        await new Promise(r => setTimeout(r, Math.round(delays.capture * 0.6)));
        if (activeAnimationId.current !== animId) return;
      } else if (result.earnedFreeTurn && !result.isGameOver) {
        setAnimatingState(prev => prev ? { ...prev, phase: 'free_turn', currentPit: player === 0 ? P1_STORE : P2_STORE } : null);
        sounds.playFreeTurn();
        haptics.freeTurn();
        if (player === 0) triggerBotDialogue('player_free_turn');
        else triggerBotDialogue('bot_free_turn');

        await new Promise(r => setTimeout(r, delays.freeTurn));
        if (activeAnimationId.current !== animId) return;
      }

      if (result.isGameOver) {
        sounds.playGameOver();
        if (result.winner === 0) {
          haptics.victory();
          triggerBotDialogue('bot_loss');
        } else if (result.winner === 1) {
          triggerBotDialogue('bot_win');
        }
        if (onGameOver) onGameOver();
      } else if (player === 1 && result.capturedStones === 0 && !result.earnedFreeTurn) {
        triggerBotDialogue('bot_move');
      }

      if (result.earnedFreeTurn) {
        await new Promise(r => setTimeout(r, 220));
      }
      if (activeAnimationId.current !== animId) return;

      isMoveLocked.current = false;
      setVisualBoard(null);
      setAnimatingState(null);
      setTutorWarning(null);

      // Phase 4: Finalize game state
      dispatch({
        type: 'APPLY_MOVE',
        payload: {
          newBoard: result.newBoard,
          nextPlayer: result.nextPlayer,
          isGameOver: result.isGameOver,
          winner: result.winner,
          earnedFreeTurn: result.earnedFreeTurn,
          capturedStones: result.capturedStones,
          pitIndex,
          initialStones,
          lastLanding: result.lastLanding,
          capturedFromPit: result.capturedFromPit
        }
      });
    } catch (err) {
      console.error('Move execution error:', err);
      isMoveLocked.current = false;
      setAnimatingState(null);
      setVisualBoard(null);
    }
  }, [
    state.isGameOver,
    state.currentPlayer,
    state.board,
    state.gameMode,
    state.humanPlayer,
    state.coachSensitivity,
    state.rules,
    state.selectedBotId,
    state.sowSpeed,
    lenses.coach,
    lenses.explanations,
    analysisResults,
    triggerBotDialogue,
    onGameOver,
    isReducedMotion,
    logMistake,
    anyCoachingAid
  ]);

  /** Per-game trainer memory: cleared on reset even at move 0 (Gemini C5). */
  function resetGameMemory() {
    firstChoiceRegret.current.clear();
    loggedMistakeKey.current = null;
    wasCoached.current = false;
  }

  // House-rule trainer: record each finished game against a bot once (feeds rating, history, progress).
  const loggedGameKey = useRef<string | null>(null);
  useEffect(() => {
    if (state.moveHistory.length === 0) resetGameMemory(); // new game
  }, [state.moveHistory.length]);
  useEffect(() => {
    if (!state.isGameOver || !state.rules.matchFreeTurn || state.gameMode !== 'pve') return;
    const moves = state.moveHistory.map((m) => m.pit);
    const key = `${moves.join(',')}|${state.board.join(',')}`;
    if (loggedGameKey.current === key) return;
    loggedGameKey.current = key;
    const me = state.humanPlayer as 0 | 1;
    const mine = state.gameMovesHistory.filter((m) => m.player === me);
    const firstChoice = (m: (typeof mine)[number]) =>
      (m.boardBeforeMove && firstChoiceRegret.current.get(m.boardBeforeMove.join(','))) ?? m.lossStones ?? 0;
    const avgRegret = mine.length ? mine.reduce((a, m) => a + firstChoice(m), 0) / mine.length : 0;
    const coached = wasCoached.current; // latched per move (Gemini C5): a last-move Just Play toggle can't fake it
    const myScore = state.board[me === 0 ? P1_STORE : P2_STORE];
    const oppScore = state.board[me === 0 ? P2_STORE : P1_STORE];
    appendEvent({
      type: 'game_finished',
      bot: state.selectedBotId,
      side: me,
      result: myScore > oppScore ? 'win' : myScore < oppScore ? 'loss' : 'draw',
      myScore,
      oppScore,
      avgRegret: Math.round(avgRegret * 100) / 100,
      coached,
      moves,
    });
  }, [state.isGameOver, state.rules.matchFreeTurn, state.gameMode, state.moveHistory, state.board, state.humanPlayer, state.gameMovesHistory, state.selectedBotId]);

  // AI bot turn automation with deliberate thinking pause
  useEffect(() => {
    if (state.isGameOver) {
      setIsAiThinking(false);
      return;
    }

    const isEngineTurn = 
      (state.gameMode === 'ai_vs_ai' && state.isAiRunning) || 
      (state.gameMode === 'pve' && state.currentPlayer !== state.humanPlayer);

    if (isEngineTurn && analysisResults.length > 0 && !isAnalyzing && !animatingState && !isMoveLocked.current) {
      setIsAiThinking(true);
      const delays = getSpeedDelays(state.sowSpeed);
      const thinkDelay = state.sowSpeed === 'instant' || isReducedMotion
        ? 20 
        : (state.gameMode === 'ai_vs_ai' ? state.aiSpeedMs : delays.thinking);

      const timer = setTimeout(() => {
        setIsAiThinking(false);
        const topMove = analysisResults[0];
        if (topMove && !isMoveLocked.current) {
          executeMove(topMove.pit, true);
        }
      }, thinkDelay);

      return () => {
        clearTimeout(timer);
        setIsAiThinking(false);
      };
    }
  }, [
    state.currentPlayer,
    state.isGameOver,
    state.gameMode,
    state.humanPlayer,
    state.isAiRunning,
    state.aiSpeedMs,
    state.sowSpeed,
    analysisResults,
    isAnalyzing,
    animatingState,
    executeMove,
    isReducedMotion
  ]);

  const pendingPitRef = useRef<number | null>(null);
  useEffect(() => {
    if (!analysisReady || pendingPitRef.current === null) return;
    const pit = pendingPitRef.current;
    pendingPitRef.current = null;
    if (state.board[pit] > 0 && !state.isGameOver) executeMove(pit);
  }, [analysisReady, executeMove, state.board, state.isGameOver]);
  useEffect(() => {
    pendingPitRef.current = null; // a new position (or turn) drops any tap queued for the old one
  }, [positionKey]);

  // 250ms tap debounce on pit clicks
  const handlePitClick = (pitIndex: number) => {
    const now = Date.now();
    if (now - lastPitClickTimeRef.current < 250) return;
    lastPitClickTimeRef.current = now;

    if (animatingState || state.isGameOver) return;
    if (state.gameMode === 'pve' && state.currentPlayer !== state.humanPlayer) return;
    if (state.gameMode === 'ai_vs_ai') return;
    // B1: the coach (and the recorded regret) must judge this exact position. If its analysis is still running
    // (at most the coach budget, ~0.4 s), queue the tap; it plays as soon as the analysis lands.
    if (state.gameMode === 'pve' && !analysisReady) {
      pendingPitRef.current = pitIndex;
      return;
    }
    executeMove(pitIndex);
  };

  const handleResetGame = () => {
    resetGameMemory();
    activeAnimationId.current++;
    setAnimatingState(null);
    setVisualBoard(null);
    setIsAiThinking(false);
    isMoveLocked.current = false;
    searchClient.clearCache();
    clearSavedGame();
    dispatch({ type: 'RESET_GAME' });
    setTutorWarning(null);
    triggerBotDialogue('start');
  };

  const handleUndoMove = () => {
    if (state.moveHistory.length === 0 || state.isGameOver || animatingState || isAiThinking) return;
    haptics.tap();
    sounds.playSow(0);
    activeAnimationId.current++;
    setAnimatingState(null);
    setVisualBoard(null);
    setTutorWarning(null);
    setShowCoachDetails(false);

    if (state.gameMode === 'pve') {
      const lastMove = state.moveHistory[state.moveHistory.length - 1];
      if (lastMove && lastMove.player !== state.humanPlayer && state.moveHistory.length >= 2) {
        dispatch({ type: 'UNDO_MOVE' });
        dispatch({ type: 'UNDO_MOVE' });
      } else {
        dispatch({ type: 'UNDO_MOVE' });
      }
    } else {
      dispatch({ type: 'UNDO_MOVE' });
    }
  };

  const handleTutorReconsider = () => {
    setTutorWarning(null);
    setShowCoachDetails(false);
  };

  const handleTutorPlayBest = () => {
    if (tutorWarning) {
      const bestPit = tutorWarning.bestMove.pit;
      setTutorWarning(null);
      setShowCoachDetails(false);
      executeMove(bestPit, true);
    }
  };

  const handleTutorConfirmAnyway = () => {
    if (tutorWarning) {
      const pickedPit = tutorWarning.pit;
      setTutorWarning(null);
      setShowCoachDetails(false);
      executeMove(pickedPit, true);
    }
  };

  const handleSandboxPitAdjust = (pitIndex: number, delta: number) => {
    if (animatingState) return;
    dispatch({ type: 'ADJUST_SANDBOX_PIT', payload: { pitIndex, delta } });
  };

  const displayBoard = visualBoard ?? state.board;

  const hoverPreview: MoveSimulationResult | null = useMemo(() => {
    if (!lenses.landingPreview || animatingState || hoveredPit === null || displayBoard[hoveredPit] === 0) return null;
    const isP1 = state.currentPlayer === 0;
    const legalPits = isP1 ? P1_PITS : P2_PITS;
    if (!(legalPits as readonly number[]).includes(hoveredPit)) return null;

    return simulateMove(state.board, state.currentPlayer, hoveredPit, state.rules);
  }, [lenses.landingPreview, animatingState, hoveredPit, displayBoard, state.board, state.currentPlayer, state.rules]);

  const totalBoardStones = useMemo(() => {
    if (visualBoard && animatingState) {
      return visualBoard.reduce((a, b) => a + b, 0) + animatingState.stonesInHand;
    }
    return state.board.reduce((a, b) => a + b, 0);
  }, [state.board, visualBoard, animatingState]);

  const lastAdvantageRef = useRef(0);
  const currentStoneAdvantage = useMemo(() => {
    if (state.isGameOver) {
      return state.board[P1_STORE] - state.board[P2_STORE];
    }
    if (!analysisResults || analysisResults.length === 0) return lastAdvantageRef.current;
    const top = analysisResults[0];
    // Every analysis score is the final stone margin for the player to move (exact or estimated).
    const p1Stones = state.currentPlayer === 0 ? top.score : -top.score;
    lastAdvantageRef.current = Math.round(p1Stones * 10) / 10;
    return lastAdvantageRef.current;
  }, [state.isGameOver, state.board, state.currentPlayer, analysisResults]);

  const isExactAnalysis = useMemo(() => {
    return analysisResults.length > 0 && Boolean(analysisResults[0]?.exact);
  }, [analysisResults]);

  const p1BarRatio = useMemo(() => {
    const clamped = Math.max(-10, Math.min(10, currentStoneAdvantage));
    return 0.5 + (clamped / 20);
  }, [currentStoneAdvantage]);

  const hasEarnedFreeTurn = Boolean(state.lastMoveSummary?.freeTurn && !state.isGameOver);

  return {
    state,
    visualBoard,
    displayBoard,
    animatingState,
    isAiThinking,
    isMoveLocked,
    analysisResults,
    isAnalyzing,
    tutorWarning,
    showCoachDetails,
    setShowCoachDetails,
    hoverPreview,
    hoveredPit,
    setHoveredPit,
    currentStoneAdvantage,
    isExactAnalysis,
    analysisDepth,
    p1BarRatio,
    totalBoardStones,
    hasEarnedFreeTurn,
    botDialogue,
    setBotDialogue,
    executeMove,
    handlePitClick,
    handleResetGame,
    handleUndoMove,
    handleTutorReconsider,
    handleTutorPlayBest,
    handleTutorConfirmAnyway,
    handleSandboxPitAdjust,
    handleSetGameMode: (mode: GameMode) => dispatch({ type: 'SET_GAME_MODE', payload: mode }),
    handleSetHumanPlayer: (player: number) => dispatch({ type: 'SET_HUMAN_PLAYER', payload: player }),
    handleSetBot: (botId: string) => {
      haptics.tap();
      dispatch({ type: 'SET_BOT_ID', payload: botId });
      const bot = BOT_PERSONAS[botId];
      if (bot) dispatch({ type: 'SET_SEARCH_DEPTH', payload: bot.depth });
      const quote = getBotReaction(botId, 'start');
      triggerBotDialogue('start', quote);
    },
    handleSetSearchDepth: (depth: number) => dispatch({ type: 'SET_SEARCH_DEPTH', payload: depth }),
    handleSetRules: (rules: Partial<RulesConfig>) => dispatch({ type: 'SET_RULES', payload: rules }),
    handleSetSowSpeed: (speed: SowSpeed) => dispatch({ type: 'SET_SOW_SPEED', payload: speed }),
    handleSetCoachSensitivity: (sens: CoachSensitivity) => dispatch({ type: 'SET_COACH_SENSITIVITY', payload: sens }),
    handleSetAiRunning: (running: boolean) => dispatch({ type: 'SET_AI_RUNNING', payload: running }),
    savedGamePrompt,
    handleResumeSavedGame,
    handleDismissSavedGame
  };
}
