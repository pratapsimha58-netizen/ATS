import { NextResponse } from 'next/server'
import { getActor } from '@/lib/offers/server'
import { feedbackFile, feedbackFileName, type FeedbackRecord } from '@/lib/feedback'

/** One piece of feedback as a text file. The database decides who may read it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; fid: string }> }) {
  const { id, fid } = await params
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [{ data, error }, { data: candidate }] = await Promise.all([
    session.supabase.rpc('candidate_feedback', { cand: id }),
    session.supabase.from('candidates').select('name').eq('id', id).maybeSingle(),
  ])
  if (error) console.error('[feedback]', error.message)
  const record = ((data ?? []) as FeedbackRecord[]).find((f) => f.id === fid)
  if (!record || !candidate) return NextResponse.json({ error: 'Feedback not found.' }, { status: 404 })
  return new Response(`\uFEFF${feedbackFile(record, candidate.name)}`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="feedback.txt"; filename*=UTF-8''${encodeURIComponent(feedbackFileName(record))}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
