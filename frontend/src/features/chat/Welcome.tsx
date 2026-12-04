import { Decor, Avatar } from "@/components/ui";
import { heroSrc } from "@/components/illustrations";
import { ageBand } from "@/lib/age";
import { greetingName } from "@/lib/text";
import type { User } from "@/lib/types";

const PROMPTS = {
  young: ["Why is the sky blue?", "Teach me the 5 times table", "Tell me about the water cycle", "Help me write a short story about a brave elephant"],
  older: ["Explain Newton's laws of motion with examples", "Help me understand quadratic equations", "What caused the French Revolution?", "How do I write a great essay introduction?"],
  teacher: ["Give me a simple analogy to explain photosynthesis", "Suggest 5 warm-up questions on fractions", "How can I explain the water cycle to Class 5?", "Create a quick classroom activity on the Mughal Empire"],
  parent: ["How can I explain fractions to my child?", "Ideas to make learning fun at home", "Explain speed and velocity in simple words", "My child finds spelling hard — what can I try?"],
};

export function Welcome({ user, onPick, disabled }: { user: User; onPick: (t: string) => void; disabled: boolean }) {
  const band = ageBand(user);
  const list = user.role === "teacher" ? PROMPTS.teacher : user.role === "parent" ? PROMPTS.parent : band === "young" ? PROMPTS.young : PROMPTS.older;
  const sub = user.role === "teacher" ? "What would you like to prepare or explain today?" : user.role === "parent" ? "How can I help you support your child's learning?" : "What would you like to learn today?";
  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden px-4 pb-4 pt-6 text-center">
      <Decor src={heroSrc[user.role]} width={user.role === "student" ? 440 : 480} className="!bottom-0 !right-0 xl:!right-10" />
      <div className="relative z-10 w-full max-w-2xl">
        <Avatar role={user.avatar} size={band === "young" ? 104 : 88} className="mx-auto !ring-4 !ring-tint2" />
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Hi {greetingName(user)}! <span className="only-young">👋</span></h1>
        <p className="mt-2 text-base text-muted sm:text-lg">{sub}</p>
        <div className="mt-7 grid gap-2.5 text-left sm:grid-cols-2" role="list" aria-label="Suggested prompts">
          {list.map((p) => (
            <button key={p} role="listitem" disabled={disabled} onClick={() => onPick(p)}
              className="rounded-card border border-line bg-surface/90 px-4 py-3.5 text-sm font-medium shadow-soft backdrop-blur transition hover:-translate-y-0.5 hover:border-accent hover:bg-tint disabled:opacity-50">{p}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
