import type { GenerateOptions } from '@slidegenie/shared';
import { JSON_ONLY, NO_FAKE_NUMBERS, styleLines } from './common.js';

const SHAPE = `{
  "title": "string",
  "oneLineSummary": "string",
  "audience": "string",
  "purpose": "string",
  "tone": "string",
  "keyThemes": ["string"],
  "keyPoints": ["string"],
  "dataPoints": ["every number/stat found in the content, with its meaning"],
  "suggestedStructure": ["section names in order"],
  "gaps": ["what is missing for a strong presentation"],
  "readingLevel": "string",
  "profileItemsUsed": ["which personal profile items (by key or short description) you will use; [] if none"]
}`;

export function analysisPrompt(content: string, o: Partial<GenerateOptions>, sourceKind: string): string {
  return [
    `Analyze the following ${sourceKind} so we can build a presentation from it.`,
    styleLines(o),
    NO_FAKE_NUMBERS,
    'Return this JSON shape:',
    SHAPE,
    JSON_ONLY,
    '--- CONTENT START ---',
    content,
    '--- CONTENT END ---',
  ].join('\n\n');
}

export function mergeAnalysisPrompt(parts: unknown[], o: Partial<GenerateOptions>): string {
  return [
    'You analyzed a long document in chunks. Merge these partial analyses into ONE analysis of the whole document. Remove duplicates, keep all real data points.',
    styleLines(o),
    'Return this JSON shape:',
    SHAPE,
    JSON_ONLY,
    '--- PARTIAL ANALYSES ---',
    JSON.stringify(parts, null, 1),
  ].join('\n\n');
}
