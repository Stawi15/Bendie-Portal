'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AssetPickerModal } from '@/components/portal/AssetPickerModal';
import { focusLatestModal } from '@/components/shell/focusTrap';

/**
 * Feature 035 — the organisation image library opened from an inspector. The
 * existing AssetPickerModal is a plain fixed overlay; here it is portalled to
 * <body> (so the sheet's transform can't trap it) and wrapped as a modal dialog
 * (so the inspector's Escape leaves it alone and focus moves into it).
 */
export function InspectorAssetPicker(props: {
  open: boolean;
  organizationId: string;
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  useEffect(() => {
    if (props.open) focusLatestModal();
  }, [props.open]);
  useEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) props.onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [props]);
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Choose an image from the library">
      <AssetPickerModal {...props} />
    </div>,
    document.body
  );
}
