import type { Metadata } from "next";
import { CapitalDashboardScreen } from "../../../../components/app/network/CapitalDashboardScreen";

export const metadata: Metadata = {
  title: "Capital · OPTRA Network",
};

export default function NetworkCapitalPage() {
  return <CapitalDashboardScreen />;
}
