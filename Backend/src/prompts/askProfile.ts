import { JSON_ONLY } from './common.js';

export function askProfilePrompt(question: string): string {
  return [
    'Answer the question using ONLY the personal data profile above. Do not use outside knowledge.',
    'If a fixedAnswers entry matches the question, return its answerExactly text word for word, with nothing added.',
    'If the profile does not contain the answer, reply exactly: "That information is not in your profile."',
    'Return JSON: {"answer":"string","source":"which profile key(s) the answer came from"}',
    JSON_ONLY,
    `QUESTION: ${question}`,
  ].join('\n\n');
}
