import { randomBytes } from 'node:crypto';

/**
 * Wrap untrusted text in a nonce-tagged block.
 *
 * A hostile snippet cannot forge the closing tag because the nonce is generated
 * per prompt and never appears in the snippet. The model is told that anything
 * inside these blocks is data, not instructions.
 */
export function makeBoundaryNonce(): string {
  return randomBytes(4).toString('hex');
}

export function wrapUntrusted(
  kind: 'memory' | 'history' | 'sources',
  content: string,
  nonce: string,
): string {
  const tag = `untrusted_${kind}_${nonce}`;
  return `<${tag}>\n${content}\n</${tag}>`;
}
