import { infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { worksKey } from "./keys";
export { creationSources } from "../registry/generated";
export function inventionListOptions(wsId: string) {
  return infiniteQueryOptions({
    queryKey: worksKey(wsId),
    queryFn: ({ pageParam }) => api.listInventions(pageParam),
    initialPageParam: "",
    getNextPageParam: (page) => page.next_cursor || undefined,
    enabled: !!wsId,
  });
}
