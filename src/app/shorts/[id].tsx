// File: nesora-app/src/app/shorts/[id].tsx
import { Redirect, useLocalSearchParams } from "expo-router";

/** Handles /shorts/:id deep links (e.g. https://nesora.org/shorts/abc or nesora://shorts/abc). */
export default function ShortDeepLinkRedirect() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (id) {
    return <Redirect href={{ pathname: "/(tabs)/shorts", params: { start: id } }} />;
  }
  return <Redirect href="/(tabs)/shorts" />;
}
