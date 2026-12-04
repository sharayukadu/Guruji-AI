
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Play, Square, Trash2 } from "lucide-react";
import { api, apiBlob, ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Button, cx, Field, Input, Modal, Segmented } from "@/components/ui";
import { langName } from "@/lib/text";
import type { Lang, Settings, Voice } from "@/lib/types";

const LANGS: Lang[] = ["en", "hi", "mr"];

const VOICE_KEY: Record<Lang, "voice_en" | "voice_hi" | "voice_mr"> = {
  en: "voice_en",
  hi: "voice_hi",
  mr: "voice_mr",
};

const SAMPLE: Record<Lang, string> = {
  en: "Hello! I'm Guruji. Let's learn something new today.",
  hi: "नमस्ते! मैं गुरुजी हूँ। आइए आज कुछ नया सीखें।",
  mr: "नमस्कार! मी गुरुजी आहे. चला आज काहीतरी नवीन शिकूया.",
};

const LANG_FULL: Record<Lang, string> = {
  en: "English voices",
  hi: "Hindi voices",
  mr: "Marathi voices",
};

export function SettingsPage() {
  const { user, settings, updateSettings } = useAuth();
  const toast = useToast();

  const voices = useQuery({
    queryKey: ["voices"],
    queryFn: () => api<Voice[]>("/voice/voices"),
    staleTime: Infinity,
  }).data ?? [];

  const [speed, setSpeed] = useState<number | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  const audio = useRef<HTMLAudioElement | null>(null);
  const seq = useRef(0);

  const [pw, setPw] = useState(false);
  const [del, setDel] = useState(false);

  if (!settings || !user) return null;

  const save = async (p: Partial<Settings>) => {
    try {
      await updateSettings(p);
    } catch (e) {
      toast(
        "error",
        e instanceof ApiError ? e.message : "Couldn't save that setting."
      );
    }
  };

  const stop = () => {
    seq.current++;
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
    setLoading(null);
  };

  const preview = async (v: Voice) => {
    if (playing === v.id || loading === v.id) {
      stop();
      return;
    }

    stop();
    const my = ++seq.current;
    setLoading(v.id);

    try {
      const blob = await apiBlob("/voice/tts", {
        method: "POST",
        body: {
          text: SAMPLE[v.language],
          language: v.language,
          voice: v.id,
        },
      });

      if (seq.current !== my) return;

      const a = new Audio(URL.createObjectURL(blob));
      a.playbackRate = speed ?? settings.speaking_speed;
      audio.current = a;
      a.onended = stop;

      await a.play();
      setLoading(null);
      setPlaying(v.id);
    } catch (e) {
      if (seq.current === my) {
        stop();
        toast(
          "error",
          e instanceof ApiError ? e.message : "Couldn't play the preview."
        );
      }
    }
  };

  const shown = speed ?? settings.speaking_speed;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Settings
        </h1>

        {/* AI response language is available for all three roles */}
        <Card
          title="AI response language"
          desc="The language Guruji replies in. You can still ask in any language."
        >
          <Segmented<Lang>
            label="AI response language"
            value={settings.response_language}
            onChange={(v) => save({ response_language: v })}
            options={LANGS.map((l) => ({
              value: l,
              label: langName[l],
            }))}
          />
        </Card>

        <Card
          title="Voice"
          desc="Choose the voice Guruji speaks with in each language."
        >
          <div className="space-y-5">
            {LANGS.map((l) => (
              <fieldset key={l}>
                <legend className="mb-2 text-sm font-semibold">
                  {LANG_FULL[l]}
                </legend>

                <div
                  className="grid gap-2 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label={LANG_FULL[l]}
                >
                  {voices.filter((v) => v.language === l).map((v) => {
                    const on = settings[VOICE_KEY[l]] === v.id;

                    return (
                      <div
                        key={v.id}
                        className={cx(
                          "flex items-center gap-2 rounded-ctl border p-2.5",
                          on
                            ? "border-accent bg-tint"
                            : "border-line"
                        )}
                      >
                        <button
                          role="radio"
                          aria-checked={on}
                          onClick={() =>
                            save({ [VOICE_KEY[l]]: v.id } as Partial<Settings>)
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-sm font-bold">{v.name}</div>
                          <div className="truncate text-xs text-muted">
                            {v.description}
                          </div>
                        </button>

                        <button
                          onClick={() => preview(v)}
                          aria-label={`${playing === v.id ? "Stop" : "Preview"} ${v.name}`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-accent shadow-soft hover:bg-tint2"
                        >
                          {loading === v.id ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : playing === v.id ? (
                            <Square size={14} />
                          ) : (
                            <Play size={15} />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            {voices.length === 0 && (
              <p className="text-sm text-muted">Loading voices…</p>
            )}
          </div>
        </Card>

        <Card
          title="Speaking speed"
          desc="How fast Guruji reads answers aloud."
        >
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={0.7}
              max={1.3}
              step={0.05}
              value={shown}
              aria-label="Speaking speed"
              className="h-2 flex-1 accent-[var(--accent)]"
              onChange={(e) => setSpeed(Number(e.target.value))}
              onPointerUp={() =>
                speed !== null && save({ speaking_speed: speed })
              }
              onKeyUp={() =>
                speed !== null && save({ speaking_speed: speed })
              }
              onBlur={() =>
                speed !== null && save({ speaking_speed: speed })
              }
            />

            <span
              data-testid="speed-value"
              className="w-12 text-right text-sm font-bold"
            >
              {shown.toFixed(2).replace(/0$/, "")}×
            </span>
          </div>

          <div className="mt-1 flex justify-between text-xs text-muted">
            <span>Slower</span>
            <span>Normal</span>
            <span>Faster</span>
          </div>
        </Card>

        <Card
          title="Account"
          desc="Keep your account secure, or remove it and its data."
        >
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setPw(true)}>
              Change password
            </Button>

            <Button
              variant="secondary"
              className="text-bad"
              onClick={() => setDel(true)}
            >
              <Trash2 size={16} />
              Delete account
            </Button>
          </div>
        </Card>
      </div>

      {pw && <PasswordModal onClose={() => setPw(false)} />}
      {del && <DeleteModal onClose={() => setDel(false)} />}
    </div>
  );
}

function Card({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-soft sm:p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">{desc}</p>
      {children}
    </section>
  );
}

function PwInput({
  id,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
      />

      <button
        type="button"
        aria-label={show ? "Hide password" : "Show password"}
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted hover:text-ink"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);

    if (nw.length < 8 || !/[A-Za-z]/.test(nw) || !/\d/.test(nw)) {
      setErr(
        "New password needs at least 8 characters, with a letter and a number."
      );
      return;
    }

    setBusy(true);

    try {
      await api("/users/me/password", {
        method: "POST",
        body: {
          current_password: cur,
          new_password: nw,
        },
      });

      toast("success", "Password changed. Other devices were signed out.");
      onClose();
    } catch (e) {
      setErr(
        e instanceof ApiError ? e.message : "Couldn't change the password."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Change password"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            form="pw-form"
            type="submit"
            loading={busy}
            disabled={!cur || !nw}
          >
            Change password
          </Button>
        </>
      }
    >
      <form id="pw-form" onSubmit={submit} className="space-y-4">
        <Field label="Current password" htmlFor="pw-cur">
          <PwInput
            id="pw-cur"
            value={cur}
            onChange={setCur}
            autoComplete="current-password"
          />
        </Field>

        <Field
          label="New password"
          htmlFor="pw-new"
          hint="At least 8 characters, with a letter and a number."
        >
          <PwInput
            id="pw-new"
            value={nw}
            onChange={setNw}
            autoComplete="new-password"
          />
        </Field>

        {err && (
          <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">
            {err}
          </p>
        )}
      </form>
    </Modal>
  );
}

function DeleteModal({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);

    try {
      await api("/users/me", {
        method: "DELETE",
        body: { password: pw },
      });

      await logout();
    } catch (e) {
      setErr(
        e instanceof ApiError ? e.message : "Couldn't delete the account."
      );
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Delete your account?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            form="del-form"
            type="submit"
            variant="danger"
            loading={busy}
            disabled={!pw}
          >
            Delete everything
          </Button>
        </>
      }
    >
      <form id="del-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          This permanently deletes your account, chats, quizzes and settings.
          It can't be undone.
        </p>

        <Field label="Enter your password to confirm" htmlFor="del-pw">
          <PwInput
            id="del-pw"
            value={pw}
            onChange={setPw}
            autoComplete="current-password"
          />
        </Field>

        {err && (
          <p role="alert" className="rounded-ctl bg-bad-soft px-3 py-2 text-sm text-bad">
            {err}
          </p>
        )}
      </form>
    </Modal>
  );
}
