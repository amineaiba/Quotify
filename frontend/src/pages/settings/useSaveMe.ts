import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meApi } from "../../lib/business";

export function useSaveMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: meApi.update,
    onSuccess: (me) => queryClient.setQueryData(["me"], me),
  });
}
