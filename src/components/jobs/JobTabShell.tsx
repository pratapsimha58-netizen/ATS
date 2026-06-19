'use client'

import { useState } from 'react'
import { Job } from '@/types'
import { cn } from '@/lib/utils'
import { Kanban, Users } from 'lucide-react'

interface Props {
  job: Job
  pipelineTab: React.ReactNode
  sourcingTab: React.ReactNode
}

const TABS = [
  { key: 'pipeline', label: 'Pipeline', icon: Kanban },
  { key: 'sourcing', label: 'Sourcing', icon: Users },
] as const

type Tab = typeof TABS[number]['key']

export default function JobTabShell({ job, pipelineTab, sourcingTab }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('pipeline')

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="flex-shrink-0 flex items-center gap-1 px-6 pt-3 border-b border-gray-800 bg-gray-950">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={cn(
              'flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors',
              activeTab === key
                ? 'text-indigo-400 border-indigo-500 bg-gray-900/60'
                : 'text-gray-500 border-transparent hover:text-gray-300 hover:bg-gray-900/40'
            )}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-hidden">
        <div className={cn('h-full', activeTab !== 'pipeline' && 'hidden')}>
          {pipelineTab}
        </div>
        <div className={cn('h-full overflow-y-auto', activeTab !== 'sourcing' && 'hidden')}>
          {sourcingTab}
        </div>
      </div>
    </div>
  )
}
