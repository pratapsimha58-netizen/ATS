import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

interface ParsedRequisition {
  title?: string
  department?: string
  location?: string
  headcount?: number
  description?: string
  requirements?: string
  is_job_requisition: boolean
}

export async function parseRequisitionEmail(subject: string, body: string): Promise<ParsedRequisition> {
  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are an HR assistant. Analyze this email and determine if it is a job requisition request from a Head of Department. If it is, extract the structured information.

Email Subject: ${subject}
Email Body:
${body}

Respond ONLY with a JSON object in this exact format (no markdown, no explanation):
{
  "is_job_requisition": true/false,
  "title": "job title or null",
  "department": "department name or null",
  "location": "location or null",
  "headcount": number or null,
  "description": "role description or null",
  "requirements": "skills and requirements or null"
}`,
      },
    ],
  })

  const text = message.content[0].type === 'text' ? message.content[0].text : '{}'
  try {
    return JSON.parse(text.trim())
  } catch {
    return { is_job_requisition: false }
  }
}
