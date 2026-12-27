import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../components/Toast";
import { useI18n } from "./i18n/I18nContext";
import { quotesApi, type Changes } from "./quotes";

const EVERY_MS = 4000;
const SLOWEST_MS = 30_000;

/** Its card is visible, so a message about it would add nothing. */
const onScreen = (id: string) => document.querySelector(`[data-reply="${id}"]`)?.checkVisibility();

/** Fetches again what changed on the server, and tells the owner about new held replies. */
export function useLiveUpdates() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const seen = useRef<Changes>(undefined);
  // Held replies the owner has not been told about yet, newest first.
  const untold = useRef<string[]>([]);
  // react-query stops both the interval and the retries while the tab is hidden.
  const { data } = useQuery({
    queryKey: ["changes"],
    queryFn: quotesApi.changes,
    refetchInterval: EVERY_MS,
    refetchOnWindowFocus: "always",
    retry: true,
    retryDelay: (failures) => Math.min(EVERY_MS * 2 ** failures, SLOWEST_MS),
  });

  useEffect(() => {
    const before = seen.current;
    seen.current = data;
    if (!data || !before) return;

    const stale = new Set<string>();
    const mark = (...keys: string[]) => keys.forEach((key) => stale.add(key));
    if (data.messages !== before.messages) mark("conversations", "conversation");
    if (data.quotes !== before.quotes) mark("quotes", "conversations", "conversation", "summary");
    if (data.orders !== before.orders) mark("orders", "summary");

    const fresh = data.held_ids.filter((id) => !before.held_ids.includes(id));
    Promise.all([...stale].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))).then(() =>
      // One tick later the new data is drawn, so `onScreen` can see it.
      setTimeout(() => {
        if (!fresh.length) return;
        untold.current.unshift(...fresh);
        toast(() => {
          const unseen = untold.current
            .splice(0)
            .filter((id) => seen.current?.held_ids.includes(id) && !onScreen(id));
          if (!unseen.length) return null;
          return {
            text: t.review.arrived(unseen.length),
            action: { label: t.common.open, onClick: () => navigate(`/review?reply=${unseen[0]}`) },
          };
        });
      }, 100),
    );
    // Only new data: a language or page change must not repeat the message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
}
