export interface NavItem {
  label: string; // shown in the UI (Portuguese)
  href?: string; // missing = not built yet
  soon?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Visão geral', href: '/' },
  { label: 'Análise detalhada', href: '/detailed' },
  { label: 'Cenário econômico', href: '/economy' },
  { label: 'Modelo preditivo', href: '/model' },
  { label: 'Investimento', soon: true },
];
