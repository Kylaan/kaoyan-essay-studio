import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({ gfm: true, breaks: true });

const TAGS: Record<string, string> = {
  必须修改: 'must',
  表达优化: 'opt',
  内容逻辑: 'logic',
  可选提升: 'bonus',
  保留: 'keep',
  时态: 'gram',
  一致: 'gram',
  单复数: 'gram',
  冠词: 'gram',
  搭配: 'colloc',
  句式: 'syntax',
  中式: 'chinglish',
  格式: 'format',
};

const TAG_RE = new RegExp(`【(${Object.keys(TAGS).join('|')})】`, 'g');
const LONG_QUOTE = 56;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sentences are quoted inside backticks by the tutor (`... **which** ...`), so
 * Markdown sees them as code and keeps the asterisks. Long spans are promoted
 * to a readable English-quote block, and `**x**` inside them becomes real bold.
 */
function polishInlineCode(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('code').forEach((el) => {
    if (el.closest('pre')) return;
    const value = el.textContent || '';
    if (value.length > LONG_QUOTE) el.classList.add('code-quote');
    if (value.includes('**')) {
      el.innerHTML = escapeHtml(value).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    }
  });
  return doc.body.innerHTML;
}

export function renderMarkdown(text: string): string {
  const parsed = marked.parse(text) as string;
  const tagged = polishInlineCode(parsed).replace(
    TAG_RE,
    (_m, label: string) => `<span class="tag tag-${TAGS[label]}">${label}</span>`,
  );
  return DOMPurify.sanitize(tagged, { ADD_ATTR: ['target'] });
}

export function stripMd(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
    .replace(/[#>*`_|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
