import type { Metadata } from 'next';
import AgentProgram from './AgentProgram';

export const metadata: Metadata = {
  title: 'ร่วมเป็น Agent',
  description: 'แนะนำลูกค้าเช่ารถตู้ VIP กับ AP756 Luxury Van รับค่าคอมมิชชั่นทุกงาน จ่ายทุกเดือน',
};

export default function AgentPage() {
  return <AgentProgram />;
}
