import { createClient } from '@/lib/supabase/server'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Briefcase, Users, Calendar, Bell, TrendingUp, Clock } from 'lucide-react'
import Link from 'next/link'
import { formatDate, timeAgo } from '@/lib/utils'

async function getDashboardStats(userId: string, role: string) {
  const supabase = await createClient()

  const jobQuery = supabase.from('jobs').select('id, title, status, created_at, department', { count: 'exact' })
  if (role === 'recruiter') jobQuery.eq('recruiter_id', userId)

  const [
    { count: jobCount, data: recentJobs },
    { count: applicationCount },
    { count: interviewCount },
    { count: actionCount },
  ] = await Promise.all([
    jobQuery.in('status', ['active', 'paused']).order('created_at', { ascending: false }).limit(5),
    supabase.from('applications').select('*', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('interviews').select('*', { count: 'exact', head: true })
      .eq('status', 'scheduled')
      .gte('scheduled_at', new Date().toISOString()),
    role === 'admin'
      ? supabase.from('requisitions').select('*', { count: 'exact', head: true }).eq('status', 'draft')
      : Promise.resolve({ count: 0 }),
  ])

  return { jobCount, recentJobs, applicationCount, interviewCount, actionCount }
}

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('*').eq('id', user!.id).single()

  const { jobCount, recentJobs, applicationCount, interviewCount, actionCount } =
    await getDashboardStats(user!.id, profile.role)

  const stats = [
    {
      label: 'Active Jobs',
      value: jobCount ?? 0,
      icon: <Briefcase size={18} className="text-indigo-400" />,
      bg: 'bg-indigo-500/10',
      href: '/jobs',
    },
    {
      label: 'Active Candidates',
      value: applicationCount ?? 0,
      icon: <Users size={18} className="text-purple-400" />,
      bg: 'bg-purple-500/10',
      href: '/jobs',
    },
    {
      label: 'Upcoming Interviews',
      value: interviewCount ?? 0,
      icon: <Calendar size={18} className="text-cyan-400" />,
      bg: 'bg-cyan-500/10',
      href: '/interviews',
    },
    ...(profile.role === 'admin' ? [{
      label: 'Pending Actions',
      value: actionCount ?? 0,
      icon: <Bell size={18} className="text-orange-400" />,
      bg: 'bg-orange-500/10',
      href: '/actions',
    }] : []),
  ]

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">
          Good {getGreeting()}, {profile.name.split(' ')[0]} 👋
        </h1>
        <p className="text-gray-400 mt-1 text-sm">Here&apos;s what&apos;s happening today.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href}>
            <Card className="hover:border-gray-700 transition-colors cursor-pointer">
              <CardContent className="p-5">
                <div className={`w-9 h-9 rounded-lg ${stat.bg} flex items-center justify-center mb-3`}>
                  {stat.icon}
                </div>
                <p className="text-2xl font-bold text-white">{stat.value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Recent Jobs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Job Openings</CardTitle>
          <Link href="/jobs" className="text-xs text-indigo-400 hover:text-indigo-300">
            View all →
          </Link>
        </CardHeader>
        <div className="divide-y divide-gray-800">
          {recentJobs?.length === 0 && (
            <div className="px-6 py-8 text-center text-gray-500 text-sm">No active jobs yet.</div>
          )}
          {recentJobs?.map((job) => (
            <Link key={job.id} href={`/jobs/${job.id}`} className="flex items-center px-6 py-4 hover:bg-gray-800/50 transition-colors">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-100 truncate">{job.title}</p>
                <p className="text-xs text-gray-500 mt-0.5">{job.department ?? 'No department'}</p>
              </div>
              <div className="flex items-center gap-3 ml-4">
                <JobStatusBadge status={job.status} />
                <span className="text-xs text-gray-600 hidden sm:block">{timeAgo(job.created_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  )
}

function JobStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: 'success' | 'warning' | 'muted' | 'danger' }> = {
    active: { label: 'Active', variant: 'success' },
    paused: { label: 'Paused', variant: 'warning' },
    draft: { label: 'Draft', variant: 'muted' },
    closed: { label: 'Closed', variant: 'danger' },
  }
  const { label, variant } = map[status] ?? { label: status, variant: 'muted' }
  return <Badge variant={variant}>{label}</Badge>
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  return 'evening'
}
