import React, { useState, useEffect } from 'react';
import { Camera, X } from 'lucide-react';

interface SnapshotModalProps {
  open: boolean;
  docName: string;
  onConfirm: (label: string) => void;
  onClose: () => void;
}

const PRESET_TAGS = ['里程碑定稿', '新增 Mermaid 图表', '公式推导更新', '重构前备份'];

export const SnapshotModal: React.FC<SnapshotModalProps> = ({
  open,
  docName,
  onConfirm,
  onClose,
}) => {
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (open) setLabel('');
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(label.trim() || `手动快照 · ${new Date().toLocaleTimeString()}`);
    onClose();
  };

  return (
    <div className="mf-modal-backdrop" onClick={onClose}>
      <div className="mf-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="mf-dialog-header">
          <div className="mf-dialog-title">
            <Camera size={15} />
            <span>创建历史版本快照</span>
          </div>
          <button type="button" className="mf-mini-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mf-dialog-body">
          <p className="mf-dialog-sub">
            为 <code>{docName}</code> 保存当前完整内容的持久化快照，随时可用于 Diff 对比与一键回滚。
          </p>

          <input
            autoFocus
            type="text"
            className="mf-dialog-input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="例如：v2.1 补充时序图与傅里叶公式"
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
          />

          <div className="mf-dialog-presets">
            {PRESET_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className="mf-chip-btn"
                onClick={() => setLabel(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="mf-dialog-footer">
            <button type="button" className="mf-outline-btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="mf-primary-btn">
              <Camera size={13} />
              <span>保存快照</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
