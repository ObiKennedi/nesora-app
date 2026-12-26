// File: nesora-app/src/app/(auth)/signup.tsx
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { Link } from "expo-router";
import { Check } from "lucide-react-native";
import AuthScreen from "@/components/auth/AuthScreen";
import Divider from "@/components/auth/Divider";
import GoogleButton from "@/components/auth/GoogleButton";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { API_URL } from "@/lib/config";
import { openOnWeb } from "@/lib/handoff";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/colors";

function computeAge(dobStr: string): number | null {
  const m = dobStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const now = new Date();
  let age = now.getFullYear() - year;
  const diff = now.getMonth() + 1 - month;
  if (diff < 0 || (diff === 0 && now.getDate() < day)) age -= 1;
  return age;
}

export default function SignupScreen() {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dobRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  function validateAgeForGoogle(): boolean {
    const age = computeAge(dob);
    if (age === null) {
      setError("Enter your date of birth as YYYY-MM-DD (18+ required) before continuing with Google.");
      return false;
    }
    if (age < 18) {
      setError("Registration blocked: you must be at least 18 years old to register on BumCAST.");
      return false;
    }
    if (!ageConfirmed) {
      setError("Please confirm that you are 18 or older before continuing with Google.");
      return false;
    }
    setError(null);
    return true;
  }

  async function submit() {
    if (name.trim().length < 2) return setError("Enter your name.");
    const age = computeAge(dob);
    if (age === null) return setError("Enter your date of birth as YYYY-MM-DD (e.g. 1998-05-20).");
    if (age < 18) return setError("You must be at least 18 years old to create an account on BumCAST.");
    if (!email.trim()) return setError("Enter your email.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (!ageConfirmed) return setError("Please confirm that you are 18 or older and agree to the Terms.");

    setBusy(true);
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    const { error: err } = await authClient.signUp.email({ name: name.trim(), email: normalizedEmail, password });
    setBusy(false);
    if (err) {
      if (err.code === "USER_ALREADY_EXISTS" || err.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
        try {
          const res = await fetch(`${API_URL}/api/v1/auth/methods?email=${encodeURIComponent(normalizedEmail)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.hasGoogle && !data.hasPassword) {
              return setError("An account with this email was created with Google. Tap 'Continue with Google' to log in.");
            }
          }
        } catch {}
      }
      setError(authErrorMessage(err));
    }
  }

  return (
    <AuthScreen
      title="Create your account"
      subtitle="Adults-only (18+) on-demand videos and Shorts on BumCAST."
      footer={
        <View style={styles.footerWrap}>
          <Text style={{ color: colors.muted }}>
            Already have an account?{" "}
            <Link href="/login" style={[styles.link, { color: colors.accent }]}>
              Log in
            </Link>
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
      <View style={[styles.ageBanner, { backgroundColor: colors.warmBg, borderColor: colors.warmBorder }]}>
        <Text style={[styles.ageBannerTitle, { color: colors.accent }]}>18+ ADULT CONTENT DISCLAIMER</Text>
        <Text style={[styles.ageBannerText, { color: colors.muted }]}>
          BumCAST is strictly for consenting adults aged 18 or older. Under-18 registrations (including Google accounts under 18) are strictly blocked.
        </Text>
      </View>

      <Pressable
        onPress={() => {
          setAgeConfirmed((v) => !v);
          setError(null);
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: ageConfirmed }}
        style={[
          styles.checkRow,
          { borderColor: ageConfirmed ? colors.accent : colors.border, backgroundColor: colors.inputBg },
        ]}
      >
        <View
          style={[
            styles.checkbox,
            { borderColor: ageConfirmed ? colors.accent : colors.muted, backgroundColor: ageConfirmed ? colors.accent : "transparent" },
          ]}
        >
          {ageConfirmed ? <Check size={13} color="#fff" strokeWidth={3} /> : null}
        </View>
        <Text style={[styles.checkLabel, { color: colors.text }]}>
          I confirm that I am <Text style={{ fontWeight: "700" }}>18 years or older</Text>, consent to viewing adult content, and agree to BumCAST&apos;s Terms & Privacy Policy.
        </Text>
      </Pressable>

      <GoogleButton label="Sign up with Google" onBeforePress={validateAgeForGoogle} />
      <Divider />
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => dobRef.current?.focus()}
      />
      <TextField
        ref={dobRef}
        label="Date of birth (18+ required)"
        placeholder="YYYY-MM-DD"
        hint="Format: YYYY-MM-DD (e.g. 1998-05-20)"
        value={dob}
        onChangeText={setDob}
        keyboardType="numbers-and-punctuation"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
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
        hint="At least 8 characters."
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
      <Button title="Create account" variant="primary" size="lg" fullWidth loading={busy} onPress={submit} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: { fontWeight: "600" },
  ageBanner: {
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 4,
  },
  ageBannerTitle: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  ageBannerText: {
    fontSize: 12,
    lineHeight: 17,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkLabel: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  footerWrap: {
    alignItems: "center",
    gap: 12,
  },
  legalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
  },
  legalLink: {
    fontSize: 12,
    textDecorationLine: "underline",
  },
});
