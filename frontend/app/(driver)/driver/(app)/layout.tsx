import DriverShell from '@/components/driver/Shell';

export default function DriverAppLayout({ children }: { children: React.ReactNode }) {
  return <DriverShell>{children}</DriverShell>;
}
