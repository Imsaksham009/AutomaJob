/** Job qualification — scores a JD against the user profile. */
import { Type } from '@google/genai';
import { generateJson } from './gemini';
import { profileForPrompt } from '../config/profile';

export interface JobScore {
  matchScore: number; // 0-100
  matchingSkills: string[];
  missingSkills: string[];
  recommendation: string;
}

const SCHEMA = {
  type: Type.OBJECT,
  properties: {
    matchScore: { type: Type.INTEGER },
    matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendation: { type: Type.STRING },
  },
  required: ['matchScore', 'matchingSkills', 'missingSkills', 'recommendation'],
} as const;

const SYSTEM = `You are a precise technical recruiter scoring how well a candidate fits a job.
The candidate is a Frontend Engineer. Reward strong overlap on React, TypeScript, JavaScript,
Redux and frontend fundamentals. Penalise jobs that are clearly backend-only, very senior
(8+ years), non-engineering, or outside the candidate's target roles/locations.
Score 0-100 where 100 is a perfect fit. Be realistic and consistent. Base everything ONLY on
the provided profile and job description. Keep the recommendation to one or two sentences.`;

export async function scoreJob(input: {
  title: string;
  companyName?: string;
  location?: string;
  jdText?: string;
}): Promise<JobScore> {
  const prompt = [
    'CANDIDATE PROFILE:',
    profileForPrompt(),
    '',
    'JOB:',
    `Title: ${input.title}`,
    input.companyName ? `Company: ${input.companyName}` : '',
    input.location ? `Location: ${input.location}` : '',
    'Description:',
    input.jdText || '(no description provided — score conservatively from the title)',
    '',
    'Return the match score, matching skills, missing skills, and a short recommendation.',
  ]
    .filter(Boolean)
    .join('\n');

  return generateJson<JobScore>(prompt, SCHEMA, { system: SYSTEM });
}
