import {
  LayoutDashboard,
  Map,
  MessageSquare,
  Bug,
  Trophy,
  FolderKanban,
  CreditCard,
  Settings,
  ShieldCheck,
} from 'lucide-react';

export const navigation = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Roadmap', to: '/roadmap', icon: Map },
  { label: 'AI Coding Mentor', to: '/mentor', icon: MessageSquare },
  { label: 'Code Debugger', to: '/debugger', icon: Bug },
  { label: 'Practice Zone', to: '/practice', icon: Trophy },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'Billing & tokens', to: '/billing', icon: CreditCard },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export const adminNavigation = [
  {
    label: 'Admin control',
    to: '/admin',
    icon: ShieldCheck,
    permission: 'admin:access',
  },
];

export const roleLabels = {
  user: 'Learner',
  admin: 'Administrator',
  superadmin: 'Superadmin',
};

export const levelLabels = {
  'absolute-beginner': 'Absolute beginner',
  beginner: 'Beginner',
  intermediate: 'Intermediate',
};
