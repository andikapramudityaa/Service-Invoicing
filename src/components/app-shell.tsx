"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  LogOut,
  Menu,
  ReceiptText,
  Search,
  Settings,
  Users,
  Wrench,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const NAV = [
  { href: "/invoices", label: "Invoices", icon: ReceiptText },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/services", label: "Services", icon: Wrench },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function breadcrumbFor(pathname: string): string {
  if (pathname === "/invoices/new") return "New invoice";
  if (/^\/invoices\/\d+\/edit$/.test(pathname)) return "Edit draft invoice";
  if (/^\/invoices\/\d+$/.test(pathname)) return "Invoice details";
  if (pathname === "/invoices") return "Invoices";
  if (pathname === "/customers/new") return "New customer";
  if (/^\/customers\/\d+$/.test(pathname)) return "Edit customer";
  if (pathname === "/customers") return "Customers";
  if (pathname === "/services/new") return "New service";
  if (/^\/services\/\d+$/.test(pathname)) return "Edit service";
  if (pathname === "/services") return "Services";
  if (pathname === "/settings") return "Settings";
  return "Workspace";
}

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  return `${parts[0]?.[0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
}

function SidebarContent({
  pathname,
  adminName,
  adminEmail,
  onNavigate,
}: {
  pathname: string;
  adminName: string;
  adminEmail: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar">
      <Link
        href="/invoices"
        onClick={onNavigate}
        className="flex items-center gap-2.5 px-4 pt-5 pb-4"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
          L
        </span>
        <span className="text-base font-medium text-sidebar-foreground">Ledgerly</span>
      </Link>

      <div className="px-4 pt-3 pb-2 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
        WORKSPACE
      </div>
      <nav className="flex flex-col gap-1 px-3" aria-label="Primary">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.99]",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground",
              )}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-1 py-1">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
            {initialsFor(adminName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-sidebar-foreground">{adminName}</div>
            <div className="truncate text-[11px] text-muted-foreground" title={adminEmail}>{adminEmail}</div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => {
              void logoutAction();
            }}
          >
            <LogOut />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  adminName,
  adminEmail,
}: {
  children: React.ReactNode;
  adminName: string;
  adminEmail: string;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const crumb = breadcrumbFor(pathname);

  return (
    <div className="min-h-screen bg-background lg:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-sidebar-border lg:block">
        <SidebarContent pathname={pathname} adminName={adminName} adminEmail={adminEmail} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/95 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open navigation"
                >
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 sm:max-w-xs">
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <SidebarContent
                  pathname={pathname}
                  adminName={adminName}
                  adminEmail={adminEmail}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            <span className="hidden text-xs text-muted-foreground sm:inline">Workspace</span>
            <span className="hidden text-xs text-muted-foreground sm:inline">/</span>
            <span className="truncate text-xs font-medium text-foreground">{crumb}</span>
          </div>

          <div className="flex items-center gap-2">
            <form
              action="/invoices"
              method="get"
              role="search"
              className="hidden h-9 w-60 items-center gap-2 rounded-[10px] border border-input bg-background px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 md:flex"
            >
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                name="q"
                placeholder="Search invoices…"
                aria-label="Search invoices"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </form>

            <ThemeToggle />

            <div className="lg:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5 px-2.5">
                    <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-[11px] font-medium">
                      {initialsFor(adminName)}
                    </span>
                    <ChevronDown className="size-3.5 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="font-normal">
                    <div className="text-sm font-medium text-foreground">{adminName}</div>
                    <div className="truncate text-xs text-muted-foreground">{adminEmail}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      void logoutAction();
                    }}
                  >
                    <LogOut />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-8 md:py-7">
          <div key={pathname} className="motion-page mx-auto w-full max-w-[1440px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
