'use client';

import { useEffect, useRef, useState } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { supabase } from '@/lib/supabaseClient';
import { uploadOrganizationAsset, deleteOrganizationAsset, type OrganizationAsset } from '@/lib/assetUpload';
import toast from 'react-hot-toast';

/**
 * Feature 047c — the Library (organisation assets) page's state and actions, lifted verbatim
 * from `src/app/portal/assets/page.tsx` so the current page and the Studio 2.0 Library share
 * them. One addition: `loadFailed`.
 */
export function useOrgAssets() {
  const { organizationId, loading: orgLoading } = useOrganization();
  const { user } = useAuth();
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [assets, setAssets] = useState<OrganizationAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // 047c: lets Studio 2.0 show an error with a retry (the current page shows a toast only).
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchAssets = async () => {
    if (!organizationId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('organization_assets')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    setLoadFailed(!!error);
    if (error) toast.error('Failed to load assets');
    else setAssets((data ?? []) as OrganizationAsset[]);
    setLoading(false);
  };

  useEffect(() => {
    if (orgLoading) return;
    fetchAssets();
  }, [organizationId, orgLoading]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !organizationId) return;
    setUploading(true);
    let successCount = 0;
    for (const file of Array.from(files)) {
      const { error } = await uploadOrganizationAsset(organizationId, file, user?.id ?? null);
      if (error) toast.error(`${file.name}: ${error}`);
      else successCount++;
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (successCount > 0) {
      toast.success(`Uploaded ${successCount} file${successCount > 1 ? 's' : ''}`);
      fetchAssets();
    }
  };

  // 047c: `wording` lets Studio 2.0 use its own names; without it, the prompt is today's.
  const handleDelete = async (asset: OrganizationAsset, wording?: { title: string; message: string }) => {
    const ok = await confirm({
      title: wording?.title ?? 'Delete asset',
      message: wording?.message ?? `Delete "${asset.name}"? This cannot be undone, and any Hero & Branding fields currently using this image will break.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;

    setDeletingId(asset.id);
    const { error } = await deleteOrganizationAsset(asset);
    setDeletingId(null);

    if (error) toast.error(error);
    else {
      toast.success('Asset deleted');
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    }
  };

  const handleCopyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.success('URL copied');
  };

  return { organizationId, orgLoading, fileInputRef, assets, loading, uploading, deletingId, loadFailed, fetchAssets, handleFiles, handleDelete, handleCopyUrl };
}

export type OrgAssets = ReturnType<typeof useOrgAssets>;
