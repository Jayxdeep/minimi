/**
 * Presentation layer. Owns every DOM node the chat needs and no transport
 * logic: given an event, update a bubble.
 */

import { renderMarkdown } from './markdown.js';
import { safeUrl } from './url.js';

/**
 * @param {string} tag
 * @param {string} className
 * @param {string} [text]
 */
function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function shortStamp(iso) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(iso || ''));
  return match ? `${match[1]} ${match[2]}` : String(iso || '—');
}

function chip(text, isEmpty = false) {
  const node = element('span', `plan-chip ${isEmpty ? 'empty-chip' : ''}`.trim(), text);
  return node;
}

function section(label, chips) {
  const wrap = element('div', 'plan-section');
  const head = element('div', 'plan-sec-title', label);
  const line = element('div', 'chip-group');
  line.append(...(chips.length > 0 ? chips : [chip('none', true)]));
  wrap.append(head, line);
  return wrap;
}

/** Render the planner output inside a collapsed "thought process" accordion. */
export function renderPlan(bubble, plan) {
  const details = document.createElement('details');
  details.className = 'plan-card';

  const summary = document.createElement('summary');

  const left = element('span', 'plan-header-left');
  const caret = element('span', 'plan-caret', '▶');
  const title = element('span', 'plan-title', 'thought process');
  left.append(caret, title);

  const intentStr = String(plan.intent || 'unknown').toLowerCase();
  const intentBadge = element('span', `intent-badge intent-${intentStr}`, intentStr);

  const searchCount = (plan.search_plan || []).length;
  const meta = element(
    'span',
    'plan-meta',
    searchCount === 0
      ? 'no search'
      : `${searchCount} ${searchCount === 1 ? 'search' : 'searches'}`,
  );

  summary.append(left, intentBadge, meta);

  const body = element('div', 'plan-content');

  // Time expressions
  const refs = (plan.temporal_refs || []).map((ref) =>
    chip(`${ref.expression} → ${shortStamp(ref.resolved_range[0])}`),
  );
  body.append(section('time refs', refs));

  // Memory window
  const memoryWindow = plan.memory && plan.memory.window;
  body.append(
    section(
      'memory window',
      memoryWindow
        ? [chip(`${shortStamp(memoryWindow[0])} → ${shortStamp(memoryWindow[1])}`)]
        : [],
    ),
  );

  // Recall keywords
  body.append(
    section(
      'recall keywords',
      ((plan.memory && plan.memory.keywords) || []).map((k) => chip(k)),
    ),
  );

  // Snapshot re-verifications
  body.append(
    section(
      're-checking',
      (plan.verify_snapshot_ids || []).map((id) =>
        chip(`snapshot #${String(id).slice(0, 8)}`),
      ),
    ),
  );

  // Search queries
  const searchWrap = element('div', 'plan-section');
  const searchHead = element('div', 'plan-sec-title', 'searched');
  const list = element('ol', 'search-queries-list');
  const queries = plan.search_plan || [];

  if (queries.length === 0) {
    list.append(element('li', 'search-query-item none', 'none needed'));
  } else {
    for (const query of queries) {
      const item = element('li', 'search-query-item');
      const textSpan = element('span', 'query-text', query.query);
      item.append(textSpan);

      const metaSpan = element(
        'cite',
        'query-meta',
        query.mode + (query.since ? ` · since ${query.since}` : ''),
      );
      item.append(metaSpan);
      list.append(item);
    }
  }

  searchWrap.append(searchHead, list);
  body.append(searchWrap);

  // Raw JSON inspect
  const rawWrap = element('details', 'plan-raw-details');
  const rawSummary = element('summary', '', 'raw plan json');
  const raw = element('pre', '', JSON.stringify(plan, null, 2));
  rawWrap.append(rawSummary, raw);

  details.append(summary, body, rawWrap);
  bubble.append(details);
  return details;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Local HH:MM, 24h, for the header clock. */
export function clockTime(date = new Date()) {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Citation indexes used in the answer, ascending. */
function citedIndexes(text) {
  const indexes = new Set();
  for (const match of text.matchAll(/\[(\d+)\]/g)) {
    const index = Number(match[1]);
    if (Number.isInteger(index)) indexes.add(index);
  }
  return [...indexes].sort((a, b) => a - b);
}

/** Footer listing only the sources the answer actually cited. */
function renderSources(indexes, sources) {
  const entries = indexes
    .map((index) => ({ index, source: sources.get(index) }))
    .filter((entry) => entry.source);

  if (entries.length === 0) return null;

  const wrap = element('div', 'answer-sources');
  wrap.append(element('div', 'sources-title', 'Sources'));

  const list = document.createElement('ul');
  for (const { index, source } of entries) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const text = element('span', 'source-text');
    text.append(element('span', 'source-title', source.title));
    const host = hostOf(source.url);
    if (host) text.append(element('span', 'source-host', host));
    link.append(element('span', 'cite-num', `[${index}]`), text);
    item.append(link);
    list.append(item);
  }

  wrap.append(list);
  return wrap;
}

/**
 * One assistant or user bubble, with its own transient status/cursor state.
 */
export class MessageView {
  /**
   * @param {HTMLElement} row
   * @param {HTMLElement} bubble
   * @param {HTMLElement} body
   */
  constructor(row, bubble, body) {
    this.row = row;
    this.bubble = bubble;
    this.body = body;
    this.statusEl = null;
    this.cursor = null;
    this.received = false;
    this.text = '';
    this.sources = new Map();
  }

  setStatus(text) {
    if (!this.statusEl) {
      this.statusEl = element('div', 'turn-status');
      const spinner = element('span', 'status-spinner');
      const textNode = element('span', 'status-text', text);
      this.statusEl.append(spinner, textNode);
      this.bubble.append(this.statusEl);
    } else {
      const textNode = this.statusEl.querySelector('.status-text');
      if (textNode) {
        textNode.textContent = text;
      } else {
        this.statusEl.textContent = text;
      }
    }
    this.statusEl.classList.remove('quiet');
  }

  /** The plan reads as a margin note above the answer, not after it. */
  addPlan(plan) {
    const details = renderPlan(this.bubble, plan);
    this.bubble.insertBefore(details, this.body);
  }

  /**
   * Store the numbered search results so citations can resolve. They are never
   * rendered as a raw list: the user only sees the synthesized answer.
   */
  setSources(groups) {
    this.sources = new Map();
    let index = 0;

    for (const group of groups || []) {
      for (const result of group.results || []) {
        index += 1;
        const href = safeUrl(result.url);
        if (href) {
          this.sources.set(index, {
            url: href,
            title: result.title || href,
          });
        }
      }
    }
  }

  appendToken(text) {
    if (!this.received) {
      this.received = true;
      if (this.statusEl) {
        this.statusEl.remove();
        this.statusEl = null;
      }
    }

    if (!this.cursor) {
      this.cursor = element('span', 'typing-cursor');
      this.body.append(this.cursor);
    }

    this.text += text;
    this.body.insertBefore(document.createTextNode(text), this.cursor);
  }

  /**
   * Stream plain text for speed, then render markdown once at the end. The
   * answer is untrusted, so the renderer builds nodes; no innerHTML anywhere.
   */
  complete() {
    this.finish();
    if (this.received && this.text.trim().length > 0) {
      this.body.replaceChildren(renderMarkdown(this.text, this.sources));

      const footer = renderSources(citedIndexes(this.text), this.sources);
      if (footer) this.bubble.append(footer);
    }
  }

  finish() {
    this.cursor?.remove();
    this.cursor = null;

    if (this.received) {
      this.statusEl?.remove();
      this.statusEl = null;
    } else {
      // Planner-only turns keep their final status line as a quiet note.
      this.statusEl?.classList.add('quiet');
    }
  }

  fail(message) {
    this.statusEl?.remove();
    this.statusEl = null;
    this.cursor?.remove();
    this.cursor = null;

    this.bubble.classList.add('error');

    if (!this.received) {
      this.body.textContent = `Error: ${message}`;
    } else {
      this.body.append(document.createTextNode(`\n\n[stopped: ${message}]`));
    }
  }
}

export class ChatView {
  /**
   * @param {{
   *   messagesEl: HTMLElement,
   *   emptyEl: HTMLElement,
   *   modeEl: HTMLElement,
   *   sessionEl: HTMLElement
   * }} elements
   */
  constructor(elements) {
    this.elements = elements;
  }

  addMessage(role, text = '') {
    if (this.elements.emptyEl) {
      this.elements.emptyEl.hidden = true;
    }

    const row = element('div', `msg-row ${role}`);
    const bubble = element('div', 'bubble');
    const who = element('div', 'who', role === 'user' ? 'you' : 'minimi');
    const body = element('div', 'body', text);
    bubble.append(who, body);

    row.append(bubble);
    this.elements.messagesEl.append(row);
    this.scrollToBottom();

    return new MessageView(row, bubble, body);
  }

  setMode(mode) {
    if (this.elements.modeEl) {
      this.elements.modeEl.textContent = mode;
      this.elements.modeEl.parentElement?.setAttribute('title', `Streaming mode: ${mode}`);
    }
  }

  showSession(id) {
    if (this.elements.sessionEl) {
      this.elements.sessionEl.textContent = id.slice(0, 6);
      this.elements.sessionEl.setAttribute('title', `Session ${id}`);
    }
  }

  clear() {
    this.elements.messagesEl.replaceChildren();
    if (this.elements.emptyEl) {
      this.elements.emptyEl.hidden = false;
    }
  }

  scrollToBottom() {
    const chatViewport = document.getElementById('chat') || document.documentElement;
    requestAnimationFrame(() => {
      chatViewport.scrollTo({
        top: chatViewport.scrollHeight,
        behavior: 'smooth',
      });
    });
  }
}
