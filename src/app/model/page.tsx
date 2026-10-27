import type { Metadata } from 'next';
import VoteModel from '@/components/model/VoteModel';

export const metadata: Metadata = { title: 'Modelo preditivo' };

export default function ModelPage() {
  return <VoteModel />;
}
