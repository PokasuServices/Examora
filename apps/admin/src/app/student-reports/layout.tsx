import { DeskTabsLayout } from "@/components/desk-tabs";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DeskTabsLayout set="students">{children}</DeskTabsLayout>;
}
