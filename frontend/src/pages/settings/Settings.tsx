import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { LoadError, Loading } from "../../components/PageState";
import { meApi } from "../../lib/business";
import { useUnsavedGuard } from "../../lib/useUnsavedGuard";
import { AgentSettings } from "./AgentSettings";
import { GeneralSettings, type ThemeProps } from "./GeneralSettings";

export function Settings(themeProps: ThemeProps) {
  const { data, error, refetch } = useQuery({ queryKey: ["me"], queryFn: meApi.get });
  const [nameDirty, setNameDirty] = useState(false);
  const [limitDirty, setLimitDirty] = useState(false);
  const canLeave = useUnsavedGuard(nameDirty || limitDirty);

  if (error && !data) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return <Loading />;

  return (
    <div className="flex max-w-5xl flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
      <GeneralSettings me={data} canLeave={canLeave} onDirtyChange={setNameDirty} {...themeProps} />
      <AgentSettings me={data} onDirtyChange={setLimitDirty} />
    </div>
  );
}
