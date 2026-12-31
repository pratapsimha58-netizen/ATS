'use client'

import { useState } from 'react'
import { Interview, Feedback, FeedbackVerdict, VERDICT_LABELS, VERDICT_COLORS } from '@/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { getInitials, formatDateTime } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { inIndia } from '@/lib/feedback'
import Link from 'next/link'
import { ChevronLeft, Lock } from 'lucide-react'
import { useRouter } from 'next/navigation'

const SCORECARD_DIMENSIONS = [
  'Technical Skills',
  'Problem Solving',
  'Communication',
  'Culture Fit',
  'Leadership Potential',
]

const VERDICTS: { value: FeedbackVerdict; label: string; color: string }[] = [
  { value: 'strong_yes', label: 'Strong Yes', color: 'border-green-500 bg-green-500/10 text-green-400' },
  { value: 'yes', label: 'Yes', color: 'border-emerald-500 bg-emerald-500/10 text-emerald-400' },
  { value: 'no', label: 'No', color: 'border-orange-500 bg-orange-500/10 text-orange-400' },
  { value: 'strong_no', label: 'Strong No', color: 'border-red-500 bg-red-500/10 text-red-400' },
]

interface Props {
  interview: Interview & { application: any }
  myFeedback: Feedback | null
  allFeedback: (Feedback & { interviewer: { id: string; name: string; avatar_url?: string } })[]
  currentUserId: string
}

export default function FeedbackClient({ interview, myFeedback, allFeedback, currentUserId }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [scores, setScores] = useState<Record<string, number>>(
    myFeedback?.scorecard as Record<string, number> ?? Object.fromEntries(SCORECARD_DIMENSIONS.map((d) => [d, 0]))
  )
  const [verdict, setVerdict] = useState<FeedbackVerdict | ''>(myFeedback?.overall_verdict ?? '')
  const [notes, setNotes] = useState(myFeedback?.notes ?? '')
  const submitted = myFeedback?.is_submitted ?? false

  const candidate = interview.application?.candidate
  const job = interview.application?.job

  async function submit() {
    if (!verdict) return
    setLoading(true)
    setError('')
    const res = await fetch(`/api/interviews/${interview.id}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scorecard: scores, overall_verdict: verdict, notes }),
    })
    setLoading(false)
    if (!res.ok) return setError('Your feedback was not saved. Try again.')
    router.refresh()
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/interviews" className="text-gray-500 hover:text-gray-300">
          <ChevronLeft size={18} />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-white">Interview Feedback</h1>
          <p className="text-gray-400 text-sm">{candidate?.name} · {job?.title}</p>
        </div>
      </div>

      <div className="space-y-6">
        {/* Interview info */}
        <Card>
          <CardContent className="p-4 flex items-center gap-4 text-sm text-gray-400">
            <span>{interview.round_name ?? interview.type?.replace('_', ' ')}</span>
            <span>·</span>
            <span>{formatDateTime(interview.scheduled_at)}</span>
            <span>·</span>
            <span>{interview.duration_min} min</span>
          </CardContent>
        </Card>

        {!submitted ? (
          <>
            {/* Scorecard */}
            <Card>
              <CardHeader><CardTitle>Scorecard</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {SCORECARD_DIMENSIONS.map((dim) => (
                  <div key={dim}>
                    <div className="flex justify-between mb-1.5">
                      <span className="text-sm text-gray-300">{dim}</span>
                      <span className="text-sm font-medium text-gray-400">{scores[dim]}/5</span>
                    </div>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          onClick={() => setScores({ ...scores, [dim]: n })}
                          className={cn(
                            'flex-1 h-8 rounded-md border text-xs font-medium transition-colors',
                            scores[dim] >= n
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-gray-800 border-gray-700 text-gray-500 hover:border-gray-500'
                          )}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Verdict */}
            <Card>
              <CardHeader><CardTitle>Overall Recommendation</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  {VERDICTS.map((v) => (
                    <button
                      key={v.value}
                      onClick={() => setVerdict(v.value)}
                      className={cn(
                        'p-3 rounded-lg border text-sm font-semibold transition-colors',
                        verdict === v.value ? v.color : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'
                      )}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Notes */}
            <Card>
              <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
              <CardContent>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={5}
                  placeholder="Detailed observations, strengths, concerns…"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </CardContent>
            </Card>

            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <Button onClick={submit} loading={loading} disabled={!verdict} className="w-full" size="lg">
              Submit Feedback
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-green-400 text-sm">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Feedback submitted · {myFeedback?.overall_verdict && VERDICT_LABELS[myFeedback.overall_verdict]}
            </div>

            {/* All feedback (blinding lifted) */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-400">All Feedback ({allFeedback.length})</h2>
              {allFeedback.map((fb) => (
                <Card key={fb.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-indigo-700 flex items-center justify-center text-xs font-bold text-white">
                          {getInitials(fb.interviewer.name)}
                        </div>
                        <span className="text-sm font-medium text-gray-200">{fb.interviewer.name}</span>
                      </div>
                      {fb.overall_verdict && (
                        <span className={cn('text-sm font-semibold', VERDICT_COLORS[fb.overall_verdict])}>
                          {VERDICT_LABELS[fb.overall_verdict]}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mb-1">Received {fb.submitted_at ? inIndia(fb.submitted_at) : ''}</p>
                    {fb.notes && <p className="text-sm text-gray-400 whitespace-pre-line">{fb.notes}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
