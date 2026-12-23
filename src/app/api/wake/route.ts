/**
 * GET /api/wake → 잠든 백엔드를 깨운다. Vercel이 매일 아침 8시대(한국)에 부른다(vercel.json).
 *
 * 깨어난 서버가 오늘의 알림을 스스로 확인하고(backend/app/daily.py), 하루 안에 보낼 예약 알림이 있으면 깨어 있는다(reminders.py).
 * 여기서는 깨우기만 하고 아무것도 보내지 않으므로 누가 불러도 괜찮다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const base = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");
  if (!base) return Response.json({ ok: false }, { status: 503 });
  try {
    const { ok } = await fetch(`${base}/health`, { cache: "no-store", signal: AbortSignal.timeout(55_000) });
    return Response.json({ ok }, { status: ok ? 200 : 502 });
  } catch {
    return Response.json({ ok: false }, { status: 504 });
  }
}
