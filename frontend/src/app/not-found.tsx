"use client";

import { useRouter } from "next/navigation";
import StatusScreen from "../components/StatusScreen";

export default function NotFound() {
  const router = useRouter();

  return (
    <StatusScreen
      eyebrow="404"
      title="We can't find that page"
      message="It may have moved, or the link has a typo. Head home or search for the track you wanted."
      primary={{ label: "Home", href: "/" }}
      secondary={[
        { label: "Search", href: "/search" },
        { label: "Go back", onClick: () => router.back() },
      ]}
      links={[
        { label: "Explore music", href: "/explore" },
        { label: "Help center", href: "/help" },
        { label: "Contact us", href: "/contact" },
      ]}
    />
  );
}
