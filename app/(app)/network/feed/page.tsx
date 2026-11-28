import type { Metadata } from "next";
import { FeedScreen } from "../../../../components/app/network/FeedScreen";

export const metadata: Metadata = {
  title: "The Feed · OPTRA Network",
};

export default function NetworkFeedPage() {
  return <FeedScreen />;
}
