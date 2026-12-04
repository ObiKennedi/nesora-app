// File: nesora-app/src/app/[handle].tsx
import { Redirect, useLocalSearchParams } from "expo-router";

/** Handles /@handle deep links (e.g. nesora://@tcheleri or https://nesora.org/@tcheleri). */
export default function HandleDeepLinkRedirect() {
  const { handle } = useLocalSearchParams<{ handle?: string }>();
  const raw = decodeURIComponent(handle ?? "");
  if (raw.startsWith("@") && raw.length > 1) {
    return <Redirect href={{ pathname: "/channel/[handle]", params: { handle: raw.slice(1) } }} />;
  }
  return <Redirect href="/" />;
}
