import { useUser, useClerk } from "@clerk/react";
import { useLocation } from "wouter";
import { Settings, LogOut, User, DollarSign, ChevronLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrency, CURRENCIES, type Currency } from "@/context/CurrencyContext";

export default function SettingsPage() {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const [, setLocation] = useLocation();
  const { currency, setCurrency } = useCurrency();

  async function handleLogout() {
    await signOut();
    setLocation("/");
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <button
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
            onClick={() => setLocation("/trips")}
          >
            <ChevronLeft className="w-4 h-4" />
            Quay lại
          </button>
        </div>

        <div className="flex items-center gap-2 mb-8">
          <Settings className="w-5 h-5 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Cài đặt</h1>
        </div>

        {/* Account Info */}
        <section className="mb-6">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">
            Tài khoản
          </h2>
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            {isLoaded && user ? (
              <div className="p-5 flex items-center gap-4">
                {user.imageUrl ? (
                  <img
                    src={user.imageUrl}
                    alt={user.fullName ?? "Avatar"}
                    className="w-14 h-14 rounded-full object-cover border-2 border-primary/20"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                    <User className="w-7 h-7 text-primary" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-foreground text-base">
                    {user.fullName ?? user.username ?? "Người dùng"}
                  </p>
                  <p className="text-sm text-muted-foreground mt-0.5 truncate">
                    {user.primaryEmailAddress?.emailAddress}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
                    <span className="text-xs text-muted-foreground">Đã đăng nhập qua Google</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 flex items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-muted animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-muted rounded animate-pulse w-32" />
                  <div className="h-3 bg-muted rounded animate-pulse w-48" />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Currency */}
        <section className="mb-6">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5" />
            Đơn vị tiền tệ
          </h2>
          <div className="bg-card border border-border rounded-xl overflow-hidden divide-y divide-border">
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-accent transition-colors text-left"
                onClick={() => setCurrency(c.code as Currency)}
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-sm font-bold text-foreground">
                    {c.symbol}
                  </span>
                  <span className="text-sm text-foreground">{c.label}</span>
                </div>
                {currency === c.code && (
                  <Check className="w-4 h-4 text-primary" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Logout */}
        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">
            Khác
          </h2>
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <Button
              variant="ghost"
              className="w-full justify-start gap-3 px-5 py-4 h-auto text-destructive hover:text-destructive hover:bg-destructive/5 rounded-none"
              onClick={handleLogout}
            >
              <LogOut className="w-4 h-4" />
              <span className="text-sm font-medium">Đăng xuất</span>
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
