import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";
import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import { AuthGate } from "@/components/auth-gate";

export default function TabLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  return (
    <AuthGate>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarButton: HapticTab, tabBarStyle: { paddingTop: 8, paddingBottom: bottomPadding, height: 56 + bottomPadding, backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 0.5 } }}>
        <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: ({ color }) => <IconSymbol size={23} name="house.fill" color={color} /> }} />
        <Tabs.Screen name="plans" options={{ title: "Plans", tabBarIcon: ({ color }) => <IconSymbol size={23} name="chart.line.uptrend.xyaxis" color={color} /> }} />
        <Tabs.Screen name="wallet" options={{ title: "Wallet", tabBarIcon: ({ color }) => <IconSymbol size={23} name="wallet.pass.fill" color={color} /> }} />
        <Tabs.Screen name="investments" options={{ title: "Investments", tabBarIcon: ({ color }) => <IconSymbol size={23} name="briefcase.fill" color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color }) => <IconSymbol size={23} name="person.crop.circle.fill" color={color} /> }} />
      </Tabs>
    </AuthGate>
  );
}
