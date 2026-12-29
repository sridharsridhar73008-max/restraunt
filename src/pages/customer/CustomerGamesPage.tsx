import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  Globe,
  Loader2,
  Timer,
  Trophy,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { GameMode, QuizQuestionPublic } from '@/types/database';

interface LeaderboardTableRow {
  table_label: string;
  total_score: number;
  players: number;
}

interface LeaderboardPlayerRow {
  id: string;
  display_name: string;
  table_label: string;
  score: number;
  correct_count: number;
}

interface LeaderboardPayload {
  players: LeaderboardPlayerRow[];
  by_table: LeaderboardTableRow[];
}

// Local Preview fallback trivia deck (used ONLY when Supabase isn't configured)
const PREVIEW_QUESTIONS: Array<QuizQuestionPublic & { _ci: number; _exp: string }> = [
  { id: 'pq1', quiz_id: 'q', prompt: 'Which spice gives traditional Hyderabadi biryani its golden aroma?', options: ['Turmeric only', 'Saffron', 'Paprika', 'Star anise'], sort_order: 1, _ci: 1, _exp: 'Saffron steeped in warm milk gives biryani its golden streaks.' },
  { id: 'pq2', quiz_id: 'q', prompt: 'Which lentil is paired with rice to ferment dosa batter?', options: ['Masoor dal', 'Toor dal', 'Urad dal', 'Chana dal'], sort_order: 2, _ci: 2, _exp: 'Urad dal brings crispness and natural wild yeast fermentation.' },
  { id: 'pq3', quiz_id: 'q', prompt: 'What is the Japanese term for the fifth savory taste?', options: ['Kawaii', 'Umami', 'Tempura', 'Dashi'], sort_order: 3, _ci: 1, _exp: 'Umami means pleasant savory taste.' },
  { id: 'pq4', quiz_id: 'q', prompt: 'Which country is the birthplace of the croissant?', options: ['France', 'Italy', 'Austria', 'Belgium'], sort_order: 4, _ci: 2, _exp: 'It evolved from the Austrian kipferl.' },
  { id: 'pq5', quiz_id: 'q', prompt: 'Which nut gives Butter Chicken gravy its creamy richness?', options: ['Almond', 'Cashew', 'Pistachio', 'Peanut'], sort_order: 5, _ci: 1, _exp: 'Blanched cashew paste creates silky makhani gravies.' },
  { id: 'pq6', quiz_id: 'q', prompt: 'What does "Al Dente" translate to in pasta cooking?', options: ['To the fork', 'To the tooth', 'Soft & silky', 'Lightly salted'], sort_order: 6, _ci: 1, _exp: 'Firm enough to offer a gentle bite.' },
  { id: 'pq7', quiz_id: 'q', prompt: 'Tellicherry black pepper comes from which Indian state?', options: ['Goa', 'Kerala', 'Assam', 'Gujarat'], sort_order: 7, _ci: 1, _exp: 'Malabar pepper grows along Kerala’s coast.' },
  { id: 'pq8', quiz_id: 'q', prompt: 'Which classic dessert layers espresso ladyfingers & mascarpone?', options: ['Panna Cotta', 'Tiramisu', 'Cannoli', 'Crème Brûlée'], sort_order: 8, _ci: 1, _exp: 'Tiramisu means "pick me up" in Italian.' },
  { id: 'pq9', quiz_id: 'q', prompt: 'What gives Margherita pizza its green colour?', options: ['Spinach', 'Coriander', 'Fresh Basil', 'Oregano oil'], sort_order: 9, _ci: 2, _exp: 'Tomato, mozzarella, and basil echo the Italian flag.' },
  { id: 'pq10', quiz_id: 'q', prompt: 'Which city invented Indo-Chinese Gobi Manchurian?', options: ['Mumbai', 'Kolkata', 'Bengaluru', 'Delhi'], sort_order: 10, _ci: 0, _exp: 'Popularized in Mumbai in 1975 by Nelson Wang.' },
];

export function CustomerGamesPage() {
  const { qrToken, deviceId, table } = useTableSession();
  const [displayName, setDisplayName] = useState('Guest');
  const [stage, setStage] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomMode, setRoomMode] = useState<GameMode>('solo');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestionPublic[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(15);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const [lockedResult, setLockedResult] = useState<{
    chosen: number;
    correctIndex: number;
    isCorrect: boolean;
    pointsEarned: number;
    explanation: string;
  } | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardPayload>({ players: [], by_table: [] });

  // Countdown timer per question
  useEffect(() => {
    if (stage !== 'playing' || lockedResult) return;
    if (secondsLeft <= 0) {
      void submitAnswer(-1);
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, secondsLeft, lockedResult]);

  // Live leaderboard updates for Table & Venue rooms
  useEffect(() => {
    if (!roomId || !isSupabaseConfigured || roomMode === 'solo') return;
    const ch = supabase
      .channel(`game:${roomId}`)
      .on('broadcast', { event: 'leaderboard_updated' }, async () => {
        const { data } = await supabase.functions.invoke<{ leaderboard?: LeaderboardPayload }>(
          'game-engine',
          { body: { action: 'get_leaderboard', room_id: roomId } },
        );
        if (data?.leaderboard) setLeaderboard(data.leaderboard);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [roomId, roomMode]);

  const buildPreviewLeaderboard = (
    mode: GameMode,
    myScore: number,
    myCorrect: number,
  ): LeaderboardPayload => {
    const myTableLabel = table?.label ?? 'Table 5';
    const me: LeaderboardPlayerRow = {
      id: 'preview-player',
      display_name: displayName.trim() || 'Guest',
      table_label: myTableLabel,
      score: myScore,
      correct_count: myCorrect,
    };

    const rivals: LeaderboardPlayerRow[] =
      mode === 'venue'
        ? [
            { id: 'rv-1', display_name: 'Ananya', table_label: 'Table 3', score: 620, correct_count: 4 },
            { id: 'rv-2', display_name: 'Karthik', table_label: 'Table 8', score: 490, correct_count: 3 },
            { id: 'rv-3', display_name: 'Riya', table_label: 'Table 1', score: 340, correct_count: 2 },
          ]
        : mode === 'table'
          ? [
              { id: 'tm-1', display_name: 'Tablemate', table_label: myTableLabel, score: 320, correct_count: 2 },
            ]
          : [];

    const players = [me, ...rivals].sort((a, b) => b.score - a.score);
    const byTableMap = new Map<string, LeaderboardTableRow>();
    for (const p of players) {
      const prev = byTableMap.get(p.table_label) ?? {
        table_label: p.table_label,
        total_score: 0,
        players: 0,
      };
      byTableMap.set(p.table_label, {
        table_label: p.table_label,
        total_score: prev.total_score + p.score,
        players: prev.players + 1,
      });
    }
    return {
      players,
      by_table: [...byTableMap.values()].sort((a, b) => b.total_score - a.total_score),
    };
  };

  const startMode = async (mode: GameMode) => {
    setError(null);
    setLoading(true);
    setRoomMode(mode);
    try {
      if (!isSupabaseConfigured) {
        setRoomId(`preview-${mode}`);
        setRoomCode(mode === 'venue' ? 'VENUE-LIVE' : `T${table?.table_number ?? 5}-PLAY`);
        setPlayerId('preview-player');
        setQuestions(PREVIEW_QUESTIONS);
        setCurrentIdx(0);
        setScore(0);
        setCorrectCount(0);
        setSecondsLeft(15);
        setLockedResult(null);
        setLeaderboard(buildPreviewLeaderboard(mode, 0, 0));
        setStage('playing');
        return;
      }

      const { data, error: fnErr } = await supabase.functions.invoke<{
        room: { id: string; code: string; mode: GameMode; seconds_per_question: number };
        questions: QuizQuestionPublic[];
        player: { id: string; score: number; correct_count: number };
        leaderboard: LeaderboardPayload;
        error?: string;
      }>('game-engine', {
        body: {
          action: 'join_or_create',
          qr_token: qrToken,
          mode,
          client_device_id: deviceId,
          display_name: displayName.trim() || 'Foodie',
        },
      });

      if (fnErr || !data || data.error) {
        throw new Error(data?.error || fnErr?.message || 'Could not join game.');
      }

      setRoomId(data.room.id);
      setRoomCode(data.room.code);
      setPlayerId(data.player.id);
      setQuestions(data.questions);
      setScore(data.player.score);
      setCorrectCount(data.player.correct_count);
      setLeaderboard(data.leaderboard);
      setCurrentIdx(0);
      setSecondsLeft(data.room.seconds_per_question || 15);
      setLockedResult(null);
      setStage('playing');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start trivia.');
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async (chosenIndex: number) => {
    if (lockedResult) return;

    if (!isSupabaseConfigured) {
      const q = PREVIEW_QUESTIONS[currentIdx];
      const isCorrect = chosenIndex === q._ci;
      const pts = isCorrect ? 100 + Math.round((secondsLeft / 15) * 100) : 0;
      const nextScore = score + pts;
      const nextCorrect = correctCount + (isCorrect ? 1 : 0);
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      setLockedResult({
        chosen: chosenIndex,
        correctIndex: q._ci,
        isCorrect,
        pointsEarned: pts,
        explanation: q._exp,
      });
      setLeaderboard(buildPreviewLeaderboard(roomMode, nextScore, nextCorrect));
      return;
    }

    const { data } = await supabase.functions.invoke<{
      is_correct: boolean;
      correct_index: number;
      explanation: string;
      points_earned: number;
      score: number;
      correct_count: number;
      leaderboard: LeaderboardPayload;
    }>('game-engine', {
      body: {
        action: 'submit_answer',
        room_id: roomId,
        player_id: playerId,
        client_device_id: deviceId,
        question_index: currentIdx,
        chosen_index: chosenIndex,
        remaining_seconds: secondsLeft,
      },
    });

    if (data) {
      setScore(data.score);
      setCorrectCount(data.correct_count);
      setLeaderboard(data.leaderboard);
      setLockedResult({
        chosen: chosenIndex,
        correctIndex: data.correct_index,
        isCorrect: data.is_correct,
        pointsEarned: data.points_earned,
        explanation: data.explanation,
      });
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setStage('done');
      return;
    }
    setCurrentIdx((i) => i + 1);
    setSecondsLeft(15);
    setLockedResult(null);
  };

  const currentQuestion = questions[currentIdx];

  return (
    <div className="px-4 pb-10 pt-4">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to={`/t/${qrToken}`}
            aria-label="Back home"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-border bg-white text-forest"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
              {table?.label ?? 'Table'} · Food Trivia
            </p>
            <h1 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
              Play Games
            </h1>
          </div>
        </div>
        {stage !== 'lobby' && (
          <span className="rounded-full bg-forest px-3 py-1 text-xs font-extrabold text-amberx">
            {score} pts
          </span>
        )}
      </header>

      {error && (
        <div className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {stage === 'lobby' && (
        <div className="mt-5 space-y-4">
          <div className="card-customer p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amberx text-white">
                <Gamepad2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-forest">
                  Foodie Showdown
                </h2>
                <p className="text-xs text-stone-500">
                  10 timed questions · Answers scored strictly on the server!
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold uppercase text-stone-500">
                Your Player Name
              </label>
              <input
                type="text"
                maxLength={24}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Riya"
                className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm font-semibold"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void startMode('solo')}
            className="card-customer flex w-full items-center gap-4 p-5 text-left transition hover:border-forest"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-light text-forest">
              <User className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <p className="font-display text-2xl font-extrabold uppercase text-forest">Solo</p>
              <p className="text-xs text-stone-500">Quick 10-question round at your own pace.</p>
            </div>
            {loading && roomMode === 'solo' && <Loader2 className="h-5 w-5 animate-spin text-forest" />}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void startMode('table')}
            className="card-customer flex w-full items-center gap-4 p-5 text-left transition hover:border-amberx"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amberx-light text-amberx-dark">
              <Users className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <p className="font-display text-2xl font-extrabold uppercase text-forest">
                Play With Your Table
              </p>
              <p className="text-xs text-stone-500">
                Live shared room for everyone at {table?.label ?? 'your table'}.
              </p>
            </div>
            {loading && roomMode === 'table' && <Loader2 className="h-5 w-5 animate-spin text-amberx" />}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void startMode('venue')}
            className="flex w-full items-center gap-4 rounded-2xl bg-forest p-5 text-left text-white shadow-card transition hover:bg-forest-dark"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amberx text-white">
              <Globe className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <p className="font-display text-2xl font-extrabold uppercase">
                Join Venue Game
              </p>
              <p className="text-xs text-emerald-100">
                Compete restaurant-wide on the live table leaderboard!
              </p>
            </div>
            {loading && roomMode === 'venue' && <Loader2 className="h-5 w-5 animate-spin text-amberx" />}
          </button>
        </div>
      )}

      {stage === 'playing' && currentQuestion && (
        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-stone-500">
            <span>
              Question {currentIdx + 1} / {questions.length} · Room {roomCode}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                secondsLeft <= 5
                  ? 'bg-red-100 text-red-700'
                  : 'bg-amberx-light text-amberx-dark'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              {secondsLeft}s
            </span>
          </div>

          <div className="card-customer p-5">
            <h2 className="font-display text-2xl font-extrabold leading-snug text-forest">
              {currentQuestion.prompt}
            </h2>

            <div className="mt-4 space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                let cls = 'border-cream-border bg-white text-stone-800 hover:border-forest';
                if (lockedResult) {
                  if (idx === lockedResult.correctIndex) {
                    cls = 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold';
                  } else if (idx === lockedResult.chosen) {
                    cls = 'border-red-500 bg-red-50 text-red-800';
                  } else {
                    cls = 'border-cream-border bg-cream-muted text-stone-400';
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(lockedResult)}
                    onClick={() => void submitAnswer(idx)}
                    className={`flex min-h-[52px] w-full items-center justify-between rounded-2xl border-2 px-4 text-left text-sm font-semibold transition ${cls}`}
                  >
                    <span>{opt}</span>
                    {lockedResult && idx === lockedResult.correctIndex && (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    )}
                    {lockedResult &&
                      idx === lockedResult.chosen &&
                      idx !== lockedResult.correctIndex && (
                        <XCircle className="h-5 w-5 text-red-600" />
                      )}
                  </button>
                );
              })}
            </div>

            {lockedResult && (
              <div className="mt-4 rounded-2xl bg-forest-light p-4 text-sm text-forest">
                <p className="font-extrabold">
                  {lockedResult.isCorrect
                    ? `Correct! +${lockedResult.pointsEarned} pts`
                    : lockedResult.chosen === -1
                      ? "Time's up!"
                      : 'Not quite!'}
                </p>
                {lockedResult.explanation && (
                  <p className="mt-1 text-xs text-stone-700">{lockedResult.explanation}</p>
                )}
                <button type="button" onClick={handleNext} className="btn-amber mt-3 w-full">
                  {currentIdx + 1 >= questions.length ? 'See Leaderboard' : 'Next Question →'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {stage === 'done' && (
        <div className="mt-5 space-y-4">
          <div className="card-customer p-6 text-center">
            <Trophy className="mx-auto h-12 w-12 text-amberx" />
            <h2 className="mt-2 font-display text-4xl font-extrabold uppercase text-forest">
              {score} Points!
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              You got <strong>{correctCount}</strong> out of {questions.length} right!
            </p>
            <button
              type="button"
              onClick={() => setStage('lobby')}
              className="btn-amber mt-5 w-full"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* Live Leaderboard by Table */}
      {stage !== 'lobby' && leaderboard.by_table.length > 0 && (
        <section className="card-customer mt-5 p-5">
          <h3 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-forest">
            <Trophy className="h-5 w-5 text-amberx" />
            Live Table Leaderboard
          </h3>
          <ol className="mt-3 space-y-2">
            {leaderboard.by_table.map((row, idx) => (
              <li
                key={row.table_label}
                className="flex items-center justify-between rounded-xl bg-cream-muted px-3.5 py-2.5 text-sm"
              >
                <span className="font-bold text-forest">
                  #{idx + 1} {row.table_label}{' '}
                  <span className="text-xs font-normal text-stone-500">
                    ({row.players} player{row.players > 1 ? 's' : ''})
                  </span>
                </span>
                <span className="font-extrabold text-amberx-dark">{row.total_score} pts</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
