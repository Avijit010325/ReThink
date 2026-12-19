// An answer the engine cannot read ("abc", "5/0", letters for a number). It is refused before anything is saved,
// so the student keeps the same question and attempt and nothing is recorded in memory.
export class UnreadableAnswerError extends Error {
  readonly status = 422;
  constructor(message: string) {
    super(message);
  }
}
