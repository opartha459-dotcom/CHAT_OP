/**
 * Story Rich Text & Hyperlink Utilities
 * Provides URL autolinking, clean HTML formatting, and link sanitization for stories.
 */

const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

const ALLOWED_TAGS = new Set(['a', 'b', 'strong', 'i', 'em', 'u', 's', 'br', 'p', 'div', 'span']);

/**
 * Sanitizes HTML to allow only safe formatting tags and http(s) links,
 * stripping <script>, <style>, <iframe>, <svg>, inline on* handlers, and javascript: URLs.
 */
export function sanitizeStoryHtml(input) {
  if (!input || typeof input !== 'string') return '';

  // Remove dangerous elements along with their inner content
  let cleaned = input
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*\/?>/gi, '');

  return cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    const isClosing = full.startsWith('</');
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (isClosing) return tag === 'br' ? '' : `</${tag}>`;
    if (tag === 'br') return '<br/>';

    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3]) : '').trim();
      const safeHref = /^(https?:\/\/|mailto:|tel:|\/)/i.test(rawHref) ? rawHref : '';
      if (!safeHref) return '<span>';
      const escapedHref = safeHref.replace(/"/g, '&quot;');
      return `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer" class="story-link underline text-sky-400 hover:text-sky-300 font-semibold cursor-pointer">`;
    }

    // Preserve only safe inline color/font-weight/style without url()/expression()
    const styleMatch = rawAttrs.match(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    let safeStyleAttr = '';
    if (styleMatch) {
      const rawStyle = styleMatch[1] || styleMatch[2] || '';
      if (!/url\s*\(|expression\s*\(|javascript:/i.test(rawStyle)) {
        safeStyleAttr = ` style="${rawStyle.replace(/"/g, '&quot;')}"`;
      }
    }
    return `<${tag}${safeStyleAttr}>`;
  });
}

/**
 * Autolinks bare URLs in text or HTML after strict XSS sanitization.
 */
export function autolinkStoryHtml(input) {
  if (!input || typeof input !== 'string') return '';

  // If input already contains HTML tags, sanitize first then autolink outside <a> tags
  if (/<[a-z][\s\S]*>/i.test(input)) {
    const sanitized = sanitizeStoryHtml(input);
    const tokens = sanitized.split(/(<[^>]+>)/g);
    let insideAnchor = false;

    return tokens
      .map((token) => {
        if (!token) return '';

        if (/^<a[\s>]/i.test(token)) {
          insideAnchor = true;
          return token;
        }

        if (/^<\/a>/i.test(token)) {
          insideAnchor = false;
          return token;
        }

        if (token.startsWith('<') && token.endsWith('>')) {
          return token;
        }

        if (!insideAnchor) {
          return token.replace(URL_REGEX, (urlMatch) => {
            const href = urlMatch.startsWith('http') ? urlMatch : `https://${urlMatch}`;
            return `<a href="${href.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" class="story-link underline text-sky-400 hover:text-sky-300 font-semibold cursor-pointer">${urlMatch}</a>`;
          });
        }

        return token;
      })
      .join('');
  }

  // Pure plain text: escape HTML entities, autolink URLs, and replace newlines with <br/>
  const escaped = input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const linked = escaped.replace(URL_REGEX, (urlMatch) => {
    const href = urlMatch.startsWith('http') ? urlMatch : `https://${urlMatch}`;
    return `<a href="${href.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" class="story-link underline text-sky-400 hover:text-sky-300 font-semibold cursor-pointer">${urlMatch}</a>`;
  });

  return linked.replace(/\n/g, '<br/>');
}

/**
 * Strips HTML tags for length checks or plain text preview
 */
export function getPlainTextFromHtml(html) {
  if (!html || typeof html !== 'string') return '';
  let str = html
    .replace(/<br\s*[\/]?>/gi, ' ')
    .replace(/&lt;br\s*[\/]?&gt;/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  // Second pass to ensure no decoded tags (e.g. decoded &lt;br&gt;) remain
  str = str.replace(/<br\s*[\/]?>/gi, ' ').replace(/<[^>]+>/g, '');

  return str.replace(/\s+/g, ' ').trim();
}

/**
 * Checks if HTML has any meaningful text content or media
 */
export function isHtmlEmpty(html) {
  if (!html || typeof html !== 'string') return true;
  const stripped = getPlainTextFromHtml(html);
  return stripped.length === 0;
}
