import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR']);

/** Keep only <b>/<i>/<u>/<br>; everything else becomes text. */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  if (!/[<&]/.test(html)) return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const inner = [...el.childNodes].map(walk).join('');
    const tag = el.tagName;
    if (tag === 'BR') return '<br>';
    if (tag === 'DIV' || tag === 'P') return inner ? `${inner}<br>` : '';
    if (ALLOWED.has(tag)) {
      const t = tag === 'STRONG' ? 'b' : tag === 'EM' ? 'i' : tag.toLowerCase();
      return `<${t}>${inner}</${t}>`;
    }
    return inner;
  };
  return walk(doc.body.firstChild!).replace(/(<br>)+$/, '').replace(/^<div>|<\/div>$/g, '');
}

export const plainText = (html: string) =>
  (html ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

interface Props {
  value: string;
  editable?: boolean;
  onCommit?: (v: string) => void;
  onEnter?: () => void;
  onDeleteEmpty?: () => void;
  onFocus?: () => void;
  className?: string;
  style?: CSSProperties;
  placeholder?: string;
  as?: 'div' | 'span' | 'h1' | 'h2' | 'p';
}

export function EditableText({ value, editable, onCommit, onEnter, onDeleteEmpty, onFocus, className, style, placeholder, as = 'div' }: Props) {
  const ref = useRef<HTMLElement>(null);
  const clean = sanitizeHtml(value ?? '');

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.innerHTML !== clean) el.innerHTML = clean;
  }, [clean]);

  const Tag = as as 'div';
  if (!editable) {
    return <Tag className={className} style={style} dangerouslySetInnerHTML={{ __html: clean }} />;
  }
  const commit = () => {
    const el = ref.current;
    if (!el) return;
    const v = sanitizeHtml(el.innerHTML);
    if (v !== clean) onCommit?.(v);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && onEnter) { e.preventDefault(); commit(); onEnter(); }
    if (e.key === 'Backspace' && onDeleteEmpty && !ref.current?.textContent) { e.preventDefault(); onDeleteEmpty(); }
    if (e.key === 'Escape') (e.target as HTMLElement).blur();
    e.stopPropagation(); // keep editor shortcuts (arrow keys, ctrl+z) native while typing
  };
  return (
    <Tag
      ref={ref as never}
      className={`${className ?? ''} sg-editable`}
      style={style}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder ?? 'Type…'}
      onBlur={commit}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
    />
  );
}
