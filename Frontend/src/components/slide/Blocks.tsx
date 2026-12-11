import type { Block } from '@shared';
import type { Theme } from '../../themes/themes';
import { EditableText, plainText } from './EditableText';
import { Chart } from './Chart';

export interface BlockProps {
  block: Block;
  theme: Theme;
  editable?: boolean;
  onChange?: (b: Block) => void;
  onFocus?: () => void;
  fontSize: number;
  width: number;
  height: number;
  align?: 'left' | 'center' | 'right';
}

const card = (t: Theme): React.CSSProperties => ({
  background: t.surface, border: `1px solid ${t.border}`, borderRadius: t.radius, boxShadow: t.cardShadow,
});

function ListEditor({ items, ordered, ...p }: Omit<BlockProps, 'block'> & { items: string[]; ordered?: boolean; onItems: (i: string[]) => void }) {
  const { theme, editable, fontSize, onItems, onFocus, align } = p;
  const set = (i: number, v: string) => onItems(items.map((x, k) => (k === i ? v : x)));
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: fontSize * 0.55, textAlign: align }}>
      {items.map((it, i) => (
        <li key={i} style={{ display: 'flex', gap: fontSize * 0.6, alignItems: 'flex-start', justifyContent: align === 'center' ? 'center' : undefined, fontSize, lineHeight: 1.35 }}>
          {align === 'center' ? null : ordered ? (
            <span style={{ minWidth: fontSize * 1.4, height: fontSize * 1.4, borderRadius: 999, background: theme.accent, color: theme.dark ? '#111' : '#fff', fontSize: fontSize * 0.7, fontWeight: 700, display: 'grid', placeItems: 'center', marginTop: fontSize * 0.02 }}>{i + 1}</span>
          ) : (
            <span style={{ minWidth: fontSize * 0.42, height: fontSize * 0.42, borderRadius: 3, background: theme.accent, marginTop: fontSize * 0.45, transform: 'rotate(45deg)' }} />
          )}
          <EditableText value={it} editable={editable} onFocus={onFocus} onCommit={(v) => set(i, v)}
            onEnter={() => onItems([...items.slice(0, i + 1), '', ...items.slice(i + 1)])}
            onDeleteEmpty={() => items.length > 1 && onItems(items.filter((_, k) => k !== i))}
            style={{ flex: align === 'center' ? undefined : 1 }} />
        </li>
      ))}
    </ul>
  );
}

export function BlockView(props: BlockProps) {
  const { block: b, theme: t, editable, onChange, onFocus, fontSize: fs, width, height, align } = props;
  const up = (nb: Block) => onChange?.(nb);

  switch (b.type) {
    case 'paragraph': {
      const size = b.level === 'h2' ? fs * 1.45 : b.level === 'h3' ? fs * 1.15 : fs;
      return <EditableText value={b.text} editable={editable} onFocus={onFocus} onCommit={(text) => up({ ...b, text })}
        style={{ fontSize: size, lineHeight: 1.45, fontWeight: b.level && b.level !== 'body' ? 700 : 400, fontFamily: b.level && b.level !== 'body' ? t.headingFont : undefined, color: b.level && b.level !== 'body' ? t.text : t.muted, textAlign: align }} />;
    }
    case 'bulletList':
    case 'numberedList':
      return <ListEditor {...props} items={b.items} ordered={b.type === 'numberedList'} onItems={(items) => up({ ...b, items })} />;
    case 'quote':
      return (
        <div style={{ position: 'relative', padding: `${fs}px ${fs * 1.5}px`, textAlign: align ?? 'center' }}>
          <div style={{ position: 'absolute', left: 0, top: -fs * 1.2, fontSize: fs * 6, color: t.accent, opacity: 0.35, fontFamily: 'Georgia, serif', lineHeight: 1 }}>“</div>
          <EditableText value={b.text} editable={editable} onFocus={onFocus} onCommit={(text) => up({ ...b, text })}
            style={{ fontSize: fs * 1.45, lineHeight: 1.35, fontFamily: t.headingFont, fontStyle: 'italic' }} />
          {(b.author || editable) && (
            <EditableText value={b.author ?? ''} editable={editable} onFocus={onFocus} placeholder="Author" onCommit={(author) => up({ ...b, author })}
              style={{ marginTop: fs, fontSize: fs * 0.8, color: t.accent, fontWeight: 600 }} />
          )}
        </div>
      );
    case 'stat':
      return (
        <div style={{ ...card(t), padding: fs * 1.1, textAlign: 'center', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <EditableText value={b.value} editable={editable} onFocus={onFocus} onCommit={(value) => up({ ...b, value })}
            style={{ fontSize: fs * 3, fontWeight: 800, color: t.accent, fontFamily: t.headingFont, lineHeight: 1.05 }} />
          <EditableText value={b.label} editable={editable} onFocus={onFocus} onCommit={(label) => up({ ...b, label })}
            style={{ fontSize: fs * 0.85, color: t.muted, marginTop: fs * 0.5 }} />
        </div>
      );
    case 'twoColumn':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: fs * 1.2, height: '100%' }}>
          {(['left', 'right'] as const).map((side) => (
            <div key={side} style={{ ...card(t), padding: fs * 1.1, borderTop: `5px solid ${side === 'left' ? t.accent : t.accent2}` }}>
              <EditableText value={b[side].heading} editable={editable} onFocus={onFocus} placeholder="Heading"
                onCommit={(heading) => up({ ...b, [side]: { ...b[side], heading } })}
                style={{ fontSize: fs * 1.1, fontWeight: 700, fontFamily: t.headingFont, marginBottom: fs * 0.7 }} />
              <ListEditor {...props} fontSize={fs * 0.9} items={b[side].items} onItems={(items) => up({ ...b, [side]: { ...b[side], items } })} />
            </div>
          ))}
        </div>
      );
    case 'table': {
      const cellFs = Math.max(14, Math.min(fs * 0.85, (height / (b.rows.length + 1)) * 0.38));
      return (
        <div style={{ ...card(t), overflow: 'hidden', padding: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: cellFs }}>
            <thead>
              <tr>{b.headers.map((h, i) => (
                <th key={i} style={{ background: t.accent, color: t.dark ? '#111' : '#fff', padding: `${cellFs * 0.6}px ${cellFs * 0.8}px`, textAlign: 'left', fontWeight: 700 }}>
                  <EditableText value={h} editable={editable} onFocus={onFocus} onCommit={(v) => up({ ...b, headers: b.headers.map((x, k) => (k === i ? v : x)) })} />
                </th>
              ))}</tr>
            </thead>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri} style={{ background: ri % 2 ? 'transparent' : t.dark ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.025)' }}>
                  {r.map((c, ci) => (
                    <td key={ci} style={{ padding: `${cellFs * 0.55}px ${cellFs * 0.8}px`, borderTop: `1px solid ${t.border}`, fontWeight: ci === 0 ? 600 : 400 }}>
                      <EditableText value={c} editable={editable} onFocus={onFocus}
                        onCommit={(v) => up({ ...b, rows: b.rows.map((rr, k) => (k === ri ? rr.map((cc, kk) => (kk === ci ? v : cc)) : rr)) })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'timeline':
    case 'process': {
      const n = b.steps.length || 1;
      const isProcess = b.type === 'process';
      const sFs = Math.min(fs, (width / n) / 7.5);
      return (
        <div style={{ display: 'flex', gap: isProcess ? 0 : sFs * 0.8, alignItems: 'stretch', position: 'relative', paddingTop: isProcess ? 0 : sFs * 1.6 }}>
          {!isProcess && <div style={{ position: 'absolute', left: 0, right: 0, top: sFs * 0.55, height: 4, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})`, borderRadius: 4 }} />}
          {b.steps.map((s, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', alignItems: 'stretch' }}>
              <div style={{ flex: 1, position: 'relative', ...(isProcess ? { ...card(t), padding: sFs * 0.9 } : {}) }}>
                {!isProcess && <div style={{ position: 'absolute', top: -sFs * 1.35, left: 0, width: sFs * 0.95, height: sFs * 0.95, borderRadius: 999, background: t.accent, border: `4px solid ${t.dark ? '#000' : '#fff'}` }} />}
                <EditableText value={s.label} editable={editable} onFocus={onFocus}
                  onCommit={(label) => up({ ...b, steps: b.steps.map((x, k) => (k === i ? { ...x, label } : x)) })}
                  style={{ fontSize: sFs * 1.05, fontWeight: 700, color: t.accent, fontFamily: t.headingFont, marginBottom: sFs * 0.4 }} />
                <EditableText value={s.text} editable={editable} onFocus={onFocus}
                  onCommit={(text) => up({ ...b, steps: b.steps.map((x, k) => (k === i ? { ...x, text } : x)) })}
                  style={{ fontSize: sFs * 0.85, lineHeight: 1.4, color: t.muted }} />
              </div>
              {isProcess && i < n - 1 && <div style={{ alignSelf: 'center', color: t.accent, fontSize: sFs * 1.6, padding: `0 ${sFs * 0.3}px`, fontWeight: 700 }}>→</div>}
            </div>
          ))}
        </div>
      );
    }
    case 'cards': {
      const n = Math.max(1, b.cards.length);
      const cFs = Math.min(fs, (width / n) / 9);
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gap: cFs * 1.1, height: '100%' }}>
          {b.cards.map((c, i) => (
            <div key={i} style={{ ...card(t), padding: cFs * 1.2, display: 'flex', flexDirection: 'column', gap: cFs * 0.5 }}>
              <EditableText value={c.icon} editable={editable} onFocus={onFocus}
                onCommit={(icon) => up({ ...b, cards: b.cards.map((x, k) => (k === i ? { ...x, icon } : x)) })}
                style={{ fontSize: cFs * 2, width: cFs * 3, height: cFs * 3, display: 'grid', placeItems: 'center', borderRadius: t.radius, background: `${t.accent}22` }} />
              <EditableText value={c.title} editable={editable} onFocus={onFocus}
                onCommit={(title) => up({ ...b, cards: b.cards.map((x, k) => (k === i ? { ...x, title } : x)) })}
                style={{ fontSize: cFs * 1.15, fontWeight: 700, fontFamily: t.headingFont }} />
              <EditableText value={c.text} editable={editable} onFocus={onFocus}
                onCommit={(text) => up({ ...b, cards: b.cards.map((x, k) => (k === i ? { ...x, text } : x)) })}
                style={{ fontSize: cFs * 0.88, lineHeight: 1.45, color: t.muted }} />
            </div>
          ))}
        </div>
      );
    }
    case 'chart':
      return (
        <div onClick={onFocus} style={{ display: 'flex', justifyContent: 'center' }}>
          <Chart chartType={b.chartType} labels={b.labels} values={b.values} theme={t} width={width} height={height} title={b.title} />
        </div>
      );
    case 'callout': {
      const c = b.tone === 'success' ? '#10B981' : b.tone === 'warning' ? '#F59E0B' : t.accent;
      return (
        <div style={{ borderLeft: `6px solid ${c}`, background: `${c}1f`, borderRadius: t.radius / 2, padding: `${fs * 0.7}px ${fs}px`, display: 'flex', gap: fs * 0.6, alignItems: 'center' }}>
          <span style={{ fontSize: fs * 1.1 }}>{b.tone === 'success' ? '✅' : b.tone === 'warning' ? '⚠️' : '💡'}</span>
          <EditableText value={b.text} editable={editable} onFocus={onFocus} onCommit={(text) => up({ ...b, text })} style={{ fontSize: fs * 0.9, lineHeight: 1.4 }} />
        </div>
      );
    }
  }
}

/** Rough text length for auto-sizing. */
export function blockTextLength(b: Block): number {
  switch (b.type) {
    case 'paragraph': case 'callout': return plainText(b.text).length;
    case 'quote': return plainText(b.text).length * 1.4;
    case 'bulletList': case 'numberedList': return b.items.reduce((a, x) => a + plainText(x).length + 25, 0);
    case 'twoColumn': return [...b.left.items, ...b.right.items].reduce((a, x) => a + x.length + 20, 0) + 60;
    case 'table': return b.rows.length * 60;
    case 'timeline': case 'process': return b.steps.reduce((a, s) => a + s.text.length, 0) * 0.6;
    case 'cards': return b.cards.reduce((a, c) => a + c.text.length + 30, 0) * 0.7;
    default: return 80;
  }
}
