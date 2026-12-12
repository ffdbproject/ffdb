import { useEffect, useRef, useState } from 'react';

/**
 * RichTextEditor — lightweight visual + HTML editor modeled on classic editors,
 * tailored for species References (ordered/bullet lists, bold, italic, links).
 */
export default function RichTextEditor({
  id,
  value = '',
  onChange,
  placeholder = 'Source links, research papers, etc.',
}) {
  const [mode, setMode] = useState('visual'); // 'visual' | 'html'
  const editorRef = useRef(null);
  const textareaRef = useRef(null);
  const lastEmittedRef = useRef('');
  const prevModeRef = useRef(mode);
  const initializedRef = useRef(false);

  // Sync HTML into the contentEditable visual editor on initial mount,
  // when switching HTML -> Visual, or when value changes externally (e.g. Auto-Enrich / JSON import).
  useEffect(() => {
    const modeChanged = prevModeRef.current !== mode;
    prevModeRef.current = mode;

    if (mode !== 'visual') return;
    const el = editorRef.current;
    if (!el) return;

    const normalized = value || '';
    const isInitialMount = !initializedRef.current;
    initializedRef.current = true;

    if (isInitialMount || modeChanged || (normalized !== lastEmittedRef.current && el.innerHTML !== normalized)) {
      el.innerHTML = normalized;
    }
    lastEmittedRef.current = normalized;
  }, [value, mode]);

  const emitChange = (nextHtml) => {
    const clean = nextHtml === '<br>' ? '' : nextHtml;
    lastEmittedRef.current = clean;
    if (typeof onChange === 'function') {
      onChange(clean);
    }
  };

  const handleToggleMode = () => {
    if (mode === 'visual' && editorRef.current) {
      emitChange(editorRef.current.innerHTML);
    }
    setMode((m) => (m === 'visual' ? 'html' : 'visual'));
  };

  const insertHtmlSnippet = (buildFn) => {
    const ta = textareaRef.current;
    const current = value || '';
    if (!ta) {
      emitChange(buildFn(current));
      return;
    }
    const start = ta.selectionStart ?? current.length;
    const end = ta.selectionEnd ?? current.length;
    const selected = current.slice(start, end);
    const replacement = buildFn(selected);
    const next = current.slice(0, start) + replacement + current.slice(end);
    emitChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      const cursor = start + replacement.length;
      ta.setSelectionRange(cursor, cursor);
    });
  };

  const exec = (command, arg = null) => {
    if (mode === 'html') {
      if (command === 'bold') {
        insertHtmlSnippet((sel) => `<strong>${sel || 'text'}</strong>`);
      } else if (command === 'italic') {
        insertHtmlSnippet((sel) => `<em>${sel || 'text'}</em>`);
      } else if (command === 'insertOrderedList') {
        insertHtmlSnippet((sel) => {
          const lines = (sel || 'Reference item').split(/\r?\n/).filter(Boolean);
          return `<ol>\n${lines.map((l) => `  <li>${l}</li>`).join('\n')}\n</ol>`;
        });
      } else if (command === 'insertUnorderedList') {
        insertHtmlSnippet((sel) => {
          const lines = (sel || 'Reference item').split(/\r?\n/).filter(Boolean);
          return `<ul>\n${lines.map((l) => `  <li>${l}</li>`).join('\n')}\n</ul>`;
        });
      }
      return;
    }

    editorRef.current?.focus();
    try {
      document.execCommand(command, false, arg);
      if (editorRef.current) {
        emitChange(editorRef.current.innerHTML);
      }
    } catch {
      // ignore unsupported execCommand in older browsers
    }
  };

  const handleInsertLink = () => {
    const url = window.prompt('Enter reference URL (https://...):', 'https://');
    if (!url || !url.trim()) return;
    const cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      window.alert('Please enter a valid http:// or https:// URL.');
      return;
    }
    if (mode === 'html') {
      insertHtmlSnippet((sel) => `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${sel || cleanUrl}</a>`);
      return;
    }
    exec('createLink', cleanUrl);
  };

  return (
    <div className="rte-wrap">
      <div className="rte-toolbar" role="toolbar" aria-label="References formatting">
        <div className="rte-toolbar-group">
          <button type="button" className="rte-btn" onClick={() => exec('insertOrderedList')} title="Numbered list">
            1. List
          </button>
          <button type="button" className="rte-btn" onClick={() => exec('insertUnorderedList')} title="Bullet list">
            • List
          </button>
          <button type="button" className="rte-btn" onClick={() => exec('bold')} title="Bold">
            <strong>B</strong>
          </button>
          <button type="button" className="rte-btn" onClick={() => exec('italic')} title="Italic">
            <em>I</em>
          </button>
          <button type="button" className="rte-btn" onClick={handleInsertLink} title="Insert link">
            Link
          </button>
        </div>

        <button
          type="button"
          className={`rte-btn rte-mode-btn${mode === 'html' ? ' active' : ''}`}
          onClick={handleToggleMode}
          title={mode === 'visual' ? 'Switch to raw HTML' : 'Switch to visual editor'}
        >
          {mode === 'visual' ? 'HTML' : 'Visual'}
        </button>
      </div>

      {mode === 'visual' ? (
        <div
          id={id}
          ref={editorRef}
          className="rte-editor"
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder}
          onInput={(e) => emitChange(e.currentTarget.innerHTML)}
          onBlur={(e) => emitChange(e.currentTarget.innerHTML)}
        />
      ) : (
        <textarea
          id={id}
          ref={textareaRef}
          className="form-control rte-html-area"
          value={value || ''}
          onChange={(e) => emitChange(e.target.value)}
          placeholder={placeholder}
          rows={6}
        />
      )}
    </div>
  );
}
