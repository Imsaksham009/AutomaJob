/**
 * Outreach copy: recruiter messages, employee referral requests, follow-ups.
 * Tone: concise, human, specific. Never desperate or spammy. Never AI-sounding.
 */
import { generateText } from './gemini';
import { profileForPrompt } from '../config/profile';

const COMMON = `Write as the candidate, first person. Keep it under 80 words.
Be warm, specific and human — no buzzwords, no "I hope this message finds you well",
no emojis, no markdown. Reference React/TypeScript experience naturally when relevant.
Do not fabricate anything beyond the provided profile.`;

export async function recruiterMessage(input: {
  recruiterName: string;
  companyName: string;
  role: string;
  jdText?: string;
}): Promise<string> {
  const prompt = [
    profileForPrompt(),
    '',
    `Recruiter: ${input.recruiterName}`,
    `Company: ${input.companyName}`,
    `Role: ${input.role}`,
    input.jdText ? `Job description: ${input.jdText.slice(0, 1200)}` : '',
    '',
    `Write a short LinkedIn message to the recruiter: mention I applied for the ${input.role} role,`,
    'express genuine interest, highlight relevant React/TypeScript experience, and ask to connect',
    'briefly to discuss fit. Professional, not generic.',
  ]
    .filter(Boolean)
    .join('\n');
  return generateText(prompt, { system: COMMON, temperature: 0.8 });
}

export async function referralMessage(input: {
  employeeName: string;
  employeeRole: string;
  companyName: string;
  role: string;
}): Promise<string> {
  const prompt = [
    profileForPrompt(),
    '',
    `Employee: ${input.employeeName} (${input.employeeRole})`,
    `Company: ${input.companyName}`,
    `Role I'm interested in: ${input.role}`,
    '',
    `Write a short, polite LinkedIn referral request: mention I applied/am applying for the`,
    `${input.role} role at ${input.companyName}, give one relevant line about my React/TypeScript`,
    'background, and politely ask if they would be open to referring me. Concise, not desperate.',
  ].join('\n');
  return generateText(prompt, { system: COMMON, temperature: 0.8 });
}

export async function followupMessage(input: {
  targetName: string;
  companyName: string;
  role: string;
  sequenceNo: number; // 1 or 2
  originalIntent: 'recruiter' | 'referral';
}): Promise<string> {
  const prompt = [
    profileForPrompt(),
    '',
    `Person: ${input.targetName}`,
    `Company: ${input.companyName}`,
    `Role: ${input.role}`,
    `This is follow-up #${input.sequenceNo} after no reply to an earlier ${input.originalIntent} message.`,
    '',
    'Write a very brief, friendly nudge. Acknowledge they are busy, restate interest in one line,',
    'and keep the door open. Do not guilt-trip. No more than 50 words.',
  ].join('\n');
  return generateText(prompt, { system: COMMON, temperature: 0.8 });
}
