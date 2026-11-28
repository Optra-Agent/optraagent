import type { Metadata } from "next";
import { NetworkOverviewScreen } from "../../../components/app/network/NetworkOverviewScreen";

export const metadata: Metadata = {
  title: "Network · OPTRA",
};

export default function NetworkPage() {
  return <NetworkOverviewScreen />;
}
