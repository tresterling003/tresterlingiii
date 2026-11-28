import Link from "next/link";
import { Trophy, Utensils, BookOpen, Layers, Settings, ChevronRight, HeartPulse } from "lucide-react";
import { pageUser } from "@/lib/context";
import { Screen, TopBar } from "@/components/ui";

const ITEMS = [
  { href: "/hyrox", label: "HYROX Center", sub: "Countdown, race estimate, stations, readiness", icon: Trophy, color: "#D4FF3A" },
  { href: "/nutrition", label: "Nutrition", sub: "Water, protein anchors, fast-food cheat sheet, groceries", icon: Utensils, color: "#FF5A1F" },
  { href: "/library", label: "Exercise Library", sub: "Cues, mistakes, alternatives, your history", icon: BookOpen, color: "#3AA0FF" },
  { href: "/programs", label: "Programs", sub: "Import, duplicate, edit, archive, build workouts", icon: Layers, color: "#35D07F" },
  { href: "/settings/health", label: "Apple Health", sub: "Import sleep, HRV, heart rate, steps, workouts", icon: HeartPulse, color: "#FF4D4D" },
  { href: "/settings", label: "Settings", sub: "Accountability level, reminders, race, data", icon: Settings, color: "#9A9AA2" },
];

export default async function More() {
  await pageUser();
  return (
    <Screen>
      <TopBar title="More" />
      <div className="px-5 space-y-2">
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} className="card p-4 flex items-center gap-4 pressable">
            <div className="w-11 h-11 rounded-2xl grid place-items-center" style={{ background: i.color + "22", color: i.color }}><i.icon size={22} /></div>
            <div className="flex-1 min-w-0"><div className="font-semibold">{i.label}</div><div className="text-xs text-muted truncate">{i.sub}</div></div>
            <ChevronRight size={18} className="text-faint" />
          </Link>
        ))}
      </div>
    </Screen>
  );
}
