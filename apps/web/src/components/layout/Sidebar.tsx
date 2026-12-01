import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Compass,
  Clock,
  MapPin,
  Users2,
  FileSearch,
  Globe2,
  Mail,
  CalendarClock,
  Send,
  BarChart3,
  Users,
  Cpu,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggle }) => {
  const { organization } = useAuth();

  const navigationGroups = [
    {
      group: 'MAIN',
      items: [{ name: 'Dashboard', path: '/', icon: LayoutDashboard }],
    },
    {
      group: 'LEAD ENGINE',
      items: [
        { name: 'Lead Discovery', path: '/discovery', icon: Compass },
        { name: 'Automated Searches', path: '/automated-searches', icon: Clock },
        { name: 'Locations', path: '/locations', icon: MapPin },
      ],
    },
    {
      group: 'PIPELINE & CRM',
      items: [
        { name: 'Leads CRM', path: '/crm', icon: Users2 },
        { name: 'Website Analysis', path: '/website-analysis', icon: Globe2 },
      ],
    },
    {
      group: 'AI OUTREACH',
      items: [
        { name: 'Email Center', path: '/email-center', icon: Mail },
        { name: 'Follow-ups', path: '/followups', icon: CalendarClock },
        { name: 'Campaigns', path: '/campaigns', icon: Send },
      ],
    },
    {
      group: 'INSIGHTS & TEAM',
      items: [
        { name: 'Analytics', path: '/analytics', icon: BarChart3 },
        { name: 'Team Management', path: '/team', icon: Users },
      ],
    },
    {
      group: 'SETTINGS',
      items: [
        { name: 'Integrations', path: '/integrations', icon: Cpu },
        { name: 'Settings', path: '/settings', icon: Settings },
        { name: 'Audit Logs', path: '/audit-logs', icon: ShieldCheck },
      ],
    },
  ];

  return (
    <aside
      className={`relative flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-300 z-30 ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
        {!collapsed ? (
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight bg-gradient-to-r from-slate-900 via-indigo-950 to-indigo-700 dark:from-white dark:via-indigo-200 dark:to-indigo-400 bg-clip-text text-transparent">
                LEADFINDER
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                LeadFinder
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md">
            <Sparkles className="w-5 h-5" />
          </div>
        )}

        <button
          onClick={onToggle}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Organization Pill */}
      {!collapsed && organization && (
        <div className="mx-4 mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between">
          <div className="truncate">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
              Workspace
            </p>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {organization.name}
            </p>
          </div>
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            {organization.plan}
          </span>
        </div>
      )}

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navigationGroups.map((group) => (
          <div key={group.group} className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {group.group}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  } ${collapsed ? 'justify-center px-0' : ''}`
                }
                title={collapsed ? item.name : undefined}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.name}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </div>

      {/* Bottom Footer Info */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-center">
        {!collapsed ? (
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            LeadFinder v1.0.0
          </p>
        ) : (
          <span className="text-[10px] text-slate-400 font-mono">v1.0</span>
        )}
      </div>
    </aside>
  );
};
