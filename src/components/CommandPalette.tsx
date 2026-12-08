import React, { useState, useEffect, useMemo } from 'react';
import { Search, Terminal } from 'lucide-react';

export interface CommandItem {
  id: string;
  title: string;
  category: string;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: CommandItem[];
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, commands, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.shortcut && c.shortcut.toLowerCase().includes(q))
    );
  }, [query, commands]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      const cmd = filtered[selectedIndex];
      onClose();
      cmd.action();
    }
  };

  return (
    <div className="mf-modal-backdrop" onClick={onClose}>
      <div className="mf-palette" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="mf-palette-input-row">
          <Search size={15} className="mf-palette-icon" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入命令、视图模式、Mermaid 或 KaTeX 模板..."
          />
          <kbd className="mf-kbd-esc">ESC</kbd>
        </div>

        <div className="mf-palette-list">
          {filtered.length === 0 ? (
            <div className="mf-palette-empty">未匹配到相关命令</div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                className={`mf-palette-item ${idx === selectedIndex ? 'active' : ''}`}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  onClose();
                  cmd.action();
                }}
              >
                <div className="mf-palette-item-left">
                  <Terminal size={13} className="mf-palette-item-icon" />
                  <span className="mf-palette-cat">{cmd.category}</span>
                  <span className="mf-palette-title">{cmd.title}</span>
                </div>
                {cmd.shortcut && <kbd className="mf-palette-kbd">{cmd.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
