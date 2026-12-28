"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/distribution-plan-actions";
import { useContext, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  DistributionPlanToolContext,
  DistributionPlanToolStep,
} from "../DistributionPlanToolContext";

import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import AllowlistToolLoader, {
  AllowlistToolLoaderSize,
} from "@/components/allowlist-tool/common/AllowlistToolLoader";
import { distributionPlanApiFetch } from "@/services/distribution-plan-api";
import { makeErrorToast } from "@/services/distribution-plan.utils";
import { useRouter } from "next/navigation";
import StepHeader from "../common/StepHeader";

export default function CreatePlan({ id }: { readonly id: string }) {
  const locale = useBrowserLocale();
  const router = useRouter();

  const { setState, step } = useContext(DistributionPlanToolContext);

  const { data: distributionPlanResponse, isError } = useQuery({
    queryKey: ["distribution-plan", id],
    queryFn: () =>
      distributionPlanApiFetch<AllowlistDescription>(`/allowlists/${id}`),
    enabled: Boolean(id),
    retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (id) return;

    makeErrorToast(t(locale, "distributionPlanActions.missingId"));
    setState(null);
    router.push("/emma");
  }, [locale, id, router, setState]);

  useEffect(() => {
    if (!id) return;

    if (!distributionPlanResponse) {
      if (isError) {
        setState(null);
        router.push("/emma");
      }
      return;
    }

    if (!distributionPlanResponse.success || !distributionPlanResponse.data) {
      setState(null);
      router.push("/emma");
      return;
    }

    setState(distributionPlanResponse.data);
  }, [id, distributionPlanResponse, isError, setState, router]);

  return (
    <div>
      <StepHeader step={DistributionPlanToolStep.CREATE_PLAN} />
      {step === DistributionPlanToolStep.CREATE_PLAN && (
        <div className="tw-mt-12 tw-text-center">
          <AllowlistToolLoader size={AllowlistToolLoaderSize.LARGE} />
        </div>
      )}
    </div>
  );
}
