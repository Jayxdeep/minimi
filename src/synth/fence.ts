/**
 * Splits a streamed synthesis into (a) answer markdown that is safe to show and
 * (b) the trailing structured trailer that must never reach the UI.
 *
 * The trailer uses a unique tag rather than a ```json fence, because a technical
 * answer can legitimately contain a JSON code example. Hiding from the first
 * fence used to throw away the rest of the answer.
 */

export const TRAILER_OPEN = '<minimi_trailer>';
export const TRAILER_CLOSE = '</minimi_trailer>';

const OPENER = /^[ \t]*<minimi_trailer>[ \t]*\r?\n/im;

/** Is this tail a prefix of the trailer opener? */
export function looksLikePartialTrailer(tail: string): boolean {
  if (tail.length === 0) return false;

  const withoutLeading = tail.replace(/^[ \t]+/, '');
  const core = withoutLeading.trimEnd();
  if (core.length === 0 || core.length > TRAILER_OPEN.length) return false;

  return TRAILER_OPEN.startsWith(core.toLowerCase());
}

export interface SplitResult {
  answer: string;
  /** Text still in answer mode at finish time (must be emitted). */
  remainder: string;
  /** Raw text after the opener line, including the closing tag. */
  trailerText: string | null;
}

export class AnswerSplitter {
  private buffer = '';
  private answer = '';
  private state: 'answer' | 'trailer' = 'answer';

  /** Returns answer text that is safe to stream now. */
  push(chunk: string): string {
    if (this.state === 'trailer') {
      this.buffer += chunk;
      return '';
    }

    this.buffer += chunk;

    const opener = OPENER.exec(this.buffer);
    if (opener) {
      const out = this.buffer.slice(0, opener.index);
      this.buffer = this.buffer.slice(opener.index + opener[0].length);
      this.state = 'trailer';
      this.answer += out;
      return out;
    }

    const lineStart = this.buffer.lastIndexOf('\n') + 1;
    const tail = this.buffer.slice(lineStart);
    const cutoff = looksLikePartialTrailer(tail)
      ? lineStart
      : this.buffer.length;

    const out = this.buffer.slice(0, cutoff);
    this.buffer = this.buffer.slice(cutoff);
    this.answer += out;
    return out;
  }

  finish(): SplitResult {
    let remainder = '';
    if (this.state === 'answer') {
      remainder = this.buffer;
      this.answer += remainder;
      this.buffer = '';
    }

    return {
      answer: this.answer,
      remainder,
      trailerText: this.state === 'trailer' ? this.buffer : null,
    };
  }
}
