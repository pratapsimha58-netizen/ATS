'use client'

import { useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Job } from '@/types'
import { cn } from '@/lib/utils'
import { Upload, FolderOpen, FileText, CheckCircle, XCircle, Loader2, Users } from 'lucide-react'

const BATCH_SIZE = 5
const ACCEPTED_EXTS = ['pdf', 'doc', 'docx', 'txt']

interface UploadResult {
  filename: string
  status: 'pending' | 'uploading' | 'success' | 'error'
  name?: string
  error?: string
}

interface Props {
  job: Job
}

export default function JobSourcingClient({ job }: Props) {
  const router = useRouter()
  const [results, setResults] = useState<UploadResult[]>([])
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const processFiles = useCallback(async (rawFiles: FileList | File[]) => {
    const fileArr = Array.from(rawFiles).filter((f) => {
      const ext = f.name.toLowerCase().split('.').pop()
      return ACCEPTED_EXTS.includes(ext ?? '')
    })
    if (!fileArr.length) return

    // Register all as pending
    const initial: UploadResult[] = fileArr.map((f) => ({ filename: f.name, status: 'pending' }))
    setResults((prev) => [...prev, ...initial])
    setUploading(true)

    // Process in batches to stay under body size limits
    for (let i = 0; i < fileArr.length; i += BATCH_SIZE) {
      const batch = fileArr.slice(i, i + BATCH_SIZE)
      const batchNames = batch.map((f) => f.name)

      // Mark batch as uploading
      setResults((prev) =>
        prev.map((r) => batchNames.includes(r.filename) && r.status === 'pending'
          ? { ...r, status: 'uploading' }
          : r
        )
      )

      const formData = new FormData()
      batch.forEach((f) => formData.append('resumes', f))

      try {
        const res = await fetch(`/api/jobs/${job.id}/upload-resumes`, {
          method: 'POST',
          body: formData,
        })
        const data = await res.json()
        const apiResults: { filename: string; status: 'success' | 'error'; name?: string; error?: string }[] =
          res.ok ? data.results : batch.map((f) => ({ filename: f.name, status: 'error' as const, error: data.error ?? 'Upload failed' }))

        setResults((prev) =>
          prev.map((r) => {
            const match = apiResults.find((a) => a.filename === r.filename)
            return match ? { ...r, status: match.status, name: match.name, error: match.error } : r
          })
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error'
        setResults((prev) =>
          prev.map((r) => batchNames.includes(r.filename) && r.status === 'uploading'
            ? { ...r, status: 'error', error: msg }
            : r
          )
        )
      }
      // Refresh after every batch so Pipeline tab updates immediately
      router.refresh()
    }

    setUploading(false)
  }, [job.id, router])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files.length) processFiles(e.dataTransfer.files)
  }, [processFiles])

  const successCount = results.filter((r) => r.status === 'success').length
  const errorCount = results.filter((r) => r.status === 'error').length
  const pendingCount = results.filter((r) => r.status === 'pending' || r.status === 'uploading').length

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="p-6 max-w-2xl mx-auto w-full">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-white">Bulk Resume Upload</h2>
          <p className="text-sm text-gray-500 mt-1">
            Upload a folder or select multiple resumes. Claude auto-extracts name, email, phone,
            experience and skills — candidates land in{' '}
            <span className="text-purple-400 font-medium">Screening</span>.
          </p>
        </div>

        {/* Drop zone */}
        <div
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          className={cn(
            'border-2 border-dashed rounded-xl p-10 text-center transition-all',
            dragOver ? 'border-indigo-500 bg-indigo-500/10' : 'border-gray-700'
          )}
        >
          <Upload size={28} className={cn('mx-auto mb-3', dragOver ? 'text-indigo-400' : 'text-gray-600')} />
          <p className="text-sm font-medium text-gray-300 mb-4">
            {dragOver ? 'Drop resumes here' : 'Drag & drop resumes here'}
          </p>

          {/* Two buttons */}
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg text-sm text-gray-300 transition-colors disabled:opacity-50"
            >
              <FileText size={14} /> Select Files
            </button>
            <button
              onClick={() => folderInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm text-white font-medium transition-colors disabled:opacity-50"
            >
              <FolderOpen size={14} /> Upload Folder
            </button>
          </div>
          <p className="text-xs text-gray-700 mt-3">PDF, DOCX, DOC, TXT · processed {BATCH_SIZE} at a time</p>

          {/* Hidden inputs */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.txt"
            className="hidden"
            onChange={(e) => e.target.files && processFiles(e.target.files)}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.txt"
            className="hidden"
            // @ts-expect-error webkitdirectory is not in React's types but supported by all modern browsers
            webkitdirectory=""
            onChange={(e) => e.target.files && processFiles(e.target.files)}
          />
        </div>

        {/* Summary bar */}
        {results.length > 0 && (
          <div className="mt-4 flex items-center gap-4 text-xs">
            <span className="text-gray-500">{results.length} file{results.length !== 1 ? 's' : ''}</span>
            {pendingCount > 0 && (
              <span className="text-indigo-400 flex items-center gap-1">
                <Loader2 size={11} className="animate-spin" /> {pendingCount} processing
              </span>
            )}
            {successCount > 0 && (
              <span className="text-green-400 flex items-center gap-1">
                <CheckCircle size={11} /> {successCount} added
              </span>
            )}
            {errorCount > 0 && (
              <span className="text-red-400 flex items-center gap-1">
                <XCircle size={11} /> {errorCount} failed
              </span>
            )}
            {!uploading && (
              <button onClick={() => setResults([])} className="ml-auto text-gray-600 hover:text-gray-400">
                Clear
              </button>
            )}
          </div>
        )}

        {/* File list */}
        {results.length > 0 && (
          <div className="mt-3 space-y-1.5 max-h-[50vh] overflow-y-auto pr-1">
            {results.map((r, i) => (
              <div
                key={i}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg border text-sm',
                  r.status === 'success' && 'bg-green-500/5 border-green-500/20',
                  r.status === 'error' && 'bg-red-500/5 border-red-500/20',
                  (r.status === 'pending' || r.status === 'uploading') && 'bg-gray-800/50 border-gray-800'
                )}
              >
                <FileText size={13} className="flex-shrink-0 text-gray-600" />
                <div className="flex-1 min-w-0">
                  <span className="text-gray-400 truncate block text-xs">{r.filename}</span>
                  {r.status === 'success' && (
                    <span className="text-xs text-green-400">{r.name}</span>
                  )}
                  {r.status === 'error' && (
                    <span className="text-xs text-red-400">{r.error}</span>
                  )}
                  {r.status === 'uploading' && (
                    <span className="text-xs text-gray-600">Parsing…</span>
                  )}
                </div>
                <div className="flex-shrink-0">
                  {r.status === 'success' && <CheckCircle size={14} className="text-green-400" />}
                  {r.status === 'error' && <XCircle size={14} className="text-red-400" />}
                  {r.status === 'uploading' && <Loader2 size={14} className="text-indigo-400 animate-spin" />}
                  {r.status === 'pending' && <div className="w-3.5 h-3.5 rounded-full border border-gray-700" />}
                </div>
              </div>
            ))}
          </div>
        )}

        {results.length === 0 && (
          <div className="mt-10 text-center text-gray-700">
            <Users size={28} className="mx-auto mb-2 opacity-30" />
            <p className="text-xs">Uploaded candidates appear in Pipeline → Screening</p>
          </div>
        )}
      </div>
    </div>
  )
}
