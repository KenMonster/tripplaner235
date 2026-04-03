import { Link, useLocation } from "wouter";
import { Map, Briefcase, Compass } from "lucide-react";

export default function Navbar() {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Explore", icon: Map },
    { href: "/trips", label: "My Trips", icon: Briefcase },
  ];

  return (
    <nav className="flex items-center justify-between px-5 py-3 bg-card border-b border-border shadow-xs z-20 relative" data-testid="navbar">
      <div className="flex items-center gap-2">
        <Compass className="w-5 h-5 text-primary" />
        <span className="font-semibold text-base tracking-tight text-foreground">Wandr</span>
      </div>
      <div className="flex items-center gap-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? location === "/" : location.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
              data-testid={`nav-${label.toLowerCase().replace(" ", "-")}`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
