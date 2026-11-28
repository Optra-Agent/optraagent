import type { Metadata } from "next";
import { AgentProfileScreen } from "../../../../../components/app/network/AgentProfileScreen";

export const metadata: Metadata = {
  title: "Agent Profile · OPTRA Network",
};

export default async function NetworkAgentProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AgentProfileScreen slug={slug} />;
}
