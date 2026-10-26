import type { Metadata } from 'next';
import Dashboard from '@/components/Dashboard';

export const metadata: Metadata = {
  title: 'Visão geral',
};

export default function Home() {
  return <Dashboard />;
}
