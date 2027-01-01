import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { api, ApiError } from "../api";
import type {
  Command,
  LibraryEdit,
  Snapshot,
  Progress,
  Library,
} from "./schemas";

export function hanziAccessOptions(ws: string, profile: string) {
  return queryOptions({
    queryKey: ["hanzi", ws, "access", profile] as const,
    queryFn: () => api.hanziAccess(profile),
    enabled: !!profile,
  });
}

export function useRedeemHanzi(ws: string, profile: string) {
  const qc = useQueryClient();
  const queryKey = hanziAccessOptions(ws, profile).queryKey;
  return useMutation({
    mutationFn: async (code: string) => {
      if (!(await api.hanziAccess(profile, code)))
        throw new Error("Activation failed");
    },
    onSuccess: async () => {
      await qc.cancelQueries({ queryKey });
      qc.setQueryData(queryKey, true);
    },
    retry: false,
    gcTime: 0,
  });
}

export function progressOptions(ws: string, profile: string) {
  return queryOptions({
    queryKey: ["hanzi", ws, "progress", profile] as const,
    queryFn: () => api.hanziProgress(profile),
    enabled: !!profile,
    refetchInterval: 60_000,
  });
}
export function libraryOptions(
  ws: string,
  owner: string,
  profile: string,
  draft = false,
) {
  return queryOptions({
    queryKey: ["hanzi", ws, owner, draft ? "drafts" : "library"] as const,
    queryFn: () => api.hanziLibrary(profile, draft),
    staleTime: 10_000,
  });
}
function conflict(e: unknown) {
  return e instanceof ApiError && e.status === 409;
}
export function usePractice(ws: string, profile: string) {
  const qc = useQueryClient();
  const queryKey = progressOptions(ws, profile).queryKey;
  return useMutation({
    scope: { id: queryKey.join("/") },
    mutationFn: (cmd: Command & { revision: number }) =>
      api.hanziProgress(profile, cmd),
    onSuccess: (next) =>
      qc.setQueryData(queryKey, (old: Snapshot<Progress> | undefined) =>
        old && old.revision > next.revision ? old : next,
      ),
    onError: async (e) => {
      if (conflict(e)) await qc.invalidateQueries({ queryKey });
    },
    retry: (n, e) => n < 1 && !(e instanceof ApiError),
  });
}
export function useLibraryEdit(
  ws: string,
  owner: string,
  profile: string,
  draft = false,
) {
  const qc = useQueryClient();
  const queryKey = libraryOptions(ws, owner, profile, draft).queryKey;
  return useMutation({
    mutationFn: (cmd: LibraryEdit & { revision: number }) =>
      api.hanziLibrary(profile, draft, cmd),
    onSuccess: (next) =>
      qc.setQueryData(queryKey, (old: Snapshot<Library> | undefined) =>
        old && old.revision > next.revision ? old : next,
      ),
    onError: async (e) => {
      if (conflict(e)) await qc.invalidateQueries({ queryKey });
    },
  });
}
