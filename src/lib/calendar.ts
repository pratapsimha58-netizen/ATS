import { google } from 'googleapis'
import { v4 as uuid } from 'uuid'

function getOAuth2Client() {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
  )
  client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN })
  return client
}

export interface CalendarEventInput {
  title: string
  scheduledAt: string       // ISO string
  durationMin: number
  attendeeEmails: string[]  // candidate + interviewers
  description?: string
}

export interface CalendarEventResult {
  meetLink: string
  eventId: string
  eventLink: string
}

export async function createGoogleMeetEvent(input: CalendarEventInput): Promise<CalendarEventResult> {
  const auth = getOAuth2Client()
  const calendar = google.calendar({ version: 'v3', auth })

  const start = new Date(input.scheduledAt)
  const end = new Date(start.getTime() + input.durationMin * 60 * 1000)

  const event = await calendar.events.insert({
    calendarId: 'primary',
    conferenceDataVersion: 1,
    // 'all' sends Google Calendar invites with .ics to all attendees automatically
    sendUpdates: 'all',
    requestBody: {
      summary: input.title,
      description: input.description,
      start: { dateTime: start.toISOString(), timeZone: 'Asia/Kolkata' },
      end: { dateTime: end.toISOString(), timeZone: 'Asia/Kolkata' },
      attendees: input.attendeeEmails.map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: uuid(),
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 60 },
          { method: 'popup', minutes: 15 },
        ],
      },
    },
  })

  const meetLink =
    event.data.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ?? ''

  return {
    meetLink,
    eventId: event.data.id ?? '',
    eventLink: event.data.htmlLink ?? '',
  }
}
