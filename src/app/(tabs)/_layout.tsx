// File: nesora-app/src/app/(tabs)/_layout.tsx
import { Pressable, StyleSheet, View } from "react-native";
import { Tabs } from "expo-router/tabs";
import { House, Plus, Settings, Zap } from "lucide-react-native";
import { openOnWeb } from "@/lib/handoff";
import { useTheme } from "@/theme/ThemeProvider";

// Home · Shorts · + (fund wallet on the website) · Account — same as the website.
export default function TabsLayout() {
  const { colors, scheme } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.text,
        tabBarLabelStyle: { fontSize: 10 },
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ focused, color }) => <House size={24} color={color} strokeWidth={focused ? 2.4 : 1.8} />,
        }}
      />
      <Tabs.Screen
        name="shorts"
        options={{
          title: "Shorts",
          tabBarIcon: ({ focused, color }) => <Zap size={24} color={color} strokeWidth={focused ? 2.4 : 1.8} />,
          tabBarStyle: { backgroundColor: scheme === "dark" ? colors.bg : "#0f0f0f", borderTopColor: "#272727" },
          tabBarActiveTintColor: "#ffffff",
          tabBarInactiveTintColor: "#ffffff",
        }}
      />
      <Tabs.Screen
        name="buy"
        options={{
          title: "Fund wallet",
          tabBarLabel: () => null,
          tabBarButton: () => (
            <View style={styles.plusWrap}>
              <Pressable
                onPress={() => openOnWeb("/storage")}
                accessibilityRole="button"
                accessibilityLabel="Fund wallet on nesora.org"
                style={({ pressed }) => [styles.plus, { backgroundColor: colors.chip, opacity: pressed ? 0.7 : 1 }]}
              >
                <Plus size={26} color={colors.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="subscriptions"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: "Account",
          tabBarIcon: ({ focused, color }) => <Settings size={23} color={color} strokeWidth={focused ? 2.4 : 1.8} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  plusWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  plus: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
