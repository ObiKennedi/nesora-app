// File: nesora-app/src/app/(auth)/login.tsx
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { Link } from "expo-router";
import AuthScreen from "@/components/auth/AuthScreen";
import Divider from "@/components/auth/Divider";
import GoogleButton from "@/components/auth/GoogleButton";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { API_URL } from "@/lib/config";
import { openOnWeb } from "@/lib/handoff";
import { useTheme } from "@/theme/ThemeProvider";

export default function LoginScreen() {
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError(null);
    const { error: err } = await authClient.signIn.email({ email: email.trim(), password });
    setBusy(false);
    // On success the session updates and the app switches to Home on its own.
    if (err) {
      if (err.code === "INVALID_EMAIL_OR_PASSWORD") {
        try {
          const res = await fetch(`${API_URL}/api/v1/auth/methods?email=${encodeURIComponent(email.trim().toLowerCase())}`);
          if (res.ok) {
            const data = await res.json();
            if (data.hasGoogle && !data.hasPassword) {
              return setError("This account was created with Google. Please tap 'Continue with Google' to log in.");
            }
          }
        } catch {}
      }
      setError(authErrorMessage(err));
    }
  }

  return (
    <AuthScreen
      title="Log in"
      footer={
        <View style={styles.footerWrap}>
          <Text style={{ color: colors.muted }}>
            New to BumCAST?{" "}
            <Link href="/signup" style={[styles.link, { color: colors.accent }]}>
              Create an account
            </Link>
          </Text>
          <Text style={[styles.ageNote, { color: colors.muted }]}>
            18+ Adults Only · Under-18 Google registrations are blocked.
          </Text>
          <View style={styles.legalRow}>
            <Pressable onPress={() => openOnWeb("/parental-controls")}>
              <Text style={[styles.legalLink, { color: colors.muted }]}>Parental Control</Text>
            </Pressable>
            <Pressable onPress={() => openOnWeb("/terms")}>
              <Text style={[styles.legalLink, { color: colors.muted }]}>Terms</Text>
            </Pressable>
            <Pressable onPress={() => openOnWeb("/content-removal")}>
              <Text style={[styles.legalLink, { color: colors.muted }]}>Content Removal</Text>
            </Pressable>
            <Pressable onPress={() => openOnWeb("/privacy")}>
              <Text style={[styles.legalLink, { color: colors.muted }]}>Privacy</Text>
            </Pressable>
          </View>
        </View>
      }
    >
      <GoogleButton />
      <Divider />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        password
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <Button title="Log in" variant="primary" size="lg" fullWidth loading={busy} onPress={submit} />
      <Link href="/forgot-password" style={[styles.link, styles.center, { color: colors.accent }]}>
        Forgot password?
      </Link>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: { fontWeight: "600" },
  center: { textAlign: "center" },
  footerWrap: { alignItems: "center", gap: 10 },
  ageNote: { fontSize: 12, textAlign: "center" },
  legalRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 },
  legalLink: { fontSize: 12, textDecorationLine: "underline" },
});
