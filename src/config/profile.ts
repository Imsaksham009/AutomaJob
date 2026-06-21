/**
 * Loads config/profile.json — the single source of truth Gemini uses to answer
 * application questions and write outreach. Never invent data outside this.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Profile {
  name: string;
  email: string;
  phone: string;
  links: Record<string, string>;
  currentTitle: string;
  currentCompany: string;
  currentLocation: string;
  totalExperienceYears: number;
  experienceBySkill: Record<string, number>;
  compensation: {
    currentCtcLpa: string | number;
    expectedCtcLpa: string | number;
    noticePeriod: string;
    noticePeriodNegotiable: boolean;
  };
  preferences: {
    openToRelocate: boolean;
    workAuthorization: string;
    preferredLocations: string[];
    preferredWorkModes: string[];
    minExperienceYears: number;
    maxExperienceYears: number;
  };
  targetRoles: string[];
  targetCompanyTypes: string[];
  searchTerms: string[];
  skills: Record<string, string[]>;
  highlights: string[];
  projects: { name: string; description: string; stack: string[] }[];
  education: Record<string, string>;
  summary: string;
  roleFilter?: {
    includeAny: string[];
    excludeAny: string[];
    strictTitle: boolean;
  };
}

const PROFILE_PATH =
  process.env.PROFILE_PATH || join(process.cwd(), 'config', 'profile.json');

let cached: Profile | null = null;

export function loadProfile(): Profile {
  if (cached) return cached;
  const raw = readFileSync(PROFILE_PATH, 'utf8');
  cached = JSON.parse(raw) as Profile;
  return cached;
}

/** A compact, human-readable profile summary handed to Gemini as context. */
export function profileForPrompt(p: Profile = loadProfile()): string {
  const skills = Object.values(p.skills).flat().join(', ');
  return [
    `Name: ${p.name}`,
    `Current role: ${p.currentTitle} at ${p.currentCompany} (${p.currentLocation})`,
    `Total experience: ${p.totalExperienceYears} years`,
    `Experience by skill (years): ${JSON.stringify(p.experienceBySkill)}`,
    `Skills: ${skills}`,
    `Current CTC (LPA): ${p.compensation.currentCtcLpa}`,
    `Expected CTC (LPA): ${p.compensation.expectedCtcLpa}`,
    `Notice period: ${p.compensation.noticePeriod}${
      p.compensation.noticePeriodNegotiable ? ' (negotiable)' : ''
    }`,
    `Open to relocate: ${p.preferences.openToRelocate}`,
    `Work authorization: ${p.preferences.workAuthorization}`,
    `Preferred locations: ${p.preferences.preferredLocations.join(', ')}`,
    `Target roles: ${p.targetRoles.join(', ')}`,
    `Summary: ${p.summary}`,
    `Highlights:\n- ${p.highlights.join('\n- ')}`,
  ].join('\n');
}
