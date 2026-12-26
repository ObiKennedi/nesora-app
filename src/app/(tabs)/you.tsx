// File: nesora-app/src/app/(tabs)/you.tsx
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight, FileText, History, LifeBuoy, LogOut, Shield, ShieldAlert, Trash2, Wallet } from "lucide-react-native";
import Button from "@/components/ui/Button";
import { useMe } from "@/hooks/use-me";
import { api, ApiError } from "@/lib/api";
import { openOnWeb } from "@/lib/handoff";
import { signOut as doSignOut } from "@/lib/sign-out";
import { useTheme, type ThemePreference } from "@/theme/ThemeProvider";
import { radius } from "@/theme/colors";

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function YouScreen() {
  const { colors, preference, setPreference } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: me, refetch, isRefetching } = useMe();
  const router = useRouter();

  function signOut() {
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void doSignOut() },
    ]);
  }

  function deleteAccount() {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your BumCAST account and any wallet balance left on it. It can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: async () => {
            try {
              await api("/me/delete", { method: "POST" });
              await doSignOut();
            } catch (e) {
              Alert.alert("Couldn't delete your account", e instanceof ApiError ? e.message : "Try again.");
            }
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}
    >
      {/* Wallet: shown here, funded on the website. */}
      <View style={[styles.card, { backgroundColor: colors.warmBg, borderColor: colors.warmBorder }]}>
        <Text style={[styles.label, { color: colors.muted }]}>Wallet balance</Text>
        <Text style={[styles.balance, { color: colors.text }]}>{me?.storage.label ?? "—"}</Text>
        <Text style={[styles.note, { color: colors.muted }]}>
          Fund your wallet to unlock paid videos and Shorts. Every paid video includes a 15-second free preview.
        </Text>
        <View style={styles.cardActions}>
          <Button title="Fund wallet on nesora.org" variant="accent" icon={<Wallet size={16} color="#fff" />} onPress={() => openOnWeb("/storage")} />
          <Button title={isRefetching ? "Refreshing…" : "Refresh"} variant="ghost" size="sm" onPress={() => refetch()} />
        </View>
      </View>

      <View style={[styles.list, { borderColor: colors.border }]}>
        <Row icon={<History size={22} color={colors.text} />} title="Wallet history" onPress={() => router.push("/storage")} />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Due diligence & support</Text>
        <View style={[styles.list, { borderColor: colors.border }]}>
          <Pressable
            onPress={() => Linking.openURL("mailto:bumcast01@gmail.com")}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
            accessibilityRole="button"
          >
            <LifeBuoy size={22} color={colors.text} />
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Help & Customer Service</Text>
              <Text style={[styles.rowSub, { color: colors.muted }]}>bumcast01@gmail.com</Text>
            </View>
            <ChevronRight size={20} color={colors.muted} />
          </Pressable>
          <Row
            icon={<ShieldAlert size={22} color={colors.text} />}
            title="Parental Control"
            onPress={() => openOnWeb("/parental-controls")}
          />
          <Row
            icon={<FileText size={22} color={colors.text} />}
            title="Terms of Service"
            onPress={() => openOnWeb("/terms")}
          />
          <Row
            icon={<Trash2 size={22} color={colors.text} />}
            title="Content Removal"
            onPress={() => openOnWeb("/content-removal")}
          />
          <Row
            icon={<Shield size={22} color={colors.text} />}
            title="Privacy Policy"
            onPress={() => openOnWeb("/privacy")}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
        <View style={[styles.segmented, { backgroundColor: colors.chip }]}>
          {THEMES.map((t) => {
            const on = preference === t.value;
            return (
              <Pressable
                key={t.value}
                onPress={() => setPreference(t.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[styles.segment, on && { backgroundColor: colors.inverseBg }]}
              >
                <Text style={{ color: on ? colors.inverseText : colors.text, fontWeight: "600" }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!me ? (
        <View style={styles.section}>
          <Button
            title="Sign in or Create account"
            variant="primary"
            onPress={() => router.push("/login")}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Account</Text>
          <View style={[styles.list, { borderColor: colors.border }]}>
            <Pressable
              onPress={signOut}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              <LogOut size={22} color={colors.text} />
              <Text style={[styles.rowTitle, styles.rowText, { color: colors.text }]}>Sign out</Text>
              <ChevronRight size={20} color={colors.muted} />
            </Pressable>

            <Pressable
              onPress={deleteAccount}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              <Trash2 size={22} color={colors.danger} />
              <Text style={[styles.rowTitle, styles.rowText, { color: colors.danger }]}>Delete account</Text>
              <ChevronRight size={20} color={colors.danger} />
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function Row({ icon, title, onPress }: { icon: React.ReactNode; title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button">
      {icon}
      <Text style={[styles.rowTitle, styles.rowText, { color: colors.text }]}>{title}</Text>
      <ChevronRight size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, paddingBottom: 40 },
  card: { padding: 16, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: 6 },
  label: { fontSize: 13 },
  balance: { fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
  note: { fontSize: 13, lineHeight: 18 },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, flexWrap: "wrap" },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: "600" },
  rowSub: { fontSize: 13 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "700" },
  segmented: { flexDirection: "row", borderRadius: radius.pill, padding: 4 },
  segment: { flex: 1, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
