'use client'

import { useState } from 'react'
import { AssignmentLink, AssignmentSend } from '@/types'
import { Button } from '@/components/ui/button'
import { X, ExternalLink, Send } from 'lucide-react'

interface Props {
  applicationId: string
  candidateName: string
  assignmentLinks: AssignmentLink[]
  assignmentSends: AssignmentSend[]
  onClose: () => void
  onSent: (sends: AssignmentSend[]) => void
}

export default function ShareAssignmentModal({
  applicationId,
  candidateName,
  assignmentLinks,
  assignmentSends,
  onClose,
  onSent,
}: Props) {
  const [selectedLinkId, setSelectedLinkId] = useState<string>(assignmentLinks[0]?.id ?? '')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const MAX_SENDS = 2

  function sendsForLink(linkId: string) {
    return assignmentSends.filter((s) => s.link_id === linkId).length
  }

  const selectedLink = assignmentLinks.find((l) => l.id === selectedLinkId)
  const currentSends = selectedLinkId ? sendsForLink(selectedLinkId) : 0
  const canSend = !!selectedLinkId && currentSends < MAX_SENDS

  async function handleSend() {
    if (!canSend) return
    setSending(true)
    setError('')
    try {
      const res = await fetch(`/api/applications/${applicationId}/share-assignment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ link_id: selectedLinkId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Failed to send assignment')
        return
      }
      const newSend: AssignmentSend = {
        link_id: selectedLinkId,
        sent_at: new Date().toISOString(),
        sent_by: 'me',
      }
      onSent([...assignmentSends, newSend])
      onClose()
    } catch {
      setError('Network error — please try again')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 rounded-2xl w-full max-w-md border border-gray-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <div>
            <h2 className="text-base font-semibold text-white">Share Assignment</h2>
            <p className="text-xs text-gray-500 mt-0.5">{candidateName}</p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {assignmentLinks.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">
              No assignment links configured. Add them in <strong>Edit Job</strong>.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Select assignment</label>
                {assignmentLinks.map((link) => {
                  const sends = sendsForLink(link.id)
                  const maxed = sends >= MAX_SENDS
                  return (
                    <label
                      key={link.id}
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        selectedLinkId === link.id
                          ? 'border-[var(--accent)] bg-[var(--accent-muted)]'
                          : 'border-gray-700 hover:border-gray-600'
                      } ${maxed ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="radio"
                        name="link"
                        value={link.id}
                        checked={selectedLinkId === link.id}
                        onChange={() => !maxed && setSelectedLinkId(link.id)}
                        disabled={maxed}
                        className="mt-0.5 accent-[var(--accent)]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white">{link.name}</span>
                          {maxed && (
                            <span className="text-xs bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded border border-red-500/30">
                              Max sent
                            </span>
                          )}
                          {!maxed && sends > 0 && (
                            <span className="text-xs bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded border border-yellow-500/30">
                              Sent {sends}×
                            </span>
                          )}
                        </div>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-gray-500 hover:text-gray-400 flex items-center gap-0.5 mt-0.5 truncate"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink size={10} />
                          {link.url}
                        </a>
                        <p className="text-xs text-gray-600 mt-1">
                          {MAX_SENDS - sends} send{MAX_SENDS - sends !== 1 ? 's' : ''} remaining
                        </p>
                      </div>
                    </label>
                  )
                })}
              </div>

              {selectedLink && currentSends < MAX_SENDS && (
                <div className="bg-gray-800/50 rounded-xl p-3 text-xs text-gray-400 space-y-1">
                  <p className="font-medium text-gray-300">Email will be sent to:</p>
                  <ul className="space-y-0.5 mt-1">
                    <li>· {candidateName} (candidate)</li>
                    <li>· Interview panel members</li>
                    <li>· Recruiter</li>
                  </ul>
                </div>
              )}

              {error && (
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        <div className="px-6 pb-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {assignmentLinks.length > 0 && (
            <Button onClick={handleSend} disabled={!canSend || sending}>
              <Send size={14} />
              {sending ? 'Sending…' : 'Send Assignment'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
