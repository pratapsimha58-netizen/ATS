import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

const FROM = `SocialBeat ATS <${process.env.SMTP_USER}>`

// ── ICS helpers ───────────────────────────────────────────────────────────────

function toIcsDate(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function escapeIcs(str: string) {
  return str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

function buildIcs(opts: {
  uid: string
  title: string
  startIso: string
  durationMin: number
  location?: string
  description?: string
  organizerEmail: string
  attendeeEmails: string[]
}): string {
  const start = toIcsDate(opts.startIso)
  const endMs = new Date(opts.startIso).getTime() + opts.durationMin * 60_000
  const end = toIcsDate(new Date(endMs).toISOString())
  const now = toIcsDate(new Date().toISOString())

  const attendeeLines = opts.attendeeEmails
    .map((e) => `ATTENDEE;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${e}`)
    .join('\r\n')

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SocialBeat ATS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${opts.uid}@socialbeat.in`,
    `DTSTAMP:${now}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcs(opts.title)}`,
    opts.location ? `LOCATION:${escapeIcs(opts.location)}` : '',
    opts.description ? `DESCRIPTION:${escapeIcs(opts.description)}` : '',
    `ORGANIZER;CN=SocialBeat ATS:mailto:${opts.organizerEmail}`,
    attendeeLines,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

// ── Interview invite ──────────────────────────────────────────────────────────

export interface InterviewInvitePayload {
  interview: {
    id: string
    title?: string
    type: string
    scheduled_at: string
    duration_min: number
    meet_link?: string
    location?: string
    notes?: string
  }
  candidate: { name: string; email?: string }
  job: { title: string }
  attendeeEmails: string[]
}

export async function sendInterviewInvite(payload: InterviewInvitePayload) {
  const { interview, candidate, job, attendeeEmails } = payload

  const organizerEmail = process.env.SMTP_USER!
  const eventTitle = interview.title ?? `${candidate.name}'s Interview — ${job.title}`
  const locationStr = interview.meet_link ?? interview.location ?? ''

  const descParts: string[] = []
  if (interview.meet_link) descParts.push(`Join Meet: ${interview.meet_link}`)
  if (interview.location) descParts.push(`Location: ${interview.location}`)
  if (interview.notes) descParts.push(`Notes: ${interview.notes}`)
  const description = descParts.join('\n')

  const icsContent = buildIcs({
    uid: interview.id,
    title: eventTitle,
    startIso: interview.scheduled_at,
    durationMin: interview.duration_min,
    location: locationStr || undefined,
    description: description || undefined,
    organizerEmail,
    attendeeEmails,
  })

  const start = new Date(interview.scheduled_at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'full',
    timeStyle: 'short',
  })

  const htmlBody = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <div style="background:#4f46e5;padding:24px 32px;border-radius:8px 8px 0 0">
    <h2 style="margin:0;color:#fff;font-size:18px">Interview Scheduled</h2>
  </div>
  <div style="padding:24px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">
    <p style="margin:0 0 16px">Hi,</p>
    <p style="margin:0 0 16px">An interview has been scheduled. Please find the details below.</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
      <tr><td style="padding:8px 0;color:#6b7280;width:120px">Candidate</td><td style="padding:8px 0;font-weight:600">${candidate.name}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280">Role</td><td style="padding:8px 0">${job.title}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280">Date &amp; Time</td><td style="padding:8px 0">${start} IST</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280">Duration</td><td style="padding:8px 0">${interview.duration_min} minutes</td></tr>
      ${interview.meet_link ? `<tr><td style="padding:8px 0;color:#6b7280">Meet Link</td><td style="padding:8px 0"><a href="${interview.meet_link}" style="color:#4f46e5">${interview.meet_link}</a></td></tr>` : ''}
      ${interview.location && !interview.meet_link ? `<tr><td style="padding:8px 0;color:#6b7280">Location</td><td style="padding:8px 0">${interview.location}</td></tr>` : ''}
    </table>
    ${interview.notes ? `<p style="background:#f9fafb;padding:12px;border-radius:6px;font-size:14px;color:#374151">${interview.notes}</p>` : ''}
    <p style="margin:16px 0 0;font-size:13px;color:#9ca3af">The calendar invite (.ics) is attached — open it to add this event to your calendar.</p>
  </div>
</div>`

  const to = attendeeEmails.filter(Boolean)
  if (to.length === 0) return

  // Send one email per recipient so Gmail/Outlook shows Accept/Decline for each person
  await Promise.all(
    to.map((recipient) =>
      transporter.sendMail({
        from: FROM,
        to: recipient,
        subject: eventTitle,
        html: htmlBody,
        attachments: [
          {
            filename: 'invite.ics',
            content: Buffer.from(icsContent, 'utf-8'),
            contentType: 'text/calendar; method=REQUEST; charset=utf-8',
          },
        ],
      })
    )
  )
}

// ── Assignment email ──────────────────────────────────────────────────────────

export async function sendAssignmentEmail(opts: {
  candidateName: string
  jobTitle: string
  linkName: string
  linkUrl: string
  recipients: string[]
  sendNumber: number
}) {
  const subject = `Assignment: ${opts.linkName} — ${opts.jobTitle}`
  const resendNote = opts.sendNumber > 1 ? '<p style="color:#b45309;font-size:13px;background:#fef9c3;padding:10px 14px;border-radius:6px;margin-bottom:16px">📋 This is a re-send of the assignment link.</p>' : ''

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <div style="background:#7c3aed;padding:24px 32px;border-radius:8px 8px 0 0">
    <h2 style="margin:0;color:#fff;font-size:18px">Assignment Shared</h2>
  </div>
  <div style="padding:24px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">
    ${resendNote}
    <p style="margin:0 0 16px">Hi,</p>
    <p style="margin:0 0 16px">An assignment has been shared as part of the hiring process for <strong>${opts.jobTitle}</strong>.</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
      <tr><td style="padding:8px 0;color:#6b7280;width:120px">Candidate</td><td style="padding:8px 0;font-weight:600">${opts.candidateName}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280">Assignment</td><td style="padding:8px 0">${opts.linkName}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280">Link</td><td style="padding:8px 0"><a href="${opts.linkUrl}" style="color:#7c3aed;font-weight:600">Open Assignment →</a></td></tr>
    </table>
    <p style="font-size:13px;color:#9ca3af;margin:0">Please complete and submit the assignment at your earliest convenience. Reach out if you have any questions.</p>
  </div>
</div>`

  if (opts.recipients.length === 0) return
  await Promise.all(
    opts.recipients.map((to) => transporter.sendMail({ from: FROM, to, subject, html }))
  )
}

// ── Offer email ───────────────────────────────────────────────────────────────

export async function sendOfferEmail(opts: {
  candidateName: string
  candidateEmail: string
  jobTitle: string
  offerContent: string
  offerId: string
}) {
  await transporter.sendMail({
    from: FROM,
    to: opts.candidateEmail,
    subject: `Your Offer Letter — ${opts.jobTitle}`,
    html: `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <div style="background:#4f46e5;padding:24px 32px;border-radius:8px 8px 0 0">
    <h2 style="margin:0;color:#fff;font-size:18px">Offer Letter</h2>
  </div>
  <div style="padding:24px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">
    <p>Dear ${opts.candidateName},</p>
    <p>We are pleased to extend you an offer for the position of <strong>${opts.jobTitle}</strong>.</p>
    <div style="background:#f9fafb;padding:16px;border-radius:6px;margin:16px 0;white-space:pre-wrap;font-size:14px">${opts.offerContent}</div>
    <p style="font-size:13px;color:#6b7280">Please review the offer and respond at your earliest convenience.</p>
  </div>
</div>`,
  })
}
