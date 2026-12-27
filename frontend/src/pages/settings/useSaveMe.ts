import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../../components/Toast";
import { meApi } from "../../lib/business";
import { useI18n } from "../../lib/i18n/I18nContext";

export function useSaveMe() {
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: meApi.update,
    onSuccess: (me, { name }) => {
      queryClient.setQueryData(["me"], me);
      toast({ text: name ? t.common.itemSaved(name) : t.settings.saved });
    },
  });
}
