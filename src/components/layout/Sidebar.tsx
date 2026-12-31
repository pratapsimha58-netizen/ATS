'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { User, UserRole } from '@/types'
import { cn, getInitials } from '@/lib/utils'
import {
  LayoutDashboard,
  Briefcase,
  Bell,
  Calendar,
  Users,
  LogOut,
  FileText,
  ShieldCheck,
} from 'lucide-react'
import ThemeSwitcher from '@/components/ThemeSwitcher'

interface NavItem {
  href: string
  label: string
  icon: React.ReactNode
  roles: UserRole[]
  badge?: number
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
        active
          ? 'text-white'
          : 'text-gray-400 hover:text-gray-100 hover:bg-gray-800'
      )}
      style={active ? { backgroundColor: 'var(--accent)' } : undefined}
    >
      <span className="w-4 h-4 flex-shrink-0">{item.icon}</span>
      <span className="flex-1">{item.label}</span>
      {item.badge != null && item.badge > 0 && (
        <span className="bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
          {item.badge > 9 ? '9+' : item.badge}
        </span>
      )}
    </Link>
  )
}

export default function Sidebar({ user }: { user: User }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function signOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const navItems: NavItem[] = [
    {
      href: '/dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard size={16} />,
      roles: ['admin', 'recruiter', 'hiring_manager', 'interviewer', 'observer'],
    },
    {
      href: '/jobs',
      label: 'Jobs',
      icon: <Briefcase size={16} />,
      roles: ['admin', 'recruiter', 'hiring_manager', 'observer'],
    },
    {
      href: '/interviews',
      label: 'Interviews',
      icon: <Calendar size={16} />,
      roles: ['admin', 'recruiter', 'hiring_manager', 'interviewer'],
    },
    {
      href: '/offers',
      label: 'Offers',
      icon: <FileText size={16} />,
      roles: ['admin', 'recruiter', 'hiring_manager'],
    },
    {
      href: '/actions',
      label: 'Actions',
      icon: <Bell size={16} />,
      roles: ['admin'],
    },
    {
      href: '/settings/users',
      label: 'Team',
      icon: <Users size={16} />,
      roles: ['admin'],
    },
    {
      href: '/settings/offers',
      label: 'Offer approval',
      icon: <ShieldCheck size={16} />,
      roles: ['admin'],
    },
  ]

  const visibleItems = navItems.filter((item) => item.roles.includes(user.role))

  return (
    <aside className="w-60 flex-shrink-0 bg-gray-900 border-r border-gray-800 flex flex-col">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-gray-800">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Briefcase size={14} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-none">SocialBeat</p>
            <p className="text-xs text-gray-500 mt-0.5">ATS</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {visibleItems.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))}
          />
        ))}
      </nav>

      {/* Theme switcher */}
      <div className="border-t border-gray-800 pt-3">
        <ThemeSwitcher />
      </div>

      {/* User */}
      <div className="px-3 pb-4 border-t border-gray-800 pt-3">
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-800 cursor-pointer group">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {user.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar_url} alt={user.name} className="w-7 h-7 rounded-full object-cover" />
            ) : (
              getInitials(user.name)
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-200 truncate">{user.name}</p>
            <p className="text-xs text-gray-500 capitalize">{user.role.replace('_', ' ')}</p>
          </div>
          <button
            onClick={signOut}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-500 hover:text-gray-300"
            title="Sign out"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  )
}
