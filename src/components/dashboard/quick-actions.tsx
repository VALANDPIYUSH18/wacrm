"use client"

import Link from 'next/link'
import { UserPlus, Briefcase, Radio, Zap, ShoppingBag, MessageSquare } from 'lucide-react'
import type { ComponentType } from 'react'

interface Action {
  label: string
  href: string
  icon: ComponentType<{ className?: string }>
  tint: string
  badge?: string
}

const ACTIONS: Action[] = [
  { label: 'Live Inbox', href: '/inbox', icon: MessageSquare, tint: 'text-emerald-400', badge: 'Live' },
  { label: 'New Deal', href: '/pipelines', icon: Briefcase, tint: 'text-blue-400' },
  { label: 'New Contact', href: '/contacts', icon: UserPlus, tint: 'text-primary' },
  { label: 'New Broadcast', href: '/broadcasts/new', icon: Radio, tint: 'text-amber-400' },
  { label: 'Products & Pay', href: '/products', icon: ShoppingBag, tint: 'text-indigo-400' },
  { label: 'New Flow / Bot', href: '/automations/new', icon: Zap, tint: 'text-violet-400' },
]

export function QuickActions() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
      {ACTIONS.map((a) => {
        const Icon = a.icon
        return (
          <Link
            key={a.href}
            href={a.href}
            className="surface-elevated surface-interactive group flex items-center gap-3 rounded-xl p-3"
          >
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/70 transition-transform group-hover:scale-105 ${a.tint}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="block truncate text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                  {a.label}
                </span>
                {a.badge && (
                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-emerald-400 uppercase">
                    {a.badge}
                  </span>
                )}
              </div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
