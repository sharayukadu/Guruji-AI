
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import type { Lang, Options, Role, SignupBody } from "@/lib/types";
import { langName } from "@/lib/text";
import { Avatar, Button, cx, Field, Input, Segmented, Select, Textarea } from "@/components/ui";
import { roleLabel } from "@/components/illustrations";
import { AuthShell } from "./AuthShell";
import { PrivacyNotice } from "./PrivacyNotice";

const BLURB: Record<Role, string> = {
  student: "Learn & practise",
  teacher: "Teach & create",
  parent: "Support your child",
};

const FALLBACK: Options = {
  boards: ["Maharashtra State Board", "CBSE", "ICSE"],
  mediums: ["English", "Marathi", "Hindi", "Semi-English", "Urdu"],
  classes: Array.from({ length: 12 }, (_, i) => i + 1),
  languages: { en: "English", hi: "Hindi", mr: "Marathi" },
  difficulties: ["easy", "medium", "hard"],
  roles: ["student", "teacher", "parent"],
  voices: [],
};

type Errs = Record<string, string>;
const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

export function SignupPage() {
  const { signup } = useAuth();
  const nav = useNavigate();

  const opts = useQuery({
    queryKey: ["options"],
    queryFn: () => api<Options>("/meta/options", { auth: false }),
    staleTime: Infinity,
  }).data ?? FALLBACK;

  const [role, setRole] = useState<Role>("student");

  const [f, setF] = useState({
    name: "",
    nickname: "",
    email: "",
    phone: "",
    password: "",
    board: "",
    class_level: "",
    medium: "",
    lang: "en" as Lang,
    subjects: "",
    prefs: "",
    teaching: [] as number[],
  });

  const [consent, setConsent] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [more, setMore] = useState(false);
  const [errs, setErrs] = useState<Errs>({});
  const [top, setTop] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);

  useEffect(() => {
    document.title = "Sign up — Guruji AI";
  }, []);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrs((e) => {
      const { [k]: _, ...rest } = e;
      return rest;
    });
  };

  function validate(): Errs {
    const e: Errs = {};

    if (!f.name.trim()) e.name = "Please enter your name.";
    if (!emailOk(f.email.trim())) e.email = "Please enter a valid email address.";

    if (
      f.password.length < 8 ||
      !/[A-Za-z]/.test(f.password) ||
      !/\d/.test(f.password)
    ) {
      e.password = "At least 8 characters, with a letter and a number.";
    }

    if (f.phone.trim() && !/^\+?[0-9][0-9 -]{6,18}$/.test(f.phone.trim())) {
      e.phone = "Please enter a valid phone number.";
    }

    if (role !== "parent" && !f.board) {
      e.board = "Please choose your board.";
    }

    if (role === "student") {
      if (!f.class_level) e.class_level = "Please choose your class.";
      if (!f.medium) e.medium = "Please choose your medium.";
    }

    if (!consent) {
      e.consent = "Please accept the privacy notice to continue.";
    }

    return e;
  }

  const body = useMemo<SignupBody>(() => {
    const b: SignupBody = {
      role,
      name: f.name.trim(),
      email: f.email.trim(),
      password: f.password,
      consent_accepted: consent,
    };

    if (f.phone.trim()) {
      b.phone = f.phone.trim();
    }

    if (role === "student") {
      b.board = f.board;
      b.class_level = Number(f.class_level);
      b.medium = f.medium;
      b.response_language = f.lang;

      if (f.nickname.trim()) b.nickname = f.nickname.trim();

      const subs = f.subjects
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      if (subs.length) b.preferred_subjects = subs;
      if (f.prefs.trim()) b.learning_preferences = f.prefs.trim();
    }

    if (role === "teacher") {
      b.board = f.board;
      b.response_language = f.lang;

      if (f.teaching.length) {
        b.teaching_classes = f.teaching;
      }
    }

    if (role === "parent") {
      b.response_language = f.lang;
    }

    return b;
  }, [role, f, consent]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTop(null);

    const v = validate();
    setErrs(v);

    if (Object.keys(v).length) {
      document.getElementById(`f-${Object.keys(v)[0]}`)?.focus();
      return;
    }

    setBusy(true);

    try {
      await signup(body);
      nav("/chat", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "validation_error" && Array.isArray(err.details)) {
          const m: Errs = {};

          for (const d of err.details as { field: string; message: string }[]) {
            m[d.field || "form"] = d.message;
          }

          setErrs((x) => ({ ...x, ...m }));
          setTop(err.message);
        } else {
          setTop(err.message);
        }
      } else {
        setTop("Couldn't create your account. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell role={role} wide>
      <h1 className="text-2xl font-extrabold">
        Create your Guruji account
      </h1>

      <p className="mt-1 text-sm text-muted">
        Choose who you are — you'll only see the fields that matter.
      </p>

      <form onSubmit={submit} noValidate className="mt-5 space-y-5">
        <div
          role="radiogroup"
          aria-label="I am a"
          className="grid grid-cols-3 gap-2.5"
        >
          {(["student", "teacher", "parent"] as Role[]).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => setRole(r)}
              className={cx(
                "flex flex-col items-center gap-1.5 rounded-card border-2 px-2 py-3 text-center transition",
                role === r
                  ? "border-accent bg-tint"
                  : "border-line hover:border-tint2"
              )}
            >
              <Avatar
                role={r}
                size={56}
                className={role === r ? "!ring-accent" : ""}
              />
              <span className="text-sm font-bold">{roleLabel[r]}</span>
              <span className="hidden text-[11px] text-muted sm:block">
                {BLURB[r]}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="f-name" error={errs.name}>
            <Input
              id="f-name"
              autoComplete="name"
              value={f.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>

          <Field
            label="Email"
            htmlFor="f-email"
            error={errs.email}
            hint={role === "student" ? "You can use a parent's email." : undefined}
          >
            <Input
              id="f-email"
              type="email"
              autoComplete="email"
              value={f.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </Field>
        </div>

        {role !== "parent" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Board" htmlFor="f-board" error={errs.board}>
              <Select
                id="f-board"
                value={f.board}
                onChange={(e) => set("board", e.target.value)}
              >
                <option value="">Select board</option>
                {opts.boards.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </Select>
            </Field>

            {role === "student" && (
              <Field
                label="Class"
                htmlFor="f-class_level"
                error={errs.class_level}
              >
                <Select
                  id="f-class_level"
                  value={f.class_level}
                  onChange={(e) => set("class_level", e.target.value)}
                >
                  <option value="">Select class</option>
                  {opts.classes.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {role === "student" && (
              <Field
                label="Medium of education"
                htmlFor="f-medium"
                error={errs.medium}
              >
                <Select
                  id="f-medium"
                  value={f.medium}
                  onChange={(e) => set("medium", e.target.value)}
                >
                  <option value="">Select medium</option>
                  {opts.mediums.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        )}

        <Field
          label="Guruji should reply in"
          hint="Separate from your school medium."
        >
          <Segmented<Lang>
            label="AI response language"
            value={f.lang}
            onChange={(v) => set("lang", v)}
            options={(["en", "hi", "mr"] as Lang[]).map((l) => ({
              value: l,
              label: langName[l],
            }))}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="f-password"
          error={errs.password}
          hint="At least 8 characters, with a letter and a number."
        >
          <div className="relative">
            <Input
              id="f-password"
              type={showPw ? "text" : "password"}
              autoComplete="new-password"
              value={f.password}
              onChange={(e) => set("password", e.target.value)}
              className="pr-11"
            />

            <button
              type="button"
              aria-label={showPw ? "Hide password" : "Show password"}
              onClick={() => setShowPw((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </Field>

        <div>
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            className="flex items-center gap-1.5 text-sm font-semibold text-accent"
          >
            <ChevronDown
              size={16}
              className={cx("transition", more && "rotate-180")}
            />
            Optional details
          </button>

          {more && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {role === "student" && (
                <Field label="Nickname" optional htmlFor="f-nickname">
                  <Input
                    id="f-nickname"
                    value={f.nickname}
                    onChange={(e) => set("nickname", e.target.value)}
                    maxLength={50}
                  />
                </Field>
              )}

              <Field label="Phone" optional htmlFor="f-phone" error={errs.phone}>
                <Input
                  id="f-phone"
                  type="tel"
                  autoComplete="tel"
                  value={f.phone}
                  onChange={(e) => set("phone", e.target.value)}
                />
              </Field>

              {role === "student" && (
                <Field
                  label="Favourite subjects"
                  optional
                  hint="Separate with commas"
                >
                  <Input
                    value={f.subjects}
                    onChange={(e) => set("subjects", e.target.value)}
                    placeholder="Maths, Science"
                  />
                </Field>
              )}

              {role === "student" && (
                <div className="sm:col-span-2">
                  <Field label="How do you like to learn?" optional>
                    <Textarea
                      rows={2}
                      maxLength={500}
                      value={f.prefs}
                      onChange={(e) => set("prefs", e.target.value)}
                      placeholder="e.g. short examples, step by step, with pictures"
                    />
                  </Field>
                </div>
              )}

              {role === "teacher" && (
                <div className="sm:col-span-2">
                  <Field label="Classes you teach" optional>
                    <div className="flex flex-wrap gap-1.5">
                      {opts.classes.map((c) => {
                        const on = f.teaching.includes(c);

                        return (
                          <button
                            key={c}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              set(
                                "teaching",
                                on
                                  ? f.teaching.filter((x) => x !== c)
                                  : [...f.teaching, c].sort((a, b) => a - b)
                              )
                            }
                            className={cx(
                              "h-9 min-w-9 rounded-full border px-2 text-sm font-semibold",
                              on
                                ? "border-accent bg-accent text-accent-fg"
                                : "border-line hover:bg-tint"
                            )}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              id="f-consent"
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                setErrs((x) => {
                  const { consent: _, ...r } = x;
                  return r;
                });
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
            />

            <span>
              I have read and accept the{" "}
              <button
                type="button"
                onClick={() => setPrivacy(true)}
                className="font-semibold text-accent underline"
              >
                privacy notice
              </button>
              .{" "}
              {role === "student" &&
                "If I'm under 18, a parent or guardian knows I'm signing up."}
            </span>
          </label>

          {errs.consent && (
            <p role="alert" className="mt-1.5 text-xs text-bad">
              {errs.consent}
            </p>
          )}
        </div>

        {top && (
          <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">
            {top}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Create {roleLabel[role]} account
        </Button>

        <p className="text-center text-sm text-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Log in
          </Link>
        </p>
      </form>

      <PrivacyNotice open={privacy} onClose={() => setPrivacy(false)} />
    </AuthShell>
  );
}
