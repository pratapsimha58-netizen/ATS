// Checks the recruiters' calendars every hour. Does nothing until CRON_SECRET is set.
export default async () => {
  if (!process.env.CRON_SECRET) return
  const res = await fetch(`${process.env.URL}/api/cron/calendar`, { method: 'POST', headers: { 'x-cron-secret': process.env.CRON_SECRET } })
  console.log('calendar check', res.status, (await res.text()).slice(0, 300))
}
export const config = { schedule: '@hourly' }
