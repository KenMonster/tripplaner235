import { Link, useLocation } from "wouter";
import { Map, Briefcase, Compass } from "lucide-react";

export default function Navbar() {
  const [location] = useLocation();

  const isTrips = location.startsWith("/trips") || location === "/";
  const isExplore = location === "/explore";

  return (
    <nav className="flex items-center justify-between px-5 py-3 bg-card border-b border-border shadow-xs z-20 relative" data-testid="navbar">
      <Link href="/trips" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
        <Compass className="w-5 h-5 text-primary" />
        <span className="font-semibold text-base tracking-tight text-foreground">Wandr</span>
      </Link>
      <div className="flex items-center gap-1">
        <Link
          href="/trips"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
            isTrips
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-accent"
          }`}
          data-testid="nav-my-trips"
        >
          <Briefcase className="w-4 h-4" />
          My Trips
        </Link>
        <Link
          href="/explore"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
            isExplore
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-accent"
          }`}
          data-testid="nav-explore"
        >
          <Map className="w-4 h-4" />
          Explore
        </Link>
      </div>
    </nav>
  );
}
