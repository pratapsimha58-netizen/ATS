import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchUnreadEmails } from '@/lib/gmail'
import { parseRequisitionEmail } from '@/lib/parseRequisition'

export const maxDuration = 60

export async function GET(request: Request) {
  const secret = request.headers.get('x-cron-secret')
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createServiceClient()

  // Fetch unread emails from talent@socialbeat.in
  let emails: Awaited<ReturnType<typeof fetchUnreadEmails>> = []
  try {
    emails = await fetchUnreadEmails()
  } catch (err) {
    console.error('Gmail fetch error:', err)
    return NextResponse.json({ error: 'Gmail fetch failed' }, { status: 500 })
  }

  let processed = 0
  let created = 0

  for (const email of emails) {
    processed++

    // Skip if already processed
    const { data: existing } = await supabase
      .from('requisitions')
      .select('id')
      .eq('raw_email_id', email.id)
      .single()

    if (existing) continue

    const parsed = await parseRequisitionEmail(email.subject, email.body)

    if (!parsed.is_job_requisition) {
      // Still store as non-requisition to avoid re-processing
      await supabase.from('requisitions').insert({
        raw_email_id: email.id,
        from_email: email.from,
        subject: email.subject,
        raw_body: email.body,
        status: 'rejected',
        rejection_reason: 'Not a job requisition',
      })
      continue
    }

    await supabase.from('requisitions').insert({
      raw_email_id: email.id,
      from_email: email.from,
      subject: email.subject,
      raw_body: email.body,
      parsed_title: parsed.title,
      parsed_department: parsed.department,
      parsed_location: parsed.location,
      parsed_headcount: parsed.headcount,
      parsed_description: parsed.description,
      parsed_requirements: parsed.requirements,
      status: 'draft',
    })

    created++
  }

  return NextResponse.json({ processed, created })
}
