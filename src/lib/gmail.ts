import { google } from 'googleapis'

export function getGmailClient() {
  const auth = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET
  )
  auth.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN })
  return google.gmail({ version: 'v1', auth })
}

export async function fetchUnreadEmails(since?: Date) {
  const gmail = getGmailClient()
  const afterTimestamp = since
    ? Math.floor(since.getTime() / 1000)
    : Math.floor(Date.now() / 1000) - 86400 // last 24h

  const listRes = await gmail.users.messages.list({
    userId: 'me',
    q: `after:${afterTimestamp} is:unread`,
    maxResults: 50,
  })

  const messages = listRes.data.messages ?? []
  const emails = []

  for (const msg of messages) {
    const detail = await gmail.users.messages.get({
      userId: 'me',
      id: msg.id!,
      format: 'full',
    })

    const headers = detail.data.payload?.headers ?? []
    const subject = headers.find((h) => h.name === 'Subject')?.value ?? ''
    const from = headers.find((h) => h.name === 'From')?.value ?? ''
    const date = headers.find((h) => h.name === 'Date')?.value ?? ''

    const body = extractBody(detail.data.payload)

    emails.push({ id: msg.id!, subject, from, date, body })

    // Mark as read
    await gmail.users.messages.modify({
      userId: 'me',
      id: msg.id!,
      requestBody: { removeLabelIds: ['UNREAD'] },
    })
  }

  return emails
}

function extractBody(payload: any): string {
  if (!payload) return ''
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64').toString('utf-8')
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return Buffer.from(part.body.data, 'base64').toString('utf-8')
      }
    }
    for (const part of payload.parts) {
      const text = extractBody(part)
      if (text) return text
    }
  }
  return ''
}
