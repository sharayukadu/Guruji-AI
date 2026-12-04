import type { ReactNode } from "react";
import { Decor, Logo } from "@/components/ui";
import { heroSrc } from "@/components/illustrations";
import type { Role } from "@/lib/types";

export function AuthShell({ role, children, wide }: { role: Role; children: ReactNode; wide?: boolean }) {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-soft">
      <Decor src={heroSrc[role]} width={560} className="!bottom-6 !right-6 xl:!right-16" />
      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-6 sm:px-8">
        <Logo tagline size={42} className="mb-6 sm:mb-8" />
        <div className="flex flex-1 items-start pb-10 lg:items-center">
          <div className={`w-full rounded-card border border-line bg-surface p-5 shadow-soft sm:p-8 ${wide ? "max-w-2xl" : "max-w-md"}`}>{children}</div>
        </div>
      </div>
    </div>
  );
}
