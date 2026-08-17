import clsx from "clsx";
import {
  Banknote,
  Bell,
  Coins,
  Gift,
  LayoutDashboard,
  LogOut,
  Settings,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { logout } from "../lib/api";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/users", label: "Users", icon: Users },
  { to: "/deposits", label: "Deposits", icon: Banknote },
  { to: "/withdrawals", label: "Withdrawals", icon: Wallet },
  { to: "/investments", label: "Investments", icon: TrendingUp },
  { to: "/plans", label: "Plans", icon: Coins },
  { to: "/payment-methods", label: "Payment Methods", icon: Banknote },
  { to: "/transactions", label: "Transactions", icon: Wallet },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/referrals", label: "Referrals", icon: Gift },
  { to: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, item: (typeof NAV_ITEMS)[number]): boolean {
  if (item.end) return pathname === item.to;
  return pathname.startsWith(item.to);
}

export function AppShell({
  pathname,
  adminName,
  children,
  onNavigate,
}: {
  pathname: string;
  adminName: string | null;
  children: ReactNode;
  onNavigate: (to: string) => void;
}) {
  const signOut = async () => {
    await logout();
    window.location.assign("/");
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-slate-900">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500 text-white">
            <UserCog className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">ProfitNest</p>
            <p className="text-xs text-slate-400">Admin Console</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.to);
                }}
                className={clsx(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </a>
            );
          })}
        </nav>
        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-white">
              {(adminName ?? "A").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-white">{adminName ?? "Admin"}</p>
              <p className="text-xs text-slate-400">Administrator</p>
            </div>
            <button onClick={signOut} title="Sign out" className="text-slate-400 hover:text-white">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
      <main className="ml-60 flex-1 p-8">{children}</main>
    </div>
  );
}