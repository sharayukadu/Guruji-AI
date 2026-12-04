import { Button, Modal } from "@/components/ui";

/** Plain-language privacy notice shown at signup. The wording (especially for under-18 users) must be reviewed by a lawyer before public launch. */
export function PrivacyNotice({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Privacy notice" wide footer={<Button onClick={onClose}>Got it</Button>}>
      <div className="space-y-3 text-sm leading-relaxed text-muted">
        <p><b className="text-ink">What we keep.</b> Your name, email, optional phone, your board/class/medium (students and teachers), your settings, your chats with Guruji, and written copies of what is said in voice conversations.</p>
        <p><b className="text-ink">Why.</b> Only to run Guruji for you: remembering your chats, answering in the right level and language, and making Practice and Quiz questions.</p>
        <p><b className="text-ink">AI processing.</b> Your messages, and audio during voice conversations, are sent to our AI provider to create answers. Please don't share passwords, addresses or other private details in chats.</p>
        <p><b className="text-ink">Your control.</b> You can edit your profile, delete any chat, and delete your whole account from Settings — this permanently removes your data.</p>
        <p><b className="text-ink">Children.</b> If you are under 18, please sign up together with a parent or guardian. A student may use a parent's email address.</p>
        <p><b className="text-ink">Accounts stay separate.</b> A Parent account cannot see a Student's chats, and no accounts are linked.</p>
      </div>
    </Modal>
  );
}
