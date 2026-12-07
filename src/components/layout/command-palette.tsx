'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/hooks/use-theme';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Bell,
  BookOpen,
  Bot,
  Building2,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  Moon,
  PhoneCall,
  Plus,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Receipt,
  Sparkles,
  Sun,
  Users,
  Workflow,
  Zap,
  ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  group: 'Navigation' | 'Quick Actions' | 'Preferences';
  icon: typeof LayoutDashboard;
  action: () => void;
  keywords?: string;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const router = useRouter();
  const { mode, toggleMode } = useTheme();

  const navigate = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        hint: 'Overview & KPI analytics',
        group: 'Navigation',
        icon: LayoutDashboard,
        action: () => navigate('/dashboard'),
        keywords: 'home metrics analytics kpi',
      },
      {
        id: 'nav-inbox',
        label: 'Shared Inbox',
        hint: 'Live WhatsApp conversations',
        group: 'Navigation',
        icon: MessageSquare,
        action: () => navigate('/inbox'),
        keywords: 'chat messages whatsapp support',
      },
      {
        id: 'nav-contacts',
        label: 'Contacts',
        hint: 'Customer directory & tags',
        group: 'Navigation',
        icon: Users,
        action: () => navigate('/contacts'),
        keywords: 'leads customers directory csv',
      },
      {
        id: 'nav-pipelines',
        label: 'Sales Pipelines',
        hint: 'Kanban deal stages',
        group: 'Navigation',
        icon: GitBranch,
        action: () => navigate('/pipelines'),
        keywords: 'deals kanban crm revenue',
      },
      {
        id: 'nav-products',
        label: 'Products & Catalog',
        hint: 'SKUs, pricing & payment links',
        group: 'Navigation',
        icon: ShoppingBag,
        action: () => navigate('/products'),
        keywords: 'catalog inventory sku commerce',
      },
      {
        id: 'nav-orders',
        label: 'Orders & PDF Invoices',
        hint: 'Multi-item carts, quotes & invoices',
        group: 'Navigation',
        icon: Receipt,
        action: () => navigate('/orders'),
        keywords: 'orders cart quote invoice pdf',
      },
      {
        id: 'nav-campaigns',
        label: 'Drip & Link Attribution',
        hint: 'Follow-up sequences & tracked short links',
        group: 'Navigation',
        icon: Sparkles,
        action: () => navigate('/campaigns'),
        keywords: 'drip sequence follow up links clicks ab test',
      },
      {
        id: 'nav-approvals',
        label: 'Approvals',
        hint: '4-eyes governance queue',
        group: 'Navigation',
        icon: ShieldCheck,
        action: () => navigate('/approvals'),
        keywords: 'governance discounts refunds review',
      },
      {
        id: 'nav-broadcasts',
        label: 'Broadcasts',
        hint: 'Template campaigns',
        group: 'Navigation',
        icon: Radio,
        action: () => navigate('/broadcasts'),
        keywords: 'campaigns templates bulk',
      },
      {
        id: 'nav-automations',
        label: 'Automations',
        hint: 'Rules & triggers',
        group: 'Navigation',
        icon: Zap,
        action: () => navigate('/automations'),
        keywords: 'workflows triggers rules',
      },
      {
        id: 'nav-flows',
        label: 'Visual Flows',
        hint: 'Node-based conversation builder',
        group: 'Navigation',
        icon: Workflow,
        action: () => navigate('/flows'),
        keywords: 'flow builder canvas bot',
      },
      {
        id: 'nav-agents',
        label: 'AI Agents',
        hint: 'BYOK assistant & playground',
        group: 'Navigation',
        icon: Bot,
        action: () => navigate('/agents'),
        keywords: 'ai copilot knowledge rag',
      },
      {
        id: 'nav-calls',
        label: 'AI Voice Calling',
        hint: 'Automated AI phone calls & recordings',
        group: 'Navigation',
        icon: PhoneCall,
        action: () => navigate('/calls'),
        keywords: 'voice calling bolna vapi retell twilio',
      },
      {
        id: 'nav-partner',
        label: 'Partner & Reseller Portal',
        hint: 'Referral link, signups & commission ledger',
        group: 'Navigation',
        icon: Sparkles,
        action: () => navigate('/partner'),
        keywords: 'partner affiliate reseller commission payout',
      },
      {
        id: 'nav-notifications',
        label: 'Notifications',
        hint: 'Activity & mentions',
        group: 'Navigation',
        icon: Bell,
        action: () => navigate('/notifications'),
        keywords: 'alerts unread',
      },
      {
        id: 'nav-admin',
        label: 'Admin Panel',
        hint: 'Tenant & client oversight',
        group: 'Navigation',
        icon: Building2,
        action: () => navigate('/admin'),
        keywords: 'superadmin tenants clients',
      },
      {
        id: 'nav-settings',
        label: 'Settings',
        hint: 'WhatsApp, team, billing & API keys',
        group: 'Navigation',
        icon: Settings,
        action: () => navigate('/settings'),
        keywords: 'config api keys team members',
      },
      {
        id: 'nav-routing',
        label: 'Inbox & Routing Settings',
        hint: 'Canned replies (/), auto-assign, SLA & CSAT',
        group: 'Navigation',
        icon: Settings,
        action: () => navigate('/settings?tab=routing'),
        keywords: 'canned quick replies sla business hours round robin csat',
      },
      {
        id: 'nav-help',
        label: 'Help & Guides',
        hint: 'Documentation & setup guide',
        group: 'Navigation',
        icon: BookOpen,
        action: () => navigate('/help'),
        keywords: 'docs guide support',
      },
      {
        id: 'act-broadcast',
        label: 'New Broadcast Campaign',
        hint: 'Launch a Meta template blast',
        group: 'Quick Actions',
        icon: Plus,
        action: () => navigate('/broadcasts/new'),
        keywords: 'send campaign create',
      },
      {
        id: 'act-automation',
        label: 'Create Automation',
        hint: 'Build a new automated rule',
        group: 'Quick Actions',
        icon: Plus,
        action: () => navigate('/automations/new'),
        keywords: 'new rule trigger',
      },
      {
        id: 'pref-theme',
        label: mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: 'Toggle workspace appearance',
        group: 'Preferences',
        icon: mode === 'dark' ? Sun : Moon,
        action: () => {
          toggleMode();
          setOpen(false);
        },
        keywords: 'theme dark light appearance',
      },
    ],
    [mode, navigate, toggleMode]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords?.toLowerCase().includes(q)
    );
  }, [items, query]);

  const safeIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery('');
      setActiveIndex(0);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[safeIndex]) {
      e.preventDefault();
      filtered[safeIndex].action();
    }
  };

  const groups: CommandItem['group'][] = ['Navigation', 'Quick Actions', 'Preferences'];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-border/80 bg-card/80 text-muted-foreground hover:border-primary/40 hover:bg-muted/60 hover:text-foreground hidden h-9 w-60 items-center justify-between rounded-lg border px-3 text-xs transition-all sm:flex lg:w-72"
        aria-label="Open command palette"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Search pages or actions...</span>
        </span>
        <kbd className="border-border bg-muted text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px]">
          ⌘K
        </kbd>
      </button>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-9 w-9 items-center justify-center rounded-lg transition-colors sm:hidden"
        aria-label="Search commands"
      >
        <Search className="h-4 w-4" />
      </button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="gap-0 overflow-hidden p-0 sm:max-w-lg"
        >
          <div className="border-border flex items-center gap-2.5 border-b px-4 py-3">
            <Search className="text-muted-foreground h-4 w-4 shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Jump to page, action, or theme..."
              className="text-foreground placeholder:text-muted-foreground flex-1 bg-transparent text-sm outline-none"
            />
            <kbd className="border-border bg-muted text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px]">
              ESC
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="text-muted-foreground py-10 text-center text-sm">
                No matching pages or actions for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              groups.map((group) => {
                const groupItems = filtered.filter((item) => item.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group} className="mb-2 last:mb-0">
                    <div className="text-muted-foreground px-2.5 py-1.5 text-[10px] font-semibold tracking-wider uppercase">
                      {group}
                    </div>
                    <div className="space-y-0.5">
                      {groupItems.map((item) => {
                        const globalIndex = filtered.indexOf(item);
                        const isSelected = globalIndex === safeIndex;
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(globalIndex)}
                            onClick={item.action}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                              isSelected
                                ? 'bg-primary/12 text-foreground'
                                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                            )}
                          >
                            <span
                              className={cn(
                                'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                                isSelected
                                  ? 'border-primary/30 bg-primary/15 text-primary'
                                  : 'border-border bg-muted/60 text-muted-foreground'
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="text-foreground block truncate text-sm font-medium">
                                {item.label}
                              </span>
                              <span className="text-muted-foreground block truncate text-xs">
                                {item.hint}
                              </span>
                            </span>
                            {isSelected && (
                              <ArrowRight className="text-primary h-3.5 w-3.5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
