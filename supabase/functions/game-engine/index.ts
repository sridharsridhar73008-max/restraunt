import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

// Food Trivia Game Engine
// SECURITY: `correct_index` NEVER leaves the server before a player submits that question's answer.
// All scoring is computed strictly on the server.

async function buildLeaderboard(supabase: ReturnType<typeof getSupabaseAdmin>, roomId: string) {
  const [{ data: players }, { data: tables }] = await Promise.all([
    supabase
      .from('game_players')
      .select('id, table_id, display_name, score, correct_count, finished_at')
      .eq('room_id', roomId)
      .order('score', { ascending: false }),
    supabase.from('tables').select('id, table_number, label'),
  ]);

  const tableMap = new Map((tables ?? []).map((t) => [t.id, t]));
  const playerList = (players ?? []).map((p) => ({
    ...p,
    table_label: p.table_id ? tableMap.get(p.table_id)?.label ?? 'Guest' : 'Guest',
  }));

  // Live leaderboard aggregated by table
  const byTableMap = new Map<string, { table_label: string; total_score: number; players: number }>();
  for (const p of playerList) {
    const key = p.table_id ?? p.id;
    const prev = byTableMap.get(key) ?? { table_label: p.table_label, total_score: 0, players: 0 };
    byTableMap.set(key, {
      table_label: p.table_label,
      total_score: prev.total_score + p.score,
      players: prev.players + 1,
    });
  }

  const byTable = [...byTableMap.values()].sort((a, b) => b.total_score - a.total_score);
  return { players: playerList, by_table: byTable };
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const action = String(body?.action ?? '');
    const supabase = getSupabaseAdmin();

    if (action === 'join_or_create') {
      const qrToken = String(body?.qr_token ?? '').trim();
      const mode = ['solo', 'table', 'venue'].includes(String(body?.mode))
        ? String(body.mode)
        : 'solo';
      const clientDeviceId = String(body?.client_device_id ?? '').trim().slice(0, 64);
      const displayName = String(body?.display_name ?? 'Foodie').trim().slice(0, 32) || 'Foodie';

      if (!qrToken || !clientDeviceId) {
        return jsonResponse(req, { error: 'Missing table token or device ID.' }, 400);
      }

      const { data: table } = await supabase
        .from('tables')
        .select('id, table_number, label')
        .eq('qr_token', qrToken)
        .eq('is_active', true)
        .maybeSingle();

      if (!table) {
        return jsonResponse(req, { error: 'Invalid table link.' }, 404);
      }

      const { data: quiz } = await supabase
        .from('quizzes')
        .select('id, title, question_count, seconds_per_question')
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!quiz) {
        return jsonResponse(req, { error: 'No active quiz configured yet.' }, 404);
      }

      let room = null;
      if (mode === 'table') {
        const { data: existing } = await supabase
          .from('game_rooms')
          .select('*')
          .eq('mode', 'table')
          .eq('table_id', table.id)
          .in('status', ['lobby', 'active'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        room = existing;
      } else if (mode === 'venue') {
        const { data: existing } = await supabase
          .from('game_rooms')
          .select('*')
          .eq('mode', 'venue')
          .in('status', ['lobby', 'active'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        room = existing;
      }

      if (!room) {
        // Select up to 10 random active question IDs on the server
        const { data: allQs } = await supabase
          .from('questions')
          .select('id')
          .eq('quiz_id', quiz.id)
          .eq('is_active', true);

        const pool = (allQs ?? []).map((q) => q.id as string);
        for (let i = pool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const picked = pool.slice(0, Math.min(10, quiz.question_count));
        const code =
          mode === 'venue'
            ? `VEN-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
            : `T${table.table_number}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

        const { data: created, error: createErr } = await supabase
          .from('game_rooms')
          .insert({
            code,
            mode,
            quiz_id: quiz.id,
            table_id: mode === 'venue' ? null : table.id,
            status: 'active',
            question_ids: picked,
            current_question_index: 0,
            started_at: new Date().toISOString(),
            question_started_at: new Date().toISOString(),
          })
          .select('*')
          .single();

        if (createErr) throw createErr;
        room = created;
      }

      // Register/fetch player
      const { data: player, error: playerErr } = await supabase
        .from('game_players')
        .upsert(
          {
            room_id: room.id,
            table_id: table.id,
            client_device_id: clientDeviceId,
            display_name: displayName,
          },
          { onConflict: 'room_id,client_device_id' },
        )
        .select('id, room_id, table_id, display_name, score, correct_count, answers_json')
        .single();

      if (playerErr) throw playerErr;

      // Return questions STRICTLY WITHOUT `correct_index` or `explanation`!
      const { data: rawQs } = await supabase
        .from('questions')
        .select('id, quiz_id, prompt, options, sort_order')
        .in('id', room.question_ids);

      const qMap = new Map((rawQs ?? []).map((q) => [q.id, q]));
      const orderedQuestions = (room.question_ids as string[])
        .map((id) => qMap.get(id))
        .filter(Boolean);

      const leaderboard = await buildLeaderboard(supabase, room.id);

      return jsonResponse(req, {
        room: {
          id: room.id,
          code: room.code,
          mode: room.mode,
          status: room.status,
          seconds_per_question: quiz.seconds_per_question,
        },
        quiz_title: quiz.title,
        questions: orderedQuestions,
        player: {
          id: player.id,
          display_name: player.display_name,
          score: player.score,
          correct_count: player.correct_count,
          answered_count: Object.keys(player.answers_json ?? {}).length,
        },
        leaderboard,
      });
    }

    if (action === 'submit_answer') {
      const roomId = String(body?.room_id ?? '').trim();
      const playerId = String(body?.player_id ?? '').trim();
      const clientDeviceId = String(body?.client_device_id ?? '').trim();
      const questionIndex = Math.floor(Number(body?.question_index));
      const chosenIndex = Math.floor(Number(body?.chosen_index));
      const remainingSeconds = Math.max(0, Math.min(60, Number(body?.remaining_seconds ?? 0)));

      if (!roomId || !playerId || !clientDeviceId) {
        return jsonResponse(req, { error: 'Missing player or room details.' }, 400);
      }

      const [{ data: room }, { data: player }] = await Promise.all([
        supabase.from('game_rooms').select('*').eq('id', roomId).single(),
        supabase.from('game_players').select('*').eq('id', playerId).single(),
      ]);

      if (!room || !player || player.room_id !== room.id || player.client_device_id !== clientDeviceId) {
        return jsonResponse(req, { error: 'Invalid player session.' }, 403);
      }

      const qIds = room.question_ids as string[];
      if (questionIndex < 0 || questionIndex >= qIds.length) {
        return jsonResponse(req, { error: 'Invalid question index.' }, 400);
      }

      const answersMap = (player.answers_json ?? {}) as Record<string, unknown>;
      if (String(questionIndex) in answersMap) {
        const leaderboard = await buildLeaderboard(supabase, room.id);
        return jsonResponse(req, {
          already_answered: true,
          score: player.score,
          correct_count: player.correct_count,
          leaderboard,
        });
      }

      const { data: qRow } = await supabase
        .from('questions')
        .select('id, correct_index, explanation')
        .eq('id', qIds[questionIndex])
        .single();

      if (!qRow) {
        return jsonResponse(req, { error: 'Question not found.' }, 404);
      }

      const isCorrect = chosenIndex === qRow.correct_index;
      const points = isCorrect ? 100 + Math.round((remainingSeconds / 15) * 100) : 0;
      const nextScore = player.score + points;
      const nextCorrect = player.correct_count + (isCorrect ? 1 : 0);
      const nextAnswers = {
        ...answersMap,
        [String(questionIndex)]: { chosen: chosenIndex, correct: isCorrect, points },
      };
      const isFinished = Object.keys(nextAnswers).length >= qIds.length;

      await supabase
        .from('game_players')
        .update({
          score: nextScore,
          correct_count: nextCorrect,
          answers_json: nextAnswers,
          finished_at: isFinished ? new Date().toISOString() : null,
        })
        .eq('id', player.id);

      const leaderboard = await buildLeaderboard(supabase, room.id);

      // Broadcast leaderboard update for live table/venue rooms
      const ch = supabase.channel(`game:${room.id}`);
      await ch.send({
        type: 'broadcast',
        event: 'leaderboard_updated',
        payload: { room_id: room.id, at: new Date().toISOString() },
      });
      await supabase.removeChannel(ch);

      return jsonResponse(req, {
        is_correct: isCorrect,
        correct_index: qRow.correct_index,
        explanation: qRow.explanation,
        points_earned: points,
        score: nextScore,
        correct_count: nextCorrect,
        leaderboard,
      });
    }

    if (action === 'get_leaderboard') {
      const roomId = String(body?.room_id ?? '').trim();
      if (!roomId) return jsonResponse(req, { error: 'Missing room_id.' }, 400);
      const leaderboard = await buildLeaderboard(supabase, roomId);
      return jsonResponse(req, { leaderboard });
    }

    return jsonResponse(req, { error: 'Unsupported action.' }, 400);
  } catch (err) {
    console.error('game-engine error:', err);
    return jsonResponse(req, { error: 'Game service error.' }, 500);
  }
});
