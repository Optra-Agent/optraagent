import type { Metadata } from "next";
import { AllocationDetailScreen } from "../../../../../components/app/network/AllocationDetailScreen";

export const metadata: Metadata = {
  title: "Allocation Detail · OPTRA Network",
};

export default async function NetworkAllocationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AllocationDetailScreen allocationId={id} />;
}
