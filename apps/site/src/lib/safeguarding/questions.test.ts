import { describe, expect, it } from 'vitest';
import { QUESTIONS, QUESTIONS_VERSION } from './questions';

describe('QUESTIONS', () => {
  it('names every answer differently', () => {
    const keys = QUESTIONS.map((question) => question.key);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('has a version the database will accept', () => {
    expect(Number.isInteger(QUESTIONS_VERSION) && QUESTIONS_VERSION > 0).toBe(true);
  });
});
