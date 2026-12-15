import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ isOpen, title, onClose, children }: ModalProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-16" style={{ background: "rgba(16, 18, 17, 0.55)", backdropFilter: "blur(2px)" }} role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-container border border-rule bg-paper p-32 shadow-panel">
        <div className="mb-24 flex items-center justify-between">
          <h3 className="text-heading-sm font-display font-w480 text-starlight">{title}</h3>
          <button onClick={onClose} aria-label={t('common.close')} className="text-silver hover:text-starlight">
            <X size={20} />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
