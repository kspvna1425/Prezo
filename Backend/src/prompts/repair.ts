export function repairPrompt(error: string): string {
  return [
    'Your previous response was not valid for the required JSON format.',
    `Problem: ${error.slice(0, 1200)}`,
    'Repair your JSON: return the complete corrected JSON only — no explanations, no markdown fences.',
  ].join('\n');
}
