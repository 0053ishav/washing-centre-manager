import { useAuth, useUser } from '@clerk/expo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type PropsWithChildren,
} from 'react';

import { useSupabase } from '@/providers/supabase-provider';

export type WorkspaceRole = 'owner' | 'manager' | 'viewer';

export type Workspace = {
  id: string;
  name: string;
  business_currency: string;
};

export type WorkspaceMembership = {
  id: string;
  workspace_id: string;
  role: WorkspaceRole;
  workspace: Workspace;
};

type WorkspaceMembershipRow = {
  id: string;
  workspace_id: string;
  role: WorkspaceRole;
  workspace: Workspace | Workspace[] | null;
};

type CreateWorkspaceInput = {
  name: string;
  currency: string;
};

type WorkspaceContextValue = {
  memberships: WorkspaceMembership[];
  activeMembership: WorkspaceMembership | null;
  isLoading: boolean;
  isCreatingWorkspace: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createWorkspace: (name: string, currency?: string) => Promise<string>;
  setActiveWorkspaceId: (workspaceId: string) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const { isLoaded, isSignedIn, userId } = useAuth({ treatPendingAsSignedOut: false });
  const { user, isLoaded: isUserLoaded } = useUser();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);
  const previousMembershipIds = useRef<Set<string> | null>(null);
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn || !userId) {
      queryClient.clear();
      previousMembershipIds.current = null;
      previousUserId.current = null;
      setActiveWorkspaceIdState(null);
      return;
    }

    if (previousUserId.current && previousUserId.current !== userId) {
      queryClient.clear();
      previousMembershipIds.current = null;
      setActiveWorkspaceIdState(null);
    }

    previousUserId.current = userId;
  }, [isLoaded, isSignedIn, queryClient, userId]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId || !isUserLoaded || !user || user.id !== userId) {
      return;
    }

    const email =
      user.primaryEmailAddress?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      null;
    const displayName =
      user.fullName?.trim() ||
      user.firstName?.trim() ||
      user.username?.trim() ||
      null;

    let cancelled = false;

    const syncProfile = async () => {
      const { error } = await supabase.from('profiles').upsert(
        {
          id: userId,
          email,
          display_name: displayName,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      if (error && !cancelled) {
        console.error('Failed to sync Clerk profile to Supabase:', error.message);
      }
    };

    void syncProfile();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, isUserLoaded, supabase, user, userId]);

  const membershipsQuery = useQuery({
    queryKey: ['workspace-memberships', userId],
    enabled: isLoaded && Boolean(isSignedIn && userId),
    // Detect membership removal even if the user stays inside the app.
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      if (!userId) return [];

      const { data, error } = await supabase
        .from('workspace_members')
        .select('id, workspace_id, role, workspace:workspaces!inner(id, name, business_currency)')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const rows = (data ?? []) as unknown as WorkspaceMembershipRow[];

      return rows.flatMap((row) => {
        const workspace = Array.isArray(row.workspace) ? row.workspace[0] : row.workspace;

        if (!workspace) return [];

        return [
          {
            id: row.id,
            workspace_id: row.workspace_id,
            role: row.role,
            workspace,
          },
        ];
      });
    },
  });

  const createWorkspaceMutation = useMutation({
    mutationFn: async ({ name, currency }: CreateWorkspaceInput) => {
      const { data, error } = await supabase.rpc('create_workspace', {
        p_name: name.trim(),
        p_business_currency: currency,
      });

      if (error) throw error;
      if (!data) throw new Error('The workspace was created without returning an ID.');

      return data as string;
    },
    onSuccess: async (workspaceId) => {
      setActiveWorkspaceIdState(workspaceId);
      await queryClient.invalidateQueries({
        queryKey: ['workspace-memberships', userId],
      });
    },
  });

  useEffect(() => {
    if (!membershipsQuery.isSuccess) return;

    const nextMembershipIds = new Set(
      (membershipsQuery.data ?? []).map((membership) => membership.workspace_id),
    );
    const previousIds = previousMembershipIds.current;

    // A successful membership refresh is authoritative. Remove cached data
    // for workspaces that are no longer accessible to this Clerk user.
    if (previousIds) {
      for (const revokedWorkspaceId of previousIds) {
        if (nextMembershipIds.has(revokedWorkspaceId)) continue;
        queryClient.removeQueries({
          predicate: (query) =>
            query.queryKey[0] !== 'workspace-memberships' &&
            query.queryKey.includes(revokedWorkspaceId),
        });
      }
    }

    previousMembershipIds.current = nextMembershipIds;

    if (membershipsQuery.data?.length) {
      if (!membershipsQuery.data.some((item) => item.workspace_id === activeWorkspaceId)) {
        setActiveWorkspaceIdState(membershipsQuery.data[0].workspace_id);
      }
    } else {
      setActiveWorkspaceIdState(null);
    }
  }, [activeWorkspaceId, membershipsQuery.data, membershipsQuery.isSuccess, queryClient]);

  const refresh = useCallback(async () => {
    await membershipsQuery.refetch();
  }, [membershipsQuery.refetch]);

  const createWorkspace = useCallback(
    (name: string, currency = 'INR') =>
      createWorkspaceMutation.mutateAsync({ name, currency }),
    [createWorkspaceMutation.mutateAsync],
  );

  const setActiveWorkspaceId = useCallback((workspaceId: string) => {
    setActiveWorkspaceIdState(workspaceId);
  }, []);

  const memberships = membershipsQuery.data ?? [];
  const activeMembership =
    memberships.find((item) => item.workspace_id === activeWorkspaceId) ?? memberships[0] ?? null;
  const isLoading = !isLoaded || (Boolean(isSignedIn) && membershipsQuery.isPending);
  const error = membershipsQuery.error instanceof Error ? membershipsQuery.error.message : null;

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      memberships,
      activeMembership,
      isLoading,
      isCreatingWorkspace: createWorkspaceMutation.isPending,
      error,
      refresh,
      createWorkspace,
      setActiveWorkspaceId,
    }),
    [
      activeMembership,
      createWorkspace,
      createWorkspaceMutation.isPending,
      error,
      isLoading,
      memberships,
      refresh,
      setActiveWorkspaceId,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }

  return context;
}
