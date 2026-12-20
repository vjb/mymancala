import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Brain, Target, Swords, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { Board } from '../board/Board';
import { SkinTheme } from '../../theme';
import { StatEvent, LeakTag, loadEvents, appendEvent, EVENTS_CHANGED } from '../../stats/events';
import {
  leakStats, biggestLeak, drillQueue, drillStates, nextDrillDue, ratingFromEvents, regretBySupport, suggestOpponent,
  graduatedCues, cueReadyToFade, FADEABLE_CUES,
} from '../../stats/derive';
import { BOT_RATINGS } from '../../trainer/rating';
import { BOT_PERSONAS } from '../../bots';
import { SearchClient } from '../../workers/searchClient';

/** Drills get their own worker so judging an answer never blocks the UI or cancels the game's analysis. */
let drillClient: SearchClient | null = null;
const getDrillClient = () => (drillClient ??= new SearchClient());
import { explainHouseRuleMove } from '../../match/explain';
import { KALAH_MATCH_OPTIONS, formatDescriptiveLabel } from '../../rules/kalah';
import { EvaluatedMove } from '../../engine';

export const LEAK_LABELS: Record<LeakTag, { title: string; hint: string }> = {
  missed_match: { title: 'Missed match turns', hint: 'A move whose last stone makes a match (that pit equals the one straight across, either side) was available.' },
  missed_chain: { title: 'Missed longer runs', hint: 'Another move would have given more turns in a row.' },
  bad_order: { title: 'Free turns out of order', hint: 'Taking your free turns in a different order keeps the run going.' },
  left_trap: { title: 'Left traps', hint: 'Your opponent could make a match, then land in their store: two extra turns.' },
  fed_match: { title: 'Fed opponent matches', hint: 'Stones you sowed set up a match for your opponent.' },
  endgame_error: { title: 'Endgame slips', hint: 'With few stones left, the solver found a better finish.' },
};

/** Live view of the event log (updates when any part of the app appends an event). */
export function useEventLog(): StatEvent[] {
  const [events, setEvents] = useState<StatEvent[]>(() => loadEvents());
  useEffect(() => {
    const onChange = () => setEvents(loadEvents());
    window.addEventListener(EVENTS_CHANGED, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(EVENTS_CHANGED, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);
  return events;
}

/** Drills due now (for the tray / tab badge). Re-checks every 30 s and on any new event. */
export function useDueDrillCount(): number {
  const events = useEventLog();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return useMemo(() => drillQueue(events, now).length, [events, now]);
}

/** Cues the player has graduated from (synced across devices with the event log). */
export function useGraduatedCues(): Set<string> {
  const events = useEventLog();
  return useMemo(() => graduatedCues(events), [events]);
}

interface MatchTrainerProps {
  theme: any;
  currentSkin: SkinTheme;
  onChallengeBot?: (botId: string) => void;
}

const noop = () => {};

export const MatchTrainer: React.FC<MatchTrainerProps> = ({ theme, currentSkin, onChallengeBot }) => {
  const events = useEventLog();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const rating = useMemo(() => ratingFromEvents(events, BOT_RATINGS), [events]);
  const leaks = useMemo(() => leakStats(events), [events]);
  const top = useMemo(() => biggestLeak(events), [events]);
  const regret = useMemo(() => regretBySupport(events), [events]);
  const fadeCue = useMemo(() => cueReadyToFade(events), [events]);
  const hidden = useMemo(() => graduatedCues(events), [events]);
  const next = useMemo(() => suggestOpponent(rating.rating, BOT_RATINGS), [rating.rating]);
  // "Practice now": serve upcoming drills early instead of waiting out the spacing (Gemini's L2 critique).
  const [practiceEarly, setPracticeEarly] = useState(false);
  const queue = useMemo(
    () => practiceEarly
      ? drillStates(events).filter((d) => !d.retired).sort((a, b) => a.due - b.due)
      : drillQueue(events, now),
    [events, now, practiceEarly],
  );
  const nextDue = useMemo(() => nextDrillDue(events), [events]);
  const maxStones = Math.max(1, ...leaks.map((l) => l.stones));

  // Hold the drill on screen until "Next", even though answering it changes the queue.
  const [currentId, setCurrentId] = useState<string | null>(null);
  useEffect(() => {
    if (!currentId && queue[0]) setCurrentId(queue[0].mistake.id);
  }, [currentId, queue]);
  const current = useMemo(
    () => (currentId ? (events.find((e) => e.type === 'mistake_logged' && e.id === currentId) as Mistake | undefined) ?? null : null),
    [events, currentId],
  );
  const muted = theme.cardTextMuted;
  const card = currentSkin === 'porcelain' ? 'bg-[#ede5d8] border-[#dbd0c0]'
    : currentSkin === 'high-contrast' ? 'bg-black border-2 border-white text-white'
    : 'bg-black/30 border-white/10';

  return (
    <div className="flex flex-col gap-3" data-testid="match-trainer">
      {/* Progress */}
      <div className={`p-3 rounded-xl border ${card} text-xs flex flex-wrap gap-x-4 gap-y-1`} data-testid="trainer-progress">
        <span><strong>Rating</strong> {rating.rating}</span>
        <span><strong>Games</strong> {rating.wins}W {rating.losses}L {rating.draws}D</span>
        <span data-testid="trainer-regret">
          <strong>Stones lost per move</strong>{' '}
          {regret.own === null && regret.coached === null
            ? 'play a game to see'
            : <>on your own {regret.own === null ? '(play a Just Play game)' : regret.own.toFixed(2)} · with coach {regret.coached === null ? '–' : regret.coached.toFixed(2)}</>}
          <span className={muted}> (last 5 games, lower is better)</span>
        </span>
      </div>

      {/* Fading the training wheels (P3) */}
      {fadeCue && (
        <div className={`p-3 rounded-xl border ${card} text-xs flex items-center justify-between gap-2`} data-testid="fade-offer">
          <span>5 clean games in a row. Ready to try without {FADEABLE_CUES[fadeCue].label}? You can bring them back any time.</span>
          <button
            data-testid="fade-accept"
            onClick={() => appendEvent({ type: 'cue_graduated', cue: fadeCue, by: 'coach' })}
            className="px-3 py-2 min-h-[44px] rounded-xl bg-emerald-600 text-white font-bold shrink-0"
          >
            Hide
          </button>
        </div>
      )}
      {hidden.size > 0 && (
        <div className={`p-3 rounded-xl border ${card} text-xs flex flex-wrap items-center gap-2`} data-testid="hidden-cues">
          <span className={muted}>Hidden while you practise:</span>
          {[...hidden].map((cue) => (
            <button
              key={cue}
              onClick={() => appendEvent({ type: 'cue_restored', cue })}
              className="px-2.5 min-h-[44px] rounded-lg border border-current/30"
            >
              Show {FADEABLE_CUES[cue]?.label ?? cue} again
            </button>
          ))}
        </div>
      )}

      {/* Next opponent */}
      <div className={`p-3 rounded-xl border ${card} text-xs flex items-center justify-between gap-2`} data-testid="next-opponent">
        <div className="flex items-center gap-2">
          <Swords className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {next.topped
              ? <>You've outgrown the ladder. Keep beating <strong>{BOT_PERSONAS[next.bot]?.name ?? next.bot}</strong>.</>
              : <>Next opponent: <strong>{BOT_PERSONAS[next.bot]?.name ?? next.bot}</strong> <span className={muted}>(you'd score about {Math.round(next.expected * 100)}%)</span></>}
          </span>
        </div>
        {onChallengeBot && (
          <button
            data-testid="challenge-next-bot"
            onClick={() => onChallengeBot(next.bot)}
            className="px-3 py-2 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold shrink-0"
          >
            Play
          </button>
        )}
      </div>

      {/* Leaks */}
      <div className={`p-3 rounded-xl border ${card} text-xs flex flex-col gap-2`} data-testid="leak-summary">
        <div className="flex items-center gap-2 font-bold">
          <Target className="w-4 h-4 text-rose-400 shrink-0" />
          {top ? <span>Biggest leak: {LEAK_LABELS[top.tag].title}</span> : <span>No leaks yet. Mistakes from your games show up here.</span>}
        </div>
        {top && <p className={muted}>{LEAK_LABELS[top.tag].hint}</p>}
        {top && (
          <ul className="flex flex-col gap-1" aria-label="Stones lost by leak">
            {leaks.map((l) => (
              <li key={l.tag} className="grid grid-cols-[1fr_auto] items-center gap-2" data-testid={`leak-${l.tag}`}>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="truncate">{LEAK_LABELS[l.tag].title}</span>
                  <div className="h-2 rounded bg-current/10 overflow-hidden" aria-hidden="true">
                    <div className="h-full bg-rose-400" style={{ width: `${(l.stones / maxStones) * 100}%` }} />
                  </div>
                </div>
                <span className="font-mono tabular-nums">{l.stones.toFixed(1)} stones · {l.count}×</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Drills */}
      <DrillSession
        key={currentId ?? 'none'}
        drill={current}
        onNext={() => setCurrentId(null)}
        onPracticeEarly={() => setPracticeEarly(true)}
        remaining={queue.length}
        nextDue={nextDue}
        now={now}
        theme={theme}
        currentSkin={currentSkin}
        card={card}
      />
    </div>
  );
};

type Mistake = Extract<StatEvent, { type: 'mistake_logged' }>;

const DrillSession: React.FC<{
  drill: Mistake | null;
  onNext: () => void;
  onPracticeEarly: () => void;
  remaining: number;
  nextDue: number | null;
  now: number;
  theme: any;
  currentSkin: SkinTheme;
  card: string;
}> = ({ drill, onNext, onPracticeEarly, remaining, nextDue, now, theme, currentSkin, card }) => {
  const [result, setResult] = useState<{ chosen: number; correct: boolean; close: boolean; chosenEval: EvaluatedMove; best: EvaluatedMove } | null>(null);
  /** First wrong try: let them think again before revealing (only the first try counts for spacing). */
  const [retry, setRetry] = useState<{ chosen: number; loss: number } | null>(null);
  const locked = useRef(false);
  const moveLock = useRef(false);
  const [judging, setJudging] = useState(false);

  if (!drill) {
    const mins = nextDue ? Math.max(1, Math.ceil((nextDue - now) / 60_000)) : null;
    return (
      <div className={`p-3 rounded-xl border ${card} text-xs flex items-center gap-2`} data-testid="drill-empty">
        <Brain className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className="flex-1">{mins ? `No drills due. The next one is ready in about ${mins} min.` : 'No drills yet. Mistakes from your games become drills here.'}</span>
        {mins && (
          <button data-testid="practice-early" onClick={onPracticeEarly} className="px-3 min-h-[44px] rounded-xl border border-current/30 font-bold shrink-0">
            Practice now
          </button>
        )}
      </div>
    );
  }

  const side = drill.turn === 0 ? 'South' : 'North';

  const answer = async (pit: number) => {
    if (locked.current) return;
    locked.current = true;
    setJudging(true);
    try {
      // Judge with a fresh full-strength analysis: any move within half a stone of the best counts as correct.
      const res = await getDrillClient().analyze({
        rules: 'kalah-match',
        rulesOptions: { ...KALAH_MATCH_OPTIONS },
        state: { board: drill.position, turn: drill.turn, over: false },
        depth: 24,
        timeMs: 600,
      });
      const chosenEval = res.evaluatedMoves.find((m) => m.pit === pit);
      const best = res.evaluatedMoves[0];
      if (!chosenEval || !best) { locked.current = false; return; }
      // Bands: within 0.5 stones = correct; within 1.5 = close (counts as correct, but shows the better move,
      // because near-equal estimates can flip from search noise); worse = a miss.
      // Solver-proven positions (exact) have no search noise: only the best move counts, no "close" band.
      const correct = res.exact ? chosenEval.scoreDiff <= 0.05 : chosenEval.scoreDiff <= 0.5;
      const close = !res.exact && !correct && chosenEval.scoreDiff <= 1.5;
      const firstTry = retry === null;
      if (firstTry) appendEvent({ type: 'drill_answered', mistakeId: drill.id, correct: correct || close, chosen: pit });
      if (!correct && !close && firstTry) {
        setRetry({ chosen: pit, loss: chosenEval.scoreDiff });
        locked.current = false;
        return;
      }
      setResult({ chosen: pit, correct, close, chosenEval, best });
    } catch {
      locked.current = false; // let them try again
    } finally {
      setJudging(false);
    }
  };

  const why = result && !result.correct
    ? explainHouseRuleMove(drill.position, drill.turn, result.chosenEval, result.best).summary
    : null;

  return (
    <div className={`p-3 rounded-xl border ${card} text-xs flex flex-col gap-2`} data-testid="drill-session">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold flex items-center gap-1.5"><Brain className="w-4 h-4 text-emerald-400" /> Drill: {side} to move. Find the best move.</span>
        <span className={theme.cardTextMuted}>{remaining} due</span>
      </div>
      <p className={retry && !result ? `${currentSkin === 'porcelain' ? 'text-amber-800' : 'text-amber-300'} font-bold` : theme.cardTextMuted} aria-live="polite" data-testid="drill-prompt">
        {judging
          ? 'Checking your move…'
          : retry && !result
            ? `Not quite: ${formatDescriptiveLabel(retry.chosen)} costs about ${retry.loss.toFixed(1)} stones. Try once more.`
            : 'No hints here: decide first, then see the answer.'}
      </p>
      <Board
        displayBoard={drill.position}
        currentPlayer={drill.turn}
        isGameOver={false}
        animatingState={null}
        isMoveLocked={moveLock}
        analysisResults={result ? [result.best] : []}
        showHints={Boolean(result)}
        showThreats={false}
        hoverPreview={null}
        hoveredPit={null}
        setHoveredPit={noop}
        tutorWarning={null}
        lastMovedPit={result ? result.chosen : null}
        gameMode="pve"
        onPitClick={answer}
        onSandboxAdjust={noop}
        theme={theme}
        currentSkin={currentSkin}
        compact
      />
      {result && (
        <div className="flex flex-col gap-2" data-testid="drill-feedback" aria-live="polite">
          {result.correct ? (
            <p className={`flex items-center gap-1.5 font-bold ${currentSkin === 'porcelain' ? 'text-emerald-800' : 'text-emerald-400'}`}><CheckCircle2 className="w-4 h-4" /> Correct. {formatDescriptiveLabel(result.chosen)} is as good as the best move.</p>
          ) : result.close ? (
            <p className="flex items-start gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /><span><strong>Close.</strong> {formatDescriptiveLabel(result.best.pit)} (★) is about {result.chosenEval.scoreDiff.toFixed(1)} stones better.</span></p>
          ) : (
            <p className="flex items-start gap-1.5"><XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" /><span><strong>Best was {formatDescriptiveLabel(result.best.pit)}</strong> (marked ★). {why}</span></p>
          )}
          <button
            data-testid="drill-next"
            onClick={() => { locked.current = false; setResult(null); setRetry(null); onNext(); }}
            className="self-end px-3 py-2 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
          >
            Next <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
