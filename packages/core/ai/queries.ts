import {
  infiniteQueryOptions,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import { api } from "../api";
import { aiKeys } from "./keys";
import { worksKey } from "../creations/keys";
export function buildConversationOptions(wsId: string, id: string) {
  return infiniteQueryOptions({
    queryKey: aiKeys.conversation(wsId, id),
    queryFn: ({ pageParam }) => api.getBuildConversation(id, pageParam),
    initialPageParam: "",
    getNextPageParam: (page) => page.next_cursor || undefined,
    enabled: !!wsId && !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.pages[0]?.session.status;
      return status === "queued" || status === "generating" ? 1200 : false;
    },
  });
}
export function useCancelBuildSession(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      revision,
    }: {
      sessionId: string;
      revision: number;
    }) => api.cancelBuildSession(sessionId, revision),
    onSuccess: (session) => {
      queryClient.setQueryData(
        aiKeys.session(workspaceId, session.id),
        session,
      );
      void queryClient.invalidateQueries({
        queryKey: aiKeys.conversation(
          workspaceId,
          session.conversation_id || session.id,
        ),
      });
    },
    onError: (_error, variables) =>
      queryClient.invalidateQueries({
        queryKey: aiKeys.session(workspaceId, variables.sessionId),
      }),
  });
}

export function useSendBuildMessage(wsId: string, conversationId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: import("./types").BuildMessageInput) =>
      api.sendBuildMessage(input, conversationId),
    onSuccess: (session) => {
      client.setQueryData(aiKeys.session(wsId, session.id), session);
      void client.invalidateQueries({
        queryKey: aiKeys.conversation(
          wsId,
          session.conversation_id || session.id,
        ),
      });
      void client.invalidateQueries({ queryKey: worksKey(wsId) });
    },
    onError: () => {
      if (conversationId)
        void client.invalidateQueries({
          queryKey: aiKeys.conversation(wsId, conversationId),
        });
    },
  });
}
