import { AthleteConsoleLayout } from "@/components/shell/consoles";

export default function Layout({ children }: LayoutProps<"/athlete">) {
  return <AthleteConsoleLayout>{children}</AthleteConsoleLayout>;
}
