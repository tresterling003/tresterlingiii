import { CoordinatorConsoleLayout } from "@/components/shell/consoles";

export default function Layout({ children }: LayoutProps<"/coordinator">) {
  return <CoordinatorConsoleLayout>{children}</CoordinatorConsoleLayout>;
}
