/**
 * Answers application-form questions strictly from the user profile.
 * NEVER invents information. If a value is unknown/TODO, returns needsHuman=true.
 */
import { Type } from '@google/genai';
import { generateJson } from './gemini';
import { profileForPrompt } from '../config/profile';

export interface AnsweredQuestion {
  question: string;
  answer: string;
  needsHuman: boolean;
}

const SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          needsHuman: { type: Type.BOOLEAN },
        },
        required: ['question', 'answer', 'needsHuman'],
      },
    },
  },
  required: ['answers'],
} as const;

const SYSTEM = `You fill job-application form fields for a candidate using ONLY the provided profile.
Absolute rules:
- NEVER invent or guess facts (CTC, notice period, dates, numbers, authorization).
- If the profile lacks a concrete value (e.g. it says "TODO" or is empty), set needsHuman=true
  and put a short placeholder in answer.
- Answers must be concise and form-appropriate: numbers for years/CTC, short phrases otherwise.
- For experience questions (e.g. React/TypeScript years) use experienceBySkill.
- Default common dropdown-style answers from preferences (relocation, work authorization, location).`;

export async function answerQuestions(
  questions: string[],
  context: { jobTitle?: string; companyName?: string } = {},
): Promise<AnsweredQuestion[]> {
  if (questions.length === 0) return [];
  const prompt = [
    'CANDIDATE PROFILE:',
    profileForPrompt(),
    '',
    context.jobTitle ? `Applying for: ${context.jobTitle}` : '',
    context.companyName ? `Company: ${context.companyName}` : '',
    '',
    'Answer each of these application questions:',
    ...questions.map((q, i) => `${i + 1}. ${q}`),
  ]
    .filter(Boolean)
    .join('\n');

  const out = await generateJson<{ answers: AnsweredQuestion[] }>(prompt, SCHEMA, {
    system: SYSTEM,
  });
  return out.answers ?? [];
}
