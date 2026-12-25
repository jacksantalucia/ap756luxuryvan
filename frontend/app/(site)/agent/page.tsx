import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import AgentProgram from './AgentProgram';

export function generateMetadata(): Metadata {
  const { meta } = getI18n().t;
  return { title: meta.agent, description: meta.agentDescription };
}

export default function AgentPage() {
  return <AgentProgram />;
}
