import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { formatDateTime, getInitials } from '@/lib/utils'
import { Calendar, Video, Phone, MapPin, Monitor, Users } from 'lucide-react'
import Link from 'next/link'

const TYPE_ICONS: Record<string, React.ReactNode> = {
  video: <Video size={14} />,
  phone_screen: <Phone size={14} />,
  onsite: <MapPin size={14} />,
  technical: <Monitor size={14} />,
  hr: <Users size={14} />,
}

export default async function InterviewsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('role').eq('id', user!.id).single()

  let query = supabase
    .from('interviews')
    .select(`
      *,
      application:applications(
        id, stage,
        candidate:candidates(id, name, linkedin_url),
        job:jobs(id, title, department)
      ),
      interviewers:interview_interviewers(user:users(id, name, avatar_url))
    `)
    .eq('status', 'scheduled')
    .gte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(50)

  if (profile?.role === 'interviewer') {
    const { data: mine } = await supabase
      .from('interview_interviewers')
      .select('interview_id')
      .eq('user_id', user!.id)
    const ids = (mine ?? []).map((i) => i.interview_id)
    if (ids.length > 0) {
      query = query.in('id', ids) as typeof query
    }
  }

  const { data: interviews } = await query

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Upcoming Interviews</h1>
        <p className="text-gray-400 text-sm mt-0.5">{interviews?.length ?? 0} scheduled</p>
      </div>

      {!interviews?.length ? (
        <div className="text-center py-20 text-gray-600">
          <Calendar size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No upcoming interviews</p>
        </div>
      ) : (
        <div className="space-y-3">
          {interviews.map((iv) => {
            const app = iv.application as any
            const candidate = app?.candidate
            const job = app?.job
            const ivUsers = (iv.interviewers as any[]).map((i: any) => i.user)

            return (
              <Card key={iv.id} className="hover:border-gray-700 transition-colors">
                <div className="p-5 flex items-center gap-5">
                  <div className="text-center flex-shrink-0 w-14">
                    <div className="text-lg font-bold text-white">
                      {new Date(iv.scheduled_at).getDate()}
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(iv.scheduled_at).toLocaleString('default', { month: 'short' })}
                    </div>
                    <div className="text-xs text-gray-600 mt-0.5">
                      {new Date(iv.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  <div className="w-px h-12 bg-gray-800 flex-shrink-0" />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {TYPE_ICONS[iv.type]}
                      <Link
                        href={`/jobs/${job?.id}/candidates/${app?.id}`}
                        className="font-semibold text-gray-100 hover:text-indigo-400 transition-colors"
                      >
                        {candidate?.name}
                      </Link>
                      <span className="text-gray-600 text-sm">·</span>
                      <span className="text-sm text-gray-400">{job?.title}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      <span>{iv.duration_min} min</span>
                      {iv.title && <><span>·</span><span>{iv.title}</span></>}
                      {iv.meet_link && (
                        <a href={iv.meet_link} target="_blank" rel="noopener noreferrer"
                          className="text-indigo-400 hover:text-indigo-300">
                          Join meeting →
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="flex -space-x-1.5">
                      {ivUsers.slice(0, 3).map((iv: any) => (
                        <div key={iv.id} className="w-6 h-6 rounded-full bg-indigo-700 border border-gray-900 flex items-center justify-center text-[9px] font-bold text-white">
                          {getInitials(iv.name)}
                        </div>
                      ))}
                    </div>
                    {profile?.role === 'interviewer' && (
                      <Link
                        href={`/interviews/${iv.id}/feedback`}
                        className="text-xs text-indigo-400 hover:text-indigo-300 ml-2"
                      >
                        Submit feedback →
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
