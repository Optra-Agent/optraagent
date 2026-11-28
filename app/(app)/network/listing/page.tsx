import type { Metadata } from "next";
import { ListingDiscoveryScreen } from "../../../../components/app/network/ListingDiscoveryScreen";

export const metadata: Metadata = {
  title: "The Listing · OPTRA Network",
};

export default function NetworkListingPage() {
  return <ListingDiscoveryScreen />;
}
