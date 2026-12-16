"use client";

import { useEffect, useState } from "react";
import StatusScreen, { isChunkLoadError, reloadOnceForChunkError } from "./StatusScreen";

interface DataFetchErrorProps {
  error?: Error;
  reset?: () => void;
}

export default function DataFetchError({ error, reset }: DataFetchErrorProps) {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // A new version was deployed while this tab was open: reload once to get it.
  useEffect(() => {
    reloadOnceForChunkError(error);
  }, [error]);

  const isNetworkError =
    !isOnline ||
    error?.message.includes("network") ||
    error?.message.includes("offline") ||
    error?.message.includes("Cannot make API calls while offline");

  const retry = reset ?? (() => window.location.reload());

  if (isChunkLoadError(error)) {
    return (
      <StatusScreen
        eyebrow="New version"
        title="MuzikaX was updated"
        message="A newer version is ready. Reload the page to keep listening."
        primary={{ label: "Reload", onClick: () => window.location.reload() }}
        secondary={[{ label: "Home", href: "/" }]}
      />
    );
  }

  if (isNetworkError) {
    return (
      <StatusScreen
        eyebrow="Offline"
        title="You're offline"
        message="We can't reach MuzikaX right now. Your downloaded tracks still play in the offline player."
        primary={{ label: "Open offline player", href: "/offline" }}
        secondary={[{ label: "Try again", onClick: retry }]}
        links={[
          { label: "FAQ", href: "/faq" },
          { label: "Contact support", href: "/contact" },
        ]}
      />
    );
  }

  return (
    <StatusScreen
      eyebrow="Something went wrong"
      title="This page didn't load"
      message="We couldn't load what you asked for. Try again, or head home and pick up from there."
      detail={error?.message}
      primary={{ label: "Try again", onClick: retry }}
      secondary={[
        { label: "Home", href: "/" },
        { label: "Offline player", href: "/offline" },
      ]}
      links={[
        { label: "FAQ", href: "/faq" },
        { label: "Contact support", href: "/contact" },
        { label: "Your library", href: "/library" },
      ]}
    />
  );
}
