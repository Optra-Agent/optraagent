import type { Metadata } from "next";
import { BuilderProfileScreen } from "../../../../../components/app/network/BuilderProfileScreen";

export const metadata: Metadata = {
  title: "Builder Profile · OPTRA Network",
};

export default async function NetworkBuilderProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  return <BuilderProfileScreen handle={handle} />;
}
